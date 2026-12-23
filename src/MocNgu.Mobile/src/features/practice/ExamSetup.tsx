import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  ArrowRightIcon, BookOpenIcon, CheckCircleIcon, HeadphonesIcon, PenBrushIcon, TargetIcon,
} from '../../components/Icons';
import { ExamAudio, stopExamAudio } from './ExamAudio';
import { durationText, fixedFormNumber, paperLabel, playLimit, reviewMinutes, scheduleFor } from './examEngine';
import { green, ink, s } from './examStyles';
import { ExamBanner, ExamIcon, questionCount, type ExamLevel } from './PracticeExamCatalog';

type Mode = 'simulation' | 'timed' | 'free';

function ExamSummary({ exam, paper, timed }: { exam: ExamLevel; paper: number; timed: boolean }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = exam.writing > 0 && (width - 48) / fontScale < 315;
  const minutes = scheduleFor(exam.level, paper);
  const skills = [
    { title: 'Nghe', Icon: HeadphonesIcon, count: exam.listening, duration: minutes?.listen },
    { title: 'Đọc', Icon: BookOpenIcon, count: exam.reading, duration: minutes?.read },
    { title: 'Viết', Icon: PenBrushIcon, count: exam.writing, duration: minutes?.write },
  ];
  return (
    <View style={styles.summary}>
      <ExamBanner exam={exam}>
        <Text style={styles.eyebrow}>THI THỬ HSK 3.0</Text>
        <Text style={styles.paper}>HSK {exam.level} · {paperLabel(exam.level, paper)}</Text>
        <View style={styles.metrics}>
          <View style={styles.inline}>
            <ExamIcon name="paper" size={16} color="white" />
            <Text style={styles.metric}>{questionCount(exam)} câu</Text>
          </View>
          <View style={styles.inline}>
            <ExamIcon name={timed ? 'clock' : 'infinity'} size={16} color="white" />
            <Text style={styles.metric}>{timed ? durationText(exam.minutes * 60) : 'Tự do'}</Text>
          </View>
        </View>
      </ExamBanner>
      <View style={styles.skills}>
        {skills.filter(skill => skill.count > 0).map(({ title, Icon, count, duration }, index) => (
          <View key={title} style={[styles.skill, index > 0 && styles.divider]}>
            <View style={styles.inline}>
              <Icon color={green} size={17} />
              <Text style={styles.skillTitle}>{title}</Text>
            </View>
            <Text style={styles.detail}>{count} câu{timed && duration ? (stacked ? '\n' : ' · ') + duration + '\u00a0phút' : ''}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export function ExamSetup({ exam, paper, start }: {
  exam: ExamLevel; paper: number; start: (timed: boolean, simulation: boolean) => void;
}) {
  const [mode, setMode] = useState<Mode>('timed');
  const [soundReady, setSoundReady] = useState(false);
  const timed = mode !== 'free';
  const simulation = mode === 'simulation';
  const needsSound = simulation && !soundReady;
  const options = [
    { id: 'simulation', label: 'Mô phỏng', icon: <TargetIcon color="#7143AC" />, tint: '#F2EBFC',
      hint: 'Tự phát giọng máy và chuyển câu nghe.' },
    { id: 'timed', label: 'Bấm giờ', icon: <ExamIcon name="clock" color={green} size={22} />, tint: '#D3EFE1',
      hint: 'Tự bấm nghe, tối đa ' + playLimit(exam.level) + (exam.level >= 4 ? ' lần mỗi đoạn.' : ' lần mỗi câu.') },
    { id: 'free', label: 'Tự do', icon: <ExamIcon name="infinity" color="#265BA0" size={22} />, tint: '#E7F0FF',
      hint: 'Không giới hạn thời gian và lượt nghe.' },
  ] as const;

  return (
    <>
      <ScrollView style={s.flex} contentContainerStyle={styles.content}>
        <ExamSummary exam={exam} paper={paper} timed={timed} />
        <Text accessibilityRole="header" style={s.title}>Chọn chế độ</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Chế độ làm bài" style={styles.options}>
          {options.map(({ id, label, icon, tint, hint }) => {
            const selected = id === mode;
            return (
              <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label + '. ' + hint}
                accessibilityState={{ checked: selected }} onPress={() => setMode(id)}
                style={({ pressed }) => [styles.option, selected && styles.selected, pressed && s.pressed]}>
                <View style={[styles.icon, { backgroundColor: tint }]}>{icon}</View>
                <View style={styles.description}>
                  <Text style={styles.label}>{label}</Text>
                  <Text style={s.small}>{hint}</Text>
                </View>
                <View style={styles.radio}>
                  {selected ? <CheckCircleIcon color={green} size={24} /> : <View style={styles.circle} />}
                </View>
              </Pressable>
            );
          })}
        </View>
        <ExamAudio preview text="你好，欢迎参加听力练习。" label={soundReady ? 'Nghe thử lại' : 'Thử âm thanh'}
          onFinish={() => setSoundReady(true)} />
        <View style={styles.notes} accessibilityLiveRegion="polite">
          {needsSound && <Text style={s.accent}>Nghe hết câu thử để mở chế độ Mô phỏng.</Text>}
          {timed ? (
            <View style={styles.notice}>
              <ExamIcon name="clock" size={17} color="#91550C" />
              <Text style={styles.caution}>Thêm {reviewMinutes(exam.level)} phút soát bài nghe. Đáp án bị khóa khi chuyển phần. Thời gian vẫn đếm ngược khi thoát. Hết giờ, bài tự nộp.</Text>
            </View>
          ) : <Text style={s.small}>Bạn có thể đổi phần tùy ý. Bài được lưu trên máy và thời gian vẫn tính cả lúc nghỉ.</Text>}
          {timed && exam.level >= 4 && <Text style={s.small}>Đoạn nghe chung chỉ phát một lần cho cả nhóm. Hãy nghe hết trước khi chuyển câu.</Text>}
          {exam.writing > 0 && <Text style={s.small}>{exam.level === 2
            ? 'Bật bàn phím tiếng Trung giản thể cho 5 câu nhập chữ Hán. 5 câu còn lại yêu cầu chọn thành phần chữ.'
            : 'Bật bàn phím tiếng Trung để làm bài tự luận. Bạn tự chấm phần này sau khi nộp. Điểm tổng chỉ gồm các câu chấm tự động.'}</Text>}
          <Text style={styles.credit}>Đề do Mộc Ngữ biên soạn · {paper === fixedFormNumber
            ? 'Giữ nguyên thứ tự câu và đáp án' : 'Đảo câu theo nhóm mỗi lượt'}</Text>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <Pressable accessibilityRole="button" disabled={needsSound} accessibilityState={{ disabled: needsSound }}
          onPress={() => { stopExamAudio(); start(timed, simulation); }}
          style={({ pressed }) => [s.primary, styles.start, needsSound && styles.disabled, pressed && s.pressed]}>
          <Text style={[s.white, styles.startLabel]}>{needsSound ? 'Cần thử âm thanh' : 'Bắt đầu làm bài'}</Text>
          {!needsSound && <ArrowRightIcon color="white" size={20} />}
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  summary: { backgroundColor: 'white', borderRadius: 20, overflow: 'hidden', marginBottom: 4 },
  eyebrow: { color: '#C1F2D9', fontSize: 11, fontWeight: '800', letterSpacing: 1.3 },
  paper: { color: 'white', fontSize: 25, lineHeight: 32, fontWeight: '800' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 15, marginTop: 2 },
  metric: { color: 'white', fontSize: 14, fontWeight: '600' },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' },
  skills: { flexDirection: 'row', paddingVertical: 13 },
  skill: { flex: 1, gap: 4, alignItems: 'center', paddingHorizontal: 3 },
  divider: { borderLeftWidth: 1, borderColor: '#DFEBE4' },
  skillTitle: { fontSize: 14, fontWeight: '700', color: ink },
  detail: { fontSize: 13, lineHeight: 18, color: '#49655C', textAlign: 'center' },
  options: { gap: 9 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12,
    minHeight: 74, backgroundColor: 'white', borderWidth: 1, borderColor: '#DCE8E1' },
  selected: { borderColor: '#19835C', backgroundColor: '#EAF8F0' },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  description: { flex: 1, gap: 3 },
  label: { color: ink, fontSize: 16, lineHeight: 21, fontWeight: '700' },
  radio: { width: 24, alignItems: 'center' },
  circle: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#9BB4AA' },
  notes: { gap: 10 },
  notice: { backgroundColor: '#FFF5E4', borderRadius: 14, padding: 12, flexDirection: 'row', gap: 8 },
  caution: { color: '#79450B', flex: 1, fontSize: 13, lineHeight: 19 },
  credit: { color: '#526E62', fontSize: 12, lineHeight: 17, textAlign: 'center' },
  footer: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'white',
    borderTopWidth: 1, borderColor: '#DFEBE4' },
  start: { flexDirection: 'row', gap: 10, minHeight: 52, borderRadius: 16 },
  startLabel: { flexShrink: 1 },
  disabled: { backgroundColor: '#637D71' },
});
