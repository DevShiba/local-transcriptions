use std::{
    fs,
    io::{BufRead, BufReader},
    path::{Path, PathBuf},
    process::Stdio,
    time::Instant,
};

use serde::Serialize;
use uuid::Uuid;

use crate::{
    CommandResult, DiarizationConfig, DiarizationProvider, JobMetadata, JobStatus, PipelineConfig,
    PipelineError, Result, TranscriptSegment,
    config::find_on_path,
    diarize,
    process::{is_executable, tool_command},
    speakers::{apply_speakers, write_speaker_transcript},
    srt::parse_srt_file,
    time::{format_time, job_timestamp, utc_now},
};

const AUDIO_EXTENSIONS: &[&str] = &["m4a", "mp3", "webm", "opus", "ogg", "flac", "wav", "aac"];

pub fn transcribe(config: &PipelineConfig) -> Result<JobMetadata> {
    transcribe_with_progress(config, |_, _| {})
}

pub fn transcribe_with_progress<F>(config: &PipelineConfig, on_progress: F) -> Result<JobMetadata>
where
    F: Fn(JobStatus, u8),
{
    let random_suffix = Uuid::new_v4().simple().to_string();
    let stem = if config.ytdlp_url.is_some() {
        "youtube".to_owned()
    } else {
        sanitize_stem(
            config
                .input_path
                .file_stem()
                .and_then(|stem| stem.to_str())
                .unwrap_or("audio"),
        )
    };
    let job_id = format!("{}-{}-{}", job_timestamp(), stem, &random_suffix[..8]);

    let paths = JobPaths::new(config.output_dir.join(&job_id));

    let mut metadata = JobMetadata {
        id: job_id.clone(),
        title: config.title.clone(),
        status: JobStatus::Queued,
        language: config.language.clone(),
        input_path: config.input_path.to_string_lossy().into_owned(),
        normalized_audio_path: None,
        output_txt_path: None,
        output_srt_path: None,
        transcript_json_path: None,
        speaker_segments_path: config
            .speakers_file
            .as_ref()
            .map(|path| path.to_string_lossy().into_owned()),
        speaker_transcript_path: None,
        whisper_cli_path: config.whisper_cli.to_string_lossy().into_owned(),
        model_path: config.model.to_string_lossy().into_owned(),
        ffmpeg_path: config.ffmpeg_path.clone(),
        created_at: utc_now(),
        completed_at: None,
        error: None,
        download_result: None,
        normalize_result: None,
        whisper_result: None,
        diarization_result: None,
        tags: Vec::new(),
        translations: std::collections::HashMap::new(),
    };

    let result = run_pipeline(config, &mut metadata, &paths, &on_progress);

    match result {
        Ok(()) => Ok(metadata),
        Err(error) => {
            metadata.mark_failed(error.to_string(), utc_now());
            fs::create_dir_all(&paths.job_dir)?;
            write_json(&paths.metadata, &metadata)?;
            Err(error)
        }
    }
}

