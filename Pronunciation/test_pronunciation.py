import tempfile
import unittest
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from scipy.signal import butter, sosfilt

from acoustics import grade_lexical_tone
from recording import prepare_recording, read_recording


class RecordingTests(unittest.TestCase):
    rate = 16000

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.raw = Path(directory.name) / "raw.wav"
        self.cleaned = Path(directory.name) / "clean.wav"

    def test_sustained_clipping_is_rejected(self):
        times = np.arange(self.rate // 2) / self.rate
        samples = np.clip(1.5 * np.sin(2 * np.pi * 180 * times), -1, 32767 / 32768)
        sf.write(self.raw, samples, self.rate, subtype="PCM_16")
        self.assertEqual(prepare_recording(self.raw, self.cleaned), {"status": "clipped"})
        self.assertFalse(self.cleaned.exists())

    def test_one_loud_peak_is_not_clipping(self):
        samples = np.zeros(self.rate)
        samples[self.rate // 2] = 32767 / 32768
        sf.write(self.raw, samples, self.rate, subtype="PCM_16")
        self.assertEqual(read_recording(self.raw)[0], "ok")

    def test_intermittent_noise_is_rejected_before_recognition(self):
        times = np.arange(2 * self.rate) / self.rate
        generator = np.random.default_rng(914)
        # Use the same noise sequence as the WAV that previously produced a transcript.
        generator.standard_normal(4 * self.rate)
        bandpass = butter(3, (160, 1100), btype="bandpass", fs=self.rate, output="sos")
        samples = sosfilt(bandpass, generator.standard_normal(len(times)))
        samples /= np.sqrt(np.mean(samples ** 2))
        samples *= np.where((times > 0.5) & (times < 0.88), 0.045, 0.004)
        sf.write(self.raw, samples, self.rate, subtype="PCM_16")
        self.assertEqual(prepare_recording(self.raw, self.cleaned), {"status": "noise_only"})
        self.assertFalse(self.cleaned.exists())


class ToneTests(unittest.TestCase):
    def grade(self, contour, expected, recognized):
        return grade_lexical_tone(np.asarray(contour), expected, recognized, 0, 4, False)

    def test_recognized_tone_cannot_override_conflicting_pitch(self):
        self.assertEqual(self.grade([0, 0, 0, 0, 0], [4], 4), (None, "pitch_conflict"))

    def test_pitch_cannot_override_conflicting_recognized_tone(self):
        self.assertEqual(self.grade([0, -1, -3, -4, -5], [4], 1), (None, "pitch_conflict"))

    def test_consistent_wrong_tone_is_graded(self):
        score, feedback = self.grade([0, -1, -3, -4, -5], [2], 4)
        self.assertEqual((score, feedback), (0, "different"))

    def test_accepted_third_tone_sandhi_is_graded(self):
        score, feedback = self.grade([-4, -3, -2, -1, 0], [3, 2], 2)
        self.assertGreaterEqual(score, 0.72)
        self.assertEqual(feedback, "close")


if __name__ == "__main__":
    torch.set_num_threads(2)
    unittest.main()
