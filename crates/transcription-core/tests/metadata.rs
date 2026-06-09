use transcription_core::{CommandResult, JobStatus};

#[test]
fn job_status_serializes_to_snake_case() {
    let cases = [
        (JobStatus::Queued, "\"queued\""),
        (JobStatus::Normalizing, "\"normalizing\""),
        (JobStatus::Transcribing, "\"transcribing\""),
        (JobStatus::Diarizing, "\"diarizing\""),
        (JobStatus::Completed, "\"completed\""),
        (JobStatus::Failed, "\"failed\""),
    ];

    for (status, expected) in cases {
        assert_eq!(
            serde_json::to_string(&status).unwrap(),
            expected,
            "unexpected serialization for {status:?}"
        );
    }
}

#[test]
fn job_status_round_trips_through_json() {
    for status in [
        JobStatus::Queued,
        JobStatus::Normalizing,
        JobStatus::Transcribing,
        JobStatus::Diarizing,
        JobStatus::Completed,
        JobStatus::Failed,
    ] {
        let json = serde_json::to_string(&status).unwrap();
        let back: JobStatus = serde_json::from_str(&json).unwrap();
        assert_eq!(status, back);
    }
}

#[test]
fn command_result_omits_stderr_field_when_none() {
    let result = CommandResult {
        command: vec!["ffmpeg".to_owned(), "-version".to_owned()],
        elapsed_seconds: 0.5,
        return_code: 0,
        stderr: None,
    };

    let json = serde_json::to_string(&result).unwrap();
    assert!(
        !json.contains("stderr"),
        "stderr key must be absent when None, got: {json}"
    );
}

#[test]
fn command_result_includes_stderr_field_when_present() {
    let result = CommandResult {
        command: vec!["whisper-cli".to_owned()],
        elapsed_seconds: 2.1,
        return_code: 1,
        stderr: Some("model not found".to_owned()),
    };

    let json = serde_json::to_string(&result).unwrap();
    assert!(json.contains("\"stderr\""), "stderr key must be present");
    assert!(
        json.contains("model not found"),
        "stderr value must be present"
    );
}

#[test]
fn command_result_round_trips_through_json() {
    let original = CommandResult {
        command: vec!["ffmpeg".to_owned(), "-i".to_owned(), "input.wav".to_owned()],
        elapsed_seconds: 1.234,
        return_code: 0,
        stderr: Some("some warning".to_owned()),
    };

    let json = serde_json::to_string(&original).unwrap();
    let back: CommandResult = serde_json::from_str(&json).unwrap();

    assert_eq!(original, back);
}
