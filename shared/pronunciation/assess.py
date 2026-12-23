"""Local Mandarin IPA inference. Read JSON requests from stdin and reply on stdout."""

import json
import os
import re
import sys
import traceback
import unicodedata
from contextlib import redirect_stdout
from pathlib import Path

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"

ROOT = Path(sys.argv[1])
UPSTREAM = ROOT / "upstream"
sys.path.insert(0, str(UPSTREAM / "src"))

with redirect_stdout(sys.stderr):
    import numpy as np
    import torch
    import torchaudio
    import yaml
    from parselmouth import Sound, PraatError
    from pypinyin import Style, lazy_pinyin
    from pypinyin.contrib.tone_convert import to_tone, to_tone3
    from acoustics import (grade_lexical_tone, grade_neutral_tone, measure_audio, naturalness, pitch_contour,
                           recover_short_pitch, rhotic_suffix, sentence_prosody, syllable_spans,
                           transcription_tone_fits, vowel_rhoticity)
    from recording import prepare_recording, read_recording, reduce_noise
    from converter import SCHEME_UNT_PHESOCA_NARROW, is_cjk, load_converter_data
    from utils import compat_remap_state, levenshtein_align, load_vocab


# Both the bundled voice detector and the IPA decoder run on the CPU.
torch.set_num_threads(min(4, os.cpu_count() or 1))


MIN_TOKEN_CONFIDENCE = 0.5
TONE_LETTERS = "˥˦˧˨˩"
TONE_MARKS = "\u0304\u0301\u030c\u0300"
INITIALS = ("zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h",
            "j", "q", "x", "r", "z", "c", "s")


def has_confident_syllable(prediction):
    return any(confidence >= MIN_TOKEN_CONFIDENCE and not token.startswith("<")
               for token, confidence, _ in prediction)


def pinyin_parts(syllable):
    if syllable == "gn":
        return "", "ng"
    initial = next((initial for initial in INITIALS if syllable.startswith(initial)), "")
    final = syllable[len(initial):]
    if syllable.startswith("y"):
        final = ("v" + syllable[2:] if syllable.startswith("yu") else
                 syllable[1:] if syllable.startswith("yi") else "i" + syllable[1:])
    if syllable.startswith("w"):
        final = syllable[1:] if syllable.startswith("wu") else "u" + syllable[1:]
    if initial in ("j", "q", "x") and final.startswith("u"):
        final = "v" + final[1:]
    if final == "i" and initial in ("z", "c", "s", "zh", "ch", "sh", "r"):
        final = "apical" if len(initial) == 1 and initial != "r" else "retroflex"
    final = {"iu": "iou", "ui": "uei", "un": "uen", "vn": "ün", "v": "ü", "ve": "üe",
             "van": "üan"}.get(final, final)
    return initial, final


def parse_written_pinyin(text, characters, fallback, lexicon):
    """Split Pinyin, leaving an empty slot for 儿 when it is written as a suffix."""
    normalized = unicodedata.normalize("NFC", text.lower().replace("u:", "ü"))
    groups = re.findall(r"[a-züêāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹḿ0-5]+", normalized)
    if not groups:
        return fallback
    candidates = {}
    offset = 0
    for group in groups:
        for start in range(len(group)):
            options = []
            for end in range(start + 1, min(len(group), start + 7) + 1):
                part = group[start:end]
                # A trailing -r belongs to the previous syllable. In ér, the
                # r is already part of the independent syllable in the lexicon.
                suffix = part.endswith("r") and to_tone3(part, neutral_tone_with_five=True)[:-1] != "er"
                base_text = part[:-1] if suffix else part
                plain = unicodedata.normalize("NFD", base_text)
                marks = sum(character in TONE_MARKS or character.isdigit() for character in plain)
                if marks > 1 or any(character.isdigit() for character in base_text[:-1]):
                    continue
                value = to_tone3(base_text, neutral_tone_with_five=True)
                if value.endswith("0"):
                    value = value[:-1] + "5"
                if value[:-1] in lexicon["py2ipa"]:
                    options.append((offset + end, value, suffix))
            candidates[offset + start] = options
        offset += len(group)

    paths = [{} for _ in range(len(characters) + 1)]
    paths[0][0] = (0, [])
    for index, character in enumerate(characters):
        common = {value[:-1] for value in lexicon["char2py"].get(character, [])}
        base = fallback[index][:-1] if len(fallback) == len(characters) else ""
        can_attach_suffix = index + 1 < len(characters) and characters[index + 1] in "儿兒"
        for start, (score, values) in paths[index].items():
            for end, value, suffix in candidates.get(start, []):
                if suffix and not can_attach_suffix:
                    continue
                spelling = value[:-1]
                fit = score + (3 if spelling == base else 2 if spelling in common else 0)
                next_paths = paths[index + (2 if suffix else 1)]
                if end not in next_paths or fit > next_paths[end][0]:
                    next_paths[end] = fit, values + ([spelling + "r" + value[-1], ""] if suffix else [value])
    if offset not in paths[-1]:
        return fallback

    written = paths[-1][offset][1]
    if len(fallback) == len(written) and not any(character in TONE_MARKS or character.isdigit()
                                                 for character in unicodedata.normalize("NFD", normalized)):
        for index, (value, known) in enumerate(zip(written, fallback)):
            if value[:-1] == known[:-1]:
                written[index] = known
            elif value.endswith("r5") and value[:-2] == known[:-1]:
                written[index] = value[:-1] + known[-1]
    return written


def criterion(values, maximum, extra=0):
    measured = [value for value in values if value is not None]
    score = None
    if measured and len(measured) * 2 >= len(values):
        score = int(maximum * sum(measured) / (len(measured) + extra) + 0.5)
    return {"score": score, "maximum": maximum, "evaluated": len(measured), "targets": len(values)}


def segment_credit(expected, actual, initial):
    if expected == actual:
        return 1.0
    pairs = (("b", "p"), ("d", "t"), ("g", "k"), ("j", "q"), ("z", "c"), ("zh", "ch"),
             ("z", "zh"), ("c", "ch"), ("s", "sh"), ("n", "l")) if initial else (
             ("an", "ang"), ("en", "eng"), ("in", "ing"), ("ian", "iang"), ("uan", "uang"),
             ("u", "ü"), ("e", "er"), ("apical", "retroflex"))
    return .5 if (expected, actual) in pairs or (actual, expected) in pairs else 0.0


