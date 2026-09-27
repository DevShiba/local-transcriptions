use std::{path::PathBuf, process::ExitCode};

use anyhow::Context;
use clap::{Parser, Subcommand};
use tracing_subscriber::EnvFilter;
use transcription_core::{
    ConfigOverrides, DiarizationConfig, DiarizationProvider, PipelineConfig, diarize, transcribe,
    verify_runtime,
};

#[derive(Debug, Parser)]
#[command(name = "transcription-cli")]
#[command(about = "Local-first transcription pipeline")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Debug, Subcommand)]
enum Commands {
    Transcribe(TranscribeArgs),
    Diarize(DiarizeArgs),
    Verify,
}

#[derive(Debug, Parser)]
struct TranscribeArgs {
    input: PathBuf,

    #[arg(long, default_value = "pt")]
    language: String,

    #[arg(long)]
    output_dir: Option<PathBuf>,

    #[arg(long)]
    ffmpeg: Option<String>,

    #[arg(long)]
    whisper_cli: Option<PathBuf>,

    #[arg(long)]
    model: Option<PathBuf>,

    #[arg(long)]
    speakers_file: Option<PathBuf>,

    #[arg(long)]
    diarize: bool,

    #[arg(long)]
    two_channel: bool,

    #[arg(long)]
    num_speakers: Option<u16>,

    #[arg(long)]
    python: Option<PathBuf>,

    #[arg(long)]
    threads: Option<u16>,

    #[arg(long)]
    max_input_bytes: Option<u64>,
}

#[derive(Debug, Parser)]
struct DiarizeArgs {
    audio: PathBuf,

    #[arg(long, default_value = "pyannote", value_parser = ["pyannote"])]
    provider: String,

    #[arg(long)]
    output_dir: Option<PathBuf>,

    #[arg(long)]
    num_speakers: Option<u16>,

    #[arg(long)]
    python: Option<PathBuf>,
}

fn main() -> ExitCode {
    tracing_subscriber::fmt()
        .with_writer(std::io::stderr)
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("warn")),
        )
        .init();

    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("ERROR: {error:#}");
            ExitCode::FAILURE
        }
    }
}

fn run() -> anyhow::Result<()> {
    let cli = Cli::parse();
    match cli.command {
        Commands::Transcribe(args) => transcribe_command(args),
        Commands::Diarize(args) => diarize_command(args),
        Commands::Verify => verify_command(),
    }
}

fn transcribe_command(args: TranscribeArgs) -> anyhow::Result<()> {
    let project_root = std::env::current_dir().context("failed to read current directory")?;
    let config = PipelineConfig::from_sources(
        &project_root,
        ConfigOverrides {
            input_path: args.input,
            title: None,
            language: Some(args.language),
            output_dir: args.output_dir,
            ffmpeg_path: args.ffmpeg,
            whisper_cli: args.whisper_cli,
            model: args.model,
            speakers_file: args.speakers_file,
            diarize: args.diarize,
            two_channel: args.two_channel,
            num_speakers: args.num_speakers,
            python_path: args.python,
            threads: args.threads,
            max_input_bytes: args.max_input_bytes,
            ..Default::default()
        },
    )?;

    let metadata = transcribe(&config)?;
    println!("{}", serde_json::to_string_pretty(&metadata)?);
    Ok(())
}

fn diarize_command(args: DiarizeArgs) -> anyhow::Result<()> {
    let project_root = std::env::current_dir().context("failed to read current directory")?;
    let provider = DiarizationProvider::parse(&args.provider)?;
    let config = DiarizationConfig::from_sources(
        &project_root,
        args.audio,
        args.output_dir,
        provider,
        args.num_speakers,
        args.python,
        None,
    )?;

    let result = diarize(&config)?;
    println!("{}", serde_json::to_string_pretty(&result)?);
    Ok(())
}

fn verify_command() -> anyhow::Result<()> {
    let project_root = std::env::current_dir().context("failed to read current directory")?;
    let report = verify_runtime(&project_root)?;

    println!(
        "hardware: {} / {} - {} ({})",
        report.hardware.os,
        report.hardware.arch,
        report.hardware.gpu_name,
        report.hardware.gpu_backend
    );
    println!("hardware detail: {}", report.hardware.detail);
    println!();

    for check in &report.checks {
        let status = if check.ok {
            "ok"
        } else if check.required {
            "missing"
        } else {
            "optional-missing"
        };
        println!("{}: {} - {}", check.label, status, check.detail);
    }

    if !report.whisper_models.is_empty() {
        println!();
        println!("whisper models:");
        for model in &report.whisper_models {
            let marker = if model.active {
                "active"
            } else if model.recommended {
                "recommended"
            } else {
                "available"
            };
            println!(
                "- {} ({} MB, {}) - {}",
                model.name, model.size_mb, marker, model.path
            );
        }
    }

    if !report.recommendations.is_empty() {
        println!();
        println!("next steps:");
        for recommendation in &report.recommendations {
            println!("- {recommendation}");
        }
    }

    if report.is_ok() {
        Ok(())
    } else {
        anyhow::bail!("runtime verification failed")
    }
}
