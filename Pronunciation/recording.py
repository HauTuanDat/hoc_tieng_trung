"""Prepare a shared audio signal for ASR, IPA and pitch analysis."""

from functools import cache
from math import gcd
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from scipy.ndimage import gaussian_filter, gaussian_filter1d, median_filter
from scipy.signal import butter, istft, resample_poly, sosfiltfilt, stft


MAX_SECONDS = 30
MIN_SECONDS = 0.15
VAD_RATE = 16000
VAD_WINDOW = 512


def read_recording(path):
    with sf.SoundFile(path) as wav:
        rate = wav.samplerate
        if wav.frames > MAX_SECONDS * rate:
            return "too_long", None, rate
        samples = wav.read(dtype="float32", always_2d=True).mean(axis=1)
    if not len(samples):
        return "no_speech", None, rate
    peak = float(np.max(np.abs(samples)))
    if peak < 0.0001:
        return "no_speech", None, rate
    if len(samples) < MIN_SECONDS * rate:
        return "too_short", None, rate
    if peak < 0.001:
        return "too_quiet", None, rate
    if peak >= 0.999:
        rail = np.where(samples >= 0.999, 1, np.where(samples <= -0.999, -1, 0))
        # Require sustained runs at the same rail rather than counting individual loud samples.
        flat_peaks = (rail[2:] != 0) & (rail[2:] == rail[1:-1]) & (rail[2:] == rail[:-2])
        if np.count_nonzero(flat_peaks) >= round(0.004 * rate):
            return "clipped", None, rate
    return "ok", samples, rate


@cache
def _speech_model():
    path = Path(__file__).with_name("silero_vad.jit")
    return torch.jit.load(str(path), map_location="cpu").eval()


