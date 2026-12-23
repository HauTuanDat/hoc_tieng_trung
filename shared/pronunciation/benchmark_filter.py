"""Measure both desktop WAV outputs on paired recordings with added noise."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfiltfilt

from recording import prepare_recording


def si_sdr(reference, signal):
    target = reference * ((reference @ signal) / (reference @ reference))
    return 10 * np.log10(np.sum(target ** 2) / max(1e-20, np.sum((signal - target) ** 2)))


def measure(reference, noisy, asr, replay, offset):
    clean, rate = sf.read(reference)
    signals = [sf.read(path) for path in (noisy, asr, replay)]
    if any(sr != rate for _, sr in signals):
        raise ValueError("All WAVs must have the same sample rate")
    (original, _), (filtered, _), (audible, _) = signals
    if len(clean) != len(original) or len(filtered) != len(audible):
        raise ValueError("Inconsistent recording lengths")
    first = round(rate * offset)
    lo, hi = max(0, first), min(len(clean), first + len(filtered))
    # Compare identical intervals and exclude synthetic padding, even for negative offsets.
    aligned = np.stack([clean[lo:hi], original[lo:hi], filtered[lo-first:hi-first], audible[lo-first:hi-first]])
    speech_band = butter(4, (80, min(7600, rate * .48)), btype="bandpass", fs=rate, output="sos")
    result = {}
    for prefix, data in [("full", aligned), ("voice", sosfiltfilt(speech_band, aligned))]:
        for name, signal in zip(("raw", "asr", "replay"), data[1:]):
            result[f"{prefix}_{name}"] = round(float(si_sdr(data[0], signal)), 4)
    # A filter should not get a better score just by trimming difficult syllables.
    voice = sosfiltfilt(speech_band, clean)
    result["retained_percent"] = round(100 * np.sum(voice[lo:hi] ** 2) / np.sum(voice ** 2), 3)
    return result


def main(manifest, output):
    if output.resolve() == manifest.resolve().parent:
        raise ValueError("Use a separate output directory to preserve the input recordings")
    output.mkdir(parents=True, exist_ok=True)
    rows = []
    for case in json.loads(manifest.read_text(encoding="utf-8-sig")):
        name = case["id"]
        if not name or Path(name).name != name:
            raise ValueError(f"Invalid sample name: {name}")
        source = manifest.parent / f"{name}.wav"
        asr, replay = output / source.name, output / f"{name}-replay.wav"
        prep = prepare_recording(source, asr, replay)
        if not prep.get("playback_ready"):
            raise RuntimeError(f"{name}: {prep}")
        if "-snr" in name:
            reference = manifest.parent / (name.split("-snr")[0] + ".wav")
            rows.append({"id": name, **measure(reference, source, asr, replay, prep["trim_start_seconds"])})
    if not rows:
        raise ValueError("No paired noise samples in manifest")
    with (output / "quality.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    for band in ("full", "voice"):
        for column in ("raw", "asr", "replay"):
            values = [row[f"{band}_{column}"] for row in rows]
            wins = sum(value > row[f"{band}_raw"] for value, row in zip(values, rows))
            print(band, column, f"{np.mean(values):.2f} dB", f"{wins}/{len(rows)} improved" if column != "raw" else "")
    print("Min. speech-band energy retained in trimmed interval:", min(r["retained_percent"] for r in rows), "%")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    main(args.manifest, args.output)