fn run_pipeline<F>(
    config: &PipelineConfig,
    metadata: &mut JobMetadata,
    paths: &JobPaths,
    on_progress: &F,
) -> Result<()>
where
    F: Fn(JobStatus, u8),
{
    // Validate the input file before checking runtime tools: cheaper, no external deps,
    // and gives the caller a precise error rather than a generic "ffmpeg not found".
    if config.ytdlp_url.is_none() {
        validate_input(&config.input_path, config.max_input_bytes)?;
    }

    validate_runtime(&config.ffmpeg_path, &config.whisper_cli, &config.model)?;
    if let Some(speakers_file) = &config.speakers_file {
        if !speakers_file.exists() {
            return Err(PipelineError::SpeakersFileNotFound(speakers_file.clone()));
        }
    }

    fs::create_dir_all(&paths.work_dir)?;
    fs::create_dir_all(&paths.artifact_dir)?;
    write_json(&paths.metadata, metadata)?;

    // Download step (URL mode only)
    let effective_input = if let Some(url) = &config.ytdlp_url {
        metadata.status = JobStatus::Downloading;
        write_json(&paths.metadata, metadata)?;
        on_progress(JobStatus::Downloading, 0);

        tracing::info!(%url, "downloading audio");
        let (downloaded, download_result) = run_download(config, url, paths)?;

        if metadata.title.is_none() {
            metadata.title = downloaded
                .file_stem()
                .and_then(|s| s.to_str())
                .map(|s| s.to_owned());
        }
        metadata.input_path = downloaded.to_string_lossy().into_owned();
        metadata.download_result = Some(download_result);
        write_json(&paths.metadata, metadata)?;
        downloaded
    } else {
        config.input_path.clone()
    };

    tracing::info!(job_id = %metadata.id, input = %effective_input.display(), "pipeline started");

    metadata.status = JobStatus::Normalizing;
    metadata.normalized_audio_path = Some(paths.normalized_audio.to_string_lossy().into_owned());
    write_json(&paths.metadata, metadata)?;
    on_progress(JobStatus::Normalizing, 0);

    tracing::info!("normalizing audio");
    let normalize_result = run_command(CommandSpec::new(
        config.ffmpeg_path.clone(),
        vec![
            "-hide_banner".to_owned(),
            "-y".to_owned(),
            "-i".to_owned(),
            effective_input.to_string_lossy().into_owned(),
            "-ar".to_owned(),
            "16000".to_owned(),
            "-ac".to_owned(),
            "1".to_owned(),
            "-c:a".to_owned(),
            "pcm_s16le".to_owned(),
            paths.normalized_audio.to_string_lossy().into_owned(),
        ],
    ))?;
    tracing::info!(
        elapsed = normalize_result.elapsed_seconds,
        "audio normalized"
    );
    metadata.normalize_result = Some(normalize_result);

    metadata.status = JobStatus::Transcribing;
    write_json(&paths.metadata, metadata)?;
    on_progress(JobStatus::Transcribing, 0);

    let segments = if config.two_channel {
        tracing::info!("transcribing audio (two-channel stereo split)");
        transcribe_two_channel(config, paths, &effective_input, metadata, on_progress)?
    } else {
        tracing::info!("transcribing audio");
        transcribe_single_channel(config, paths, metadata, on_progress)?
    };

    write_json(
        &paths.transcript_json,
        &TranscriptJson {
            schema_version: 1,
            job_id: metadata.id.clone(),
            language: metadata.language.clone(),
            input_path: metadata.input_path.clone(),
            normalized_audio_path: paths.normalized_audio.to_string_lossy().into_owned(),
            segments,
        },
    )?;

    metadata.status = JobStatus::Completed;
    metadata.output_txt_path = Some(paths.txt.to_string_lossy().into_owned());
    metadata.output_srt_path = Some(paths.srt.to_string_lossy().into_owned());
    metadata.transcript_json_path = Some(paths.transcript_json.to_string_lossy().into_owned());
    metadata.completed_at = Some(utc_now());
    write_json(&paths.metadata, metadata)?;

    tracing::info!(job_id = %metadata.id, "pipeline completed");

    Ok(())
}

fn whisper_args(config: &PipelineConfig, input: &Path, output_prefix: &Path) -> Vec<String> {
    vec![
        "-m".to_owned(),
        config.model.to_string_lossy().into_owned(),
        "-f".to_owned(),
        input.to_string_lossy().into_owned(),
        "-l".to_owned(),
        config.language.clone(),
        "-t".to_owned(),
        config.threads.to_string(),
        "-otxt".to_owned(),
        "-osrt".to_owned(),
        "-pp".to_owned(),
        "-sns".to_owned(),
        "-of".to_owned(),
        output_prefix.to_string_lossy().into_owned(),
    ]
}

