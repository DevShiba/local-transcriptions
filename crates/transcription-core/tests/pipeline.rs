use std::{fs, os::unix::fs::PermissionsExt};

use tempfile::tempdir;
use transcription_core::{
    ConfigOverrides, PipelineConfig, PipelineError, list_whisper_models, transcribe, verify_runtime,
};

fn build_config(dir: &tempfile::TempDir, overrides: ConfigOverrides) -> PipelineConfig {
    PipelineConfig::from_sources(dir.path(), overrides).unwrap()
}

#[test]
fn fails_when_input_not_found() {
    let dir = tempdir().unwrap();
    let config = build_config(
        &dir,
        ConfigOverrides {
            input_path: dir.path().join("does_not_exist.mp3"),
            ..Default::default()
        },
    );

    let result = transcribe(&config);

    assert!(
        matches!(result, Err(PipelineError::InputNotFound(_))),
        "expected InputNotFound, got: {result:?}"
    );
}

#[test]
fn fails_when_input_is_empty() {
    let dir = tempdir().unwrap();
    let input = dir.path().join("empty.mp3");
    fs::write(&input, b"").unwrap();

    let config = build_config(
        &dir,
        ConfigOverrides {
            input_path: input,
            ..Default::default()
        },
    );

    let result = transcribe(&config);

    assert!(
        matches!(result, Err(PipelineError::InputEmpty(_))),
        "expected InputEmpty, got: {result:?}"
    );
}

#[test]
fn fails_when_input_exceeds_size_limit() {
    let dir = tempdir().unwrap();
    let input = dir.path().join("big.mp3");
    fs::write(&input, b"fake audio data that exceeds limit").unwrap();

    let config = build_config(
        &dir,
        ConfigOverrides {
            input_path: input,
            max_input_bytes: Some(4),
            ..Default::default()
        },
    );

    let result = transcribe(&config);

    assert!(
        matches!(result, Err(PipelineError::InputTooLarge { .. })),
        "expected InputTooLarge, got: {result:?}"
    );
}

#[test]
fn fails_when_input_is_a_directory() {
    let dir = tempdir().unwrap();
    let subdir = dir.path().join("not_a_file");
    fs::create_dir(&subdir).unwrap();

    let config = build_config(
        &dir,
        ConfigOverrides {
            input_path: subdir,
            ..Default::default()
        },
    );

    let result = transcribe(&config);

    assert!(
        matches!(result, Err(PipelineError::InputNotFile(_))),
        "expected InputNotFile, got: {result:?}"
    );
}

#[test]
fn verify_runtime_returns_all_expected_check_labels() {
    let dir = tempdir().unwrap();

    let report = verify_runtime(dir.path()).unwrap();
    let labels: Vec<&str> = report.checks.iter().map(|c| c.label.as_str()).collect();

    assert!(labels.contains(&"ffmpeg"), "missing ffmpeg check");
    assert!(labels.contains(&"whisper-cli"), "missing whisper-cli check");
    assert!(
        labels.contains(&"whisper-model"),
        "missing whisper-model check"
    );
    assert!(labels.contains(&"HF_TOKEN"), "missing HF_TOKEN check");
}

#[test]
fn verify_runtime_reports_missing_when_paths_do_not_exist() {
    let dir = tempdir().unwrap();
    fs::write(
        dir.path().join(".env"),
        "WHISPER_CLI=/nonexistent/whisper-cli\nWHISPER_MODEL=/nonexistent/model.bin\nFFMPEG_PATH=/nonexistent/ffmpeg\n",
    )
    .unwrap();

    let report = verify_runtime(dir.path()).unwrap();

    let whisper = report
        .checks
        .iter()
        .find(|c| c.label == "whisper-cli")
        .unwrap();
    let model = report
        .checks
        .iter()
        .find(|c| c.label == "whisper-model")
        .unwrap();
    let ffmpeg = report.checks.iter().find(|c| c.label == "ffmpeg").unwrap();

    assert!(!whisper.ok, "whisper-cli should be reported missing");
    assert!(!model.ok, "whisper-model should be reported missing");
    assert!(!ffmpeg.ok, "ffmpeg should be reported missing");
    assert!(!report.is_ok());
}

#[test]
fn verify_runtime_resolves_relative_ytdlp_path_from_project_root() {
    let dir = tempdir().unwrap();
    let ytdlp = dir.path().join(".venv/bin/yt-dlp");
    fs::create_dir_all(ytdlp.parent().unwrap()).unwrap();
    fs::write(&ytdlp, b"#!/bin/sh\nexit 0\n").unwrap();
    fs::set_permissions(&ytdlp, fs::Permissions::from_mode(0o755)).unwrap();
    fs::write(dir.path().join(".env"), "YTDLP_PATH=.venv/bin/yt-dlp\n").unwrap();

    let report = verify_runtime(dir.path()).unwrap();
    let check = report
        .checks
        .iter()
        .find(|check| check.label == "yt-dlp")
        .unwrap();

    assert!(check.ok, "yt-dlp should be found from the project root");
    assert_eq!(check.detail, ytdlp.to_string_lossy());
}

#[test]
fn list_whisper_models_filters_test_fixtures() {
    let dir = tempdir().unwrap();
    let real_dir = dir.path().join("models/whisper");
    let upstream_dir = dir.path().join("whisper.cpp-vulkan/models");
    fs::create_dir_all(&real_dir).unwrap();
    fs::create_dir_all(&upstream_dir).unwrap();
    fs::write(real_dir.join("ggml-base.bin"), b"model").unwrap();
    fs::write(upstream_dir.join("for-tests-ggml-base.bin"), b"fixture").unwrap();
    fs::write(
        upstream_dir.join("for-tests-silero-v6.2.0-ggml.bin"),
        b"fixture",
    )
    .unwrap();

    let models = list_whisper_models(dir.path()).unwrap();

    assert_eq!(models.len(), 1);
    assert_eq!(models[0].name, "ggml-base.bin");
}
