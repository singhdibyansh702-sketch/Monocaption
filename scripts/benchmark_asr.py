"""
ASR Provider Benchmark Harness for English, Hindi (Devanagari), and Hinglish (Roman mixed).
Evaluates latency, word-timestamp coverage, and Word Error Rate (WER) across configured providers
(faster_whisper, openai, groq, tara, maya, zrt, mai, sarvam).

Usage:
  python scripts/benchmark_asr.py --audio sample_hinglish.wav --mode hinglish --reference "Aaj hum ek new business idea discuss karenge"
"""
import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.services.transcription import get_asr_provider


def compute_wer(reference: str, hypothesis: str) -> float:
    ref = reference.lower().split()
    hyp = hypothesis.lower().split()
    if not ref:
        return 0.0
    dp = [[0] * (len(hyp) + 1) for _ in range(len(ref) + 1)]
    for i in range(len(ref) + 1):
        dp[i][0] = i
    for j in range(len(hyp) + 1):
        dp[0][j] = j
    for i in range(1, len(ref) + 1):
        for j in range(1, len(hyp) + 1):
            cost = 0 if ref[i - 1] == hyp[j - 1] else 1
            dp[i][j] = min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    return round(dp[-1][-1] / len(ref), 4)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--audio", required=True, help="Path to WAV/MP3/MP4 sample clip")
    parser.add_argument("--mode", default="hinglish", choices=["english", "hindi", "hinglish"])
    parser.add_argument("--providers", default="faster_whisper", help="Comma-separated provider names")
    parser.add_argument("--reference", default="", help="Optional ground-truth transcript for WER")
    args = parser.parse_args()

    audio_path = Path(args.audio)
    for name in [p.strip() for p in args.providers.split(",") if p.strip()]:
        try:
            provider = get_asr_provider(name)
            t0 = time.perf_counter()
            res = provider.transcribe(audio_path, args.mode)
            dt = time.perf_counter() - t0
            wer = compute_wer(args.reference, res.raw_text) if args.reference else None
            print(f"[{name}] model={res.model_name} latency={dt:.2f}s words={len(res.words)} wer={wer}")
            print(f"  transcript: {res.raw_text}\n")
        except Exception as exc:
            print(f"[{name}] skipped/error: {exc}\n")


if __name__ == "__main__":
    main()