fn transcribe_single_channel<F>(
    config: &PipelineConfig,
    paths: &JobPaths,
    metadata: &mut JobMetadata,
    on_progress: &F,
) -> Result<Vec<TranscriptSegment>>
where
    F: Fn(JobStatus, u8),
{
    let whisper_result = run_command_streaming(
        CommandSpec::new(
            config.whisper_cli.to_string_lossy().into_owned(),
            whisper_args(config, &paths.normalized_audio, &paths.transcript_prefix),
        ),
        |line| {
            if let Some(pct) = parse_whisper_progress(line) {
                on_progress(JobStatus::Transcribing, pct);
            }
        },
    )?;
    tracing::info!(
        elapsed = whisper_result.elapsed_seconds,
        "transcription complete"
    );
    metadata.whisper_result = Some(whisper_result);

    if !paths.txt.exists() || !paths.srt.exists() {
        return Err(PipelineError::MissingWhisperOutputs);
    }

    let mut speakers_path = None;
    if config.diarize {
        metadata.status = JobStatus::Diarizing;
        write_json(&paths.metadata, metadata)?;
        on_progress(JobStatus::Diarizing, 0);

        let mut diarization_config = DiarizationConfig::from_sources(
            &config.project_root,
            paths.normalized_audio.clone(),
            Some(paths.artifact_dir.clone()),
            DiarizationProvider::Pyannote,
            config.num_speakers,
            config.python_path.clone(),
            config.diarization_model.clone(),
        )?;
        diarization_config.hf_token = config.hf_token.clone();
        let mut diarization_result = diarize(&diarization_config)?;
        let source = PathBuf::from(&diarization_result.speaker_segments_path);
        copy_speaker_segments(&source, &paths.speaker_segments)?;
        if source != paths.speaker_segments {
            fs::remove_file(&source)?;
        }
        diarization_result.speaker_segments_path =
            paths.speaker_segments.to_string_lossy().into_owned();

        metadata.speaker_segments_path =
            Some(paths.speaker_segments.to_string_lossy().into_owned());
        metadata.diarization_result = Some(diarization_result);
        speakers_path = Some(paths.speaker_segments.clone());
        write_json(&paths.metadata, metadata)?;
    } else if let Some(source) = &config.speakers_file {
        copy_speaker_segments(source, &paths.speaker_segments)?;
        metadata.speaker_segments_path =
            Some(paths.speaker_segments.to_string_lossy().into_owned());
        speakers_path = Some(paths.speaker_segments.clone());
        write_json(&paths.metadata, metadata)?;
    }

    let mut segments = parse_srt_file(&paths.srt)?;
    if let Some(speakers_file) = &speakers_path {
        apply_speakers(&mut segments, speakers_file)?;
        write_speaker_transcript(&paths.speaker_transcript, &segments)?;
        metadata.speaker_transcript_path =
            Some(paths.speaker_transcript.to_string_lossy().into_owned());
    }

    Ok(segments)
}

fn transcribe_two_channel<F>(
    config: &PipelineConfig,
    paths: &JobPaths,
    effective_input: &Path,
    metadata: &mut JobMetadata,
    on_progress: &F,
) -> Result<Vec<TranscriptSegment>>
where
    F: Fn(JobStatus, u8),
{
    let ch0_wav = paths.work_dir.join("ch0.wav");
    let ch1_wav = paths.work_dir.join("ch1.wav");
    let ch0_prefix = paths.work_dir.join("ch0");
    let ch1_prefix = paths.work_dir.join("ch1");

    tracing::info!("extracting stereo channels");
    run_command(CommandSpec::new(
        config.ffmpeg_path.clone(),
        ffmpeg_channel_args(effective_input, &ch0_wav, "FL"),
    ))?;
    run_command(CommandSpec::new(
        config.ffmpeg_path.clone(),
        ffmpeg_channel_args(effective_input, &ch1_wav, "FR"),
    ))?;

    tracing::info!("transcribing channel 0");
    let ch0_result = run_command_streaming(
        CommandSpec::new(
            config.whisper_cli.to_string_lossy().into_owned(),
            whisper_args(config, &ch0_wav, &ch0_prefix),
        ),
        |line| {
            if let Some(pct) = parse_whisper_progress(line) {
                on_progress(JobStatus::Transcribing, pct / 2);
            }
        },
    )?;
    tracing::info!(
        elapsed = ch0_result.elapsed_seconds,
        "channel 0 transcription complete"
    );
    metadata.whisper_result = Some(ch0_result);

    tracing::info!("transcribing channel 1");
    let ch1_result = run_command_streaming(
        CommandSpec::new(
            config.whisper_cli.to_string_lossy().into_owned(),
            whisper_args(config, &ch1_wav, &ch1_prefix),
        ),
        |line| {
            if let Some(pct) = parse_whisper_progress(line) {
                on_progress(JobStatus::Transcribing, 50 + pct / 2);
            }
        },
    )?;
    tracing::info!(
        elapsed = ch1_result.elapsed_seconds,
        "channel 1 transcription complete"
    );

    let ch0_srt = ch0_prefix.with_extension("srt");
    let ch1_srt = ch1_prefix.with_extension("srt");

    if !ch0_srt.exists() || !ch1_srt.exists() {
        return Err(PipelineError::MissingWhisperOutputs);
    }

    let mut ch0_segs = parse_srt_file(&ch0_srt)?;
    for seg in &mut ch0_segs {
        seg.speaker = Some("SPEAKER_0".to_owned());
    }

    let mut ch1_segs = parse_srt_file(&ch1_srt)?;
    for seg in &mut ch1_segs {
        seg.speaker = Some("SPEAKER_1".to_owned());
    }

    let mut segments = ch0_segs;
    segments.extend(ch1_segs);
    segments.sort_by_key(|s| s.start_ms);

    write_plain_transcript(&paths.txt, &segments)?;
    write_srt_file(&paths.srt, &segments)?;
    write_speaker_transcript(&paths.speaker_transcript, &segments)?;
    metadata.speaker_transcript_path =
        Some(paths.speaker_transcript.to_string_lossy().into_owned());

    Ok(segments)
}

