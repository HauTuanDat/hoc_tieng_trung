import os
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
import soundfile as sf
import torch
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt

from acoustics import grade_lexical_tone, grade_neutral_tone, pitch_contour, syllable_spans, sentence_prosody, naturalness
from recording import playback_audio, prepare_recording, read_recording
from benchmark_filter import measure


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

    def test_playback_preserves_low_voice_and_quiet_onset(self):
        times = np.arange(self.rate) / self.rate
        samples = np.where(times < .15, .015 * np.sin(2 * np.pi * 3000 * times),
                           .20 * np.sin(2 * np.pi * 105 * times)).astype(np.float32)
        original = samples.copy()
        replay = playback_audio(samples, self.rate, False)
        np.testing.assert_array_equal(samples, original)
        self.assertLessEqual(np.max(np.abs(replay)), .461)
        np.testing.assert_allclose(replay / np.max(np.abs(replay)), original / .2, atol=1e-5)

    def test_steady_noise_reduction_for_both_outputs(self):
        audio = Path(__file__).resolve().parent.parent / "Assets" / "Hsk30" / "ReferenceAudio"
        rng = np.random.default_rng(576)
        reference = self.raw.with_name("reference.wav")
        playback = self.raw.with_name("replay.wav")
        # 水, 茶, 菜 and 喝 have relatively soft or unvoiced onsets.
        for number in (192, 17, 16, 77):
            word, rate = sf.read(audio / f"{number}.wav")
            word = resample_poly(word, self.rate, rate)
            word *= .42 / np.max(np.abs(word))
            sf.write(reference, word, self.rate)
            for kind in ("fan", "white"):
                with self.subTest(word=number, noise=kind):
                    noise = rng.standard_normal(len(word))
                    if kind == "fan":
                        noise = sosfiltfilt(butter(3, (110, 1800), btype="bandpass",
                                                  fs=self.rate, output="sos"), noise)
                    noise *= np.linalg.norm(word) / (np.sqrt(10) * np.linalg.norm(noise))
                    sf.write(self.raw, word + noise, self.rate)
                    prep = prepare_recording(self.raw, self.cleaned, playback)
                    self.assertTrue(prep.get("playback_ready"), prep)
                    quality = measure(reference, self.raw, self.cleaned, playback, prep["trim_start_seconds"])
                    self.assertGreater(quality["retained_percent"], 99)
                    for output in ("voice_asr", "voice_replay"):
                        self.assertGreater(quality[output], quality["voice_raw"] + 1, quality)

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
    def test_short_pitch_recovery_needs_periodic_audio(self):
        from acoustics import recover_short_pitch
        times = np.arange(1600) / 16000
        contour = recover_short_pitch(.002 * np.sin(2 * np.pi * 180 * times), 16000, (0, .1))
        self.assertIsNotNone(contour)
        self.assertLess(np.ptp(contour), .5)
        self.assertIsNone(recover_short_pitch(np.zeros_like(times), 16000, (0, .1)))

    def test_particle_needs_more_than_short_duration_when_loud_and_inflected(self):
        falling = np.array([4, 3, 2, 1, 0])
        self.assertIsNone(grade_neutral_tone(falling, 4, 20, 9, 0, 5, relative_db=2)[0])
        self.assertEqual(grade_neutral_tone(np.zeros(5), 1, 20, 15, 0, 5, relative_db=-6)[1], "close")
        self.assertNotEqual(grade_neutral_tone(np.zeros(5), 1, 20, 15, 0, 5, relative_db=0)[1], "close")

    def test_sentence_prosody_tracks_focus_and_falling_question_without_penalty(self):
        times = np.arange(100) / 100
        spans = [(0, .2), (.2, .6), (.6, .8), (.8, 1)]
        signal = np.ones(16000) * .04
        signal[3200:9600] *= 3
        contours = [np.zeros(5), np.ones(5) * 4, np.zeros(5), np.linspace(1, -2, 5)]
        labels = dict(enumerate("你喜欢吗"))
        data, penalty = sentence_prosody(signal, 16000, times, np.ones(100), spans, contours, labels, "你喜欢吗？”")
        self.assertEqual((data["kind"], data["prominent"], data["ending_change"]), ("question", "喜", -3))
        self.assertEqual(penalty, 0)
        data, penalty = sentence_prosody(np.ones(16000), 16000, times, np.ones(100), spans,
                                         [np.zeros(5)] * 4, labels, "太好了！")
        self.assertEqual(data["kind"], "exclamation")
        self.assertTrue(data["flat"])
        self.assertGreater(penalty, 0)
        self.assertNotIn("prominent", data)
        data, penalty = sentence_prosody(signal, 16000, times, np.ones(100), spans, contours, {0: "你", 1: "喜"}, "你喜欢吗？")
        self.assertNotIn("ending_change", data)
        self.assertEqual(penalty, 0)

    def test_relative_pause_and_pitch_coverage_at_three_rates(self):
        for frames in (14, 23, 35):
            gap = frames // 2
            step = frames + gap
            times = np.arange(4 * step) / 100
            active = np.arange(len(times)) % step < frames
            pitch = np.where(active, 160., np.nan)
            spans = syllable_spans([(i * step + frames / 2) / 100 for i in range(4)], times, pitch, active, sentence=True)
            self.assertEqual(sum(pitch_contour(times, pitch, span) is not None for span in spans), 4)
            self.assertEqual(naturalness(times, active, spans, set(), sentence=True)[1], "steady_pace")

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

    def test_phonemes_are_reused_only_once_for_the_same_recording(self):
        assessor = self.assessor
        request = {"wav_path": "word.wav", "prepared": True, "phoneme_key": "first"}
        with patch("assess.read_recording", return_value=("ok", np.zeros(1600), 16000)), \
                patch.object(assessor, "model", object()), \
                patch.object(assessor, "recognize", return_value=([], None)) as recognize:
            assessor.prepare_phonemes({"wav_path": "word.wav", "prepare_phonemes": "first"})
            assessor.assess(request, lambda _: None)
            self.assertEqual(recognize.call_count, 1)
            assessor.assess(request, lambda _: None)
            self.assertEqual(recognize.call_count, 2)
            for changed in ({"phoneme_key": "second"}, {"wav_path": "sentence.wav"}):
                assessor.prepare_phonemes({"wav_path": "word.wav", "prepare_phonemes": "first"})
                recognize.reset_mock()
                assessor.assess({**request, **changed}, lambda _: None)
                recognize.assert_called_once()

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
        disputed = self.score(full, full, full, full, 10, 0, True, 5, possible_extra=1)
        self.assertEqual((disputed["score_lower"], disputed["score_upper"]), (85, 100))
        self.assertIsNone(disputed["total_score"])
        self.assertEqual(disputed["extra_penalty"], 0)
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

    def test_connected_readings_respect_context_and_punctuation(self):
        for text, written, index, tones in [
            ("我很好", "wǒ hén hǎo", 0, {2, 3}), ("我很好", "wǒ hén hǎo", 1, {2, 3}),
            ("我，很好", "wǒ, hěn hǎo", 0, {3}), ("第一名", "", 1, {1}),
            ("一九九一", "", 0, {1}), ("一个", "yī ge", 0, {1, 2}),
            ("一杯", "yī bēi", 0, {1, 4}), ("看一看", "", 1, {1, 2, 5}),
            ("好不好", "", 1, {4, 5}), ("不是", "bù shì", 0, {2, 4}),
            ("不，好", "bù, hǎo", 0, {4}), ("的确", "", 0, {2}),
            ("了解", "", 0, {2, 3}), ("着急", "", 0, {2}),
            ("我的书", "", 1, {5}), ("我买了", "", 2, {5}), ("看着我", "", 1, {5})
        ]:
            with self.subTest(text=text, index=index):
                self.assertEqual(set(self.assessor.reference(text, written)[index][3]), tones)

    def test_weak_tail_requires_two_decodes_and_preserves_repetitions(self):
        m = self.assessor
        prediction = [("a", .96, .1), ("b", .95, .3), ("c", .6, .65)]
        with patch("assess.Sound") as sound, patch.object(m, "transcript_agreements", return_value=[1]), \
                patch.object(m, "recognize") as decode:
            sound.return_value.lengthen.return_value.values = np.ones((1, 1600))
            def check(tokens, text="你好"):
                return m.transient_tail(np.ones(1600), 16000, tokens, [text], .60, 0)
            decode.return_value = (prediction[:-1], None)
            self.assertTrue(check(prediction))
            self.assertEqual(decode.call_count, 2)
            self.assertFalse(check(prediction, "你好啊"))
            self.assertFalse(check(prediction[:-1] + [("b", .6, .65)]))
            self.assertFalse(check(prediction[:-1] + [("c", .98, .65)]))
            self.assertFalse(check(prediction[:-1] + [("c", .6, .45)]))
            decode.side_effect = [(prediction[:-1], None), (prediction, None)]
            self.assertFalse(check(prediction))

    def test_particle_recheck_needs_original_audio_support_and_matching_neighbours(self):
        m = self.assessor
        ref = m.reference("买了书", "mǎi le shū")
        base = ref[1][2]
        neutral = next(m.tokens[k] for k in m.base_tokens[base] if m.tones.get(m.tokens[k]) == 5)
        predicted = [(ref[0][2], .9, .0125), ("other", .65, .0725), (ref[2][2], .9, .1325)]
        alternate = [predicted[0], (neutral, .8, .085), predicted[2]]
        probs = torch.zeros(3, len(m.token_ids))
        def check(support):
            return m.check_sentence_tokens(np.ones(1600), 16000, predicted, probs, ref, support)
        with patch("assess.Sound") as sound, patch.object(m, "frame_seconds", .06, create=True), \
                patch.object(m, "recognize", return_value=(alternate, None)):
            sound.return_value.lengthen.return_value.values = np.ones((1, 1600))
            self.assertFalse(check({1})[1])
            probs[1, m.token_ids[neutral]] = .25
            self.assertFalse(check(set())[1])
            revised, checked = check({1})
            self.assertEqual(checked, {1})
            self.assertEqual(revised[1], (neutral, .8, predicted[1][2]))
            alternate[0] = ("changed", .9, .01)
            self.assertFalse(check({1})[1])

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
        known = {number for number, *_ in cases}
        for number, word, reading in re.findall(r"\| (\d+)\.wav \| (.*?) \| (.*?) \|",
                                                 (audio / "NOTICE.md").read_text(encoding="utf8")):
            if int(number) not in known:
                cases.append((int(number), word, reading, None))
        cases.append((8, "包子", "bāozi", None))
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
                    if len(result["syllables"]) == 1:
                        self.assertEqual(result["scores"]["naturalness"]["targets"], 0)
                        self.assertIsNone(result["pace_feedback"])
                    if number == 221:
                        self.assertEqual(result["scores"]["initials"]["targets"], 0)
                    if number == 127:
                        self.assertIn(result["syllables"][-1]["rhotic"], ("supported", "weak", "uncertain"))
                    if number == 86:
                        signal, rate = sf.read(raw)
                        quiet = Path(directory) / "soft.wav"
                        sf.write(quiet, signal * (.003 / np.max(np.abs(signal))), rate)
                        self.assertEqual(prepare_recording(quiet, cleaned)["status"], "ok")
                        soft = self.assessor.assess(request | {"original_wav_path": str(quiet)}, lambda _: None)
                        self.assertEqual(soft["syllables"][0]["outcome"], "match")
                    if wrong:
                        result = self.assessor.assess(request | {"pinyin": wrong}, lambda stage: None)
                        self.assertTrue(any(row["outcome"] != "match" for row in result["syllables"]))
                        if number in (16, 192, 221):
                            self.assertEqual(result["syllables"][0]["outcome"], "tone_mismatch")
                            self.assertLessEqual(result["total_score"], 69)

    def test_catalog_references_and_alternative_readings(self):
        m = self.assessor
        root = Path(__file__).resolve().parent.parent / "Assets" / "Hsk30"
        for level in range(1, 7):
            items = json.loads((root / f"hsk30-words-{level}.json").read_text(encoding="utf8"))["items"]
            for item in items:
                readings = [d["pinyin"] for d in item["official_definitions"] if d["pinyin"]]
                readings = readings or [d["pinyin"] for d in item["full_definitions"] if d["pinyin"]][:1]
                self.assertTrue(m.word_reference(item["word"], " / ".join(readings), []), item["word"])
        for hanzi, alternatives, reading in [("熟", "shú / shóu", "shóu"), ("熟", "shú / shóu", "shú"),
                                              ("谁", "shéi / shuí", "shuí")]:
            row = m.reference(hanzi, reading)[0]
            token = next(m.tokens[k] for k in m.base_tokens[row[2]] if m.tones.get(m.tokens[k]) == 2)
            self.assertEqual(m.word_reference(hanzi, alternatives, [(token, .99, .1)])[0], row)
        for word, reading in [("丢", "diū"), ("丢失", "diūshī"), ("嗯", "gǹ"), ("谁", "shéi")]:
            self.assertTrue(m.reference(word, reading)[0][2].startswith("reference/"))

    def test_word_partial_credit_and_tone_limit(self):
        from assess import segment_credit, word_score, criterion
        self.assertEqual(segment_credit("zh", "z", True), .5)
        self.assertEqual(segment_credit("ang", "an", False), .5)
        self.assertEqual(segment_credit("b", "sh", True), 0)
        scores = {"known": criterion([1], 90), "unused": criterion([], 10)}
        self.assertEqual(word_score(scores, [{"outcome": "match"}])["total_score"], 100)
        self.assertEqual(word_score(scores, [{"outcome": "tone_mismatch", "tone_feedback": "different"}])["total_score"], 69)
        self.assertIsNone(word_score(scores, [{"outcome": "uncertain"}])["total_score"])


if __name__ == "__main__":
    torch.set_num_threads(2)
    unittest.main()
