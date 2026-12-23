import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AppState, ScrollView, Text, View } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { ExamSpeaking } from './ExamSpeaking';
import { ExamDashboard } from './ExamDashboard';
import { useFocusModeWhile } from '../../navigation/FocusModeContext';
import { mergeResults, packResults, unpackResults, type Row } from './examExchange';
import { examVersion } from './examVersion';
import { currentAccountId, fetchJson, getServerUrl, localKey, recordSkillActivity } from '../../services/api';
import type { UserProfile } from '../../types';
import { scheduleSrsReview } from '../vocab/mobileGuidedSession';
import { EXAM_LEVELS, ExamHeader, ExamLevelPicker, ExamPracticeList, type ExamLevel } from './PracticeExamCatalog';
import { stopExamAudio } from './ExamAudio';
import { Action, ConfirmStep, ExamItem, RoomFooter, RoomProgress, type RoomPanel } from './ExamRoom';
import { ExamSetup } from './ExamSetup';
import { ExamHistory, ExamResult } from './ExamReview';
import {
  advanceSection, answerAt, complete, createMock, currentIndex, durationText, remainingSeconds, fixedExamVersion, fixedFormNumber, formNumbers, isExpired, playLimit,
  listenOnce, writeAt, paperTitle, phaseAt, retryAttempt, summaryOf, type Attempt,
} from './examEngine';
import { currentExamLog, emptyLog, hasLegacyPictures, readExamLog, saveExamLog, settleExpired, slot, withAttempt, type ExamLog } from './examLog';
import { s } from './examStyles';

function recordResult(user: UserProfile, a: Attempt) {
  const id = 'exam:' + slot(a) + ':' + a.started;
  if (a.questions.some(q => !q.manual)) void recordSkillActivity(user, 'Quiz', summaryOf(a).right, a.questions.filter(q => !q.manual).length, id);
  a.questions.forEach((q, i) => {
    if (q.word && a.answers[i] >= 0 && a.answers[i] !== q.correct) {
      void scheduleSrsReview({ user, level: a.level, page: 0, word: q.word,
        kind: 'word', passed: false, isReviewAttempt: false, issueNote: 'Đề luyện' });
    }
  });
}

