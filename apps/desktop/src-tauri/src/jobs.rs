use transcription_core::{JobMetadata, JobStatus};

/// Rejects IDs that could be used for path traversal.
pub fn validate_id(id: &str) -> Result<(), String> {
    if id.contains('/') || id.contains('\\') || id.contains("..") {
        Err("invalid id".to_string())
    } else {
        Ok(())
    }
}

pub fn status_stage_name(status: &JobStatus) -> &'static str {
    match status {
        JobStatus::Downloading => "downloading",
        JobStatus::Normalizing => "normalizing",
        JobStatus::Transcribing => "transcribing",
        JobStatus::Diarizing => "diarizing",
        JobStatus::Completed => "completed",
        _ => "queued",
    }
}

/// Reads all valid job.json files from direct subdirectories of `output_dir`,
/// returning them sorted newest-first by `created_at`.
pub fn collect_jobs(output_dir: &std::path::Path) -> Vec<JobMetadata> {
    let mut jobs = Vec::new();
    let Ok(entries) = std::fs::read_dir(output_dir) else {
        return jobs;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let job_file = path.join("job.json");
        if let Ok(content) = std::fs::read_to_string(&job_file) {
            if let Ok(job) = serde_json::from_str::<JobMetadata>(&content) {
                jobs.push(job);
            }
        }
    }
    jobs.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    jobs
}

#[cfg(test)]
mod tests {
    use super::*;
    use transcription_core::JobStatus;

    // ---------- validate_id ----------

    #[test]
    fn validate_id_accepts_plain_alphanumeric() {
        assert!(validate_id("abc123").is_ok());
    }

    #[test]
    fn validate_id_accepts_hyphenated_slug() {
        assert!(validate_id("job-2024-01-01").is_ok());
    }

    #[test]
    fn validate_id_rejects_forward_slash() {
        assert!(validate_id("foo/bar").is_err());
    }

    #[test]
    fn validate_id_rejects_backslash() {
        assert!(validate_id("foo\\bar").is_err());
    }

    #[test]
    fn validate_id_rejects_double_dot() {
        assert!(validate_id("..").is_err());
    }

    // ---------- status_stage_name ----------

    #[test]
    fn status_stage_name_covers_all_variants() {
        assert_eq!(status_stage_name(&JobStatus::Downloading), "downloading");
        assert_eq!(status_stage_name(&JobStatus::Normalizing), "normalizing");
        assert_eq!(status_stage_name(&JobStatus::Transcribing), "transcribing");
        assert_eq!(status_stage_name(&JobStatus::Diarizing), "diarizing");
        assert_eq!(status_stage_name(&JobStatus::Completed), "completed");
        // Queued and Failed both map to the catch-all "queued" stage
        assert_eq!(status_stage_name(&JobStatus::Queued), "queued");
        assert_eq!(status_stage_name(&JobStatus::Failed), "queued");
    }

    // ---------- collect_jobs ----------

    fn write_job(dir: &std::path::Path, id: &str, created_at: &str) {
        let job_dir = dir.join(id);
        std::fs::create_dir_all(&job_dir).unwrap();
        let json = format!(
            r#"{{"id":"{id}","status":"completed","language":"en","input_path":"/audio/test.mp3",
               "whisper_cli_path":"/bin/whisper","model_path":"/models/base.bin",
               "ffmpeg_path":"/bin/ffmpeg","created_at":"{created_at}"}}"#
        );
        std::fs::write(job_dir.join("job.json"), json).unwrap();
    }

    #[test]
    fn collect_jobs_empty_dir_returns_empty() {
        let dir = tempfile::TempDir::new().unwrap();
        assert_eq!(collect_jobs(dir.path()), vec![]);
    }

    #[test]
    fn collect_jobs_returns_valid_job() {
        let dir = tempfile::TempDir::new().unwrap();
        write_job(dir.path(), "job-1", "2024-01-01T00:00:00Z");
        let jobs = collect_jobs(dir.path());
        assert_eq!(jobs.len(), 1);
        assert_eq!(jobs[0].id, "job-1");
    }

    #[test]
    fn collect_jobs_sorted_newest_first() {
        let dir = tempfile::TempDir::new().unwrap();
        write_job(dir.path(), "job-a", "2024-01-01T00:00:00Z");
        write_job(dir.path(), "job-b", "2024-06-01T00:00:00Z");
        let jobs = collect_jobs(dir.path());
        assert_eq!(jobs[0].id, "job-b");
        assert_eq!(jobs[1].id, "job-a");
    }

    #[test]
    fn collect_jobs_skips_dir_without_job_json() {
        let dir = tempfile::TempDir::new().unwrap();
        std::fs::create_dir(dir.path().join("empty-dir")).unwrap();
        assert_eq!(collect_jobs(dir.path()), vec![]);
    }

    #[test]
    fn collect_jobs_skips_invalid_json() {
        let dir = tempfile::TempDir::new().unwrap();
        let bad_dir = dir.path().join("bad");
        std::fs::create_dir_all(&bad_dir).unwrap();
        std::fs::write(bad_dir.join("job.json"), "not json").unwrap();
        assert_eq!(collect_jobs(dir.path()), vec![]);
    }

    #[test]
    fn collect_jobs_skips_non_directory_entries() {
        let dir = tempfile::TempDir::new().unwrap();
        std::fs::write(dir.path().join("file.txt"), "irrelevant").unwrap();
        assert_eq!(collect_jobs(dir.path()), vec![]);
    }
}
