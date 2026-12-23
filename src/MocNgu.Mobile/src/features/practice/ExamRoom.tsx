import React, { useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { ExamAudio } from './ExamAudio';
import { ExamPhoto } from './ExamPhoto';
import { scenes } from './examScenes';
import { Attempt, Question, durationText, remainingSeconds, phaseAt, playLimit, listeningText } from './examEngine';
import { green, s } from './examStyles';
export type RoomPanel = 'item' | 'confirm' | 'exit';
export function Action({ label, onPress, secondary, disabled }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => [secondary ? s.secondary : s.primary, disabled && s.disabled, pressed && s.pressed]}>
    <Text style={secondary ? [s.accent, s.center] : s.white}>{label}</Text>
  </Pressable>;
}

function Countdown({ label, seconds }: { label: string; seconds: number }) {
  const color = seconds <= 60 ? '#A33532' : seconds <= 300 ? '#8E5009' : green;
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={label + ' ' + durationText(seconds)}>
      <Text style={s.small}>{label}</Text>
      <Text style={[s.timer, { color }]}>{durationText(seconds)}</Text>
    </View>
  );
}

export function RoomProgress({ a, now }: { a: Attempt; now: number }) {
  const range = phaseAt(a, now);
  const total = a.deadlines && remainingSeconds(a.deadlines.final, now);
  const section = range.until !== undefined && range.until !== a.deadlines?.final
    ? remainingSeconds(range.until, now) : undefined;
  const next = section ?? total;
  const done = a.answers.filter(v => v >= 0).length;
  return <View style={s.bar}>
    {total !== undefined ? (
      <View style={s.clocks}>
        <Countdown label="Cả bài còn" seconds={total} />
        {section !== undefined && (
          <View style={s.sectionClock}>
            <Countdown label={range.name} seconds={section} />
          </View>
        )}
      </View>
    ) : (
      <Text style={[s.accent, s.center]}>{a.retry ? 'Ôn lại' : 'Tự do'} · Không giới hạn</Text>
    )}
    {(next === 300 || next === 60) && <Text accessibilityRole="alert" style={s.warn}>Còn {next / 60} phút {section === undefined ? 'để làm bài' : 'cho phần này'}.</Text>}
    <View style={s.rail} accessibilityRole="progressbar" accessibilityLabel="Số câu đã trả lời"
      accessibilityValue={{ min: 0, max: a.answers.length, now: done }}>
      <View style={[s.fill, { width: (done * 100 / a.answers.length) + '%' as `${number}%` }]} />
    </View>
  </View>;
}

function Options({ q, picked, choose, expanded }: { q: Question; picked: number; choose: (answer: number) => void; expanded: boolean }) {
  const trio = q.skill === 'Nghe' && q.pictures?.length === 3;
  return <View accessibilityRole="radiogroup" style={q.pictures ? s.photos : { gap: 8 }}>
    {q.choices.map((choice, i) => {
      const letter = 'ABCDEF'[i];
      const checked = i === picked;
      const photo = q.pictures?.[i];
      const [label, pinyin] = choice.split('\n');
      return <Pressable key={i} accessibilityRole="radio" accessibilityState={{ checked }} aria-checked={checked}
        accessibilityLabel={letter + '. ' + choice} onPress={() => choose(i)}
        style={({ pressed }) => [photo ? s.photoItem : s.option, trio && !expanded && s.trioItem,
          photo && expanded ? {width:"100%"} : null, checked && s.checked, pressed && s.pressed]}>
        {photo && (trio || 'photo' in scenes[photo] ? <ExamPhoto id={photo} size={expanded ? 340 : undefined} /> :
          <Image style={[s.photo,expanded && {height:245}]} source={scenes[photo].source} resizeMode="contain" accessible={false} />)}
        <View style={[s.letter, photo && (trio ? s.trioLetter : s.photoLetter), checked && s.selectedLetter]}>
          <Text style={checked ? s.white : s.accent}>{letter}</Text>
        </View>
        {!photo && <View style={s.flex}>
          <Text style={s.answer}>{label}</Text>
          {pinyin && <Text style={s.small}>{pinyin}</Text>}
        </View>}
        {checked && !photo && <Text style={s.accent}>✓</Text>}
      </Pressable>;
    })}
  </View>;
}

