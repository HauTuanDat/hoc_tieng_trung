import React, { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { sendAiChatMessage } from '../../services/aiAndArenaApi';
import { ExamAudio, stopExamAudio } from './ExamAudio';
import { Action } from './ExamRoom';
import { Attempt, durationText, paperTitle, summaryOf } from './examEngine';
import { scenes } from './examScenes';
import { ExamPhoto } from './ExamPhoto';
import { s } from './examStyles';

function ReviewCard({ a, index }: { a: Attempt; index: number }) {
  const q = a.questions[index];
  const picked = a.answers[index];
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const written = a.written?.[index]?.trim() ?? '';
  const length = (written.match(/[\u3400-\u9fff]/g) ?? []).length;
  async function assess() {
    setBusy(true);
    try {
      const images = (q.story ?? (q.picture ? [q.picture] : [])).map(id => scenes[id].label).join(', ');
      const result = await sendAiChatMessage(
        'Nhận xét bài viết HSK ' + a.level + ' bằng tiếng Việt. Đánh giá ngữ pháp, từ vựng, độ dài và mạch văn. Chỉ ra lỗi cụ thể, gợi ý sửa và cho một câu mẫu. Không quy đổi điểm thi. Chỉ có mô tả tranh. Đề ' +
        q.prompt + ' ' + q.text + ' ' + images + '\nBài viết cần đánh giá\n' + written, []);
      setFeedback(result.reply || result.message || 'Chưa nhận được phản hồi.');
    } catch (e) { setFeedback(e instanceof Error ? e.message : 'Chưa thể kết nối trợ lý.'); }
    finally { setBusy(false); }
  }
  if (q.manual) return <View style={s.panel}>
    <Text style={s.accent}>Câu {index + 1} · Tự đánh giá</Text>
    <Text style={s.text}>{q.prompt}</Text>
    <Text style={s.question}>{q.text}</Text>
    {(q.story ?? (q.picture ? [q.picture] : [])).map(id =>
      <Image key={id} source={scenes[id].source} style={s.picture} resizeMode="contain" accessibilityLabel={scenes[id].label} />)}
    <Text selectable style={s.question}>{a.written?.[index] || 'Bỏ trống'}</Text>
    <Text style={s.text}>{q.note}</Text>
    <Text style={length < (q.minimum ?? 1) ? s.warn : s.accent}>{length} chữ Hán{q.minimum && length < q.minimum ? ' · Thiếu ' + (q.minimum-length) + ' chữ' : ''}</Text>
    {!!written && <>
      <Text style={s.small}>Tùy chọn · Gửi đề, mô tả tranh và bài viết tới trợ lý AI để nhận góp ý tham khảo. Cần đăng nhập.</Text>
      <Action secondary disabled={busy} label={busy ? 'Đang nhận xét…' : 'Gửi bài cho AI nhận xét'} onPress={() => void assess()} />
      {!!feedback && <Text selectable style={s.text}>{feedback}</Text>}
    </>}
  </View>;
  const correct = picked === q.correct;
  const key = (i: number) => 'ABCDEF'[i] + '. ' + q.choices[i].replace('\n', ' · ');
  const image = q.pictures?.[q.correct] ?? q.picture;
  const chosen = q.pictures?.[picked];
  return <View style={s.panel}>
    <View style={s.top}>
      <Text style={s.accent}>Câu {index + 1} · {q.skill}</Text>
      <Text style={correct ? s.good : picked < 0 ? s.warn : s.bad}>{correct ? 'Đúng' : picked < 0 ? 'Bỏ trống' : 'Sai'}</Text>
    </View>
    <Text style={s.text}>{q.prompt}</Text>
    {a.spent?.[index] !== undefined && <Text style={s.small}>Thời gian xem câu · {durationText(a.spent[index] / 1000)}</Text>}
    <View style={[s.control, s.tint]}>
      <Text selectable style={s.question}>{q.text}</Text>
      {!!q.pinyin && <Text style={[s.text, s.center]}>{q.pinyin}</Text>}
    </View>
    {q.skill === 'Nghe' && <ExamAudio text={q.text} label="Nghe lại" />}
    {!correct && picked >= 0 && <Text style={s.bad}>Bạn chọn {q.character ? a.written?.[index] : key(picked)}</Text>}
    <Text style={s.good}>Đáp án đúng · {q.character ? q.choices[0] : key(q.correct)}</Text>
    {image && <View style={s.row}>
      {!correct && chosen && <View style={s.flex}>
        <ExamPhoto id={chosen} size={160} label={scenes[chosen].label} />
        <Text style={[s.bad, s.center]}>Bạn chọn</Text>
      </View>}
      <View style={s.flex}>
        <ExamPhoto id={image} size={180} label={scenes[image].label} />
        <Text style={[s.good, s.center]}>{q.picture ? 'Ảnh đề bài' : 'Ảnh đúng'}</Text>
      </View>
    </View>}
    <Text style={s.text}>{q.note}</Text>
  </View>;
}

export function ExamResult({ a, retry, resume, back }: {
  a: Attempt; retry: () => void; resume: boolean; back: () => void;
}) {
  const { right, wrong, skipped, manual, bySkill, estimate } = summaryOf(a);
  const missed = wrong + skipped;
  const [filter, setFilter] = useState(wrong ? 'Sai' : skipped ? 'Bỏ trống' : 'Tất cả');
  const [grid, setGrid] = useState(false);
  const [cursor, setCursor] = useState(0);
  const filters = [
    { name: 'Tự luận', count: manual }, { name: 'Tất cả', count: a.answers.length }, { name: 'Sai', count: wrong },
    { name: 'Bỏ trống', count: skipped },
  ];
  const visible = a.questions.map((_, i) => i).filter(i => {
    if (filter === 'Tự luận') return !!a.questions[i].manual;
    if (filter !== 'Tất cả' && a.questions[i].manual) return false;
    if (filter === 'Sai') return a.answers[i] >= 0 && a.questions[i].correct !== a.answers[i];
    if (filter === 'Bỏ trống') return a.answers[i] < 0;
    return true;
  });
  const weakest = bySkill.length ? bySkill.reduce((low, row) => row.right / row.total < low.right / low.total ? row : low) : null;
  function select(pos: number) { stopExamAudio(); setCursor(pos); setGrid(false); }
  return <>
    <View style={[s.panel, s.tint]}>
      <Text style={[s.accent, s.center]}>{paperTitle(a)} · {durationText(a.elapsed ?? 0)}</Text>
      {a.expired && <Text style={[s.warn, s.center]}>Đã tự nộp khi hết giờ</Text>}
      <Text style={s.hero}>{manual === a.questions.length ? 'Bài viết của bạn' : estimate === undefined ? right + '/' + (a.answers.length - manual) + ' câu đúng' : estimate + ' / ' + bySkill.length * 100}</Text>
      {manual > 0 && <Text style={s.warn}>{manual} câu tự luận cần tự đánh giá, chưa tính vào kết quả. Chọn Tự luận để xem lại.</Text>}
      {estimate !== undefined && <Text style={[s.small, s.center]}>Điểm ước tính theo tỉ lệ đúng. Mỗi kỹ năng tối đa 100 điểm. Đây là kết quả luyện tập.</Text>}
      <View style={s.wrap}>
        <View style={s.metric}><Text style={s.good}>{right} đúng</Text></View>
        <View style={s.metric}><Text style={s.bad}>{wrong} sai</Text></View>
        <View style={s.metric}><Text style={s.warn}>{skipped} trống</Text></View>
      </View>
      {bySkill.map(row => <View key={row.skill} style={s.top}>
        <Text style={s.accent}>{row.skill}</Text>
        <Text style={s.text}>{row.right}/{row.total} câu đúng</Text>
      </View>)}
      <Text style={s.text}>{missed && weakest ? 'Ưu tiên ôn phần ' + weakest.skill.toLowerCase() + ' với ' +
        (weakest.total - weakest.right) + ' câu cần xem lại.' : manual === a.questions.length ? 'Mở từng câu để tự đối chiếu.' : 'Bạn đã trả lời đúng tất cả các câu chấm tự động!'}</Text>
    </View>
    {missed > 0 && <Action label={resume ? 'Tiếp tục lượt ôn đang làm' : 'Làm lại ' + missed + ' câu cần ôn'} onPress={retry} />}
    <View style={s.panel}>
      <Text style={s.title}>Nhịp làm bài</Text>
      {!!a.spent && <Text style={s.small}>Xem thời gian ở từng câu trong phần lời giải. Thời gian hiển thị chỉ tính khi đang xem câu trên thiết bị này.</Text>}
      <Text style={s.text}>{durationText(a.elapsed ?? 0)} · {a.changes ?? 0} lần đổi lựa chọn · {a.plays?.reduce((v,n) => v+n,0) ?? 0} lượt nghe đã ghi</Text>
      {!!a.interruptions && <Text style={s.warn}>Rời ứng dụng {a.interruptions} lần</Text>}
      {bySkill.map(row => <View key={row.skill}>
        <View style={s.top}><Text style={s.accent}>{row.skill}</Text><Text style={s.small}>{Math.round(row.right*100/row.total)}% đúng</Text></View>
        <View style={s.rail}><View style={[s.fill, { width: (100*row.right/row.total + '%') as `${number}%` }]} /></View>
      </View>)}
    </View>
    <Text style={s.title}>Xem lời giải</Text>
    <View style={s.wrap}>
      {filters.filter(f => f.count).map(({ name, count }) =>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: filter === name }} key={name}
          style={[s.pill, filter === name && s.checked]} onPress={() => { select(0); setFilter(name); }}>
          <Text style={s.accent}>{name} · {count}</Text>
        </Pressable>)}
    </View>
    {visible.length > 0 && <>
      <View style={s.top}>
        <Action secondary label="Trước" disabled={cursor === 0} onPress={() => select(cursor - 1)} />
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: grid }}
          style={s.cardButton} onPress={() => { stopExamAudio(); setGrid(!grid); }}>
          <Text style={s.accent}>{grid ? 'Đóng' : 'Chọn câu'} · {cursor + 1}/{visible.length} {grid ? '▴' : '▾'}</Text>
        </Pressable>
        <Action secondary label="Tiếp" disabled={cursor === visible.length - 1} onPress={() => select(cursor + 1)} />
      </View>
      {grid ? <View style={s.wrap}>
        {visible.map((i, pos) => {
          const status = a.questions[i].manual ? "Tự luận" : a.answers[i] < 0 ? 'Trống' : a.answers[i] === a.questions[i].correct ? 'Đúng' : 'Sai';
          return <Pressable key={i} accessibilityRole="button" accessibilityLabel={'Câu ' + (i + 1) + ', ' + status}
            onPress={() => select(pos)}
            style={[s.cell, status === 'Đúng' ? s.tint : status === 'Sai' ? s.incorrect : null, pos === cursor && s.here]}>
            <Text style={status === 'Sai' ? s.bad : status === 'Đúng' ? s.good : s.small}>{i + 1}</Text>
            <Text style={s.small}>{status}</Text>
          </Pressable>;
        })}
      </View> : <ReviewCard key={visible[cursor]} a={a} index={visible[cursor]} />}
    </>}
    <Action secondary label="Quay lại danh sách" onPress={back} />
  </>;
}

