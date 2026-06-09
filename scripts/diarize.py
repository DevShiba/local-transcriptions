#!/usr/bin/env python3
from __future__ import annotations

import argparse
import os
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MODEL = "pyannote/speaker-diarization-3.1"


os.environ.setdefault("HF_HOME", str(PROJECT_ROOT / "data/cache/huggingface"))
os.environ.setdefault("MPLCONFIGDIR", str(PROJECT_ROOT / "data/cache/matplotlib"))
os.environ.setdefault("PYANNOTE_CACHE", str(PROJECT_ROOT / "data/cache/pyannote"))


def load_dotenv(path: Path) -> None:
    if not path.exists():
        return

    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue

        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("'\""))


def load_audio_for_pyannote(audio_path: Path) -> dict:
    try:
        import soundfile as sf
        import torch
    except ModuleNotFoundError as exc:
        raise RuntimeError(
            "Missing diarization dependencies. Install them with: "
            "python3 -m pip install -r requirements-diarization.txt"
        ) from exc

    waveform, sample_rate = sf.read(str(audio_path), dtype="float32", always_2d=True)
    waveform = waveform.T

    if waveform.shape[0] > 1:
        waveform = waveform.mean(axis=0, keepdims=True)

    return {
        "waveform": torch.from_numpy(waveform),
        "sample_rate": sample_rate,
    }


def resolve_device() -> "torch.device":
    import torch
    if torch.cuda.is_available():
        return torch.device("cuda")
    # ROCm exposes itself through the CUDA API in PyTorch
    # HSA_OVERRIDE_GFX_VERSION lets RDNA 4 run on RDNA 3 ROCm codepath
    if hasattr(torch, "hip") and torch.hip.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Run pyannote speaker diarization for a normalized audio file."
    )
    parser.add_argument("audio", type=Path, help="Input WAV/audio path.")
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=PROJECT_ROOT / "data/diarization",
        help="Directory for RTTM and speaker segment outputs.",
    )
    parser.add_argument(
        "--num-speakers",
        type=int,
        default=2,
        help="Expected number of speakers. Defaults to 2.",
    )
    parser.add_argument(
        "--model",
        default=os.environ.get("PYANNOTE_MODEL", DEFAULT_MODEL),
        help="pyannote diarization model id.",
    )
    return parser


def main() -> int:
    load_dotenv(PROJECT_ROOT / ".env")
    args = build_parser().parse_args()

    audio_path = args.audio.expanduser().resolve()
    output_dir = args.output_dir.expanduser().resolve()

    if not audio_path.exists():
        print(f"Audio file not found: {audio_path}")
        return 1

    hf_token = os.environ.get("HF_TOKEN")
    if not hf_token:
        print("Missing HF_TOKEN environment variable.")
        return 1

    try:
        from pyannote.audio import Pipeline
        from pyannote.audio.pipelines.utils.hook import ProgressHook
    except ModuleNotFoundError:
        print(
            "Missing diarization dependencies. Install them with: "
            "python3 -m pip install -r requirements-diarization.txt"
        )
        return 1

    try:
        import torch
    except ModuleNotFoundError:
        print("Missing diarization dependencies. Install them with: "
              "python3 -m pip install -r requirements-diarization.txt")
        return 1

    device = resolve_device()
    print(f"Using device: {device}")

    print("Loading pyannote pipeline...")
    pipeline = Pipeline.from_pretrained(args.model, token=hf_token)
    pipeline.to(device)

    print(f"Loading audio: {audio_path}")
    audio = load_audio_for_pyannote(audio_path)
    print(f"Sample rate: {audio['sample_rate']}")
    print(f"Waveform shape: {tuple(audio['waveform'].shape)}")

    print(f"Running diarization on {device}...")
    with ProgressHook() as hook:
        output = pipeline(audio, num_speakers=args.num_speakers, hook=hook)

    # pyannote 4.x returns DiarizeOutput(speaker_diarization=Annotation, ...);
    # older versions returned the Annotation directly.
    from pyannote.core import Annotation
    diarization = (
        output.speaker_diarization
        if hasattr(output, "speaker_diarization")
        else output
    )
    if not isinstance(diarization, Annotation):
        raise RuntimeError(
            f"Unexpected pipeline output type: {type(output).__name__}. "
            "Cannot extract speaker diarization annotation."
        )

    output_dir.mkdir(parents=True, exist_ok=True)
    rttm_path = output_dir / f"{audio_path.stem}.rttm"
    txt_path = output_dir / f"{audio_path.stem}.speakers.txt"

    with rttm_path.open("w", encoding="utf-8") as file:
        diarization.write_rttm(file)

    with txt_path.open("w", encoding="utf-8") as file:
        for turn, _, speaker in diarization.itertracks(yield_label=True):
            file.write(f"{turn.start:.2f}\t{turn.end:.2f}\t{speaker}\n")

    print(f"Saved RTTM: {rttm_path}")
    print(f"Saved speaker segments: {txt_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
