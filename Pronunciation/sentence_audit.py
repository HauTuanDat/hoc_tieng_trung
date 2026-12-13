"""Build an offline blind listening sheet, or compare its labels with DesktopChecks output."""
import argparse
import base64
from collections import Counter
import hashlib
import html
import json
from pathlib import Path


def read(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def targets(item):
    # A manifest can explicitly group an erhua syllable (e.g. 花儿).
    return item.get("targets") or [c for c in item["hanzi"] if "\u3400" <= c <= "\u9fff"]


def sheet(manifest, output):
    parts = []
    keys = set()
    for item in read(manifest):
        key = item["id"]
        if key in keys:
            raise ValueError(f"Duplicate recording: {key}")
        keys.add(key)
        wav = (Path(manifest).parent / (key + ".wav")).read_bytes()
        chars = targets(item)
        if not chars:
            raise ValueError(f"No syllables: {key}")
        title = html.escape(item["hanzi"])
        parts.append(f'<section data-id="{html.escape(key, quote=True)}" data-hash="{hashlib.sha256(wav).hexdigest().upper()}"><h2>{title}</h2><audio controls preload="none" src="data:audio/wav;base64,{base64.b64encode(wav).decode()}"></audio><div>')
        for i, char in enumerate(chars, 1):
            parts.append(f'<label>{i}. {html.escape(char)} <select data-char="{html.escape(char, quote=True)}"><option value="">Chưa chấm</option><option value="ok">Đúng</option><option value="wrong">Sai / thiếu</option><option value="unclear">Chưa đủ rõ</option></select></label>')
        parts.append('</div></section>')
    Path(output).write_text('''<!doctype html><html lang="vi"><meta charset="utf-8"><title>Phiếu nghe và chấm câu</title>
<style>body{font:17px system-ui;max-width:880px;margin:2em auto;padding:0 1em;color:#143c30}section{border-top:1px solid #ccc;padding-bottom:1em}label{display:inline-block;margin:6px;padding:6px;background:#f2f5ef}button,select{font:inherit}button{padding:9px}</style>
<h1>Phiếu nghe và chấm câu</h1><p>Nghe từng bản thu, so với câu mẫu và chọn một nhãn cho từng âm tiết. Chọn “Sai / thiếu” khi nghe rõ lỗi âm, lỗi thanh hoặc bỏ âm. Chấp nhận biến điệu đúng ngữ cảnh. Chọn “Chưa đủ rõ” khi bản thu không cho phép kết luận. Các ô còn trống là những âm chưa chấm. Phiếu này chỉ đánh giá âm trong câu mẫu.</p>
''' + ''.join(parts) + '''<button onclick="save()">Xuất nhãn giáo viên (.json)</button>
<script>function save(){const rows=Array.from(document.querySelectorAll("section"),s=>({id:s.dataset.id,hash:s.dataset.hash,hanzi:s.querySelector("h2").textContent,labels:Array.from(s.querySelectorAll("select"),v=>({char:v.dataset.char,label:v.value}))}));const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:"application/json"}));a.download="nhan-giao-vien.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}</script></html>''', encoding="utf-8")


def indexed(rows):
    result = {r["id"]: r for r in rows}
    if len(result) != len(rows):
        raise ValueError("Duplicate recording ID")
    return result


def compare(items, predictions, teacher=None):
    cases, ai = indexed(items), indexed(predictions)
    labels = indexed(teacher) if teacher is not None else None
    if cases.keys() != ai.keys() or labels is not None and cases.keys() != labels.keys():
        raise ValueError("Recording IDs do not match")
    counts, matrix = Counter(), Counter()
    extra = 0
    for key, case in cases.items():
        record, chars = ai[key], targets(case)
        if record["hanzi"] != case["hanzi"]:
            raise ValueError(f"Reference changed: {key}")
        outcomes = ["unclear"] * len(chars)
        seen = set()
        for row in record["rows"]:
            pos, outcome = row["targetIndex"], row["outcome"]
            if outcome == "extra":
                extra += 1
                continue
            if pos is None or not 0 <= pos < len(chars) or pos in seen or row["hanzi"] != chars[pos]:
                raise ValueError(f"Reference alignment mismatch: {key} {pos}")
            seen.add(pos)
            if outcome not in ("match","missing","tone_mismatch","syllable_mismatch","uncertain","tone_uncertain","model_disagreement"):
                raise ValueError(f"Unknown outcome: {outcome}")
            outcomes[pos] = ("ok" if outcome == "match" else "wrong" if outcome in
                             ("missing","tone_mismatch","syllable_mismatch") else "unclear")
        counts.update(outcomes)
        if labels is None:
            continue
        entry = labels[key]
        if entry["hash"] != record["hash"] or entry["hanzi"] != case["hanzi"] or [r["char"] for r in entry["labels"]] != chars:
            raise ValueError(f"Teacher sheet does not match recording: {key}")
        for row, outcome in zip(entry["labels"], outcomes):
            if row["label"] not in ("ok","wrong","unclear",""):
                raise ValueError(f"Unknown teacher label: {key}")
            matrix[row["label"], outcome] += 1

    def ratio(a, b):
        return f"{a}/{b} ({a/b:.1%})" if b else "chưa có mẫu đối chiếu"
    lines = [f"Số bản thu: {len(cases)}", f"Số âm tiết mục tiêu: {sum(counts.values())}",
             f"AI xác nhận đúng: {counts['ok']}", f"AI báo sai hoặc thiếu: {counts['wrong']}",
             f"AI chưa kết luận: {ratio(counts['unclear'], sum(counts.values()))}",
             f"Âm đọc thừa AI phát hiện (ngoài mẫu số): {extra}"]
    if labels is None:
        return lines + ["Chưa có nhãn giáo viên để tính tỷ lệ báo sai và bỏ sót."]
    total = lambda label: sum(matrix[label, a] for a in ("ok", "wrong", "unclear"))
    return lines + [f"Giáo viên chưa chấm: {total('')}. Giáo viên nghe chưa rõ: {total('unclear')}.",
                    f"AI báo sai trên âm giáo viên chấm đúng: {ratio(matrix['ok','wrong'], total('ok'))}",
                    f"AI chấp nhận nhầm trên lỗi giáo viên xác nhận: {ratio(matrix['wrong','ok'], total('wrong'))}",
                    f"AI chưa kết luận trên lỗi giáo viên xác nhận: {ratio(matrix['wrong','unclear'], total('wrong'))}",
                    f"Tổng lỗi giáo viên xác nhận mà AI không báo sai: {ratio(matrix['wrong','ok'] + matrix['wrong','unclear'], total('wrong'))}"]


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="mode", required=True)
    form = sub.add_parser("sheet")
    form.add_argument("manifest")
    form.add_argument("output")
    report = sub.add_parser("report")
    report.add_argument("manifest")
    report.add_argument("predictions")
    report.add_argument("--teacher")
    args = p.parse_args()
    if args.mode == "sheet":
        sheet(args.manifest, args.output)
    else:
        print("\n".join(compare(read(args.manifest), read(args.predictions), read(args.teacher) if args.teacher else None)))