export function ExamHistory({ history, review }: { history: (Attempt | string)[]; review: (a: Attempt) => void }) {
  const [level, setLevel] = useState(0);
  const entries = history.filter(h => !level || (typeof h !== 'string' && h.level === level));
  return <>
    <View style={s.wrap}>{[0,1,2,3,4,5,6].map(n => <Pressable key={n} accessibilityRole="button" accessibilityState={{selected:n===level}}
      style={[s.pill,level===n && s.checked]} onPress={()=>setLevel(n)}><Text style={s.accent}>{n?'HSK '+n:'Tất cả'}</Text></Pressable>)}</View>
    {!entries.length && <Text style={s.text}>Chưa có bài ở cấp này.</Text>}
    <Text style={s.small}>Lưu tối đa 100 lượt gần nhất trên thiết bị này. Chọn một lượt để xem lại đáp án.</Text>
    {entries.map((item, i) => typeof item === 'string'
      ? <View key={i} style={s.panel}><Text style={s.text}>{item}</Text><Text style={s.small}>Lượt cũ chỉ có tổng điểm.</Text></View>
      : <Pressable key={i} accessibilityRole="button" onPress={() => review(item)}
          style={({ pressed }) => [s.panel, pressed && s.pressed]}>
          <View style={s.top}>
            <Text style={s.title}>{paperTitle(item)}</Text>
            <Text style={s.accent}>{item.questions.every(q=>q.manual) ? 'Tự luận' : summaryOf(item).right + '/' + item.questions.filter(q => !q.manual).length + ' đúng'}</Text>
          </View>
          <Text style={s.small}>{new Date(item.submitted ?? item.started).toLocaleDateString('vi-VN')} · {durationText(item.elapsed ?? 0)} · {item.expired ? 'Hết giờ' : item.simulation ? 'Mô phỏng' : item.deadlines || item.syncedTimed ? 'Bấm giờ' : 'Tự do'}</Text>
          <Text style={s.accent}>Xem lại kết quả  ›</Text>
        </Pressable>)}
  </>;
}