@torch.inference_mode()
def _contains_speech(samples, rate):
    if rate != VAD_RATE:
        divisor = gcd(rate, VAD_RATE)
        samples = resample_poly(samples, VAD_RATE // divisor, rate // divisor)
    samples = np.pad(samples, (0, -len(samples) % VAD_WINDOW))
    frames = torch.from_numpy(samples.astype(np.float32, copy=False)).reshape(-1, VAD_WINDOW)
    model = _speech_model()
    model.reset_states()
    consecutive = 0
    for frame in frames:
        probability = model(frame, VAD_RATE).item()
        consecutive = consecutive + 1 if probability >= 0.5 else 0
        # Two 32 ms windows allow short isolated syllables without accepting one noisy frame.
        if consecutive >= 2:
            return True
    return False


def _spectral_gain(power, background, steady):
    """Estimate a soft gain per frequency without treating each quiet frame as silence."""
    noise = np.median(power[:, background], axis=1, keepdims=True)
    if not steady:
        # With little evidence of continuous noise, keep the light, short-word filter.
        gain = np.sqrt(np.clip(1 - 1.7 * noise / np.maximum(power, 1e-12), 0.035, 1))
        return gaussian_filter(gain, sigma=(0.7, 0.8))

    # For stationary Gaussian noise the median bin power is ln(2) times its mean.
    # Smooth along time before estimating SNR, so a single noisy frame cannot
    # open a bin and a brief dip cannot punch a hole in a voiced harmonic.
    noise = gaussian_filter1d(noise, 0.45, axis=0) / np.log(2)
    local = gaussian_filter1d(power, 1.6, axis=1)
    # Keep short bursts (e.g. the release of an aspirated consonant).
    local = np.maximum(local, 0.35 * power)
    gain = np.clip(1 - 1.4 * noise / np.maximum(local, 1e-12), 0.12, 1)
    return gaussian_filter(gain, sigma=(0.35, 0.5))


def _prepare_signal(samples, rate, *, rumble_retry=False):
    """Remove rumble and reduce steady background without gating speech frames."""
    # Quiet but usable short recordings can otherwise fall below the absolute
    # energy floor before VAD. Keep the original silence/clipping checks and
    # require speech detection on the amplified signal as usual.
    peak_input = float(np.max(np.abs(samples)))
    if len(samples) <= 3 * rate and 0.001 <= peak_input < 0.035:
        samples = samples * min(20.0, 0.035 / peak_input)
    # The retry is for phoneme recognition. Keep more of the low end in the
    # regular signal for pitch measurement, especially for low voices.
    high_pass = butter(4, 280 if rumble_retry else 60, btype="highpass", fs=rate, output="sos")
    high_passed = sosfiltfilt(high_pass, samples).astype(np.float32)
    filtered = high_passed
    rumble = bool(np.linalg.norm(filtered) < 0.35 * np.linalg.norm(samples))
    # Longer utterances give enough frames for finer frequency resolution;
    # isolate consonant transients in short words with a shorter window.
    window = round((0.048 if len(samples) > 1.5 * rate else 0.032) * rate)
    hop = round(0.010 * rate)
    _, times, spectrum = stft(filtered, fs=rate, nperseg=window, noverlap=window - hop)
    power = np.abs(spectrum) ** 2
    level = np.sqrt(power.sum(axis=0))
    nonzero = level >= max(0.00004, float(np.median(level)) * 0.08)
    background = np.zeros_like(nonzero)
    steady = False
    if not rumble_retry and np.count_nonzero(nonzero) >= 18:
        quiet_level = np.quantile(level[nonzero], 0.3)
        background = nonzero & (level <= quiet_level)
        if background.sum() >= 8 and quiet_level * 1.8 < median_filter(level, size=5).max():
            # A stable, audible floor across the whole clip distinguishes
            # background noise from quiet syllables in otherwise clean speech.
            low, loud = np.quantile(level, [0.1, 0.9])
            steady = low >= max(0.5 * quiet_level, 0.08 * loud)
            spectrum *= _spectral_gain(power, background, steady)
            _, filtered = istft(spectrum, fs=rate, nperseg=window, noverlap=window - hop)
            filtered = filtered[:len(samples)].astype(np.float32)
            level = np.linalg.norm(spectrum, axis=0)

    envelope = median_filter(level, size=5)
    floor = float(np.median(level[background])) if background.any() else 0
    threshold = max(0.00012, float(envelope.max()) * 0.10, floor * 2.25)
    active_frames = np.flatnonzero(envelope >= threshold)
    if len(active_frames) < 6:
        return ("low_frequency_noise" if rumble else "too_quiet" if np.max(np.abs(samples)) < 0.004 else "noise_only"), None, 0, rumble, 1

    if not rumble_retry:
        # Check for speech before spectral subtraction, which can turn a noise burst into a speech-like signal.
        peak = float(np.max(np.abs(high_passed)))
        if not _contains_speech(high_passed * min(6, 0.7 / peak), rate):
            return ("low_frequency_noise" if rumble else "noise_only"), None, 0, rumble, 1

    if floor > 0.0001:
        first, last = times[active_frames[[0, -1]]]
        # A quiet consonant can precede the first vowel that clears the threshold.
        lead, tail = (0.10, 0.10) if steady else (0.035, 0.04)
        edges = (times < first - lead) | (times > last + tail)
        edge_gain = np.where(edges & (envelope < threshold), 0.10, 1.0)
        edge_gain = gaussian_filter1d(edge_gain, sigma=1.25)
        filtered *= np.interp(np.arange(len(filtered)) / rate, times, edge_gain).astype(np.float32)

    # Preserve initial consonants and between-word pauses. Only trim the outside.
    start = max(0, int((times[active_frames[0]] - 0.13) * rate))
    end = min(len(filtered), int((times[active_frames[-1]] + 0.16) * rate))
    speech = np.ascontiguousarray(filtered[start:end])
    peak = float(np.max(np.abs(speech)))
    if peak < 0.001:
        return ("low_frequency_noise" if rumble else "no_speech"), None, 0, rumble, 1

    if floor > 0.0001:
        # Residual near-silence can be decoded as a consonant on short words.
        blocks = np.pad(speech, (0, -len(speech) % hop)).reshape(-1, hop)
        rms = np.sqrt(np.mean(blocks ** 2, axis=1))
        gate_floor = peak * 0.0036
        gain = np.clip((rms - gate_floor) / gate_floor, 0.05, 1)
        speech *= np.interp(np.arange(len(speech)) / hop, np.arange(len(rms)) + 0.5, gain).astype(np.float32)
    if len(speech) < rate * 0.75:
        # Give the encoder a quiet context around isolated words. Padding is
        # excluded from voicing and from the measured pronunciation timing.
        leading, trailing = round(0.072 * rate), round(0.108 * rate)
        speech = np.pad(speech, (leading, trailing))
        start -= leading
    return "ok", speech, start / rate, rumble, min(6, 0.7 / peak)


def reduce_noise(samples, rate, *, rumble_retry=False):
    status, speech, offset, rumble, gain = _prepare_signal(samples, rate, rumble_retry=rumble_retry)
    if speech is not None:
        speech *= gain
    return status, speech, offset, rumble


def playback_audio(samples, rate, rumble):
    # The shared signal has already passed the 60 Hz filter. Only a recording
    # dominated by rumble needs another pass. Keep low voices and quiet onsets.
    speech = samples
    if rumble:
        high_pass = butter(4, 100, btype="highpass", fs=rate, output="sos")
        speech = sosfiltfilt(high_pass, samples).astype(np.float32)
    peak = float(np.max(np.abs(speech)))
    if peak < 0.001:
        return speech.copy()

    frame_length = round(0.02 * rate)
    frames = np.pad(speech, (0, -len(speech) % frame_length)).reshape(-1, frame_length)
    levels = np.sqrt(np.mean(frames ** 2, axis=1))
    loudness = float(np.quantile(levels, 0.9))
    # Ignore padding and digital silence when estimating the audible background.
    audible = levels[levels >= max(0.00008, loudness * 0.08)]
    background = float(np.quantile(audible, 0.25)) if audible.size else 0
    contrast = loudness / max(background, 0.00008)
    # Use one constant gain per take. A second frame gate attenuates softer
    # syllables and can pump audibly between them.
    gain_limit = float(np.interp(contrast, (1.8, 5), (1, 5)))
    gain = min(gain_limit, 0.065 / max(loudness, 0.001), 0.46 / peak)
    return speech * gain


def prepare_recording(input_path, output_path, playback_path=None):
    status, samples, rate = read_recording(input_path)
    if status == "ok":
        status, samples, offset, rumble, recognition_gain = _prepare_signal(samples, rate)
        if status == "ok":
            sf.write(output_path, samples * recognition_gain, rate, subtype="PCM_16", format="WAV")
            result = {"status": status, "trim_start_seconds": offset, "rumble_dominant": rumble}
            if playback_path:
                try:
                    replay = playback_audio(samples, rate, rumble)
                    edge = min(round(0.015 * rate), len(replay) // 2)
                    if edge > 1:
                        fade = np.sin(np.linspace(0, np.pi / 2, edge, dtype=np.float32)) ** 2
                        replay[:edge] *= fade
                        replay[-edge:] *= fade[::-1]
                    sf.write(playback_path, replay, rate, subtype="PCM_16", format="WAV")
                except (OSError, RuntimeError):
                    pass
                else:
                    result["playback_ready"] = True
            return result
    return {"status": status}
