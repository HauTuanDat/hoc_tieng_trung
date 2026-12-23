import React, { useEffect, useState } from 'react';
import { Pressable, Text, View, StyleSheet } from 'react-native';
import { UserProfile } from '../../types';
import { speakChinese } from '../../utils/speech';
import { hydrateUserSrs, peekDueSrsItems, peekScheduledSrsItems, scheduleSrsReview, subscribeSrsUpdates } from '../vocab/mobileGuidedSession';
import { ExamHeader } from './PracticeExamCatalog';

function useAgenda(user: UserProfile) {
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n => n + 1);
    const unsubscribe = subscribeSrsUpdates(update);
    void hydrateUserSrs(user).then(update);
    const timer = setInterval(update, 60_000);
    return () => { clearInterval(timer); unsubscribe(); };
  }, [user]);
  const due = peekDueSrsItems(user.id).filter(e => e.kind === 'word');
  const total = peekScheduledSrsItems(user.id).filter(e => e.kind === 'word').length;
  return { due, total };
}

export function ReviewLink({ user, open }: { user: UserProfile; open: () => void }) {
  const { due, total } = useAgenda(user);
  if (!total) return null;
  return <Pressable style={s.link} accessibilityRole="button" onPress={open}>
    <Text style={s.title}>{due.length ? 'Ôn ngay · ' + due.length + ' từ đến hạn  →' : 'Lịch ôn · ' + total + ' từ đang theo dõi  →'}</Text>
    <Text style={s.note}>Từ bạn từng nhầm trong bài học, trò chơi và đề luyện</Text>
  </Pressable>;
}

export function WordReview({ user, onBack }: { user: UserProfile; onBack: () => void }) {
  const { due, total } = useAgenda(user);
  const [revealed, setRevealed] = useState('');
  const [busy, setBusy] = useState(false);
  const current = due[0];
  const answer = async (passed: boolean) => {
    if (!current || busy) return;
    setBusy(true);
    await scheduleSrsReview({ user, level: current.level, page: current.page, kind: 'word',
      word: { id: current.wordId, hanzi: current.hanzi, pinyin: current.pinyin, meaning: current.meaning, learned: false }, passed, isReviewAttempt: true });
    setRevealed('');
    setBusy(false);
  };
  return <View style={{ flex: 1, backgroundColor: '#F1F8F4' }}>
    <ExamHeader title="Ôn tập hôm nay" backLabel="Về luyện tập" onBack={onBack} />
    <View style={s.card}>
      {current ? <>
        <Text style={s.note}>Còn {due.length} từ · Hãy nhớ nghĩa trước khi mở đáp án</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Nghe từ mẫu" onPress={() => speakChinese(current.hanzi, false)}>
          <Text style={s.hanzi}>{current.hanzi}</Text>
        </Pressable>
        {revealed === current.key ? <>
          <Text style={s.title}>{current.pinyin} · {current.meaning}</Text>
          <Pressable disabled={busy} accessibilityRole="button" style={s.button} onPress={() => void answer(true)}><Text style={s.white}>Đã nhớ</Text></Pressable>
          <Pressable disabled={busy} accessibilityRole="button" style={s.row} onPress={() => void answer(false)}><Text style={s.title}>Ôn lại ngày mai</Text></Pressable>
        </> : <Pressable accessibilityRole="button" style={s.button} onPress={() => setRevealed(current.key)}><Text style={s.white}>Xem nghĩa</Text></Pressable>}
      </> : <>
        <Text style={s.title}>Đã ôn hết từ đến hạn</Text>
        <Text style={s.note}>{total ? total + ' từ sẽ xuất hiện lại theo lịch 1, 3 và 7 ngày.' : 'Bạn đã hoàn thành các lượt ôn.'}</Text>
        <Pressable accessibilityRole="button" style={s.button} onPress={onBack}><Text style={s.white}>Về luyện tập</Text></Pressable>
      </>}
    </View>
  </View>;
}

const s = StyleSheet.create({
  link: { backgroundColor: '#DDF5EB', borderRadius: 18, padding: 16, gap: 6, marginVertical: 10 },
  title: { fontSize: 17, color: '#0D5344', fontWeight: '800' },
  note: { fontSize: 14, color: '#345B52', lineHeight: 21 },
  card: { padding: 22, margin: 18, gap: 20, borderRadius: 22, backgroundColor: '#fff' },
  hanzi: { textAlign: 'center', fontWeight: '700', fontSize: 46, color: '#143A36', paddingVertical: 32 },
  row: { padding: 15, alignItems: 'center' },
  button: { backgroundColor: '#11634F', borderRadius: 16, padding: 15, alignItems: 'center' },
  white: { fontWeight: '700', fontSize: 16, color: 'white' },
});
