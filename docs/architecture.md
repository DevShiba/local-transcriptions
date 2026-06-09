# Architecture

## Direction

Start with a reliable file-based transcription pipeline. The UI comes after the command-line workflow is stable, measurable, and easy to call from a backend process.

Realtime transcription should wait until batch transcription, normalization, persistence, and diarization are predictable.

## Current Components

### Rust Core

Current location: `crates/transcription-core/`

Responsibilities:

- Validate the input path and size.
- Normalize media through FFmpeg to WAV, 16 kHz, mono.
- Run `whisper.cpp` with subprocess argument arrays.
- Parse Whisper outputs.
- Ask Whisper to suppress non-speech tokens without deleting repeated spoken text in post-processing.
- Optionally run pyannote diarization on the normalized WAV.
- Emit TXT, SRT, metadata, canonical `transcript.json`, and optional speaker outputs.

This crate is the code we should reuse from the future Tauri backend.

### CLI

Current location: `apps/cli/`

The CLI is the Rust entrypoint:

```bash
cargo run -p transcription-cli -- verify
cargo run -p transcription-cli -- transcribe path/to/audio.mp3
cargo run -p transcription-cli -- transcribe path/to/audio.mp3 --diarize --num-speakers 2
```

It gives us a stable way to test the pipeline before the desktop UI exists.

The pipeline creates one job directory per run:

```text
data/runs/<job-id>/
  job.json
  work/
    audio.wav
  output/
    transcript.txt
    transcript.srt
    transcript.json
    speakers.txt
    speaker-transcript.txt
```

### Diarization

Current location: `scripts/diarize.py`

This stays optional because it requires a Hugging Face token, pyannote model access, and a heavier Python environment.

Rust owns the provider boundary:

```bash
cargo run -p transcription-cli -- diarize data/runs/<job-id>/work/audio.wav --provider pyannote
cargo run -p transcription-cli -- transcribe path/to/audio.mp3 --diarize --num-speakers 2
```

Provider shape:

- `pyannote`: current working provider, executed as a Python sidecar.

Python should stay isolated to diarization until we either accept the sidecar boundary permanently or replace it with a native provider.

The stable flow is:

1. Normalize audio.
2. Transcribe to SRT/TXT/JSON.
3. Diarize the normalized WAV.
4. Merge speaker turns into a separate speaker-aware output.

### Desktop UI

Future location: `apps/desktop/`

Responsibilities:

- File selection and drag-and-drop.
- Job list and progress state.
- Transcript display.
- Export/copy actions.
- Clear error reporting.

The UI should call backend commands. It should not run FFmpeg or `whisper.cpp` directly.

### Tauri Backend

Future location: `apps/desktop/src-tauri/`

Responsibilities:

- Validate selected files.
- Create and persist transcription jobs.
- Run the local pipeline with argument arrays.
- Read generated artifacts.
- Return structured job state to the frontend.

Start with one active transcription job to avoid GPU/VRAM contention.

## Security Rules

- Use subprocess argument arrays, never shell string concatenation.
- Write generated outputs only under the configured output directory.
- Never overwrite user-selected source media.
- Keep model and binary paths configurable.
- Enforce an initial file size limit.
- Treat external media as untrusted input.
- Keep tokens, client files, model binaries, caches, and generated transcripts out of Git.
