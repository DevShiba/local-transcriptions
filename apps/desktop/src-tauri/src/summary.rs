use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Summary {
    pub id: String,
    /// All job IDs included in this summary; first entry is the owning job (storage location).
    pub job_ids: Vec<String>,
    pub prompt: String,
    pub language: String,
    pub model: String,
    pub content: String,
    pub created_at: String,
}

/// Reads all `*.json` files from `dir` as `Summary` values,
/// returning them sorted newest-first by `created_at`.
pub fn collect_summaries(dir: &std::path::Path) -> Vec<Summary> {
    let mut summaries = Vec::new();
    let Ok(entries) = std::fs::read_dir(dir) else {
        return summaries;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        if let Ok(content) = std::fs::read_to_string(&path) {
            if let Ok(s) = serde_json::from_str::<Summary>(&content) {
                summaries.push(s);
            }
        }
    }
    summaries.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    summaries
}

#[cfg(test)]
mod tests {
    use super::collect_summaries;

    fn write_summary(dir: &std::path::Path, id: &str, created_at: &str) {
        let json = format!(
            r#"{{"id":"{id}","job_ids":["job-1"],"prompt":"p","language":"en",
               "model":"llama3","content":"text","created_at":"{created_at}"}}"#
        );
        std::fs::write(dir.join(format!("{id}.json")), json).unwrap();
    }

    #[test]
    fn collect_summaries_empty_dir_returns_empty() {
        let dir = tempfile::TempDir::new().unwrap();
        assert!(collect_summaries(dir.path()).is_empty());
    }

    #[test]
    fn collect_summaries_returns_valid_summary() {
        let dir = tempfile::TempDir::new().unwrap();
        write_summary(dir.path(), "sum-1", "2024-01-01T00:00:00Z");
        let sums = collect_summaries(dir.path());
        assert_eq!(sums.len(), 1);
        assert_eq!(sums[0].id, "sum-1");
    }

    #[test]
    fn collect_summaries_sorted_newest_first() {
        let dir = tempfile::TempDir::new().unwrap();
        write_summary(dir.path(), "sum-a", "2024-01-01T00:00:00Z");
        write_summary(dir.path(), "sum-b", "2024-06-01T00:00:00Z");
        let sums = collect_summaries(dir.path());
        assert_eq!(sums[0].id, "sum-b");
        assert_eq!(sums[1].id, "sum-a");
    }

    #[test]
    fn collect_summaries_skips_non_json_files() {
        let dir = tempfile::TempDir::new().unwrap();
        std::fs::write(dir.path().join("notes.txt"), "ignored").unwrap();
        assert!(collect_summaries(dir.path()).is_empty());
    }

    #[test]
    fn collect_summaries_skips_invalid_json() {
        let dir = tempfile::TempDir::new().unwrap();
        std::fs::write(dir.path().join("bad.json"), "not json").unwrap();
        assert!(collect_summaries(dir.path()).is_empty());
    }
}
