use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

use serde::{Deserialize, Serialize};

use crate::{
    Result,
    config::{
        RuntimeConfig, default_tool, find_on_path, make_absolute, read_dotenv, resolve_executable,
    },
    process::{is_executable, tool_command},
};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RuntimeCheck {
    pub label: String,
    pub ok: bool,
    pub detail: String,
    pub required: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct HardwareReport {
    pub os: String,
    pub arch: String,
    pub wsl: bool,
    pub gpu_backend: String,
    pub gpu_name: String,
    pub gpu_memory_mb: Option<u64>,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WhisperModelCandidate {
    pub name: String,
    pub path: String,
    pub size_mb: u64,
    pub active: bool,
    pub recommended: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RuntimeReport {
    pub checks: Vec<RuntimeCheck>,
    pub hardware: HardwareReport,
    pub whisper_models: Vec<WhisperModelCandidate>,
    pub recommendations: Vec<String>,
}

impl RuntimeReport {
    pub fn is_ok(&self) -> bool {
        self.checks.iter().all(|check| check.ok || !check.required)
    }
}

pub fn verify_runtime(project_root: &Path) -> Result<RuntimeReport> {
    let config = RuntimeConfig::from_sources(project_root)?;
    let dotenv = read_dotenv(&project_root.join(".env"))?;
    let hardware = detect_hardware();
    let whisper_models = list_whisper_models(project_root)?;
    let active_model_exists = config
        .model
        .metadata()
        .map(|m| m.is_file())
        .unwrap_or(false);

    let checks = vec![
        check_executable("ffmpeg", Path::new(&config.ffmpeg_path), true),
        check_executable("whisper-cli", &config.whisper_cli, true),
        check_file("whisper-model", &config.model, true),
        check_executable(
            "yt-dlp",
            Path::new(&resolve_executable(
                project_root,
                &dotenv
                    .get("YTDLP_PATH")
                    .cloned()
                    .unwrap_or_else(|| default_tool(project_root, "yt-dlp")),
            )),
            false,
        ),
        check_python(project_root, &dotenv),
        RuntimeCheck {
            label: "HF_TOKEN".to_owned(),
            ok: config.hf_token_set,
            detail: if config.hf_token_set {
                "set"
            } else {
                "empty (diarization disabled)"
            }
            .to_owned(),
            required: false,
        },
        check_nvidia_smi(),
        check_rocminfo(),
    ];

    let recommendations = recommendations(
        &checks,
        &hardware,
        &whisper_models,
        active_model_exists,
        &config.model,
    );

    Ok(RuntimeReport {
        checks,
        hardware,
        whisper_models,
        recommendations,
    })
}

pub fn list_whisper_models(project_root: &Path) -> Result<Vec<WhisperModelCandidate>> {
    let dotenv = read_dotenv(&project_root.join(".env"))?;
    let active_path = dotenv
        .get("WHISPER_MODEL")
        .map(PathBuf::from)
        .map(|path| make_absolute(project_root, &path));
    let hardware = detect_hardware();

    let scan_dirs = [
        project_root.join("models").join("whisper"),
        project_root.join("whisper.cpp").join("models"),
        project_root.join("whisper.cpp-vulkan").join("models"),
    ];

    let mut seen = HashSet::new();
    let mut models = Vec::new();
    for dir in scan_dirs {
        scan_models_dir(
            project_root,
            &dir,
            3,
            active_path.as_deref(),
            &hardware,
            &mut seen,
            &mut models,
        )?;
    }

    models.sort_by(|a, b| {
        b.recommended
            .cmp(&a.recommended)
            .then_with(|| a.name.cmp(&b.name))
    });

    Ok(models)
}

fn scan_models_dir(
    project_root: &Path,
    dir: &Path,
    depth: u8,
    active_path: Option<&Path>,
    hardware: &HardwareReport,
    seen: &mut HashSet<PathBuf>,
    models: &mut Vec<WhisperModelCandidate>,
) -> Result<()> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Ok(());
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() && depth > 0 {
            scan_models_dir(
                project_root,
                &path,
                depth - 1,
                active_path,
                hardware,
                seen,
                models,
            )?;
            continue;
        }

        let name = path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("model.bin")
            .to_owned();

        if !is_whisper_model_name(&name) {
            continue;
        }

        let canonical = fs::canonicalize(&path).unwrap_or(path.clone());
        if !seen.insert(canonical) {
            continue;
        }

        let size_mb = path.metadata().map(|m| m.len() / 1_048_576).unwrap_or(0);
        let rel = path
            .strip_prefix(project_root)
            .unwrap_or(&path)
            .to_string_lossy()
            .into_owned();
        let active = active_path.is_some_and(|active| active == path);
        let recommended = model_matches_hardware(&name, hardware);

        models.push(WhisperModelCandidate {
            name,
            path: rel,
            size_mb,
            active,
            recommended,
        });
    }

    Ok(())
}

fn is_whisper_model_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    lower.ends_with(".bin")
        && (lower.starts_with("ggml-") || lower.contains("whisper"))
        && !lower.starts_with("for-tests-")
        && !lower.contains("silero")
}