export function ExamItem({ a, now, choose, typeAnswer, onListen }: {
  a: Attempt; now: number; choose: (answer: number) => void; typeAnswer: (value: string) => void; onListen: () => void;
}) {
  const [expanded,setExpanded] = useState(false);
  const q = a.questions[a.index];
  const check = phaseAt(a, now).name === 'Soát bài nghe';
  const limited = a.mock && a.deadlines;
  const remaining = limited ? Math.max(0, playLimit(a.level) - (a.plays?.[a.index] ?? 0)) : undefined;
  const group = q.group ? a.questions.flatMap((item, i) => item.group === q.group ? [i] : []) : [];
  const audio = q.skill === 'Nghe' ? listeningText(a, a.index) : '';
  return <>
    <Text style={s.accent}>{q.skill}{q.part ? ' · Phần ' + q.part : ''}</Text>
    <Text style={s.title}>{q.prompt}</Text>
    {group.length > 1 && <View style={[s.control, s.tint]}>
      <Text style={s.accent}>{q.pictures ? 'Cùng bộ tranh' : 'Cùng ngữ liệu'} · Câu {group[0] + 1}–{group[group.length - 1] + 1}</Text>
      <Text style={s.text}>{group.map(i => (i + 1) + ' · ' + ('ABCDEF'[a.answers[i]] ?? '—')).join('     ')}</Text>
      {q.skill === 'Nghe' && !q.pictures && !check && limited && <Text style={s.small}>
        {audio === q.text ? 'Nghe đoạn chung và câu hỏi. Các câu tiếp theo chỉ phát câu hỏi.' : 'Đã phát đoạn chung. Lượt này chỉ phát câu hỏi.'}
      </Text>}
    </View>}
    {(q.pictures || q.picture || q.story) && <Action secondary label={expanded?'Thu nhỏ tranh':'Phóng to tranh'} onPress={()=>setExpanded(!expanded)} />}
    {q.story && <View style={s.photos}>{q.story.map((id, i) => <View key={i} style={[s.photoItem,expanded && {width:"100%"}]}>
      <Image source={scenes[id].source} style={[s.photo,expanded && {height:245}]} accessibilityLabel={scenes[id].label} resizeMode="contain" />
      <Text style={s.accent}>{i + 1}</Text>
    </View>)}</View>}
    {q.picture && <Image source={scenes[q.picture].source} style={[s.picture,expanded && {height:245,maxWidth:480}]}
        accessibilityLabel={scenes[q.picture].label} resizeMode="contain" />}
    {q.skill === 'Nghe' ? check
      ? <Text style={s.warn}>Đang soát đáp án phần nghe. Đã hết thời gian phát âm thanh.</Text>
      : <ExamAudio text={audio} auto={!!a.simulation} remaining={remaining} onListen={onListen} />
      : <View style={[s.panel, s.tint]}>
        {q.text.split('\n').map((line, i) => <View key={i} style={{ gap: 3 }}>
          <Text style={line.length <= 5 ? s.hanzi : line.length > 50 ? [s.question, {textAlign:"left", fontSize:19,lineHeight:32,fontWeight:"500"}] : s.question}>{line}</Text>
          {q.pinyin && <Text style={[s.text, s.center]}>{q.pinyin.split('\n')[i]}</Text>}
        </View>)}
      </View>}
    {q.character ? <View style={s.panel}>
      <Text style={s.accent}>{q.manual ? 'Bài viết · ' + ((a.written?.[a.index] ?? '').match(/[\u3400-\u9fff]/g)?.length ?? 0) + ' chữ Hán' : 'Chữ của bạn'}</Text>
      <TextInput accessibilityLabel="Nhập chữ Hán" multiline={!!q.manual} style={[s.control, q.manual ? [s.question, { minHeight: 160, textAlignVertical: 'top' }] : s.hanzi]} value={a.written?.[a.index] ?? ''}
        onChangeText={typeAnswer} maxLength={q.manual ? 3000 : 24} autoCorrect={false} autoCapitalize="none" returnKeyType={q.manual ? "default" : "done"} />
      {q.manual ? <Text style={s.small}>Bài viết sẽ được lưu để tự đánh giá sau khi nộp.</Text> : <Text style={s.small}>Chuyển sang bàn phím tiếng Trung giản thể và nhập một chữ. Bạn có thể dùng chế độ viết tay của bàn phím.</Text>}
    </View> : <Options expanded={expanded} q={q} picked={a.answers[a.index]} choose={choose} />}
    {!q.manual && a.answers[a.index] >= 0 && <Pressable accessibilityRole="button" style={s.cardButton}
      onPress={() => q.character ? typeAnswer('') : choose(-1)}><Text style={[s.accent, s.center]}>Bỏ lựa chọn</Text></Pressable>}
  </>;
}