fn ffmpeg_channel_args(input: &Path, output: &Path, channel: &str) -> Vec<String> {
    vec![
        "-hide_banner".to_owned(),
        "-y".to_owned(),
        "-i".to_owned(),
        input.to_string_lossy().into_owned(),
        "-af".to_owned(),
        format!("pan=mono|c0={channel}"),
        "-ar".to_owned(),
        "16000".to_owned(),
        "-c:a".to_owned(),
        "pcm_s16le".to_owned(),
        output.to_string_lossy().into_owned(),
    ]
}

fn write_plain_transcript(path: &Path, segments: &[TranscriptSegment]) -> Result<()> {
    let text: String = segments
        .iter()
        .map(|s| s.text.trim())
        .collect::<Vec<_>>()
        .join("\n");
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, text + "\n")?;
    fs::rename(&tmp, path)?;
    Ok(())
}

fn write_srt_file(path: &Path, segments: &[TranscriptSegment]) -> Result<()> {
    let mut out = String::new();
    for (i, seg) in segments.iter().enumerate() {
        out.push_str(&format!(
            "{}\n{} --> {}\n{}\n\n",
            i + 1,
            ms_to_srt_ts(seg.start_ms),
            ms_to_srt_ts(seg.end_ms),
            seg.text.trim(),
        ));
    }
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, out)?;
    fs::rename(&tmp, path)?;
    Ok(())
}

fn ms_to_srt_ts(ms: u64) -> String {
    format_time(ms).replacen('.', ",", 1)
}

fn run_download(
    config: &PipelineConfig,
    url: &str,
    paths: &JobPaths,
) -> Result<(PathBuf, CommandResult)> {
    let ytdlp =
        find_on_path(&config.ytdlp_path).unwrap_or_else(|| PathBuf::from(&config.ytdlp_path));

    if !ytdlp.exists() && config.ytdlp_path == "yt-dlp" {
        return Err(PipelineError::YtDlpNotFound);
    }

    let output_template = paths.work_dir.join("%(title)s.%(ext)s");
    let format_selector = config.audio_quality.format_selector();

    let start = Instant::now();
    let output = tool_command(&ytdlp)
        .args([
            "--no-playlist",
            "-x",
            "-f",
            format_selector,
            "--no-embed-thumbnail",
            "--no-embed-metadata",
            "-o",
            &output_template.to_string_lossy(),
            url,
        ])
        .output()
        .map_err(|e| PipelineError::CommandStart {
            program: ytdlp.to_string_lossy().into_owned(),
            source: e,
        })?;

    let elapsed = start.elapsed().as_secs_f64();

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).into_owned();
        return Err(classify_ytdlp_error(&stderr));
    }

    let downloaded = find_downloaded_audio(&paths.work_dir)?;
    let result = CommandResult {
        command: vec![ytdlp.to_string_lossy().into_owned(), url.to_owned()],
        elapsed_seconds: elapsed,
        return_code: output.status.code().unwrap_or(0),
        stderr: None,
    };
    Ok((downloaded, result))
}