fn check_file(label: &str, path: &Path, required: bool) -> RuntimeCheck {
    let ok = path.metadata().map(|m| m.is_file()).unwrap_or(false);
    RuntimeCheck {
        label: label.to_owned(),
        ok,
        detail: path.to_string_lossy().into_owned(),
        required,
    }
}

fn check_executable(label: &str, path: &Path, required: bool) -> RuntimeCheck {
    let resolved = if path.components().count() == 1 {
        path.to_str()
            .and_then(find_on_path)
            .unwrap_or_else(|| path.to_path_buf())
    } else {
        path.to_path_buf()
    };

    let ok = is_executable(&resolved);
    let detail = match resolved.metadata() {
        Ok(metadata) if metadata.is_file() && !ok => {
            format!("not executable: {}", resolved.display())
        }
        _ => resolved.to_string_lossy().into_owned(),
    };

    RuntimeCheck {
        label: label.to_owned(),
        ok,
        detail,
        required,
    }
}

fn check_rocminfo() -> RuntimeCheck {
    let Some(rocminfo) = find_on_path("rocminfo") else {
        return RuntimeCheck {
            label: "rocminfo".to_owned(),
            ok: false,
            detail: "missing".to_owned(),
            required: false,
        };
    };

    match tool_command(&rocminfo).output() {
        Ok(output) if output.status.success() => RuntimeCheck {
            label: "rocminfo".to_owned(),
            ok: true,
            detail: first_output_line(&output.stdout, &output.stderr)
                .unwrap_or_else(|| "available".to_owned()),
            required: false,
        },
        Ok(output) => RuntimeCheck {
            label: "rocminfo".to_owned(),
            ok: false,
            detail: first_output_line(&output.stderr, &output.stdout)
                .unwrap_or_else(|| format!("exit code {}", output.status.code().unwrap_or(-1))),
            required: false,
        },
        Err(error) => RuntimeCheck {
            label: "rocminfo".to_owned(),
            ok: false,
            detail: error.to_string(),
            required: false,
        },
    }
}

fn check_nvidia_smi() -> RuntimeCheck {
    let Some(nvidia_smi) = nvidia_smi_path() else {
        return RuntimeCheck {
            label: "nvidia-smi".to_owned(),
            ok: false,
            detail: "missing".to_owned(),
            required: false,
        };
    };

    match tool_command(&nvidia_smi).arg("-L").output() {
        Ok(output) if output.status.success() => RuntimeCheck {
            label: "nvidia-smi".to_owned(),
            ok: true,
            detail: first_output_line(&output.stdout, &output.stderr)
                .unwrap_or_else(|| "available".to_owned()),
            required: false,
        },
        Ok(output) => RuntimeCheck {
            label: "nvidia-smi".to_owned(),
            ok: false,
            detail: first_output_line(&output.stderr, &output.stdout)
                .unwrap_or_else(|| format!("exit code {}", output.status.code().unwrap_or(-1))),
            required: false,
        },
        Err(error) => RuntimeCheck {
            label: "nvidia-smi".to_owned(),
            ok: false,
            detail: error.to_string(),
            required: false,
        },
    }
}

fn check_python(
    project_root: &Path,
    dotenv: &std::collections::HashMap<String, String>,
) -> RuntimeCheck {
    let configured = dotenv
        .get("PYTHON_PATH")
        .map(PathBuf::from)
        .map(|path| make_absolute(project_root, &path));

    let path = configured.or_else(|| {
        [".venv/bin/python", ".venv/bin/python3", "venv/bin/python"]
            .iter()
            .map(|path| project_root.join(path))
            .find(|path| is_executable(path))
    });

    match path {
        Some(path) => RuntimeCheck {
            label: "python".to_owned(),
            ok: is_executable(&path),
            detail: path.to_string_lossy().into_owned(),
            required: false,
        },
        None => RuntimeCheck {
            label: "python".to_owned(),
            ok: false,
            detail: "missing (diarization disabled)".to_owned(),
            required: false,
        },
    }
}