export function RoomFooter({ a, now, jump, onConfirm }: {
  a: Attempt; now: number; jump: (index: number) => void; onConfirm: () => void;
}) {
  const range = phaseAt(a, now);
  if (a.simulation && range.name === 'Nghe') return <View style={s.footer}>
    <Text style={[s.accent,s.center]}>{a.index === range.to ? 'Câu cuối · Chờ đến phần soát bài' : 'Tự chuyển câu sau khi nghe xong'}</Text>
  </View>;
  const atEnd = a.index === range.to;
  const step = range.to === a.answers.length - 1 ? 'Nộp bài' : range.name === 'Đọc' ? 'Sang phần viết' : 'Sang phần đọc';
  return <View style={s.footer}>
    <View style={s.row}>
      <Action secondary disabled={a.index === range.from} label="Câu trước" onPress={() => jump(a.index - 1)} />
      <View style={s.flex}>
        <Action label={atEnd ? step : a.answers[a.index] < 0 ? 'Bỏ qua' : 'Câu tiếp theo'}
          onPress={() => atEnd ? onConfirm() : jump(a.index + 1)} />
      </View>
    </View>
  </View>;
}

export function ConfirmStep({ a, now, exit, cancel, accept }: {
  a: Attempt; now: number; exit: boolean; cancel: () => void; accept: () => void;
}) {
  const phase = phaseAt(a, now);
  const transition = phase.to < a.questions.length - 1;
  const next = phase.name === 'Đọc' ? 'viết' : 'đọc';
  const current = phase.name === 'Đọc' ? 'đọc' : 'nghe';
  const blanks = a.answers.slice(0, phase.to + 1).filter(n => n < 0).length;
  const lockedBlanks = a.answers.slice(0, phase.from).filter(n => n < 0).length;
  return <View style={s.panel}>
    <Text style={s.title}>{exit ? 'Rời bài thi?' : transition ? 'Kết thúc phần ' + current + '?' : 'Xác nhận nộp bài?'}</Text>
    {exit ? <Text style={s.text}>Bạn có thể mở lại đề này ở mục Bài đang làm.
      {a.deadlines ? ' Đồng hồ vẫn chạy khi bạn rời đề. Hết giờ, hệ thống sẽ chốt đáp án.' : ''}</Text> :
      <>
        <Text style={s.text}>{transition ? 'Tính đến hết phần ' + current + ', bạn' : 'Cả bài'} còn {blanks} câu trống.</Text>
        {lockedBlanks > 0 && <Text style={s.small}>Trong đó có {lockedBlanks} câu trống thuộc phần đã khóa.</Text>}
        <Text style={s.warn}>{transition ? 'Khi sang phần ' + next + ', bạn không thể sửa đáp án ' + current + '.' : 'Sau khi nộp, bạn có thể xem lời giải và ôn lại.'} Câu trống không có điểm.</Text>
      </>}
    <Action label={exit ? 'Về danh sách' : transition ? 'Xác nhận sang phần ' + next : 'Xác nhận nộp bài'} onPress={accept} />
    <Action label="Tiếp tục làm bài" secondary onPress={cancel} />
  </View>;
}
