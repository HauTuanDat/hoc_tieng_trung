import unittest
from sentence_audit import compare


class AuditTests(unittest.TestCase):
    def setUp(self):
        text = "我今天上学"
        self.cases = [dict(id="sample", hanzi=text)]
        self.ai = [dict(id="sample", hanzi=text, hash="AB", rows=[
            dict(targetIndex=i, hanzi=c, outcome=o) for i, (c, o) in
            enumerate(zip(text, ["tone_mismatch", "match", "tone_uncertain", "missing"]))
        ] + [dict(targetIndex=None, hanzi=None, outcome="extra")])]
        self.human = [dict(id="sample", hanzi=text, hash="AB", labels=[
            dict(char=c, label=l) for c, l in zip(text, ["ok", "wrong", "wrong", "unclear", ""])
        ])]

    def test_distinct_denominators_and_missing_rows(self):
        report = "\n".join(compare(self.cases, self.ai, self.human))
        for result in ["AI chưa kết luận: 2/5", "AI báo sai trên âm giáo viên chấm đúng: 1/1",
                       "AI chấp nhận nhầm trên lỗi giáo viên xác nhận: 1/2",
                       "AI chưa kết luận trên lỗi giáo viên xác nhận: 1/2",
                       "AI không báo sai: 2/2", "ngoài mẫu số): 1"]:
            self.assertIn(result, report)

    def test_rejects_different_audio(self):
        self.human[0]["hash"] = "CD"
        with self.assertRaises(ValueError):
            compare(self.cases, self.ai, self.human)

    def test_no_teacher_does_not_imply_zero_errors(self):
        self.assertIn("Chưa có nhãn giáo viên", compare(self.cases, self.ai)[-1])


if __name__ == "__main__":
    unittest.main()