def word_score(scores, rows):
    applicable = [item for item in scores.values() if item["targets"]]
    if any(item["score"] is None or item["evaluated"] < item["targets"] for item in applicable):
        return dict(total_score=None)
    if any(row["outcome"] in ("uncertain", "model_disagreement", "tone_uncertain") for row in rows):
        return dict(total_score=None)
    total = round(100 * sum(item["score"] for item in applicable) / sum(item["maximum"] for item in applicable))
    wrong_tone = any(row.get("tone_feedback") in ("different", "partial") for row in rows)
    return dict(total_score=min(total, 69) if wrong_tone else total, tone_cap=wrong_tone and total > 69)


def sentence_score(initials, finals, tones, syllables, rhythm, extra, unresolved, measured_tones, possible_extra=0):
    """Bound the total by assigning unknown observations zero or full credit.

    Missing speech is a known zero. Unknown speech stays unknown in the rows.
    Only publish a midpoint when the segment and tone evidence is substantial.
    """
    n = len(syllables)
    def deduction(count):
        return min(90, max(12 + 4 * (count - 1), round(90 * count / (n + count)))) if count else 0

    penalty = deduction(extra)
    result = dict(total_score=None, extra_penalty=penalty)
    if not measured_tones or rhythm is None or sum(x is not None for x in syllables) * 3 < 2 * n:
        return result
    parts = [(initials, 20), (finals, 20), (tones, 25), (syllables, 25)]

    def bound(unknown):
        points = sum(int(weight * sum(unknown if x is None else x for x in values) / n + 0.5)
                     for values, weight in parts)
        return max(0, points + rhythm - penalty)

    low, high = max(0, bound(0) - (deduction(extra + possible_extra) - penalty)), bound(1)
    if not possible_extra and not unresolved and all(None not in values for values, _ in parts):
        result["total_score"] = low
    else:
        result.update(score_lower=low, score_upper=high)
        if sum(x is not None for x in tones) * 3 >= n and high - low <= 20:
            result["estimated_score"] = (low + high + 1) // 2
    return result


def asr_characters(text):
    return [ch for ch in unicodedata.normalize("NFKC", text).translate(str.maketrans("0123456789", "零一二三四五六七八九"))
            if is_cjk(ch) or ch.isalnum()]


def asr_matches(reference, transcripts):
    """Find text support without treating ASR's choice of character as acoustic proof."""
    expected, targets = [], {}
    for index, row in enumerate(reference):
        targets[len(expected)] = index
        expected.extend(row[0])
    return {targets[character_index] for transcript in transcripts if transcript
            for operation, _, character_index in levenshtein_align(asr_characters(transcript), expected)
            if operation == "match" and character_index in targets}


def transcript_models(candidates):
    grouped = {}
    for candidate in candidates:
        text, model = (candidate, None) if isinstance(candidate, str) else (candidate["text"], candidate["model"])
        key = "".join(asr_characters(text))
        if key:
            grouped.setdefault(key, (text, set()))[1].add(model)
    return list(grouped.values())