fn classify_ytdlp_error(stderr: &str) -> PipelineError {
    let lower = stderr.to_lowercase();
    let msg = if lower.contains("private video") {
        "This video is private."
    } else if lower.contains("video unavailable") || lower.contains("not available in your country")
    {
        "Video is unavailable."
    } else if lower.contains("age") && (lower.contains("restrict") || lower.contains("confirm")) {
        "Video is age-restricted and requires sign-in."
    } else if lower.contains("sign in") || lower.contains("log in") {
        "Video requires sign-in."
    } else if lower.contains("copyright") {
        "Video is blocked due to copyright."
    } else if lower.contains("has been removed") || lower.contains("no longer available") {
        "Video has been removed."
    } else if lower.contains("unable to download") || lower.contains("network") {
        "Network error — check your connection and try again."
    } else {
        return PipelineError::YtDlpFailed(
            stderr
                .lines()
                .rev()
                .find(|l| !l.trim().is_empty())
                .unwrap_or(stderr)
                .trim()
                .to_owned(),
        );
    };
    PipelineError::YtDlpFailed(msg.to_owned())
}

fn find_downloaded_audio(dir: &Path) -> Result<PathBuf> {
    fs::read_dir(dir)?
        .flatten()
        .find(|e| {
            e.path()
                .extension()
                .and_then(|ext| ext.to_str())
                .map(|ext| AUDIO_EXTENSIONS.contains(&ext))
                .unwrap_or(false)
        })
        .map(|e| e.path())
        .ok_or_else(|| {
            PipelineError::Io(std::io::Error::new(
                std::io::ErrorKind::NotFound,
                "downloaded audio file not found in work directory",
            ))
        })
}

fn validate_input(path: &Path, max_bytes: u64) -> Result<()> {
    let metadata = path.metadata().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            PipelineError::InputNotFound(path.to_path_buf())
        } else {
            PipelineError::Io(e)
        }
    })?;

    if !metadata.is_file() {
        return Err(PipelineError::InputNotFile(path.to_path_buf()));
    }
    let size = metadata.len();
    if size == 0 {
        return Err(PipelineError::InputEmpty(path.to_path_buf()));
    }
    if size > max_bytes {
        return Err(PipelineError::InputTooLarge {
            size,
            limit: max_bytes,
        });
    }
    Ok(())
}

fn validate_runtime(ffmpeg_path: &str, whisper_cli: &Path, model: &Path) -> Result<()> {
    if ffmpeg_path.contains('/') || ffmpeg_path.contains('\\') {
        if !Path::new(ffmpeg_path).exists() {
            return Err(PipelineError::FfmpegNotFound);
        }
    } else if find_on_path(ffmpeg_path).is_none() {
        return Err(PipelineError::FfmpegNotFound);
    }

    if !whisper_cli.exists() {
        return Err(PipelineError::WhisperCliNotFound(whisper_cli.to_path_buf()));
    }

    if !is_executable(whisper_cli) {
        return Err(PipelineError::WhisperCliNotExecutable(
            whisper_cli.to_path_buf(),
        ));
    }

    if !model.exists() {
        return Err(PipelineError::ModelNotFound(model.to_path_buf()));
    }

    Ok(())
}

/// Run a command, capturing stderr line-by-line. `on_line` is called for each stderr line,
/// allowing callers to parse progress from output before the process exits.
fn run_command_streaming<F>(command: CommandSpec, on_line: F) -> Result<CommandResult>
where
    F: Fn(&str),
{
    let started = Instant::now();
    let mut child = tool_command(&command.program)
        .args(&command.args)
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|source| PipelineError::CommandStart {
            program: command.program.clone(),
            source,
        })?;

    let mut stderr_lines: Vec<String> = Vec::new();
    if let Some(stderr) = child.stderr.take() {
        for line in BufReader::new(stderr).lines() {
            let line = line.unwrap_or_default();
            on_line(&line);
            stderr_lines.push(line);
        }
    }

    let status = child.wait().map_err(PipelineError::Io)?;
    let return_code = status.code().unwrap_or(-1);
    let elapsed_seconds = started.elapsed().as_millis() as f64 / 1_000.0;

    let joined = stderr_lines.join("\n");
    let stderr_trimmed = joined.trim();
    let stderr = if stderr_trimmed.is_empty() {
        None
    } else {
        Some(stderr_trimmed.to_owned())
    };

    if !status.success() {
        if let Some(ref err) = stderr {
            tracing::error!(program = %command.program, code = return_code, stderr = %err, "command failed");
        } else {
            tracing::error!(program = %command.program, code = return_code, "command failed");
        }
        return Err(PipelineError::CommandFailed {
            program: command.program,
            code: return_code,
        });
    }

    Ok(CommandResult {
        command: command.for_log(),
        elapsed_seconds,
        return_code,
        stderr,
    })
}

