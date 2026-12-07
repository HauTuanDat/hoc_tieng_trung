import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import soundfile as sf
import torch
from scipy.signal import butter, sosfilt

from acoustics import grade_lexical_tone, grade_neutral_tone, pitch_contour, syllable_spans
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
    def test_sentence_keeps_first_vowel_and_splits_at_silence(self):
        times = np.arange(80) * 0.01
        pitch = np.full(80, np.nan)
        pitch[12:28], pitch[37:49], pitch[55:71] = 190, 220, 160
        spans = syllable_spans([0.13, 0.37, 0.67], times, pitch, np.isfinite(pitch), sentence=True)
        self.assertEqual(len(spans), 3)
        for span, expected in zip(spans, [190, 220, 160]):
            contour = pitch_contour(times, pitch, span)
            np.testing.assert_allclose(contour, 12 * np.log2(expected))

    def test_connected_tones_require_supported_direction(self):
        def grade(values, tone):
            return grade_lexical_tone(np.array(values), [tone], tone, 0, 5, True, connected=True)
        self.assertEqual(grade([-4, -4.2, -4, -3.7, -2.8], 2)[1], "close")
        self.assertEqual(grade_lexical_tone(np.array([-4, -4.2, -3.9, -3.7, -2.9]), [2], 2,
                                           0, 8, True, connected=True)[1], "close")
        self.assertEqual(grade([3, 2, 1, 0, 1.2], 4)[1], "close")
        self.assertIsNone(grade([0, 0, 0, 0, 0], 2)[0])
        self.assertIsNone(grade([0, 1, 2, 3, 4], 4)[0])
        self.assertIsNone(grade([4, 3, 2, 1, 0], 2)[0])
        self.assertEqual(grade([1, 0.6, 0.2, -0.3, -0.6], 4)[1], "close")
        self.assertIsNone(grade([0, 0, 0, 0, -1.5], 4)[0])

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

    def test_neutral_uses_shorter_voicing_when_model_prefers_lexical_tone(self):
        falling = np.asarray([0, -1, -3, -4, -5])
        self.assertEqual(grade_neutral_tone(falling, 4, 20, 8, 0, 5)[1], "close")
        self.assertEqual(grade_neutral_tone(falling, 4, 20, 21, 0, 5)[1], "different")
        self.assertEqual(grade_neutral_tone(None, 4, 20, 0, 0, 5), (None, "model_only"))

    def test_creaky_break_can_keep_both_halves_of_a_third_tone(self):
        times = np.arange(50) * 0.01
        pitch = np.r_[np.linspace(145, 100, 21), np.full(13, np.nan), np.linspace(100, 128, 16)]
        contour = pitch_contour(times, pitch, (0, 0.5), creaky_activity=np.ones(50, dtype=bool))
        self.assertGreater(contour[0], min(contour[1:4]) + 2)
        self.assertGreater(contour[-1], min(contour[1:4]) + 2)
        self.assertEqual(self.grade(contour, [3], 3)[1], "close")

    def test_late_emission_does_not_steal_second_syllables_pitch(self):
        times = np.arange(90) * 0.01
        pitch = np.r_[np.full(15, np.nan), np.linspace(132, 108, 39), np.full(10, np.nan),
                      np.linspace(198, 139, 13), np.full(13, np.nan)]
        active = (times >= 0.12) & (times < 0.88)
        _, second = syllable_spans([0.67, 0.91], times, pitch, active)
        self.assertGreaterEqual(second[0], 0.53)
        self.assertLess(second[0], 0.64)


class ReferenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        runtime = Path(os.environ.get("LOCALAPPDATA", "")) / "QuizApp" / "Pronunciation"
        if not (runtime / "upstream" / "src").is_dir():
            raise unittest.SkipTest("local Mandarin lexicon unavailable")
        with patch.object(sys, "argv", [__file__, str(runtime)]):
            from assess import MandarinAssessor, asr_matches, sentence_score
        cls.assessor = MandarinAssessor()
        cls.asr_matches = staticmethod(asr_matches)
        cls.score = staticmethod(sentence_score)

    def test_sentence_bounds_do_not_turn_unknowns_into_confirmed_matches(self):
        full = [True] * 5
        result = self.score(full, full, [1, 1, None, 1, 1], full, 10, 0, True, 4)
        self.assertIsNone(result["total_score"])
        self.assertEqual((result["score_lower"], result["score_upper"], result["estimated_score"]), (95, 100, 98))
        sparse = self.score(full, full, [1, None, None, None, None], full, 10, 0, True, 1)
        self.assertNotIn("estimated_score", sparse)
        self.assertEqual((sparse["score_lower"], sparse["score_upper"]), (80, 100))
        silent = self.score(full, full, [None] * 5, full, 10, 0, True, 0)
        self.assertIsNone(silent["total_score"])
        self.assertNotIn("estimated_score", silent)
        self.assertNotIn("score_lower", silent)
        uncertain = [True, None, None, None, True]
        self.assertNotIn("score_lower", self.score(uncertain, uncertain, full, uncertain, 10, 0, True, 2))

    def test_sentence_penalties_apply_once_and_grow_with_repetitions(self):
        full = [True] * 5
        for extra, expected in [(0, 100), (1, 85), (2, 74)]:
            result = self.score(full, full, full, full, 10, extra, False, 5)
            self.assertEqual(result["total_score"], expected)
        short = [True] * 4 + [False]
        self.assertEqual(self.score(short, short, short, short, 10, 0, False, 4)["total_score"], 82)
        partial = self.score(full, full, [1, 1, None, 1, 1], full, 10, 1, True, 4)
        self.assertEqual((partial["score_lower"], partial["score_upper"]), (80, 85))
        long = [True] * 25
        self.assertEqual(self.score(long, long, long, long, 10, 1, False, 25)["total_score"], 88)

    def test_written_suffix_attaches_to_previous_syllable(self):
        for hanzi, pinyin, expected in [
            ("这儿", "zhèr", [("这儿", "zher4")]),
            ("面条儿", "mian4 tiao2r", [("面", "mian4"), ("条儿", "tiaor2")]),
            ("有点儿水", "yǒudiǎnr shuǐ", [("有", "you3"), ("点儿", "dianr3"), ("水", "shui3")]),
            ("这儿", "zher", [("这儿", "zher4")]),
        ]:
            with self.subTest(pinyin=pinyin):
                reference = self.assessor.reference(hanzi, pinyin)
                self.assertEqual([row[:2] for row in reference], expected)

    def test_independent_er_keeps_its_syllable(self):
        reference = self.assessor.reference("女儿", "nǚ’ér")
        self.assertEqual([row[:2] for row in reference], [("女", "nv3"), ("儿", "er2")])

    def test_transcript_indices_follow_syllables_after_rhotic_suffix(self):
        reference = self.assessor.reference("这儿有水", "zhèr yǒu shuǐ")
        self.assertEqual(self.asr_matches(reference, ["这儿有水"]), {0, 1, 2})
        self.assertEqual(self.asr_matches(reference, ["儿有水"]), {1, 2})

    def test_bundled_recordings_and_incorrect_targets(self):
        from assess import ROOT

        audio = Path(__file__).resolve().parent.parent / "Assets" / "Hsk30" / "ReferenceAudio"
        if not (ROOT / "model" / "base.pt").is_file() or not (audio / "3.wav").is_file():
            self.skipTest("local model or bundled audio unavailable")
        cases = [
            (3, "爸爸", "bàba", None), (123, "妹妹", "mèimei", None),
            (48, "儿子", "érzi", "ézi"), (153, "女儿", "nǚér", "nǚ’é"),
            (125, "米饭", "mǐfàn", None), (221, "我", "wǒ", "wò"),
            (192, "水", "shuǐ", "shuí"), (159, "苹果", "píngguǒ", None),
            (16, "菜", "cài", "cǎi"), (127, "面条儿", "miàntiáor", None),
        ]
        with tempfile.TemporaryDirectory() as directory:
            cleaned = Path(directory) / "clean.wav"
            for number, hanzi, pinyin, wrong in cases:
                with self.subTest(hanzi=hanzi):
                    raw = audio / f"{number}.wav"
                    prep = prepare_recording(raw, cleaned)
                    self.assertEqual(prep["status"], "ok")
                    request = {
                        "wav_path": str(cleaned), "original_wav_path": str(raw), "prepared": True,
                        "trim_start_seconds": prep.get("trim_start_seconds", 0),
                        "hanzi": hanzi, "pinyin": pinyin,
                    }
                    result = self.assessor.assess(request, lambda stage: None)
                    self.assertEqual(result["status"], "ok")
                    self.assertIsNotNone(result["total_score"])
                    self.assertTrue(all(row["outcome"] == "match" for row in result["syllables"]))
                    if wrong:
                        result = self.assessor.assess(request | {"pinyin": wrong}, lambda stage: None)
                        self.assertTrue(any(row["outcome"] != "match" for row in result["syllables"]))


if __name__ == "__main__":
    torch.set_num_threads(2)
    unittest.main()