class MandarinAssessor:
    def __init__(self):
        self.model = None
        self.pending_phonemes = None
        self.lexicon = load_converter_data()
        # Keep out-of-vocabulary readings distinct. These markers are reference
        # keys only, never decoder tokens or proof that the learner said them.
        for spelling in ("diu", "shei", "gn"):
            self.lexicon["py2ipa"].setdefault(spelling, {SCHEME_UNT_PHESOCA_NARROW: "reference/" + spelling})
        vocab = UPSTREAM / "vocab"
        self.token_ids, self.tokens = load_vocab(vocab / "vocab_mandarin_ipa_combined.json")
        self.tones = json.loads((vocab / "vocab_mandarin_ipa_tone_combined.json").read_text(encoding="utf-8"))
        self.spellings = {}
        for spelling, variants in self.lexicon["py2ipa"].items():
            ipa = variants[SCHEME_UNT_PHESOCA_NARROW]
            self.spellings.setdefault(ipa, []).append(spelling)
        self.base_tokens = {}
        for token, index in self.token_ids.items():
            base = token.rstrip(TONE_LETTERS)
            if base in self.spellings:
                self.base_tokens.setdefault(base, []).append(index)

    def load_model(self):
        from importlib import metadata, util

        # The pinned package initializer recursively imports every training and
        # inference plugin. This standalone worker only uses two concrete classes.
        if "funasr" not in sys.modules and metadata.version("funasr") == "1.4.16":
            spec = util.find_spec("funasr")
            sys.modules["funasr"] = util.module_from_spec(spec)
        from funasr.frontends.wav_frontend import WavFrontend
        from funasr.models.sense_voice.model import SenseVoiceEncoderSmall

        base = ROOT / "sensevoice"
        config = yaml.safe_load((base / "config.yaml").read_text(encoding="utf-8"))
        config["frontend_conf"].update(cmvn_file=str(base / "am.mvn"), dither=0.0)
        self.frame_seconds = config["frontend_conf"]["frame_shift"] * config["frontend_conf"]["lfr_n"] / 1000
        network = torch.nn.Module()
        network.frontend = WavFrontend(**config["frontend_conf"])
        with torch.device("meta"):
            network.encoder = SenseVoiceEncoderSmall(input_size=network.frontend.output_size(), **config["encoder_conf"])
            network.ctc_head = torch.nn.Sequential(
                torch.nn.Linear(512, 512), torch.nn.ReLU(), torch.nn.Dropout(0.1),
                torch.nn.Linear(512, len(self.token_ids)),
            )
        checkpoint = torch.load(ROOT / "model" / "base.pt", map_location="cpu", weights_only=True, mmap=True)
        state = compat_remap_state(checkpoint.get("model_state_dict", checkpoint))
        encoder_weights = {key.removeprefix("sense_voice.encoder."): value for key, value in state.items()
                           if key.startswith("sense_voice.encoder.")}
        head_weights = {key.removeprefix("ctc_head."): value for key, value in state.items() if key.startswith("ctc_head.")}
        network.encoder.load_state_dict(encoder_weights, strict=True, assign=True)
        network.ctc_head.load_state_dict(head_weights, strict=True, assign=True)
        self.model = network.eval()

    def isolate_sample(self, request):
        """Extract only the requested word from a locally synthesized context phrase."""
        import soundfile as sf
        status, samples, rate = read_recording(request["wav_path"])
        if status != "ok":
            return {"status": status}
        context = "".join(c for c in request["context"] if is_cjk(c))
        word = request["hanzi"]
        start = context.find(word)
        reference = self.reference(word, request["pinyin"])
        prediction, _ = self.recognize(samples, rate)
        if start < 0 or not reference or len(prediction) != len(context) or len(reference) != len(word):
            return {"status": "uncertain"}
        end = start + len(word)
        if any(token.rstrip(TONE_LETTERS) != row[2] or confidence < .45
               for (token, confidence, _), row in zip(prediction[start:end], reference)):
            return {"status": "uncertain"}
        times, pitch, active = measure_audio(samples, rate)
        spans = syllable_spans([at for _, _, at in prediction], times, pitch, active, sentence=True)
        if not spans:
            return {"status": "uncertain"}
        lo = 0 if start == 0 else round(spans[start][0] * rate)
        hi = len(samples) if end == len(context) else round(spans[end - 1][1] * rate)
        # Re-decode the actual cut. A boundary between connected vowels can
        # leave part of a neighbouring syllable, especially before 一.
        best, quality = None, -1
        for shift in (0, -.04, .04, -.08, .08, -.12, .12):
            delta = round(shift * rate)
            left = max(0, lo - delta) if start else lo
            right = min(len(samples), hi + delta) if end < len(context) else hi
            if right - left < rate * .08:
                continue
            clip = samples[left:right].copy()
            fade = np.linspace(0, 1, round(.005 * rate))
            clip[:len(fade)] *= fade
            clip[-len(fade):] *= fade[::-1]
            clip = np.pad(clip, round(.12 * rate))
            decoded, _ = self.recognize(clip, rate)
            if len(decoded) != len(reference) or any(token.rstrip(TONE_LETTERS) != row[2] or confidence < .45
                    for (token, confidence, _), row in zip(decoded, reference)):
                continue
            tones_ok = all(self.tones.get(token) in row[3] for (token, _, _), row in zip(decoded, reference))
            if not tones_ok:
                continue
            score = min(c for _, c, _ in decoded) - abs(shift)
            if score > quality:
                best, quality = clip, score
            if score >= .75:
                break
        if best is None:
            return {"status": "uncertain"}
        sf.write(request["isolated_path"], best, rate, subtype="PCM_16")
        return {"status": "ok"}

    def word_reference(self, hanzi, pinyin, prediction):
        choices = [self.reference(hanzi, part.strip()) for part in re.split(r"[/／]", pinyin)]
        choices = [choice for choice in choices if choice]
        if not choices:
            return []
        def fit(choice):
            score = -abs(len(choice) - len(prediction)) * 3
            for (_, value, base, tones, _), (token, confidence, _) in zip(choice, prediction):
                observed = token.rstrip(TONE_LETTERS)
                score += confidence * (4 * (base == observed) + (self.tones.get(token) in tones))
                expected = pinyin_parts(value[:-1])
                score += confidence * max((sum(x == y for x, y in zip(expected, pinyin_parts(s)))
                                           for s in self.spellings.get(observed, [])), default=0)
            return score
        return max(choices, key=fit)

    def reference(self, hanzi, pinyin):
        characters = [(position, character) for position, character in enumerate(hanzi) if is_cjk(character)]
        if not characters:
            return []

        fallback = lazy_pinyin(hanzi, style=Style.TONE3, neutral_tone_with_five=True, errors="ignore")
        pinyin_ipa = self.lexicon["py2ipa"]
        written = parse_written_pinyin(pinyin, [character for _, character in characters], fallback, self.lexicon)

        if len(written) != len(characters):
            return []

        # A lesson may spell sandhi on the surface (ní hǎo) or use dictionary
        # tones. Recover underlying thirds backwards through each unbroken run.
        thirds = set()
        for i in reversed(range(len(written))):
            pos, char = characters[i]
            value = written[i]
            if value.endswith("3"):
                thirds.add(i)
            elif (value.endswith("2") and i + 1 in thirds
                  and not hanzi[pos + 1:characters[i + 1][0]].strip()
                  and value[:-1] + "3" in self.lexicon["char2py"].get(char, [])):
                thirds.add(i)

        syllables = []
        for index, ((position, character), value) in enumerate(zip(characters, written)):
            if not value:
                continue
            suffix = index + 1 < len(written) and not written[index + 1]
            spelling = value[:-2] if suffix else value[:-1]
            if value[-1] not in "12345" or spelling not in pinyin_ipa:
                return []
            tone = int(value[-1])
            accepted = [tone]
            last_index = index + int(suffix)
            next_index = last_index + 1
            if suffix:
                suffix_position, suffix_character = characters[last_index]
                if suffix_position != position + 1:
                    return []
                character += suffix_character
                position = suffix_position
            pause_after = next_index == len(written) or bool(hanzi[position + 1:characters[next_index][0]].strip())
            following = "" if pause_after else written[next_index][-1:]
            previous = (characters[index - 1][1] if index and
                        not hanzi[characters[index - 1][0] + 1:position].strip() else None)
            next_char = None if pause_after else characters[next_index][1]
            repeated = previous is not None and previous == next_char
            if index in thirds and next_index in thirds and not pause_after:
                accepted = [3, 2]
            if character == "个" and previous is not None and value in ("ge4", "ge5"):
                accepted = [4, 5]
            if character == "不" and spelling == "bu":
                if following == "4" and tone == 4:
                    accepted = [4, 2]
                if repeated:
                    accepted = list(dict.fromkeys(accepted + [4, 5]))
            if character == "一" and spelling == "yi":
                digits = "零〇一二三四五六七八九"
                serial = next_char is not None and next_char in digits
                if previous == "第" or serial:
                    accepted, value = [1], "yi1"
                elif repeated and previous not in digits:
                    accepted = [1, 5, 2 if following == "4" else 4]
                elif following in ("1", "2", "3", "4") or next_char == "个":
                    surface = 2 if following == "4" or next_char == "个" else 4
                    accepted = [1, surface] if tone == 1 else [surface]
            if (character == "生" and value in ("sheng1", "sheng5") and index > 0
                    and written[index - 1] == "xue2" and hanzi[position - 1] == "学"):
                accepted.append(5 if tone == 1 else 1)
            syllables.append((character, value, pinyin_ipa[spelling][SCHEME_UNT_PHESOCA_NARROW], accepted, pause_after))
        return syllables

    def ensure_model(self):
        if self.model is None:
            self.load_model()

    @torch.inference_mode()
    def recognize(self, samples, sample_rate):
        self.ensure_model()
        waveform = torch.from_numpy(samples)
        if sample_rate != 16000:
            waveform = torchaudio.functional.resample(waveform, sample_rate, 16000)
        features, lengths = self.model.frontend(waveform.unsqueeze(0), torch.tensor([waveform.numel()]))
        encoded, lengths, *_ = self.model.encoder(features, lengths)
        logits = self.model.ctc_head(encoded[0, :int(lengths[0])]).softmax(dim=-1)
        probabilities, ids = logits.max(dim=-1)
        tokens, frame_counts = torch.unique_consecutive(ids, return_counts=True)
        groups = probabilities.split(frame_counts.tolist())
        prediction = []
        offset = 0
        for token, group in zip(tokens.tolist(), groups):
            if token != 0:
                peak = int(group.argmax())
                prediction.append((self.tokens[token], float(group[peak]), (offset + peak) * self.frame_seconds + 0.0125))
            offset += len(group)
        return prediction, logits

    def corroborated_token(self, probabilities, expected_base, anchor, competing_confidence):
        # Consult the same CTC neighbourhood without forcing the reference through
        # the decoder. The expected sound must already be a strong alternative.
        options = self.base_tokens.get(expected_base)
        if not options:
            return None
        center = round((anchor - 0.0125) / self.frame_seconds)
        first, last = max(0, center - 1), min(len(probabilities), center + 2)
        scores = probabilities[first:last, options]
        frame_confidence = scores.sum(dim=1)
        frame = int(frame_confidence.argmax())
        variant = int(scores[frame].argmax())
        confidence = float(scores[frame, variant])
        if confidence < MIN_TOKEN_CONFIDENCE or float(frame_confidence[frame]) < competing_confidence * 0.70:
            return None
        return self.tokens[options[variant]], confidence, anchor

    def corroborate_prediction(self, prediction, probabilities, options):
        """Use a sound alternative only if the waveform and both text models support it."""
        readings = {tuple(row[2] for row in self.reference(text, "")) for text, models in options
                    if len(models) >= 2}
        if len(readings) != 1 or not prediction:
            return prediction
        expected = next(iter(readings))
        if len(expected) != len(prediction):
            return prediction
        differences = [(index, base) for index, ((token, _, _), base) in enumerate(zip(prediction, expected))
                       if token.rstrip(TONE_LETTERS) != base]
        if len(differences) != 1:
            return prediction
        index, expected_base = differences[0]
        _, confidence, anchor = prediction[index]
        alternative = self.corroborated_token(probabilities, expected_base, anchor, confidence)
        if alternative is None:
            return prediction
        return prediction[:index] + [alternative] + prediction[index + 1:]

    def transient_tail(self, samples, rate, prediction, transcripts, last_active, offset):
        """Check a weak post-speech emission only when a shorter transcript exists.

        Do not use the lesson length as evidence. Keep repeated sounds, strong
        emissions, and disagreement about whether a tail was spoken.
        """
        if (len(prediction) < 3 or not transcripts or prediction[-1][1] >= 0.75
                or prediction[-1][2] - offset <= last_active):
            return False
        bases = [token.rstrip(TONE_LETTERS) for token, _, _ in prediction]
        shorter = [text for text in transcripts if len(asr_characters(text)) < len(prediction)]
        if not shorter or bases[-1] == bases[-2] or max(self.transcript_agreements(prediction[:-1], shorter)) < 1:
            return False
        for factor in (0.82, 1.18):
            try:
                adjusted = Sound(samples, rate).lengthen(minimum_pitch=65, maximum_pitch=550, factor=factor)
            except PraatError:
                return False
            alternate, _ = self.recognize(adjusted.values[0].astype(np.float32), rate)
            if ([token.rstrip(TONE_LETTERS) for token, _, _ in alternate] != bases[:-1]
                    or any(confidence < MIN_TOKEN_CONFIDENCE for _, confidence, _ in alternate)):
                return False
        return True

    def check_sentence_tokens(self, samples, rate, prediction, probabilities, reference, supported):
        """Re-decode ambiguous sounds at a different tempo, retaining original F0 and times."""
        bases = [token.rstrip(TONE_LETTERS) for token, _, _ in prediction]
        alignment = levenshtein_align(bases, [row[2] for row in reference])
        pending = {}
        for op, spoken, target in alignment:
            if op not in ("match", "sub") or target not in supported:
                continue
            char, reading, base, _, _ = reference[target]
            token, confidence, anchor = prediction[spoken]
            weak = op == "match" and 0.30 <= confidence < MIN_TOKEN_CONFIDENCE
            particle = (char, reading) in (("的", "de5"), ("了", "le5"), ("着", "zhe5"))
            if not weak and not (op == "sub" and particle and confidence < 0.80):
                continue
            ids = self.base_tokens.get(base, [])
            frame = round((anchor - 0.0125) / self.frame_seconds)
            if ids and float(probabilities[frame, ids].max()) >= 0.15:
                pending[spoken] = (base, weak)
        revised = list(prediction)
        checked = set()
        for factor in (1.18, 0.82):
            if not pending:
                break
            try:
                adjusted = Sound(samples, rate).lengthen(minimum_pitch=65, maximum_pitch=550, factor=factor)
            except PraatError:
                continue
            alternate, _ = self.recognize(adjusted.values[0].astype(np.float32), rate)
            if len(alternate) != len(prediction):
                continue
            other = [token.rstrip(TONE_LETTERS) for token, _, _ in alternate]
            for index, (base, weak) in list(pending.items()):
                token, confidence, at = alternate[index]
                if other[index] != base or confidence < (0.80 if weak else 0.55):
                    continue
                if weak and token != prediction[index][0]:
                    continue
                if not weak and self.tones.get(token) != 5:
                    continue
                if abs(at / factor - prediction[index][2]) > 0.15:
                    continue
                if any(other[j] != bases[j] for j in (index - 1, index + 1) if 0 <= j < len(bases)):
                    continue
                revised[index] = (token, confidence, prediction[index][2])
                checked.add(index)
                del pending[index]
        return revised, checked

    def differs_by_nasal_ending(self, observed_base, written_base):
        for observed in self.spellings.get(observed_base, []):
            for written in self.spellings.get(written_base, []):
                onset, final = pinyin_parts(observed)
                written_onset, written_final = pinyin_parts(written)
                if (onset == written_onset and final != written_final
                        and re.sub(r"n[g]?$", "", final) == re.sub(r"n[g]?$", "", written_final)):
                    return True
        return False

    def heard_pinyin(self, token):
        spellings = self.spellings.get(token.rstrip(TONE_LETTERS), [])
        tone = self.tones.get(token, 5)
        return "/".join(to_tone(f"{spelling}{tone}") for spelling in spellings)

    def transcript_agreements(self, prediction, transcripts):
        recognized = [token.rstrip(TONE_LETTERS) for token, confidence, _ in prediction
                      if confidence >= MIN_TOKEN_CONFIDENCE]
        pinyin_ipa = self.lexicon["py2ipa"]
        agreements = []
        for transcript in transcripts:
            syllables = lazy_pinyin("".join(asr_characters(transcript)), errors="ignore")
            alternatives = [pinyin_ipa[syllable][SCHEME_UNT_PHESOCA_NARROW]
                            for syllable in syllables if syllable in pinyin_ipa]
            if alternatives:
                alignment = levenshtein_align(recognized, alternatives)
                agreements.append(sum(op == "match" for op, _, _ in alignment) / len(alignment))
            else:
                agreements.append(0.0)
        return agreements

    def select_transcript(self, options, agreements, prediction, tone_fits=None, *, lesson_reference=None):
        if not options:
            return {}

        recognized = [index for index, (_, confidence, _) in enumerate(prediction)
                      if confidence >= MIN_TOKEN_CONFIDENCE]
        bases = [prediction[index][0].rstrip(TONE_LETTERS) for index in recognized]
        exact_consensus = any(agreement == 1 and len(models) >= 2
                              for (_, models), agreement in zip(options, agreements))
        ranks = []
        readings_by_option = {}
        tone_conflicts = set()
        for index, ((text, models), agreement) in enumerate(zip(options, agreements)):
            score = agreement + 0.09 * len(models)
            if tone_fits and agreement > 0:
                readings = self.reference("".join(asr_characters(text)), "")
                readings_by_option[index] = [(row[2], row[3]) for row in readings]
                alignment = levenshtein_align(bases, [row[2] for row in readings])
                tone_match = sum(max(tone_fits[recognized[spoken]][tone] for tone in readings[target][3])
                                 for operation, spoken, target in alignment if operation == "match")
                if alignment:
                    score += 0.34 * tone_match / len(alignment)
                for operation, spoken, target in alignment:
                    if operation == "match":
                        token, confidence, _ = prediction[recognized[spoken]]
                        if confidence >= 0.80 and self.tones.get(token) not in (None, *readings[target][3]):
                            tone_conflicts.add(index)
                differences = [(operation, spoken, target) for operation, spoken, target in alignment
                               if operation != "match"]
                if not exact_consensus and len(models) >= 2 and len(bases) >= 2 and len(differences) == 1:
                    operation, spoken, target = differences[0]
                    if operation == "sub" and self.differs_by_nasal_ending(bases[spoken], readings[target][2]):
                        # Multiple recognizers agree on the spelling and the one
                        # disputed coda is close. Keep that dispute in the grade.
                        score += 0.85
            ranks.append(score)

        ranked = sorted((index for index, agreement in enumerate(agreements)
                         if not recognized or agreement >= 0.5), key=ranks.__getitem__, reverse=True)
        if not ranked:
            return {"alternate_transcript": options[max(range(len(ranks)), key=ranks.__getitem__)][0],
                    "transcript_uncertain": True}
        best = ranked[0]
        used_lesson_spelling = False
        if lesson_reference and agreements[best] == 1 and best in readings_by_option:
            target_chars = [character for row in lesson_reference for character in row[0]]
            target_reading = [(row[2], row[3]) for row in lesson_reference]
            if readings_by_option[best] == target_reading:
                for index in ranked[1:]:
                    if (agreements[index] == 1 and readings_by_option.get(index) == target_reading
                            and asr_characters(options[index][0]) == target_chars):
                        # Both spellings were decoded and match the same Pinyin and tones.
                        ranked.remove(index)
                        ranked.insert(0, index)
                        best = index
                        used_lesson_spelling = True
                        break
        alternate = max((index for index in range(len(ranks)) if index != best),
                        key=ranks.__getitem__, default=None)
        close = alternate in ranked and abs(ranks[best] - ranks[alternate]) < 0.12
        return {"preferred_transcript": options[best][0],
                "alternate_transcript": options[alternate][0] if alternate is not None else None,
                "transcript_uncertain": agreements[best] < 1 or close or best in tone_conflicts,
                "used_lesson_spelling": used_lesson_spelling}

    def prepare_phonemes(self, request):
        self.pending_phonemes = None
        status, samples, rate = read_recording(request["wav_path"])
        if status != "ok":
            return {"status": status}
        prediction, probabilities = self.recognize(samples, rate)
        self.pending_phonemes = (request["prepare_phonemes"], request["wav_path"], prediction, probabilities)
        return {"status": "phonemes_ready"}

    def assess(self, request, report):
        pending, self.pending_phonemes = self.pending_phonemes, None
        status, samples, sample_rate = read_recording(request["wav_path"])
        rumble = request.get("rumble_dominant", False)
        if status == "ok" and not request.get("prepared", False):
            status, samples, _, rumble = reduce_noise(samples, sample_rate)
        if status != "ok":
            return {"status": status}

        if self.model is None:
            report("loading_model")
            self.ensure_model()
        report("phonemes")
        if pending and request.get("prepared") and pending[:2] == (request.get("phoneme_key"), request["wav_path"]):
            prediction, probabilities = pending[2:]
        else:
            prediction, probabilities = self.recognize(samples, sample_rate)
        options = transcript_models(request.get("transcripts", []))
        transcripts = [text for text, _ in options]
        agreements = self.transcript_agreements(prediction, transcripts)
        anchor_offset = 0.0
        original_path = request.get("original_wav_path")
        if original_path and any(transcripts):
            agreement = max(agreements)
            if agreement < 1:
                original_status, original, original_rate = read_recording(original_path)
                if original_status == "ok":
                    alternate, alternate_probabilities = self.recognize(original, original_rate)
                    alternate_agreements = self.transcript_agreements(alternate, transcripts)
                    original_offset = request.get("trim_start_seconds", 0.0)
                    if max(alternate_agreements) > agreement:
                        prediction, probabilities = alternate, alternate_probabilities
                        agreements = alternate_agreements
                        anchor_offset = original_offset
                    if rumble and max(agreements) < 1:
                        replacing_confident = has_confident_syllable(prediction)
                        retry_status, retry, retry_offset, _ = reduce_noise(original, original_rate, rumble_retry=True)
                        if retry_status == "ok":
                            alternate, alternate_probabilities = self.recognize(retry, original_rate)
                            alternate_agreements = self.transcript_agreements(alternate, transcripts)
                            # Replacing recognizable phonemes requires a stronger
                            # decode that also agrees with an independent transcript.
                            strong_retry = all(confidence >= 0.80 for _, confidence, _ in alternate)
                            if max(alternate_agreements) == 1 and (not replacing_confident or strong_retry):
                                prediction, probabilities = alternate, alternate_probabilities
                                agreements = alternate_agreements
                                anchor_offset = original_offset - retry_offset
        corroborated = self.corroborate_prediction(prediction, probabilities, options)
        if corroborated is not prediction:
            prediction = corroborated
            agreements = self.transcript_agreements(prediction, transcripts)
        heard = [self.heard_pinyin(token) if confidence >= MIN_TOKEN_CONFIDENCE else ""
                 for token, confidence, _ in prediction]
        evidence = {"heard_pinyin": " ".join(filter(None, heard))}
        if not has_confident_syllable(prediction):
            return {"status": "low_frequency_noise" if rumble else "ipa_uncertain", **evidence,
                    **self.select_transcript(options, agreements, prediction)}

        sentence = request.get("sentence_mode", False)
        reference = (self.reference(request["hanzi"], request["pinyin"]) if sentence else
                     self.word_reference(request["hanzi"], request["pinyin"], prediction))
        if not reference:
            return {"status": "reference_unavailable", **evidence,
                    **self.select_transcript(options, agreements, prediction)}
        supported = asr_matches(reference, transcripts)
        report("tones")
        times, pitch, active = measure_audio(samples, sample_rate)
        checked = set()
        disputed_tail = None
        anchors = [time - anchor_offset for _, _, time in prediction]
        if sentence:
            tail_is_extra = (len(prediction) > len(reference) and
                             levenshtein_align([p[0].rstrip(TONE_LETTERS) for p in prediction],
                                               [row[2] for row in reference])[-1][0] == "del")
            if tail_is_extra and active.any() and self.transient_tail(samples, sample_rate, prediction, transcripts,
                                                                     times[active][-1] + 0.01, anchor_offset):
                if any(len(asr_characters(text)) >= len(prediction) for text in transcripts):
                    disputed_tail = prediction[-1][0]
                    evidence["uncertain_tail"] = True
                else:
                    evidence["discarded_tail"] = True
                    anchors.pop()
                prediction = prediction[:-1]
                heard.pop()
            prediction, checked = self.check_sentence_tokens(samples, sample_rate, prediction, probabilities,
                                                              reference, supported)
            if checked or disputed_tail or evidence.get("discarded_tail"):
                agreements = self.transcript_agreements(prediction, transcripts)
                for index in checked:
                    heard[index] = self.heard_pinyin(prediction[index][0])
        evidence["has_unscored_rhotic_suffix"] = any(len(row[0]) > 1 for row in reference)

        prediction_bases = [token.rstrip(TONE_LETTERS) for token, _, _ in prediction]
        reference_bases = [syllable[2] for syllable in reference]
        alignment = levenshtein_align(prediction_bases, reference_bases)
        # A disputed final sound still occupies time. Keep its boundary so
        # its pitch cannot leak into the preceding vowel when scoring that vowel.
        energy = None
        if sentence:
            centers = np.rint(times * sample_rate).astype(int)
            radius = max(1, round(.008 * sample_rate))
            power = np.r_[0., np.cumsum(samples.astype(float) ** 2)]
            energy = np.sqrt((power[np.minimum(len(samples), centers + radius)] -
                              power[np.maximum(0, centers - radius)]) / (2 * radius))
        spans = syllable_spans(anchors, times, pitch, active, sentence=sentence, energy=energy)[:len(prediction)]
        rows = []
        initials, finals, syllables = [], [], []
        for operation, spoken_index, target_index in alignment:
            spoken, confidence, _ = prediction[spoken_index] if spoken_index >= 0 else (None, 0, 0)
            character, pinyin = reference[target_index][:2] if target_index >= 0 else (None, None)
            spoken_base = prediction_bases[spoken_index] if spoken_index >= 0 else None
            row = {"target_index": target_index if target_index >= 0 else None,
                   "hanzi": character, "pinyin": to_tone(pinyin) if pinyin else None,
                   "ipa": spoken, "tone": self.tones.get(spoken)}
            if spoken_index in checked:
                row["tempo_checked"] = True
            if pinyin is not None:
                expected_spelling = pinyin[:-2] if len(character) > 1 else pinyin[:-1]
                expected_initial, expected_final = pinyin_parts(expected_spelling)
                row.update(expected_initial=expected_initial, expected_final=expected_final)
                if reference[target_index][2].startswith("reference/"):
                    row["limited_reference"] = True
                if not sentence and len(character) > 1:
                    row["rhotic"] = (rhotic_suffix(samples, sample_rate, times, pitch, spans[spoken_index])
                                     if spans and spoken_index >= 0 and operation == "match" else "uncertain")
            initials_match, finals_match = None, None
            if operation == "ins" and target_index in supported:
                outcome = "model_disagreement"
            elif operation == "ins":
                outcome = "missing"
                initials_match, finals_match = False, False
            elif confidence < MIN_TOKEN_CONFIDENCE or spoken_base not in self.spellings:
                outcome = "model_disagreement" if target_index in supported else "uncertain"
            elif operation == "del":
                outcome = "extra"
            else:
                alternatives = self.spellings[spoken_base]
                spelling = max(alternatives, key=lambda value: sum(x == y for x, y in zip(
                    pinyin_parts(value), (expected_initial, expected_final))))
                rhotic_pair = expected_spelling in ("e", "er") and spelling in ("e", "er")
                vowel = vowel_rhoticity(samples, sample_rate, times, pitch, spans[spoken_index]) if rhotic_pair and spans else None
                if vowel is not None and vowel != spelling:
                    spelling = vowel
                    operation = "match" if spelling == expected_spelling else "sub"
                    base_ipa = self.lexicon["py2ipa"][spelling][SCHEME_UNT_PHESOCA_NARROW]
                    row["ipa"] = base_ipa + spoken[len(spoken_base):]
                    heard[spoken_index] = to_tone(f"{spelling}{row['tone'] or 5}")
                actual_initial, actual_final = pinyin_parts(spelling)
                initials_match, finals_match = expected_initial == actual_initial, expected_final == actual_final
                if operation == "match":
                    outcome = "tone_uncertain"
                    row.update(actual_initial=actual_initial, actual_final=actual_final)
                elif rhotic_pair and vowel is None:
                    outcome = "uncertain"
                    finals_match = None
                    row.update(actual_initial=actual_initial)
                elif row.get("limited_reference"):
                    outcome = "uncertain"
                    initials_match = True if initials_match and target_index in supported else None
                    finals_match = True if finals_match and target_index in supported else None
                    row.update(actual_initial=actual_initial if initials_match else None,
                               actual_final=actual_final if finals_match else None)
                elif target_index in supported:
                    outcome = "model_disagreement"
                    initials_match = True if initials_match else None
                    finals_match = True if finals_match else None
                    row.update(actual_initial=actual_initial if initials_match else None,
                               actual_final=actual_final if finals_match else None)
                else:
                    outcome = "syllable_mismatch"
                    row.update(actual_initial=actual_initial, actual_final=actual_final)
                    if not sentence:
                        initials_match = segment_credit(expected_initial, actual_initial, True)
                        finals_match = segment_credit(expected_final, actual_final, False)
                        row["near_initial"] = initials_match == .5
                        row["near_final"] = finals_match == .5
            row["outcome"] = outcome
            rows.append(row)
            if target_index >= 0:
                if sentence or expected_initial:
                    initials.append(initials_match)
                finals.append(finals_match)
                syllables.append(None if outcome in ("uncertain", "model_disagreement")
                                 else operation == "match")

        voiced = np.log2(pitch[np.isfinite(pitch)]) * 12
        center = float(np.median(voiced)) if len(voiced) else 0
        spread = float(np.quantile(voiced, 0.9) - np.quantile(voiced, 0.1)) if len(voiced) else 0
        contours = [pitch_contour(times, pitch, spans[index] if spans else None,
                                  creaky_activity=active if self.tones.get(token) == 3 and confidence >= 0.8 else None,
                                  isolated_third=(not sentence and len(reference) == len(prediction) == 1
                                                  and self.tones.get(token) == 3 and confidence >= .8))
                    for index, (token, confidence, _) in enumerate(prediction)]
        if spans:
            for index, contour in enumerate(contours):
                if contour is None and (not sentence or prediction[index][1] >= .8):
                    contours[index] = recover_short_pitch(samples, sample_rate, spans[index])
        tone_fits = [transcription_tone_fits(contour, self.tones.get(token), confidence, center, spread)
                     for contour, (token, confidence, _) in zip(contours, prediction)]
        evidence.update(self.select_transcript(options, agreements, prediction, tone_fits, lesson_reference=reference))
        durations = [np.count_nonzero((times >= lo) & (times < hi) & np.isfinite(pitch)) for lo, hi in spans]
        levels = []
        for lo, hi in spans:
            signal = samples[round(lo * sample_rate):round(hi * sample_rate)]
            levels.append(10 * np.log10(max(1e-10, float(np.mean(signal ** 2)) if len(signal) else 0)))
        matched_spans = {target: spoken for row, (_, spoken, target) in zip(rows, alignment)
                         if row["outcome"] == "tone_uncertain"}
        tone_values = []
        measured_tones = 0
        recognizable_tones = 0
        pause_boundaries = set()
        for row, (_, spoken_index, target_index) in zip(rows, alignment):
            if target_index < 0:
                continue
            if row["outcome"] == "missing":
                tone_values.append(0)
                continue
            _, _, _, expected_tones, pause_after = reference[target_index]
            span = spans[spoken_index] if spans and spoken_index >= 0 else None
            if span is not None and pause_after:
                pause_boundaries.add(span[1])
            limited_tone = (row.get("limited_reference") and target_index in supported and spoken_index >= 0
                            and prediction[spoken_index][1] >= .8 and len(reference) == len(prediction))
            if row["outcome"] in ("uncertain", "model_disagreement") and not limited_tone:
                tone_values.append(None)
                continue
            recognizable_tones += 1
            contour = contours[spoken_index]
            if contour is None:
                tone_values.append(None)
                row["tone_feedback"] = "model_only" if row["tone"] is not None else None
                continue
            measured_tones += 1
            if expected_tones == [5] or (5 in expected_tones and row["tone"] == 5):
                previous = matched_spans.get(target_index - 1, -1)
                previous_voiced = (durations[previous] if previous >= 0 and previous + 1 == spoken_index
                                   and not reference[target_index - 1][4] else 0)
                relative_db = levels[spoken_index] - levels[previous] if levels and previous_voiced else None
                fit, feedback = grade_neutral_tone(contour, row["tone"], previous_voiced, durations[spoken_index],
                                                   center, spread, relative_db=relative_db)
                if (not sentence and row["tone"] != 5 and feedback == "close"
                        and (relative_db is None or relative_db > -3)):
                    fit, feedback = None, "pitch_uncertain"
                if feedback == "close" and row["outcome"] == "tone_uncertain" and row["tone"] != 5:
                    row["tone"] = 5
                    row["ipa"] = row["ipa"].rstrip(TONE_LETTERS)
                    # Use the measured neutral tone in both the row and the heard Pinyin.
                    heard[spoken_index] = "/".join(to_tone(spelling + "5") for spelling in self.spellings[prediction_bases[spoken_index]])
            else:
                lexical_tones = [tone for tone in expected_tones if tone != 5]
                fit, feedback = grade_lexical_tone(contour, lexical_tones, row["tone"], center, spread, not pause_after,
                                                  connected=sentence and not pause_after and prediction[spoken_index][1] >= 0.8)
                if (not sentence and fit is None and row["tone"] == 3 and 3 not in lexical_tones
                        and prediction[spoken_index][1] >= .85):
                    bottom = min(contour[1:4])
                    if contour[0] - bottom >= 1.5 and contour[-1] - bottom >= 1.2 and abs(contour[-1] - contour[0]) < 1:
                        fit, feedback = 0.0, "different"
            row["pitch_change"] = round(float(contour[-1] - contour[0]), 1)
            row["tone_feedback"] = feedback
            if row["outcome"] == "tone_uncertain" and fit is not None:
                row["outcome"] = "match" if feedback == "close" else "tone_mismatch"
            tone_values.append(fit)
            if not sentence and feedback in ("different", "partial") and syllables[target_index] is True:
                syllables[target_index] = False

        report("scoring")
        if disputed_tail:
            rows.append(dict(target_index=None, hanzi=None, pinyin=None, ipa=disputed_tail,
                             tone=self.tones.get(disputed_tail), outcome="uncertain"))
            evidence["transcript_uncertain"] = True
        extra = sum(row["outcome"] == "extra" for row in rows)
        reliable_count = sum(row["outcome"] not in ("uncertain", "model_disagreement", "missing", "extra") for row in rows)
        pace, pace_feedback = (naturalness(times, active, spans, pause_boundaries, sentence=sentence)
                               if spans and reliable_count * 2 >= len(reference) else (None, "rhythm_uncertain"))
        if sentence and pace is not None:
            labels = {spoken: f"{reference[target][0]} ({target + 1})" for target, spoken in matched_spans.items()}
            prosody, penalty = sentence_prosody(samples, sample_rate, times, pitch, spans, contours, labels, request["hanzi"])
            if prosody:
                if matched_spans.get(len(reference) - 1) != len(spans) - 1:
                    prosody.pop("ending_change", None)
                # A deliberately level sequence of first tones is not evidence of poor expression.
                if all(1 in reference[target][3] for target in matched_spans):
                    prosody.pop("flat", None)
                    penalty = 0.0
                evidence["prosody"] = prosody
                pace = max(0.0, pace - penalty)
        tones = criterion(tone_values, 25)
        tones["pitch_evaluated"] = measured_tones
        if measured_tones == 0 or measured_tones * 2 < recognizable_tones:
            tones["score"] = None
        single = not sentence and len(reference) == 1
        if single:
            pace_feedback = None
        scores = {
            "initials": criterion(initials, 20),
            "finals": criterion(finals, 20),
            "tones": tones,
            "syllables": criterion(syllables, 25, extra=0 if sentence else extra),
            "naturalness": criterion([] if single else [pace], 10),
        }
        disagreement = any(row["outcome"] == "model_disagreement" for row in rows)
        if disagreement and evidence.get("preferred_transcript"):
            evidence["transcript_uncertain"] = True
        unresolved = disagreement or any(row["outcome"] in ("uncertain", "tone_uncertain") for row in rows)
        if sentence:
            summary = sentence_score(initials, finals, tone_values, syllables, scores["naturalness"]["score"],
                                     extra, unresolved, measured_tones, possible_extra=int(bool(disputed_tail)))
        else:
            summary = word_score(scores, rows)
        evidence["heard_pinyin"] = " ".join(filter(None, heard))
        return {"status": "model_disagreement" if disagreement else "ok", "syllables": rows,
                "scores": scores, "pace_feedback": pace_feedback, **summary, **evidence}


def main():
    assessor = None
    for line in sys.stdin:
        try:
            with redirect_stdout(sys.stderr):
                request = json.loads(line)
                if request.get("output_path"):
                    result = prepare_recording(request["wav_path"], request["output_path"], request.get("playback_path"))
                else:
                    if assessor is None:
                        assessor = MandarinAssessor()
                    if request.get("isolated_path"):
                        result = assessor.isolate_sample(request)
                    elif request.get("warm_up") is True:
                        assessor.ensure_model()
                        result = {"status": "model_ready"}
                    elif request.get("prepare_phonemes"):
                        result = assessor.prepare_phonemes(request)
                    else:
                        result = assessor.assess(request, report_stage)
            response = json.dumps(result, ensure_ascii=False)
        except Exception:
            traceback.print_exc(file=sys.stderr)
            response = json.dumps({"status": "error"})
        print(response, flush=True)


def report_stage(stage):
    print(json.dumps({"stage": stage}), file=sys.__stdout__, flush=True)


if __name__ == "__main__":
    main()