function KeepScreenOn() {
  useKeepAwake();
  return null;
}
export function PracticeExamView({ user, isActive, onBack, speak }: {
  user: UserProfile; isActive: boolean; onBack: () => void; speak: () => void;
}) {
  const key = localKey(user.id, 'exam.v1');
  const [exam, setExam] = useState<ExamLevel | null>(null);
  const [selection, setSelection] = useState<number | null>(null);
  const [a, setAttempt] = useState<Attempt | null>(null);
  const [panel, setPanel] = useState<RoomPanel>('item');
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [exchange, setExchange] = useState(false);
  const [oral, setOral] = useState(0);
  const [history, setHistory] = useState(false);
  const [savedLog, setLog] = useState(emptyLog);
  const log = useMemo(() => currentExamLog(savedLog), [savedLog]);
  const latest = useRef(emptyLog);
  const [ready, setReady] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [load, setLoad] = useState(0);
  const [now, setNow] = useState(Date.now);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const startedViewing = useRef(Date.now());
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  const active = a !== null && a.elapsed === undefined;

  const visible = isActive && foreground;
  const autoListen = !!(active && a.simulation && phaseAt(a, now).name === 'Nghe');
  const advanceAudio = useEffectEvent(() => {
    if (active && autoListen && a.index < phaseAt(a, Date.now()).to) jump(a.index + 1);
  });
  const readyToAdvance = !!(active && autoListen && (a.plays?.[a.index] ?? 0) >= playLimit(a.level));
  useEffect(() => {
    if (!visible || panel !== 'item' || !readyToAdvance) return;
    const timer = setTimeout(() => advanceAudio(), 5000);
    return () => clearTimeout(timer);
  }, [visible, panel, readyToAdvance, a?.index]);
  useEffect(() => { startedViewing.current = Date.now(); }, [a?.index, a?.started, visible, panel]);

  function track(d: Attempt, t: number) {
    if (panel !== 'item' || !visible) return d;
    const spent = (d.spent?.[d.index] ?? 0) + Math.max(0, t - startedViewing.current);
    startedViewing.current = t;
    return { ...d, spent: { ...d.spent, [d.index]: spent } };
  }
  function resetScroll() {
    stopExamAudio();
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function show(next: RoomPanel) {
    resetScroll();
    setPanel(next);
  }
  function goBack() {
    if (active) { if (panel === 'item') change(d => d); show(panel === 'item' ? 'exit' : 'item'); return; }
    resetScroll();
    if (oral) setOral(0);
    else if (a) setAttempt(null);
    else if (history) setHistory(false);
    else if (selection) setSelection(null);
    else if (exam) setExam(null);
    else onBack();
  }
  useFocusModeWhile(isActive, goBack);

  function persist(next: ExamLog) {
    latest.current = next;
    setLog(next);
    void saveExamLog(key, next).then(() => setSaveFailed(false), () => setSaveFailed(true));
  }
  async function exchangeResults(guest: boolean) {
    if (syncBusy || user.isOffline || !user.id || currentAccountId() !== user.id) return;
    setSyncBusy(true);
    setSyncMessage('');
    try {
      if (!guest && !getServerUrl().startsWith('https://')) {
        setSyncMessage('Cần máy chủ HTTPS để gửi bài thi. Bài trên máy vẫn được giữ.');
        return;
      }
      const incoming = guest
        ? currentExamLog(await readExamLog(localKey(0,'exam.v1'))).history.filter((h): h is Attempt => typeof h !== 'string')
        : await syncPaperBanks();
      if (currentAccountId() !== user.id) return;
      const next=mergeResults(latest.current,incoming);
      latest.current=next;
      setLog(next);
      await saveExamLog(key,next);
      setSyncMessage(guest ? 'Đã hợp nhất lịch sử khách trên máy. Bản gốc vẫn được giữ.' : 'Đã đồng bộ các đề cùng phiên bản. Bài đang làm vẫn ở thiết bị này.');
    } catch {
      setSyncMessage('Chưa đồng bộ được. Kiểm tra kết nối và thử lại. Lịch sử trên thiết bị vẫn được giữ.');
    } finally { setSyncBusy(false); }
  }
  async function syncPaperBanks() {
    const rows = packResults(latest.current);
    // Keep older clients on their original bank and answer keys.
    const banks = [
      { version: examVersion, rows: rows.filter(row => row.paper !== fixedFormNumber) },
      { version: fixedExamVersion, rows: rows.filter(row => row.paper === fixedFormNumber) },
    ];
    const results = await Promise.all(banks.map(async bank => unpackResults(
      await fetchJson<Row[]>('/api/mobile/exam-results/' + bank.version, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bank.rows),
      }, 20000)
    )));
    return results.flat();
  }
  function update(next: Attempt) {
    setAttempt(next);
    persist(withAttempt(latest.current, next));
  }
  function expireDue(t: number) {
    const input = active && isExpired(a,t) ? {...latest.current,drafts:latest.current.drafts.map(d =>
      d.started===a.started && slot(d)===slot(a) ? track(d,d.deadlines!.final) : d)} : latest.current;
    const { log: next, completed } = settleExpired(input, t);
    if (!completed.length) return;
    persist(next);
    for (const done of completed) {
      recordResult(user, done);
      if (active && a.started === done.started && slot(a) === slot(done)) {
        show('item');
        setAttempt(done);
      }
    }
  }
  const hydrate = useEffectEvent((saved: ExamLog) => {
    latest.current = saved;
    setLog(saved);
    const time = Date.now();
    setNow(time);
    expireDue(time);
    setReady(true);
  });
  useEffect(() => {
    let alive = true;
    void readExamLog(key).then(saved => {
      if (alive) hydrate(saved);
    }, () => { if (alive) setReadFailed(true); });
    return () => { alive = false; };
  }, [key, load]);

  function syncClock(t: number) {
    setNow(t);
    expireDue(t);
    if (!active || isExpired(a, t)) return;
    if (phaseAt(a, t).name !== phaseAt(a, now).name) {
      const index = currentIndex(a, t);
      show('item');
      if (a.index !== index) update({ ...track(a,t), index });
    }
  }
  const tick = useEffectEvent(() => syncClock(Date.now()));
  const background = useEffectEvent(() => {
    if (active && foreground) change(d => ({...d, interruptions:(d.interruptions ?? 0)+1}));
    stopExamAudio();
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') background();
      setForeground(state === 'active');
      if (state === 'active' && isActive) tick();
    });
    return () => sub.remove();
  }, [isActive]);
  const running = active || log.drafts.some(d => d.deadlines);
  useEffect(() => {
    if (!running || !isActive) return;
    const initial = setTimeout(() => tick(), 0);
    const timer = setInterval(() => tick(), 1000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [running, isActive]);
  useEffect(() => () => stopExamAudio(), [isActive]);

  function enter(draft: Attempt, t: number) {
    expireDue(t);
    show('item');
    setSelection(null);
    setNow(t);
    if (isExpired(draft, t)) { setAttempt(complete(draft, t)); return; }
    update({ ...draft, index: currentIndex(draft, t) });
  }
  function selectPaper(paper: number) {
    if (!exam || !formNumbers.includes(paper)) return;
    const id = slot({ level: exam.level, paper, mock: true });
    const draft = latest.current.drafts.find(d => slot(d) === id);
    if (draft) enter(draft, Date.now());
    else { resetScroll(); setSelection(paper); }
  }

  // A button press or a speech callback can arrive between ticks. Re-read the
  // latest answers and reject stale actions at a deadline or after navigation.
  function change(fn: (draft: Attempt, t: number) => Attempt, navigate = false) {
    if (!active) return;
    const draft = latest.current.drafts.find(d => slot(d) === slot(a) && d.started === a.started);
    if (!draft || draft.index !== a.index) return;
    const t = Date.now();
    if (isExpired(draft, t) || phaseAt(draft, t).name !== phaseAt(a, now).name) {
      syncClock(t);
      return;
    }
    const next = fn(track(draft,t), t);
    if (navigate) { show('item'); setNow(t); }
    if (next === draft) return;
    update(next);
    if (next.elapsed !== undefined) recordResult(user, next);
  }
  function jump(index: number) {
    change((d, t) => ({ ...d, index: currentIndex({ ...d, index }, t) }), true);
  }
  function confirm() {
    if (panel === 'exit') {
      syncClock(Date.now());
      setAttempt(null);
      setHistory(false);
      setExam(null);
      show('item');
    } else {
      change(advanceSection, true);
    }
  }

  function body() {
    if (readFailed) return <>
      <Text style={s.bad}>Không đọc được lịch sử trên máy. Bạn có thể thử tải lại để giữ các bài đã lưu.</Text>
      <Action label="Tải lại" onPress={() => { setReadFailed(false); setLoad(v => v + 1); }} />
    </>;
    if (!ready) return <Text style={s.small}>Đang mở đề…</Text>;
    if (oral) return visible ? <ExamSpeaking level={oral} /> : null;
    if (a) {
      if (a.elapsed !== undefined) {
        const previous = log.drafts.find(d => d.retry && d.retryOf === a.started && d.level === a.level &&
          d.paper === a.paper && !!d.mock === !!a.mock);
        return <ExamResult key={a.started} a={a} back={goBack} resume={!!previous}
          retry={() => enter(previous ?? retryAttempt(a), Date.now())} />;
      }
      if (panel !== 'item') return <ConfirmStep a={a} now={now} exit={panel === 'exit'}
        cancel={() => show('item')} accept={confirm} />;
      if (!visible && autoListen) return <Text style={s.small}>Đã ngắt âm thanh. Đồng hồ vẫn chạy.</Text>;
      return <ExamItem key={a.index + phaseAt(a, now).name} a={a} now={now}
        typeAnswer={text => change((d, t) => writeAt(d, d.index, text, t))}
        choose={v => change((d, t) => answerAt(d, d.index, v, t))}
        onListen={() => change((d, t) => listenOnce(d, d.index, t))} />;
    }
    if (history) return <ExamHistory history={log.history} review={result => { resetScroll(); setAttempt(result); }} />;
    if (exam) return <ExamPracticeList exam={exam} log={log} onStart={selectPaper} />;
    return <>
      <ExamDashboard log={log} initialLevel={Number(user.currentLevel?.match(/[1-6]/)?.[0] ?? 1)}
        save={goal => persist({...latest.current,goal})}
        open={level => {resetScroll(); setExam(EXAM_LEVELS[level-1]);}}
        start={draft => enter(draft, Date.now())} speak={level => {
          if (level < 3) speak();
          else {resetScroll(); setOral(level);}
        }}
        history={() => {resetScroll(); setHistory(true);}} />
      {log.drafts.length > 0 && <Text style={s.title}>Bài đang làm</Text>}
      {log.drafts.map(d => <View key={slot(d)} style={s.panel}>
        <Text style={s.title}>{paperTitle(d)}</Text>
        {hasLegacyPictures(d) && <Text style={s.small}>Bản 5 tranh đã lưu. Bạn có thể chọn lại đề này trong danh sách để làm bản 3 tranh.</Text>}
        <Text style={s.text}>Đã trả lời {d.answers.filter(v => v >= 0).length}/{d.answers.length} câu
          {d.deadlines ? ' · Còn ' + durationText(remainingSeconds(d.deadlines.final, now)) : ' · Tự do'}</Text>
        <Action label="Tiếp tục làm bài" onPress={() => enter(d, Date.now())} />
      </View>)}
      {log.history.length > 0 && <Action label={'Lịch sử làm bài · ' + log.history.length} secondary
        onPress={() => { resetScroll(); setHistory(true); }} />}
      {user.id > 0 && !user.isOffline && <>
        <Action secondary label="Đồng bộ và nhập lịch sử" onPress={()=>setExchange(!exchange)} />
        {exchange && <View style={s.panel}>
          <Text style={s.text}>Đồng bộ tối đa 100 đề mới đã nộp cùng phiên bản, gồm đáp án và bài viết. Không gửi bản ghi âm hay bài đang làm.</Text>
          <Action label={syncBusy?'Đang xử lý…':'Đồng bộ với tài khoản qua HTTPS'} disabled={syncBusy} onPress={()=>void exchangeResults(false)} />
          <Text style={s.small}>Chỉ nhập khi bạn là người đã làm các bài khách trên máy này. Bản sao sẽ thuộc tài khoản hiện tại.</Text>
          <Action secondary disabled={syncBusy} label="Nhập lịch sử khách vào tài khoản này" onPress={()=>void exchangeResults(true)} />
          {!!syncMessage && <Text accessibilityRole="alert" style={s.text}>{syncMessage}</Text>}
        </View>}
      </>}
      <ExamLevelPicker onSelect={level => { resetScroll(); setExam(level); }} />
    </>;
  }

  const showingCatalog = exam && !selection && !a && !history && !oral;
  const title = oral ? 'Phòng luyện nói' : a ? active ? 'HSK ' + a.level + ' · Câu ' + (a.index + 1) + '/' + a.questions.length
    : 'Kết quả' : history ? 'Lịch sử làm bài' : selection ? 'Trước khi thi' : exam ? 'Đề luyện HSK ' + exam.level : 'Trung tâm luyện thi';
  return <View style={s.root}>
    {visible && active && <KeepScreenOn />}
    <ExamHeader title={title} backLabel={active && panel === 'item' ? 'Thoát bài thi' : 'Quay lại'} onBack={goBack} />
    <View style={[s.frame, showingCatalog && s.catalogWidth]}>
      {saveFailed && <View style={s.control}>
        <Text style={s.bad}>Chưa lưu được bài trên thiết bị. Hãy kiểm tra bộ nhớ.</Text>
        <Action secondary label="Thử lưu lại" onPress={() => persist(latest.current)} />
      </View>}
      {active && <RoomProgress a={a} now={now} />}
      {ready && !readFailed && !oral && !a && !history && exam && selection !== null ? (
        <ExamSetup exam={exam} paper={selection}
          start={(timed, simulation) => {
            const now = Date.now();
            enter({ ...createMock(exam.level, timed, now, selection), simulation }, now);
          }} />
      ) : (
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" ref={scroll} style={s.flex} contentContainerStyle={[s.content, showingCatalog && s.catalogWidth]}>
          {body()}
        </ScrollView>
      )}
      {active && panel === 'item' && <RoomFooter a={a} now={now} jump={jump}
        onConfirm={() => { change(d => d); show('confirm'); }} />}
    </View>
  </View>;
}