fn detect_hardware() -> HardwareReport {
    let os = std::env::consts::OS.to_owned();
    let arch = std::env::consts::ARCH.to_owned();
    let wsl = detect_wsl();

    if let Some(report) = detect_nvidia_gpu(wsl) {
        return report;
    }

    #[cfg(windows)]
    if let Some(report) = detect_vulkan_gpu() {
        return report;
    }

    let rocm = check_rocminfo();
    if rocm.ok {
        return HardwareReport {
            os,
            arch,
            wsl,
            gpu_backend: "rocm".to_owned(),
            gpu_name: "AMD GPU".to_owned(),
            gpu_memory_mb: None,
            detail: rocm.detail,
        };
    }

    HardwareReport {
        os,
        arch,
        wsl,
        gpu_backend: "cpu".to_owned(),
        gpu_name: "No supported GPU detected".to_owned(),
        gpu_memory_mb: None,
        detail: if wsl {
            "WSL detected; GPU passthrough depends on the Windows driver and backend".to_owned()
        } else {
            "CPU fallback available; use a smaller Whisper model for better latency".to_owned()
        },
    }
}

fn detect_wsl() -> bool {
    fs::read_to_string("/proc/version")
        .map(|version| {
            let lower = version.to_lowercase();
            lower.contains("microsoft") || lower.contains("wsl")
        })
        .unwrap_or(false)
}

fn detect_nvidia_gpu(wsl: bool) -> Option<HardwareReport> {
    let nvidia_smi = nvidia_smi_path()?;
    let output = tool_command(&nvidia_smi)
        .args([
            "--query-gpu=memory.total,name",
            "--format=csv,noheader,nounits",
        ])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let line = first_output_line(&output.stdout, &output.stderr)?;
    let mut parts = line.split(',').map(str::trim);
    let memory_mb = parts.next().and_then(|value| value.parse::<u64>().ok());
    let name = parts
        .next()
        .filter(|name| !name.is_empty())
        .unwrap_or("NVIDIA GPU");

    Some(HardwareReport {
        os: std::env::consts::OS.to_owned(),
        arch: std::env::consts::ARCH.to_owned(),
        wsl,
        gpu_backend: "cuda".to_owned(),
        gpu_name: name.to_owned(),
        gpu_memory_mb: memory_mb,
        detail: match memory_mb {
            Some(mb) => format!("{mb} MB VRAM detected via {}", nvidia_smi.display()),
            None => format!("detected via {}", nvidia_smi.display()),
        },
    })
}

/// Windows has no rocminfo, and nvidia-smi only covers NVIDIA. Every Vulkan-capable driver
/// installs the Vulkan loader, and DXGI lists the hardware adapters with their dedicated VRAM;
/// the bundled whisper-cli is a Vulkan build, so the largest adapter is the one it runs on.
#[cfg(windows)]
fn detect_vulkan_gpu() -> Option<HardwareReport> {
    use windows::Win32::Graphics::Dxgi::{
        CreateDXGIFactory1, DXGI_ADAPTER_FLAG_SOFTWARE, IDXGIFactory1,
    };

    let loader = PathBuf::from(std::env::var_os("SystemRoot")?)
        .join("System32")
        .join("vulkan-1.dll");
    if !loader.is_file() {
        return None;
    }

    // SAFETY: DXGI enumeration hands back owned COM interfaces and plain descriptor structs;
    // no raw pointer outlives a call.
    let factory: IDXGIFactory1 = unsafe { CreateDXGIFactory1() }.ok()?;
    let (gpu_name, memory_mb) = (0..)
        .map_while(|index| unsafe { factory.EnumAdapters1(index) }.ok())
        .filter_map(|adapter| unsafe { adapter.GetDesc1() }.ok())
        .filter(|desc| desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE.0 as u32 == 0)
        .map(|desc| {
            let len = desc
                .Description
                .iter()
                .position(|&unit| unit == 0)
                .unwrap_or(desc.Description.len());
            (
                String::from_utf16_lossy(&desc.Description[..len]),
                desc.DedicatedVideoMemory as u64 / 1_048_576,
            )
        })
        .max_by_key(|(_, memory_mb)| *memory_mb)?;

    Some(HardwareReport {
        os: std::env::consts::OS.to_owned(),
        arch: std::env::consts::ARCH.to_owned(),
        wsl: false,
        gpu_backend: "vulkan".to_owned(),
        gpu_name,
        gpu_memory_mb: Some(memory_mb),
        detail: format!("{memory_mb} MB VRAM; whisper.cpp runs on it through Vulkan"),
    })
}

fn nvidia_smi_path() -> Option<PathBuf> {
    find_on_path("nvidia-smi").or_else(|| {
        ["/usr/lib/wsl/lib/nvidia-smi", "/usr/bin/nvidia-smi"]
            .iter()
            .map(PathBuf::from)
            .find(|path| path.exists())
    })
}

