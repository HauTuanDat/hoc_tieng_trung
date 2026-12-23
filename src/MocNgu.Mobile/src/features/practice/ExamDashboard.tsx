import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { accuracy, createMock, drill, formNumbers, mistakeBook, paperLabel, type Attempt } from './examEngine';
import { hasLegacyPictures, type ExamLog } from './examLog';
import { Action } from './ExamRoom';
import { s } from './examStyles';

type Goal = NonNullable<ExamLog['goal']>;
const levels = [1, 2, 3, 4, 5, 6];
function calendarDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const day = Date.parse(value);
  return Number.isFinite(day) && new Date(day).toISOString().slice(0,10) === value ? day : NaN;
}

export function ExamDashboard({ log, initialLevel, save, open, start, history, speak }: {
  log: ExamLog; initialLevel: number; save: (goal: Goal) => void;
  open: (level: number) => void; start: (draft: Attempt) => void;
  history: () => void; speak: (level: number) => void;
}) {
  const [edit, setEdit] = useState(false);
  const [skills, setSkills] = useState(false);
  const [goal, setGoal] = useState<Goal>(log.goal ?? { level: initialLevel, percent: 80, date: '' });
  const { level, percent, date } = goal;
  const now = new Date();
  const days = (calendarDay(date) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000;
  const scores = log.history.filter((a): a is Attempt => typeof a !== 'string' && !!a.mock &&
    !a.retry && a.level === level && a.paper >= 2);
  const completed = new Set(scores.map(a => a.paper));
  const recent = scores.slice(0,5).map(accuracy);
  const mean = recent.length ? Math.round(recent.reduce((sum,n) => sum+n,0)/recent.length) : null;
  const book = useMemo(() => mistakeBook(log.history, level), [log.history, level]);
  const priority = ['Nghe','Đọc','Viết','Từ vựng'].map(skill => ({
    skill, questions:book.filter(q=>q.skill===skill),
  })).sort((a,b)=>b.questions.length-a.questions.length)[0];
  const draft = log.drafts.find(a => a.level === level && a.mock && !a.retry && !hasLegacyPictures(a));
  const next = formNumbers.find(n => !completed.has(n)) ?? 2;
  function practice(skill?: string) {
    const questions = skill ? createMock(level, false, Date.now(), next).questions.filter(q => q.skill === skill) : book;
    const title = skill ? 'Luyện ' + skill.toLowerCase() : 'Sổ câu sai';
    const existing = log.drafts.find(a => a.level === level && a.practiceLabel === title && !hasLegacyPictures(a));
    if (existing) return start(existing);
    if (questions.length) start(drill(level, questions, title, Date.now()));
  }
  return <>
    <View style={styles.hero}>
      <View style={s.top}>
        <Text style={styles.eyebrow}>MỤC TIÊU   /   HSK {level}</Text>
        <Pressable accessibilityRole="button" style={styles.button} onPress={() => {
          if (edit) setGoal(log.goal ?? { level: initialLevel, percent: 80, date: '' });
          setEdit(!edit);
        }}><Text style={styles.white}>{edit ? 'Hủy' : 'Chỉnh mục tiêu'}</Text></Pressable>
      </View>
      <Text style={styles.large}>{mean === null ? 'Bắt đầu luyện thi' : mean + '% đúng'}</Text>
      <Text style={styles.white}>{mean === null ? 'Mục tiêu ' + percent + '% câu chấm tự động' :
        'Trung bình ' + recent.length + ' lượt gần nhất  ·  Mục tiêu ' + percent + '%'}
        {!!date && Number.isFinite(days) ? days > 0 ? '  ·  Còn ' + days + ' ngày' : days === 0 ? '  ·  Thi hôm nay' : '  ·  Đã qua ngày thi' : ''}</Text>
      <View style={styles.track}>{formNumbers.map(id =>
        <View key={id} style={[styles.segment,completed.has(id) && styles.filled]} />)}</View>
      <Text style={styles.eyebrow}>{completed.size}/{formNumbers.length} đề trong lịch sử{scores.length ? '    ·    Cao nhất ' + Math.max(...scores.map(accuracy)) + '%' : ''}</Text>
      {!edit && <Pressable accessibilityRole="button" style={styles.cta} onPress={() => draft ? start(draft) : open(level)}>
        <Text style={s.white}>{draft ? 'Tiếp tục bài đang làm' : 'Chọn đề HSK ' + level}    →</Text>
      </Pressable>}
    </View>
    {edit && <View style={s.panel}>
      <Text style={s.title}>Kế hoạch thi</Text>
      <View style={s.wrap}>{levels.map(n => <Pressable key={n} accessibilityRole="button" accessibilityState={{ selected: level === n }}
        style={[s.cell, level === n && s.checked]} onPress={() => setGoal({...goal,level:n})}><Text style={s.accent}>{n}</Text></Pressable>)}</View>
      <Text style={s.text}>Tỷ lệ đúng mong muốn</Text>
      <View style={s.wrap}>{[60,70,80,90,100].map(n => <Pressable key={n} accessibilityRole="button"
        style={[s.pill,percent === n && s.checked]} onPress={() => setGoal({...goal,percent:n})}><Text style={s.accent}>{n}%</Text></Pressable>)}</View>
      <Text style={s.text}>Ngày thi dự kiến · Không bắt buộc</Text>
      <TextInput accessibilityLabel="Ngày thi năm-tháng-ngày" value={date} placeholder="YYYY-MM-DD" style={[s.control,s.text]}
        onChangeText={v => setGoal({...goal,date:v.trim()})} maxLength={10} />
      {!!date && !Number.isFinite(days) && <Text style={s.bad}>Nhập ngày hợp lệ theo dạng 2027-08-25.</Text>}
      <Action label="Lưu mục tiêu" disabled={!!date && !Number.isFinite(days)} onPress={() => { save(goal); setEdit(false); }} />
    </View>}
    {!edit && <>
      <View style={s.row}>
        <View style={s.flex}><Action secondary label="Luyện kỹ năng" onPress={() => setSkills(!skills)} /></View>
        <View style={s.flex}><Action secondary label={'Sổ câu sai · '+book.length} disabled={!book.length} onPress={() => practice()} /></View>
      </View>
      {priority.questions.length>0 && <View style={[s.panel,s.tint]}>
        <Text style={s.accent}>NÊN ÔN TRƯỚC   /   {priority.skill}</Text>
        <Text style={s.text}>{priority.questions.length} câu sai hoặc bỏ trống. Làm đúng để gỡ khỏi sổ.</Text>
        <Action secondary label={'Ôn ' + priority.skill.toLowerCase() + ' · Tối đa 12 câu'}
          onPress={()=>{
            const title='Ôn trọng tâm · '+priority.skill;
            start(log.drafts.find(a=>a.level===level && a.practiceLabel===title && !hasLegacyPictures(a)) ??
              drill(level,priority.questions,title,Date.now()));
          }} />
      </View>}
      {skills && <View style={s.panel}>
        <Text style={s.title}>Luyện riêng · HSK {level}</Text>
        <Text style={s.small}>Tối đa 12 câu từ {paperLabel(level, next)}. Lượt luyện riêng có thể làm bạn gặp trước nội dung đề.</Text>
        <View style={s.wrap}>{['Nghe','Đọc',...(level>1?['Viết']:[])].map(skill =>
          <Action key={skill} secondary label={skill} onPress={() => practice(skill)} />)}
          <Action secondary label="Luyện nói" onPress={() => speak(level)} />
        </View>
      </View>}
      {!!recent.length && <View style={s.panel}>
        <View style={s.top}><Text style={s.title}>Tiến bộ HSK {level}</Text><Action label="Lịch sử" secondary onPress={history} /></View>
        {scores.slice(0,5).map(a => <View key={a.started} style={s.row}>
          <Text style={s.small}>{paperLabel(level, a.paper)}</Text>
          <View style={[s.rail,s.flex]}><View style={[s.fill,{width: (accuracy(a)+'%') as `${number}%`}]} /></View>
          <Text style={s.accent}>{accuracy(a)}%</Text>
        </View>)}
        <Text style={s.small}>Từ mới đến cũ · Chỉ tính câu chấm tự động. Sổ câu sai bỏ câu đã sửa đúng ở lượt sau.</Text>
      </View>}
    </>}
  </>;
}

const styles = StyleSheet.create({
  hero:{backgroundColor:'#0C473B',borderRadius:24,padding:20,gap:10},
  eyebrow:{color:'#BCEDCF',fontSize:13,fontWeight:'700',letterSpacing:0.4},
  white:{color:'#F0FFF8',fontSize:14,lineHeight:21,fontWeight:'600'},
  large:{color:'white',fontWeight:'900',fontSize:30,lineHeight:38},
  button:{paddingVertical:11,paddingHorizontal:12,borderRadius:18,backgroundColor:'#285F51'},
  track:{flexDirection:'row',gap:4,marginTop:6},segment:{height:7,borderRadius:4,backgroundColor:'#447165',flex:1},
  filled:{backgroundColor:'#BBEE91'},cta:{borderRadius:14,backgroundColor:'#15765A',padding:14,marginTop:6},
});
