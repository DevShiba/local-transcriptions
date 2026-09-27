use std::{
    fs,
    path::{Path, PathBuf},
    time::Instant,
};

use serde::{Deserialize, Serialize};

use crate::{
    PipelineError, Result,
    config::{SecretString, make_absolute},
    process::tool_command,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DiarizationProvider {
    Pyannote,
}

impl DiarizationProvider {
    pub fn parse(value: &str) -> Result<Self> {
        match value {
            "pyannote" => Ok(Self::Pyannote),
            _ => Err(PipelineError::Config(format!(
                "unsupported diarization provider '{value}'. Use pyannote"
            ))),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pyannote => "pyannote",
        }
    }
}

#[derive(Debug, Clone)]
pub struct DiarizationConfig {
    pub audio_path: PathBuf,
    pub output_dir: PathBuf,
    pub provider: DiarizationProvider,
    pub num_speakers: Option<u16>,
    pub python_path: PathBuf,
    pub pyannote_script: PathBuf,
    pub pyannote_model: Option<String>,
    /// Passed to the script as `HF_TOKEN` in its environment, never as an argument (argv is
    /// visible to other processes). `None` leaves the script to its own env/`.env` lookup.
    pub hf_token: Option<SecretString>,
}

impl DiarizationConfig {
    pub fn from_sources(
        project_root: &Path,
        audio_path: PathBuf,
        output_dir: Option<PathBuf>,
        provider: DiarizationProvider,
        num_speakers: Option<u16>,
        python_path: Option<PathBuf>,
        pyannote_model: Option<String>,
    ) -> Result<Self> {
        Ok(Self {
            audio_path: make_absolute(project_root, &audio_path),
            output_dir: output_dir
                .as_ref()
                .map(|path| make_absolute(project_root, path))
                .unwrap_or_else(|| project_root.join("data/diarization")),
            provider,
            num_speakers,
            python_path: python_path
                .as_ref()
                .map(|path| make_absolute(project_root, path))
                .unwrap_or_else(|| default_python(project_root)),
            pyannote_script: project_root.join("scripts/diarize.py"),
            pyannote_model,
            hf_token: None,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DiarizationResult {
    pub provider: String,
    pub audio_path: String,
    pub speaker_segments_path: String,
    pub rttm_path: Option<String>,
    pub elapsed_seconds: f64,
    pub segments: Vec<SpeakerTurn>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct SpeakerTurn {
    pub start_seconds: f64,
    pub end_seconds: f64,
    pub speaker: String,
}

pub fn diarize(config: &DiarizationConfig) -> Result<DiarizationResult> {
    match config.provider {
        DiarizationProvider::Pyannote => diarize_with_pyannote(config),
    }
}

fn diarize_with_pyannote(config: &DiarizationConfig) -> Result<DiarizationResult> {
    validate_audio(&config.audio_path)?;
    if !config.pyannote_script.exists() {
        return Err(PipelineError::DiarizationProviderUnavailable(format!(
            "pyannote script not found: {}",
            config.pyannote_script.display()
        )));
    }

    fs::create_dir_all(&config.output_dir)?;

    let mut args = vec![
        config.pyannote_script.to_string_lossy().into_owned(),
        config.audio_path.to_string_lossy().into_owned(),
        "--output-dir".to_owned(),
        config.output_dir.to_string_lossy().into_owned(),
    ];

    if let Some(num_speakers) = config.num_speakers {
        args.push("--num-speakers".to_owned());
        args.push(num_speakers.to_string());
    }

    tracing::info!(provider = "pyannote", audio = %config.audio_path.display(), "starting diarization");

    let started = Instant::now();
    let mut cmd = tool_command(&config.python_path);
    cmd.args(&args);
    if let Some(model) = &config.pyannote_model {
        cmd.env("PYANNOTE_MODEL", model);
    }
    if let Some(token) = &config.hf_token {
        cmd.env("HF_TOKEN", token.expose());
    }
    let status = cmd.status().map_err(|source| PipelineError::CommandStart {
        program: config.python_path.to_string_lossy().into_owned(),
        source,
    })?;

    if !status.success() {
        return Err(PipelineError::CommandFailed {
            program: config.python_path.to_string_lossy().into_owned(),
            code: status.code().unwrap_or(-1),
        });
    }

    let elapsed_seconds = started.elapsed().as_millis() as f64 / 1_000.0;

    let txt_path = config
        .output_dir
        .join(format!("{}.speakers.txt", audio_stem(&config.audio_path)));
    let rttm_path = config
        .output_dir
        .join(format!("{}.rttm", audio_stem(&config.audio_path)));
    let segments = parse_speaker_turns(&txt_path)?;

    if segments.is_empty() {
        return Err(PipelineError::DiarizationProviderUnavailable(
            "diarization script produced no speaker segments".to_owned(),
        ));
    }

    tracing::info!(
        segments = segments.len(),
        elapsed = elapsed_seconds,
        "diarization completed"
    );

    Ok(DiarizationResult {
        provider: config.provider.as_str().to_owned(),
        audio_path: config.audio_path.to_string_lossy().into_owned(),
        speaker_segments_path: txt_path.to_string_lossy().into_owned(),
        rttm_path: rttm_path
            .exists()
            .then(|| rttm_path.to_string_lossy().into_owned()),
        elapsed_seconds,
        segments,
    })
}

fn parse_speaker_turns(path: &Path) -> Result<Vec<SpeakerTurn>> {
    let mut turns = Vec::new();
    for line in fs::read_to_string(path)?.lines() {
        let parts = line.split_whitespace().collect::<Vec<_>>();
        if parts.len() != 3 {
            continue;
        }

        let Ok(start_seconds) = parts[0].parse::<f64>() else {
            continue;
        };
        let Ok(end_seconds) = parts[1].parse::<f64>() else {
            continue;
        };

        if end_seconds <= start_seconds {
            continue;
        }

        let speaker = parts[2].to_owned();
        if speaker.is_empty() {
            continue;
        }

        turns.push(SpeakerTurn {
            start_seconds,
            end_seconds,
            speaker,
        });
    }

    Ok(turns)
}

fn validate_audio(path: &Path) -> Result<()> {
    if !path.exists() {
        return Err(PipelineError::InputNotFound(path.to_path_buf()));
    }
    if !path.is_file() {
        return Err(PipelineError::InputNotFile(path.to_path_buf()));
    }
    Ok(())
}

fn default_python(project_root: &Path) -> PathBuf {
    let venv_python = project_root.join(".venv/bin/python");
    if venv_python.exists() {
        venv_python
    } else {
        PathBuf::from("python3")
    }
}

fn audio_stem(path: &Path) -> String {
    path.file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or("audio")
        .to_owned()
}

#[cfg(test)]
mod tests {
    use std::fs;

    use tempfile::tempdir;

    use super::{DiarizationProvider, parse_speaker_turns};

    #[cfg(unix)]
    #[test]
    fn passes_the_token_to_the_script_through_its_environment() {
        use std::os::unix::fs::PermissionsExt;

        use super::{DiarizationConfig, diarize};
        use crate::SecretString;

        let dir = tempdir().unwrap();
        let audio = dir.path().join("audio.wav");
        fs::write(&audio, b"wav").unwrap();
        let script = dir.path().join("diarize.py");
        fs::write(&script, "").unwrap();
        // Stands in for python: reports the HF_TOKEN it received as the speaker label.
        let python = dir.path().join("python");
        fs::write(
            &python,
            "#!/bin/sh\nprintf '0.0 1.0 %s\\n' \"$HF_TOKEN\" > \"$4/audio.speakers.txt\"\n",
        )
        .unwrap();
        fs::set_permissions(&python, fs::Permissions::from_mode(0o755)).unwrap();

        let result = diarize(&DiarizationConfig {
            audio_path: audio,
            output_dir: dir.path().to_path_buf(),
            provider: DiarizationProvider::Pyannote,
            num_speakers: None,
            python_path: python,
            pyannote_script: script,
            pyannote_model: None,
            hf_token: Some(SecretString::new("hf_from_keychain".to_owned())),
        })
        .unwrap();

        assert_eq!(result.segments[0].speaker, "hf_from_keychain");
    }

    #[test]
    fn parses_supported_providers() {
        assert_eq!(
            DiarizationProvider::parse("pyannote").unwrap(),
            DiarizationProvider::Pyannote
        );
        assert!(DiarizationProvider::parse("other").is_err());
    }

    #[test]
    fn parses_speaker_turns() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("speakers.txt");
        fs::write(&path, "0.00\t1.50\tSPEAKER_00\n1.50 2.75 SPEAKER_01\n").unwrap();

        let turns = parse_speaker_turns(&path).unwrap();

        assert_eq!(turns.len(), 2);
        assert_eq!(turns[0].speaker, "SPEAKER_00");
        assert_eq!(turns[1].end_seconds, 2.75);
    }

    #[test]
    fn skips_lines_with_reversed_timestamps() {
        let dir = tempdir().unwrap();
        let path = dir.path().join("speakers.txt");
        fs::write(&path, "2.00 1.00 SPEAKER_00\n0.00 1.00 SPEAKER_01\n").unwrap();

        let turns = parse_speaker_turns(&path).unwrap();

        assert_eq!(turns.len(), 1);
        assert_eq!(turns[0].speaker, "SPEAKER_01");
    }
}