fn run_command(command: CommandSpec) -> Result<CommandResult> {
    run_command_streaming(command, |_| {})
}

fn parse_whisper_progress(line: &str) -> Option<u8> {
    // whisper-cli emits "whisper_print_progress_callback: progress = N" when -pp is passed
    let pct_str = line
        .trim()
        .strip_prefix("whisper_print_progress_callback: progress = ")?;
    pct_str.trim().parse().ok()
}

fn copy_speaker_segments(source: &Path, destination: &Path) -> Result<()> {
    if !source.exists() {
        return Err(PipelineError::SpeakersFileNotFound(source.to_path_buf()));
    }
    if source != destination {
        fs::copy(source, destination)?;
    }
    Ok(())
}

#[derive(Debug, Clone)]
struct CommandSpec {
    program: String,
    args: Vec<String>,
}

impl CommandSpec {
    fn new(program: String, args: Vec<String>) -> Self {
        Self { program, args }
    }

    fn for_log(&self) -> Vec<String> {
        std::iter::once(self.program.clone())
            .chain(self.args.iter().cloned())
            .collect()
    }
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<()> {
    let content = serde_json::to_string_pretty(value)? + "\n";
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, content)?;
    fs::rename(&tmp, path)?;
    Ok(())
}

fn sanitize_stem(value: &str) -> String {
    let mut out = String::new();
    let mut previous_dash = false;

    for character in value.chars().take(120) {
        if character.is_ascii_alphanumeric() || matches!(character, '.' | '_' | '-') {
            out.push(character);
            previous_dash = false;
        } else if !previous_dash {
            out.push('-');
            previous_dash = true;
        }
    }

    let trimmed = out.trim_matches(&['.', '_', '-'][..]).to_owned();
    if trimmed.is_empty() {
        "audio".to_owned()
    } else {
        trimmed.chars().take(80).collect()
    }
}

#[derive(Debug, Clone)]
struct JobPaths {
    job_dir: PathBuf,
    work_dir: PathBuf,
    artifact_dir: PathBuf,
    metadata: PathBuf,
    normalized_audio: PathBuf,
    transcript_prefix: PathBuf,
    txt: PathBuf,
    srt: PathBuf,
    transcript_json: PathBuf,
    speaker_segments: PathBuf,
    speaker_transcript: PathBuf,
}

impl JobPaths {
    fn new(job_dir: PathBuf) -> Self {
        let work_dir = job_dir.join("work");
        let artifact_dir = job_dir.join("output");
        let transcript_prefix = artifact_dir.join("transcript");

        Self {
            metadata: job_dir.join("job.json"),
            normalized_audio: work_dir.join("audio.wav"),
            txt: transcript_prefix.with_extension("txt"),
            srt: transcript_prefix.with_extension("srt"),
            transcript_json: artifact_dir.join("transcript.json"),
            speaker_segments: artifact_dir.join("speakers.txt"),
            speaker_transcript: artifact_dir.join("speaker-transcript.txt"),
            job_dir,
            work_dir,
            artifact_dir,
            transcript_prefix,
        }
    }
}

#[derive(Debug, Serialize)]
struct TranscriptJson {
    schema_version: u8,
    job_id: String,
    language: String,
    input_path: String,
    normalized_audio_path: String,
    segments: Vec<TranscriptSegment>,
}

#[cfg(test)]
mod tests {
    use super::sanitize_stem;

    #[test]
    fn sanitizes_job_id_stem() {
        assert_eq!(sanitize_stem(" client call (15s) "), "client-call-15s");
        assert_eq!(sanitize_stem("///"), "audio");
    }
}
