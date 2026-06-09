use std::{os::unix::fs::PermissionsExt, path::Path, process::Command};

use serde::{Deserialize, Serialize};

use crate::{
    Result,
    config::{RuntimeConfig, find_on_path},
};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RuntimeCheck {
    pub label: String,
    pub ok: bool,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RuntimeReport {
    pub checks: Vec<RuntimeCheck>,
}

impl RuntimeReport {
    pub fn is_ok(&self) -> bool {
        self.checks.iter().all(|check| check.ok)
    }
}

pub fn verify_runtime(project_root: &Path) -> Result<RuntimeReport> {
    let config = RuntimeConfig::from_sources(project_root)?;

    Ok(RuntimeReport {
        checks: vec![
            check_executable("ffmpeg", Path::new(&config.ffmpeg_path)),
            check_executable("whisper-cli", &config.whisper_cli),
            check_file("whisper-model", &config.model),
            RuntimeCheck {
                label: "HF_TOKEN".to_owned(),
                ok: true,
                detail: if config.hf_token_set {
                    "set"
                } else {
                    "empty (diarization disabled)"
                }
                .to_owned(),
            },
            check_rocminfo(),
        ],
    })
}

fn check_file(label: &str, path: &Path) -> RuntimeCheck {
    let ok = path.metadata().map(|m| m.is_file()).unwrap_or(false);
    RuntimeCheck {
        label: label.to_owned(),
        ok,
        detail: path.to_string_lossy().into_owned(),
    }
}

fn check_executable(label: &str, path: &Path) -> RuntimeCheck {
    let ok = path
        .metadata()
        .map(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
        .unwrap_or(false);
    RuntimeCheck {
        label: label.to_owned(),
        ok,
        detail: path.to_string_lossy().into_owned(),
    }
}

fn check_rocminfo() -> RuntimeCheck {
    let Some(rocminfo) = find_on_path("rocminfo") else {
        return RuntimeCheck {
            label: "rocminfo".to_owned(),
            ok: false,
            detail: "missing".to_owned(),
        };
    };

    match Command::new(&rocminfo).output() {
        Ok(output) if output.status.success() => RuntimeCheck {
            label: "rocminfo".to_owned(),
            ok: true,
            detail: first_output_line(&output.stdout, &output.stderr)
                .unwrap_or_else(|| "available".to_owned()),
        },
        Ok(output) => RuntimeCheck {
            label: "rocminfo".to_owned(),
            ok: false,
            detail: first_output_line(&output.stderr, &output.stdout)
                .unwrap_or_else(|| format!("exit code {}", output.status.code().unwrap_or(-1))),
        },
        Err(error) => RuntimeCheck {
            label: "rocminfo".to_owned(),
            ok: false,
            detail: error.to_string(),
        },
    }
}

fn first_output_line(primary: &[u8], fallback: &[u8]) -> Option<String> {
    [primary, fallback]
        .into_iter()
        .filter_map(|bytes| std::str::from_utf8(bytes).ok())
        .flat_map(str::lines)
        .map(str::trim)
        .find(|line| !line.is_empty())
        .map(ToOwned::to_owned)
}

#[cfg(test)]
mod tests {
    use super::RuntimeReport;

    #[test]
    fn report_fails_if_any_check_fails() {
        let report = RuntimeReport {
            checks: vec![
                super::RuntimeCheck {
                    label: "a".to_owned(),
                    ok: true,
                    detail: "ok".to_owned(),
                },
                super::RuntimeCheck {
                    label: "b".to_owned(),
                    ok: false,
                    detail: "missing".to_owned(),
                },
            ],
        };

        assert!(!report.is_ok());
    }
}