fn model_matches_hardware(name: &str, hardware: &HardwareReport) -> bool {
    let lower = name.to_lowercase();
    if hardware.gpu_backend == "cpu" {
        return lower.contains("tiny") || lower.contains("base") || lower.contains("small");
    }

    match hardware.gpu_memory_mb {
        Some(mb) if mb >= 10_000 => lower.contains("large-v3-turbo") || lower.contains("large"),
        Some(mb) if mb >= 6_000 => lower.contains("medium") || lower.contains("small"),
        Some(_) => lower.contains("small") || lower.contains("base") || lower.contains("tiny"),
        None => lower.contains("large-v3-turbo") || lower.contains("medium"),
    }
}

fn recommendations(
    checks: &[RuntimeCheck],
    hardware: &HardwareReport,
    models: &[WhisperModelCandidate],
    active_model_exists: bool,
    active_model: &Path,
) -> Vec<String> {
    let mut out = Vec::new();

    if let Some(whisper_cli) = checks.iter().find(|check| check.label == "whisper-cli") {
        if !whisper_cli.ok && whisper_cli.detail.starts_with("not executable: ") {
            out.push(format!(
                "Make whisper-cli executable: chmod +x {}",
                whisper_cli.detail.trim_start_matches("not executable: ")
            ));
        } else if !whisper_cli.ok {
            out.push(format!(
                "Build whisper.cpp for the detected backend ({}) and point WHISPER_CLI at the binary.",
                hardware.gpu_backend
            ));
        }
    }
    if models.is_empty() {
        out.push(
            "Add whisper.cpp .bin models under models/whisper/ so the app can detect them."
                .to_owned(),
        );
    } else if !active_model_exists {
        out.push(format!(
            "WHISPER_MODEL does not exist ({}); choose one of the detected models in Settings.",
            active_model.display()
        ));
    }
    if !check_ok(checks, "yt-dlp") {
        out.push("Install yt-dlp only if you want URL transcription.".to_owned());
    }
    if !check_ok(checks, "python") {
        out.push("Create .venv and install requirements-diarization.txt only if you need speaker diarization.".to_owned());
    }

    match (&hardware.gpu_backend[..], hardware.gpu_memory_mb) {
        ("cuda" | "vulkan", Some(mb)) if mb >= 10_000 => out.push(format!(
            "{} has enough VRAM for large-v3-turbo-style Whisper models.",
            hardware.gpu_name
        )),
        ("cuda" | "vulkan", Some(_)) => out.push(format!(
            "{} detected; prefer small or medium Whisper models if VRAM is limited.",
            hardware.gpu_name
        )),
        ("rocm", _) => out.push(
            "ROCm detected; use a HIP/ROCm whisper.cpp build and verify your GPU architecture override only when required.".to_owned(),
        ),
        ("cpu", _) => out.push(
            "No GPU backend detected; CPU works best with tiny/base/small models.".to_owned(),
        ),
        _ => {}
    }

    out
}

fn check_ok(checks: &[RuntimeCheck], label: &str) -> bool {
    checks
        .iter()
        .find(|check| check.label == label)
        .is_some_and(|check| check.ok)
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
    use super::{HardwareReport, RuntimeReport};

    #[test]
    fn report_fails_if_required_check_fails() {
        let report = RuntimeReport {
            checks: vec![
                super::RuntimeCheck {
                    label: "a".to_owned(),
                    ok: true,
                    detail: "ok".to_owned(),
                    required: true,
                },
                super::RuntimeCheck {
                    label: "b".to_owned(),
                    ok: false,
                    detail: "missing".to_owned(),
                    required: true,
                },
            ],
            hardware: test_hardware(),
            whisper_models: Vec::new(),
            recommendations: Vec::new(),
        };

        assert!(!report.is_ok());
    }

    #[test]
    fn report_allows_optional_check_failures() {
        let report = RuntimeReport {
            checks: vec![super::RuntimeCheck {
                label: "rocminfo".to_owned(),
                ok: false,
                detail: "missing".to_owned(),
                required: false,
            }],
            hardware: test_hardware(),
            whisper_models: Vec::new(),
            recommendations: Vec::new(),
        };

        assert!(report.is_ok());
    }

    fn test_hardware() -> HardwareReport {
        HardwareReport {
            os: "linux".to_owned(),
            arch: "x86_64".to_owned(),
            wsl: false,
            gpu_backend: "cpu".to_owned(),
            gpu_name: "No supported GPU detected".to_owned(),
            gpu_memory_mb: None,
            detail: "test".to_owned(),
        }
    }
}
