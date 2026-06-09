use std::fs;

use tempfile::tempdir;
use transcription_core::{ConfigOverrides, PipelineConfig};

fn input_in(dir: &tempfile::TempDir) -> std::path::PathBuf {
    let p = dir.path().join("audio.mp3");
    fs::write(&p, b"fake audio").unwrap();
    p
}

#[test]
fn loads_threads_from_env_file() {
    let dir = tempdir().unwrap();
    fs::write(dir.path().join(".env"), "WHISPER_THREADS=4\n").unwrap();

    let config = PipelineConfig::from_sources(
        dir.path(),
        ConfigOverrides {
            input_path: input_in(&dir),
            ..Default::default()
        },
    )
    .unwrap();

    assert_eq!(config.threads, 4);
}

#[test]
fn output_dir_resolves_relative_to_project_root() {
    let dir = tempdir().unwrap();
    fs::write(
        dir.path().join(".env"),
        "TRANSCRIPTION_OUTPUT_DIR=my/outputs\n",
    )
    .unwrap();

    let config = PipelineConfig::from_sources(
        dir.path(),
        ConfigOverrides {
            input_path: input_in(&dir),
            ..Default::default()
        },
    )
    .unwrap();

    assert_eq!(config.output_dir, dir.path().join("my/outputs"));
}

#[test]
fn cli_override_wins_over_env_file() {
    let dir = tempdir().unwrap();
    fs::write(dir.path().join(".env"), "WHISPER_THREADS=4\n").unwrap();

    let config = PipelineConfig::from_sources(
        dir.path(),
        ConfigOverrides {
            input_path: input_in(&dir),
            threads: Some(12),
            ..Default::default()
        },
    )
    .unwrap();

    assert_eq!(config.threads, 12);
}

#[test]
fn rejects_diarize_and_speakers_file_together() {
    let dir = tempdir().unwrap();

    let result = PipelineConfig::from_sources(
        dir.path(),
        ConfigOverrides {
            input_path: input_in(&dir),
            diarize: true,
            speakers_file: Some(dir.path().join("speakers.txt")),
            ..Default::default()
        },
    );

    assert!(result.is_err());
}

#[test]
fn rejects_unsupported_language() {
    let dir = tempdir().unwrap();

    let result = PipelineConfig::from_sources(
        dir.path(),
        ConfigOverrides {
            input_path: input_in(&dir),
            language: Some("xx".to_owned()),
            ..Default::default()
        },
    );

    assert!(result.is_err());
}

#[test]
fn accepts_all_supported_languages() {
    let dir = tempdir().unwrap();

    for lang in ["pt", "en", "auto"] {
        let result = PipelineConfig::from_sources(
            dir.path(),
            ConfigOverrides {
                input_path: input_in(&dir),
                language: Some(lang.to_owned()),
                ..Default::default()
            },
        );
        assert!(result.is_ok(), "language '{lang}' should be accepted");
    }
}
