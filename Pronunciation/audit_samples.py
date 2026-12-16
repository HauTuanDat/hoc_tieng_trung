"""Compare desktop playback WAVs with card Pinyin using the offline IPA recognizer."""
import csv
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

import assess


@assess.torch.inference_mode()
def recognize(engine, files):
    """Batch equal frame counts so padding cannot change the recognized syllables."""
    import torch
    from torchaudio.transforms import Resample
    engine.ensure_model()
    resamplers, groups = {}, {}

    def decode(batch):
        features = torch.cat([feature for _, feature in batch])
        lengths = torch.full((len(batch),), features.shape[1], dtype=torch.long)
        encoded, lengths, *_ = engine.model.encoder(features, lengths)
        probabilities, ids = engine.model.ctc_head(encoded).softmax(dim=-1).max(dim=-1)
        for i, (key, _) in enumerate(batch):
            tokens, counts = torch.unique_consecutive(ids[i, :int(lengths[i])], return_counts=True)
            start, result = 0, []
            for index, count in zip(tokens.tolist(), counts.tolist()):
                if index:
                    token = engine.tokens[index]
                    spellings = engine.spellings.get(token.rstrip(assess.TONE_LETTERS), [])
                    confidence = float(probabilities[i, start:start+count].max())
                    result.append([spellings, engine.tones.get(token), round(confidence, 4)])
                start += count
            yield key, {"tokens": result}

    for key, file in files.items():
        status, samples, rate = assess.read_recording(file)
        if status != "ok":
            yield key, {"error": status}
            continue
        waveform = torch.from_numpy(samples)
        if rate != 16000:
            if rate not in resamplers:
                resamplers[rate] = Resample(rate, 16000)
            waveform = resamplers[rate](waveform)
        features, _ = engine.model.frontend(waveform.unsqueeze(0), torch.tensor([waveform.numel()]))
        group = groups.setdefault(features.shape[1], [])
        group.append((key, features))
        if len(group) == 48:
            yield from decode(group)
            group.clear()
    for group in groups.values():
        if group:
            yield from decode(group)


def compare(row, observation):
    if not row["wav"]:
        return row["mode"], "", ""
    if "error" in observation:
        return observation["error"], "", ""
    tokens = observation["tokens"]
    heard = " ".join((s[0] if s else "?") + str(t or "?") for s, t, _ in tokens)
    confidence = min((c for _, _, c in tokens), default=0)
    expected = row["spoken"].replace("ü", "v").split()
    issues = []
    if row["numbers"] and re.sub(r"\s", "", row["numbers"].lower()) != row["parsed"].replace(" ", ""):
        issues.append("source")
    if any(x.endswith("r") for x in expected):
        issues.append("erhua")
    if len(expected) != len(tokens):
        issues.append("length")
    elif confidence < .80 or any(not s or not t for s, t, _ in tokens):
        issues.append("uncertain")
    else:
        for target, (options, tone, _) in zip(expected, tokens):
            target = target.removesuffix("r")
            initial, final = assess.pinyin_parts(target[:-1])
            parts = [assess.pinyin_parts(o) for o in options]
            if not any(initial == a for a, _ in parts):
                issues.append("initial")
            if not any(final == b for _, b in parts):
                issues.append("final")
            if int(target[-1]) != tone:
                issues.append("tone")
    return "+".join(dict.fromkeys(issues)) or "match", heard, confidence


def initial_errors(row, observation):
    """Only compare aligned, high confidence onsets. Report the syllable position as well."""
    if "initial" not in compare(row, observation)[0]:
        return set()
    differences = set()
    for index, (target, (options, _, _)) in enumerate(zip(row["spoken"].split(), observation["tokens"])):
        onset = assess.pinyin_parts(target.removesuffix("r")[:-1])[0]
        heard = {assess.pinyin_parts(o)[0] for o in options}
        if onset not in heard:
            differences.update((index, onset, h) for h in heard)
    return differences


def main(folder, recheck):
    with (folder / "samples.tsv").open(encoding="utf-8-sig") as manifest:
        rows = list(csv.DictReader(manifest, delimiter="\t"))
    cache = folder / "recognition.jsonl"
    observed = {}
    if cache.exists():
        for line in cache.read_text(encoding="utf-8").splitlines():
            key, result = json.loads(line)
            observed[key] = result
    keys = {wav: hashlib.sha256((folder / wav).read_bytes()).hexdigest()
            for wav in dict.fromkeys(row["wav"] for row in rows if row["wav"])}
    if recheck:
        for row in rows:
            if row["mode"] != "Yaoyao":
                continue
            if initial_errors(row, observed[keys[row["wav"]]]):
                slow = "slow-" + row["wav"]
                keys[slow] = hashlib.sha256((folder / slow).read_bytes()).hexdigest()
    missing = {key: folder / wav for wav, key in keys.items() if key not in observed}
    print(len(missing), "new WAVs", flush=True)
    with cache.open("a", encoding="utf-8") as log:
        for key, result in (recognize(assess.MandarinAssessor(), missing) if missing else ()):
            observed[key] = result
            print(json.dumps([key, result]), file=log, flush=True)
            if len(observed) % 500 == 0:
                print(len(observed), "WAV", flush=True)
    results = {wav: observed[key] for wav, key in keys.items()}
    checks = {}
    secondary = folder / "second-opinion.json"
    if recheck and secondary.exists():
        checks = {item["hash"].lower(): item for item in json.loads(secondary.read_text(encoding="utf-8-sig"))}
    repeats = {}
    for row in rows:
        regular = results.get(row["wav"])
        row["result"], row["heard"], row["confidence"] = compare(row, regular)
        row["slow"] = row["slow_heard"] = row["second_result"] = ""
        row["assessment"] = ""
        slow = "slow-" + row["wav"]
        if slow in results:
            row["slow"] = slow
            second = results[slow]
            status, row["slow_heard"], _ = compare(row, second)
            repeated = initial_errors(row, regular) & initial_errors(row, second)
            row["second_result"] = "repeat" if repeated else status
            if repeated:
                wav = row["wav"]
                word = re.sub(r"[0-9]+$", "", row["hanzi"])
                repeats[wav] = dict(id=Path(wav).stem, hanzi=word, pinyin=row["pinyin"])
                check = checks.get(keys[wav])
                if check and check["hanzi"] == word:
                    row["assessment"] = check["status"]
                    if check["status"] == "ok":
                        row["assessment"] = "initial" if any(
                            t["outcome"] == "syllable_mismatch" and t.get("actualInitial") != t.get("expectedInitial")
                            for t in check["rows"]) else "not_repeated"
    if recheck:
        (folder / "repeated.json").write_text(json.dumps(list(repeats.values()), ensure_ascii=False), encoding="utf-8")
    rows.sort(key=lambda r: (r["source"], int(r["level"]), int(r["id"])))
    for name, entries in (("report", rows), ("review", [r for r in rows if r["result"] != "match"])):
        with (folder / f"{name}.tsv").open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=list(rows[0]), delimiter="\t")
            writer.writeheader()
            writer.writerows(entries)
    template = Path(__file__).with_name("sample_report.html").read_text(encoding="utf-8")
    data = json.dumps(rows, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    (folder / "report.html").write_text(template.replace("/*DATA*/", data), encoding="utf-8")
    for source in sorted(set(r["source"] for r in rows)):
        for level in "123456":
            print(source, level, Counter(r["result"] for r in rows if r["level"] == level and r["source"] == source))


if __name__ == "__main__":
    main(Path(sys.argv[2]), "--recheck" in sys.argv[3:])
