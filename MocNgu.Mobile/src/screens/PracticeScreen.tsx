import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Colors, SkillThemes } from '../theme';
import { UserProfile, VocabWord } from '../types';
import { fetchLesson, recordSkillActivity } from '../services/api';
import { OFFLINE_VOCAB_BY_LEVEL } from '../data/offlineVocab';
import { speakChinese } from '../utils/speech';
import {
  evaluateCharacterHandwriting,
  getExpectedStrokeCount,
  GUIDED_STROKE_CHARACTERS,
  HandwritingEvaluation,
  matchesGuidedStroke,
  parseSvgPathPoints,
  pointsToSvgPolyline,
} from '../utils/handwritingEval';
import { LessonHeaderBar } from '../components/LessonHeaderBar';
import {
  AiChatIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CheckCircleIcon,
  GrammarListIcon,
  HeadphonesIcon,
  MicIcon,
  PenBrushIcon,
  SpeakerIcon,
  SwordsIcon,
  WarningIcon,
} from '../components/Icons';

type PracticeMode = 'hub' | 'listening' | 'quiz' | 'writing' | 'sentence';

interface Props {
  user: UserProfile;
  level: number;
  page: number;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  initialMode?: string;
  initialWord?: VocabWord | null;
  onOpenVocabStudy?: () => void;
  onOpenSpeaking?: (word?: VocabWord) => void;
  onOpenAiChat?: (word?: VocabWord) => void;
  onOpenArena?: () => void;
  onBackHome?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const CANVAS_SIZE = 240;

function normalizeMode(raw?: string): PracticeMode {
  if (
    raw === 'listening' ||
    raw === 'quiz' ||
    raw === 'writing' ||
    raw === 'sentence' ||
    raw === 'hub'
  ) {
    return raw;
  }
  return 'hub';
}

export function PracticeScreen({
  user,
  level,
  page,
  onChangeLevel,
  onChangePage,
  initialMode,
  initialWord,
  onOpenVocabStudy,
  onOpenSpeaking,
  onOpenAiChat,
  onOpenArena,
}: Props) {
  const [mode, setMode] = useState<PracticeMode>(normalizeMode(initialMode));
  const [words, setWords] = useState<VocabWord[]>([]);
  const [extraSentences, setExtraSentences] = useState<VocabWord[]>([]);
  const [lastPage, setLastPage] = useState(1);
  const [lessonTitle, setLessonTitle] = useState('');

  // Quiz & Listening state
  const [qIndex, setQIndex] = useState(0);
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);

  // Sentence scramble state
  const [sIndex, setSIndex] = useState(0);
  const [selectedTileIndices, setSelectedTileIndices] = useState<number[]>([]);
  const [sentenceChecked, setSentenceChecked] = useState<boolean | null>(null);

  // Touch handwriting state
  const [writeSubMode, setWriteSubMode] = useState<'lesson' | 'guided'>('lesson');
  const [wIndex, setWIndex] = useState(0);
  const [charIdx, setCharIdx] = useState(0);
  const [guidedCharIdx, setGuidedCharIdx] = useState(0);
  const [guidedStrokeIdx, setGuidedStrokeIdx] = useState(0);
  const [guidedHint, setGuidedHint] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [strokes, setStrokes] = useState<string[]>([]);
  const [currentStroke, setCurrentStroke] = useState<string>('');
  const [showGuide, setShowGuide] = useState(true);
  const [touchingPad, setTouchingPad] = useState(false);
  const [writeEval, setWriteEval] = useState<HandwritingEvaluation | null>(null);
  const activePathRef = useRef<string>('');
  const strokeFinishHandlerRef = useRef<(finishedPath: string) => void>(() => {});

  useEffect(() => {
    setMode(normalizeMode(initialMode));
  }, [initialMode]);

  useEffect(() => {
    let active = true;
    (async () => {
      const lesson = await fetchLesson(user, level, page);
      if (!active) return;
      setLastPage(lesson.lastPage || 1);
      setLessonTitle(lesson.lessonTitle || `Bài ${page}`);
      let pool = lesson.words;
      const fallback = (
        OFFLINE_VOCAB_BY_LEVEL[level] ||
        OFFLINE_VOCAB_BY_LEVEL[1] ||
        []
      ).map((w) => ({
        ...w,
        learned: false,
      }));
      if (pool.length < 4) {
        pool = [...pool, ...fallback];
      }
      if (initialWord && !pool.some((w) => w.hanzi === initialWord.hanzi)) {
        pool = [initialWord, ...pool];
      }

      const validExamplesInPage = pool.filter(
        (w) =>
          w.example && w.example.replace(/[^\u4e00-\u9fff]/g, '').length >= 3
      );
      if (validExamplesInPage.length < 3 && page !== 1) {
        try {
          const p1 = await fetchLesson(user, level, 1);
          if (active) setExtraSentences([...p1.words, ...fallback]);
        } catch {
          if (active) setExtraSentences(fallback);
        }
      } else {
        setExtraSentences(fallback);
      }

      setWords(pool);
      setQIndex(0);
      setPickedId(null);
      setSIndex(0);
      setSelectedTileIndices([]);
      setSentenceChecked(null);
      const foundWriteIdx = initialWord
        ? Math.max(
            0,
            pool.findIndex((w) => w.hanzi === initialWord.hanzi)
          )
        : 0;
      setWIndex(foundWriteIdx);
      setCharIdx(0);
      setStrokes([]);
      setWriteEval(null);
      setGuidedStrokeIdx(0);
      setGuidedHint(null);
    })();
    return () => {
      active = false;
    };
  }, [user, level, page, initialWord]);

  const currentQuizWord = words[qIndex % Math.max(1, words.length)];

  // Auto-play Chinese audio when a new question opens in Listening mode!
  useEffect(() => {
    if (mode === 'listening' && currentQuizWord?.hanzi) {
      speakChinese(currentQuizWord.hanzi, false);
    }
  }, [mode, qIndex, currentQuizWord?.id]);

  const quizOptions = useMemo(() => {
    if (!currentQuizWord || words.length === 0) return [];
    const targetNorm = currentQuizWord.meaning.trim().toLowerCase();
    const seenMeanings = new Set<string>([targetNorm]);
    const uniquePool: VocabWord[] = [];
    for (const candidate of [...words, ...extraSentences]) {
      const norm = candidate.meaning.trim().toLowerCase();
      if (candidate.id !== currentQuizWord.id && !seenMeanings.has(norm)) {
        seenMeanings.add(norm);
        uniquePool.push(candidate);
      }
    }
    const shuffledOthers = [...uniquePool].sort(
      (a, b) =>
        ((a.id * 31 + qIndex * 17) % 97) - ((b.id * 31 + qIndex * 17) % 97)
    );
    const four = [currentQuizWord, ...shuffledOthers.slice(0, 3)];
    return four.sort(
      (a, b) =>
        ((a.id * 13 + qIndex * 7) % 53) - ((b.id * 13 + qIndex * 7) % 53)
    );
  }, [currentQuizWord, words, extraSentences, qIndex]);

  const sentenceWords = useMemo(() => {
    const primary = words.filter(
      (w) =>
        w.example && w.example.replace(/[^\u4e00-\u9fff]/g, '').length >= 3
    );
    if (primary.length >= 3) return primary;
    const seenEx = new Set(primary.map((w) => w.example));
    const bonus = extraSentences.filter(
      (w) =>
        w.example &&
        !seenEx.has(w.example) &&
        w.example.replace(/[^\u4e00-\u9fff]/g, '').length >= 3
    );
    return [...primary, ...bonus];
  }, [words, extraSentences]);

  const currentSentenceWord =
    sentenceWords[sIndex % Math.max(1, sentenceWords.length)];
  const targetChars = useMemo(() => {
    if (!currentSentenceWord?.example) return [];
    return Array.from(currentSentenceWord.example).filter((ch) =>
      /[\u4e00-\u9fffA-Za-z0-9]/.test(ch)
    );
  }, [currentSentenceWord]);

  const scrambledTiles = useMemo(() => {
    const sorted = targetChars
      .map((ch, idx) => ({ ch, origIdx: idx }))
      .sort(
        (a, b) =>
          ((a.origIdx * 29 + sIndex * 11 + 5) % 47) -
          ((b.origIdx * 29 + sIndex * 11 + 5) % 47)
      );
    if (
      sorted.length > 1 &&
      sorted.every((item, idx) => item.ch === targetChars[idx])
    ) {
      for (let j = sorted.length - 1; j > 0; j--) {
        if (sorted[j].ch !== sorted[0].ch) {
          const tmp = sorted[0];
          sorted[0] = sorted[j];
          sorted[j] = tmp;
          break;
        }
      }
    }
    return sorted;
  }, [targetChars, sIndex]);

  const currentWriteWord = words[wIndex % Math.max(1, words.length)];
  const writeChars = useMemo(
    () =>
      currentWriteWord
        ? Array.from(currentWriteWord.hanzi).filter((c) => c.trim().length > 0)
        : ['汉'],
    [currentWriteWord]
  );
  const activeLessonChar =
    writeChars[Math.min(charIdx, writeChars.length - 1)] || '汉';
  const currentGuidedSpec =
    GUIDED_STROKE_CHARACTERS[
      guidedCharIdx % GUIDED_STROKE_CHARACTERS.length
    ];
  const activeWriteChar =
    writeSubMode === 'guided' ? currentGuidedSpec.hanzi : activeLessonChar;
  const expectedStrokeCount =
    writeSubMode === 'guided'
      ? currentGuidedSpec.strokes.length
      : getExpectedStrokeCount(activeLessonChar);

  // Keep latest stroke-release validator in ref so PanResponder never uses stale state
  strokeFinishHandlerRef.current = (finishedPath: string) => {
    if (writeSubMode !== 'guided') {
      setStrokes((prev) => [...prev, finishedPath]);
      return;
    }
    const tpl = currentGuidedSpec;
    if (guidedStrokeIdx >= tpl.strokes.length) {
      return;
    }
    const pts = parseSvgPathPoints(finishedPath);
    const expectedPts = tpl.strokes[guidedStrokeIdx];
    const check = matchesGuidedStroke(pts, expectedPts);
    if (!check.ok) {
      setGuidedHint({ ok: false, text: check.hint });
      return;
    }

    const nextStrokeIdx = guidedStrokeIdx + 1;
    setStrokes((prev) => [...prev, finishedPath]);
    setGuidedStrokeIdx(nextStrokeIdx);

    if (nextStrokeIdx >= tpl.strokes.length) {
      setGuidedHint({
        ok: true,
        text: `Hoàn thành chữ «${tpl.hanzi}» (${tpl.strokes.length}/${tpl.strokes.length} nét chuẩn thứ tự & hướng bút)!`,
      });
      speakChinese(tpl.hanzi, false);
      void recordSkillActivity(
        user,
        'Handwriting',
        1,
        1,
        `guided:${tpl.hanzi}:100`
      );
    } else {
      setGuidedHint({
        ok: true,
        text: `Đúng nét ${nextStrokeIdx}/${tpl.strokes.length}! Hãy viết tiếp nét ${nextStrokeIdx + 1} theo đường xanh.`,
      });
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (evt) => {
          setTouchingPad(true);
          setWriteEval(null);
          const { locationX, locationY } = evt.nativeEvent;
          const startCmd = `M ${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
          activePathRef.current = startCmd;
          setCurrentStroke(startCmd);
        },
        onPanResponderMove: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const nextCmd = `${activePathRef.current} L ${locationX.toFixed(
            1
          )} ${locationY.toFixed(1)}`;
          activePathRef.current = nextCmd;
          setCurrentStroke(nextCmd);
        },
        onPanResponderRelease: () => {
          if (activePathRef.current) {
            const finished = activePathRef.current;
            strokeFinishHandlerRef.current(finished);
          }
          activePathRef.current = '';
          setCurrentStroke('');
          setTouchingPad(false);
        },
        onPanResponderTerminate: () => {
          if (activePathRef.current) {
            const finished = activePathRef.current;
            strokeFinishHandlerRef.current(finished);
          }
          activePathRef.current = '';
          setCurrentStroke('');
          setTouchingPad(false);
        },
      }),
    []
  );

  const handlePickOption = (opt: VocabWord) => {
    if (pickedId !== null || !currentQuizWord) return;
    setPickedId(opt.id);
    setAnsweredCount((c) => c + 1);
    const ok = opt.id === currentQuizWord.id;
    if (ok) {
      setCorrectCount((c) => c + 1);
      speakChinese(currentQuizWord.hanzi, false);
    }
    const skillName = mode === 'listening' ? 'Listening' : 'Quiz';
    void recordSkillActivity(
      user,
      skillName,
      ok ? 1 : 0,
      1,
      `${skillName.toLowerCase()}:${currentQuizWord.hanzi}`
    );
  };

  const handleNextQuestion = () => {
    setPickedId(null);
    setQIndex((prev) => prev + 1);
  };

  const handleCheckSentence = () => {
    if (selectedTileIndices.length === 0 || !currentSentenceWord) return;
    const built = selectedTileIndices
      .map((i) => scrambledTiles[i]?.ch || '')
      .join('');
    const expected = targetChars.join('');
    const ok = built === expected;
    setSentenceChecked(ok);
    if (ok && currentSentenceWord.example) {
      speakChinese(currentSentenceWord.example, false);
    }
    void recordSkillActivity(
      user,
      'Sentence',
      ok ? 1 : 0,
      1,
      `sentence:${currentSentenceWord.hanzi}`
    );
  };

  const handleNextSentence = () => {
    setSelectedTileIndices([]);
    setSentenceChecked(null);
    setSIndex((prev) => prev + 1);
  };

  const handleEvaluateWriting = () => {
    if (writeSubMode === 'guided') {
      const tpl = currentGuidedSpec;
      const done = guidedStrokeIdx >= tpl.strokes.length;
      if (done) {
        handleNextWriteTarget();
      } else {
        setGuidedHint({
          ok: false,
          text: `Chữ «${tpl.hanzi}» cần viết đủ ${tpl.strokes.length} nét theo thứ tự (bạn đã hoàn thành ${guidedStrokeIdx}/${tpl.strokes.length} nét). Hãy viết theo chấm tròn & đường đứt nét xanh.`,
        });
      }
      return;
    }

    if (strokes.length === 0 || !currentWriteWord) return;
    const ev = evaluateCharacterHandwriting(
      activeLessonChar,
      strokes,
      CANVAS_SIZE
    );
    setWriteEval(ev);
    if (ev.passed) {
      speakChinese(currentWriteWord.hanzi, false);
    }
    void recordSkillActivity(
      user,
      'Handwriting',
      ev.passed ? 1 : 0,
      1,
      `write:${activeLessonChar}:${ev.score}`
    );
  };

  const handleNextWriteTarget = () => {
    setStrokes([]);
    setWriteEval(null);
    setGuidedStrokeIdx(0);
    setGuidedHint(null);
    if (writeSubMode === 'guided') {
      setGuidedCharIdx((prev) => (prev + 1) % GUIDED_STROKE_CHARACTERS.length);
      return;
    }
    if (charIdx < writeChars.length - 1) {
      setCharIdx((c) => c + 1);
    } else {
      setCharIdx(0);
      setWIndex((prev) => prev + 1);
    }
  };

  const openMode = (nextMode: PracticeMode) => {
    setPickedId(null);
    setSelectedTileIndices([]);
    setSentenceChecked(null);
    setWriteEval(null);
    setGuidedHint(null);
    setMode(nextMode);
  };

  // ============================================================================
  // VIEW A: DESKTOP PRACTICE CENTER HUB (PracticeCenterView.xaml)
  // ============================================================================
  if (mode === 'hub') {
    const hubSkills = [
      {
        key: 'vocab',
        title: 'Thẻ từ vựng',
        desc: 'Chữ Hán, Pinyin & câu ví dụ',
        countText: `${user.wordsLearnedCount ?? 0} từ`,
        theme: SkillThemes.vocab,
        renderIcon: () => (
          <View style={styles.vocabCharBadge}>
            <Text style={styles.vocabCharText}>词</Text>
          </View>
        ),
        onPress: () => {
          if (onOpenVocabStudy) onOpenVocabStudy();
          else openMode('quiz');
        },
      },
      {
        key: 'listening',
        title: 'Luyện nghe',
        desc: 'Nghe phát âm & nhận diện từ',
        countText: `${user.listeningCount ?? 0} lượt`,
        theme: SkillThemes.listening,
        renderIcon: () => (
          <HeadphonesIcon size={22} color={SkillThemes.listening.accent} />
        ),
        onPress: () => openMode('listening'),
      },
      {
        key: 'reading',
        title: 'Trắc nghiệm',
        desc: 'Đọc mặt chữ & chọn nghĩa đúng',
        countText: `${user.readingCount ?? 0} câu`,
        theme: SkillThemes.reading,
        renderIcon: () => (
          <BookOpenIcon size={21} color={SkillThemes.reading.accent} />
        ),
        onPress: () => openMode('quiz'),
      },
      {
        key: 'writing',
        title: 'Tập viết chữ',
        desc: 'Viết từng nét trên ô Điền Tự Cách',
        countText: `${user.writingCount ?? 0} lượt`,
        theme: SkillThemes.writing,
        renderIcon: () => (
          <PenBrushIcon size={20} color={SkillThemes.writing.accent} />
        ),
        onPress: () => openMode('writing'),
      },
      {
        key: 'speaking',
        title: 'Luyện nói AI',
        desc: 'Chấm thanh điệu & âm tiết tức thì',
        countText: `${user.speakingCount ?? 0} lượt`,
        theme: SkillThemes.speaking,
        renderIcon: () => (
          <MicIcon size={21} color={SkillThemes.speaking.accent} />
        ),
        onPress: () => {
          if (onOpenSpeaking) onOpenSpeaking(words[0]);
        },
      },
      {
        key: 'grammar',
        title: 'Sắp xếp câu',
        desc: 'Ghép các từ thành câu chuẩn',
        countText: `${user.sentenceCount ?? 0} câu`,
        theme: SkillThemes.grammar,
        renderIcon: () => (
          <GrammarListIcon size={20} color={SkillThemes.grammar.accent} />
        ),
        onPress: () => openMode('sentence'),
      },
      ...(onOpenArena
        ? [
            {
              key: 'arena',
              title: 'Đấu Trường HSK',
              desc: 'Linh thú đối kháng từ vựng & Bảng xếp hạng',
              countText: '6 Linh thú',
              theme: {
                bg: '#FFF8EB',
                border: '#F7D89C',
                iconBg: '#FDE8BF',
                accent: '#C26A07',
              },
              renderIcon: () => <SwordsIcon size={21} color="#C26A07" />,
              onPress: () => onOpenArena(),
            },
          ]
        : []),
      ...(onOpenAiChat
        ? [
            {
              key: 'aichat',
              title: 'Trợ lý AI Mộc Ngữ',
              desc: 'Dịch câu, giải thích ngữ pháp & hội thoại',
              countText: 'Hỏi đáp AI',
              theme: {
                bg: '#ECF8F1',
                border: '#BFE4CD',
                iconBg: '#D4EFE0',
                accent: '#0E694B',
              },
              renderIcon: () => <AiChatIcon size={21} color="#0E694B" />,
              onPress: () => onOpenAiChat(words[0]),
            },
          ]
        : []),
    ];

    return (
      <View style={styles.screenRoot}>
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={styles.hubContent}
          showsVerticalScrollIndicator={false}
        >
          <LessonHeaderBar
            user={user}
            level={level}
            page={page}
            lastPage={lastPage}
            lessonTitle={lessonTitle}
            onChangeLevel={onChangeLevel}
            onChangePage={onChangePage}
          />

          {/* 6 Desktop Color-Coded Pastel Skill Cards (Fits 100% in 1 viewport!) */}
          {hubSkills.map((item) => (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.85}
              style={[
                styles.skillCard,
                {
                  backgroundColor: item.theme.bg,
                  borderColor: item.theme.border,
                },
              ]}
              onPress={item.onPress}
            >
              <View
                style={[
                  styles.skillIconTile,
                  { backgroundColor: item.theme.iconBg },
                ]}
              >
                {item.renderIcon()}
              </View>

              <View style={styles.skillBody}>
                <View style={styles.skillTitleRow}>
                  <Text style={styles.skillTitle}>{item.title}</Text>
                  <Text
                    style={[styles.skillCountPill, { color: item.theme.accent }]}
                  >
                    {item.countText}
                  </Text>
                </View>
                <Text style={styles.skillDesc} numberOfLines={1}>
                  {item.desc}
                </Text>
              </View>

              <View
                style={[
                  styles.skillArrowCircle,
                  { backgroundColor: item.theme.accent },
                ]}
              >
                <ArrowRightIcon size={15} color={Colors.white} />
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  }

  // ============================================================================
  // VIEW B: ACTIVE EXERCISE MODES (Listening / Quiz / Writing / Sentence)
  // ============================================================================
  const rightCounter =
    mode === 'quiz' || mode === 'listening'
      ? `Đúng ${correctCount}/${answeredCount}`
      : mode === 'sentence'
      ? `Câu ${(sIndex % Math.max(1, sentenceWords.length)) + 1}/${Math.max(
          1,
          sentenceWords.length
        )}`
      : `Từ ${(wIndex % Math.max(1, words.length)) + 1}/${Math.max(
          1,
          words.length
        )}`;

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.exerciseContent}
        scrollEnabled={!touchingPad}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Back to Hub + Quick Mode Switcher */}
        <View style={styles.exerciseTopRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.backHubBtn}
            onPress={() => setMode('hub')}
          >
            <Text style={styles.backHubText}>← Kỹ năng</Text>
          </TouchableOpacity>

          <View style={styles.miniModeStrip}>
            {(
              [
                { k: 'listening', label: 'Nghe' },
                { k: 'quiz', label: 'Đọc' },
                { k: 'writing', label: 'Viết' },
                { k: 'sentence', label: 'Câu' },
              ] as { k: PracticeMode; label: string }[]
            ).map((m) => {
              const active = mode === m.k;
              return (
                <TouchableOpacity
                  key={m.k}
                  style={[styles.miniModePill, active && styles.miniModeActive]}
                  onPress={() => openMode(m.k)}
                >
                  <Text
                    style={[
                      styles.miniModeText,
                      active && styles.miniModeTextActive,
                    ]}
                  >
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <LessonHeaderBar
          user={user}
          level={level}
          page={page}
          lastPage={lastPage}
          lessonTitle={lessonTitle}
          rightBadgeText={rightCounter}
          onChangeLevel={onChangeLevel}
          onChangePage={onChangePage}
        />

        {/* 1 & 2. LISTENING OR READING QUIZ */}
        {(mode === 'listening' || mode === 'quiz') && currentQuizWord && (
          <View style={styles.exerciseCard}>
            {mode === 'listening' ? (
              <View style={styles.listeningPromptBox}>
                <View style={styles.listenBtnRow}>
                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={styles.bigListenBtn}
                    onPress={() => speakChinese(currentQuizWord.hanzi, false)}
                  >
                    <SpeakerIcon size={20} color={Colors.white} />
                    <Text style={styles.bigListenText}>Nghe phát âm</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.84}
                    style={styles.slowListenBtn}
                    onPress={() => speakChinese(currentQuizWord.hanzi, true)}
                  >
                    <Text style={styles.slowListenText}>0,7×</Text>
                  </TouchableOpacity>
                </View>

                {pickedId !== null ? (
                  <Text style={styles.revealedWordLine}>
                    {currentQuizWord.hanzi} ({currentQuizWord.pinyin}) —{' '}
                    {currentQuizWord.meaning}
                  </Text>
                ) : null}
              </View>
            ) : (
              <View style={styles.quizPromptBox}>
                <Text style={styles.quizHanzi}>{currentQuizWord.hanzi}</Text>
                <TouchableOpacity
                  style={styles.quizAudioChip}
                  onPress={() => speakChinese(currentQuizWord.hanzi, false)}
                >
                  <SpeakerIcon size={15} color={Colors.primary} />
                  <Text style={styles.quizAudioText}>
                    {currentQuizWord.pinyin}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.optionsList}>
              {quizOptions.map((opt, idx) => {
                const isPicked = pickedId === opt.id;
                const isAnswer = opt.id === currentQuizWord.id;
                const showCorrect = pickedId !== null && isAnswer;
                const showWrong = pickedId !== null && isPicked && !isAnswer;

                return (
                  <TouchableOpacity
                    key={`${opt.id}-${idx}`}
                    activeOpacity={0.82}
                    disabled={pickedId !== null}
                    style={[
                      styles.optionRow,
                      showCorrect && styles.optionCorrect,
                      showWrong && styles.optionWrong,
                    ]}
                    onPress={() => handlePickOption(opt)}
                  >
                    <View
                      style={[
                        styles.optionLetterCircle,
                        showCorrect && { backgroundColor: Colors.primary },
                        showWrong && { backgroundColor: Colors.danger },
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionLetterText,
                          (showCorrect || showWrong) && { color: Colors.white },
                        ]}
                      >
                        {OPTION_LETTERS[idx] || '•'}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      {mode === 'listening' ? (
                        <>
                          <Text style={styles.optionHanziLine}>
                            {opt.hanzi}
                          </Text>
                          <Text style={styles.optionSubMeaning} numberOfLines={1}>
                            {opt.meaning}
                          </Text>
                        </>
                      ) : (
                        <Text style={styles.optionMeaningText} numberOfLines={2}>
                          {opt.meaning}
                        </Text>
                      )}
                    </View>

                    {showCorrect && (
                      <CheckCircleIcon size={18} color={Colors.primary} />
                    )}
                    {showWrong && (
                      <WarningIcon size={18} color={Colors.danger} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* 3. MI-ZI-GE HANDWRITING */}
        {mode === 'writing' && currentWriteWord && (
          <View style={styles.writingCard}>
            {/* Sub-mode Toggle: Lesson Vocabulary vs Guided Stroke Order (Desktop parity) */}
            <View style={styles.writeModeSwitchRow}>
              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.writeModeBtn,
                  writeSubMode === 'lesson' && styles.writeModeBtnActive,
                ]}
                onPress={() => {
                  setWriteSubMode('lesson');
                  setStrokes([]);
                  setWriteEval(null);
                  setGuidedHint(null);
                }}
              >
                <Text
                  style={[
                    styles.writeModeBtnText,
                    writeSubMode === 'lesson' && styles.writeModeBtnTextActive,
                  ]}
                >
                  Từ bài học
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                style={[
                  styles.writeModeBtn,
                  writeSubMode === 'guided' && styles.writeModeBtnActive,
                ]}
                onPress={() => {
                  setWriteSubMode('guided');
                  setStrokes([]);
                  setGuidedStrokeIdx(0);
                  setWriteEval(null);
                  setGuidedHint({
                    ok: true,
                    text: 'Đặt bút từ chấm tròn xanh và kéo theo đường đứt nét xanh.',
                  });
                }}
              >
                <Text
                  style={[
                    styles.writeModeBtnText,
                    writeSubMode === 'guided' && styles.writeModeBtnTextActive,
                  ]}
                >
                  Luyện nét chuẩn
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.writeHeaderRow}>
              <TouchableOpacity
                style={{ flex: 1 }}
                activeOpacity={0.8}
                onPress={() =>
                  speakChinese(
                    writeSubMode === 'guided'
                      ? currentGuidedSpec.hanzi
                      : currentWriteWord.hanzi,
                    false
                  )
                }
              >
                <View style={styles.writeWordLine}>
                  <Text style={styles.writePinyin}>
                    {writeSubMode === 'guided'
                      ? `${currentGuidedSpec.hanzi} · ${currentGuidedSpec.pinyin}`
                      : currentWriteWord.pinyin}
                  </Text>
                  <SpeakerIcon size={14} color="#0A694D" />
                </View>
                <Text style={styles.writeMeaning} numberOfLines={1}>
                  {writeSubMode === 'guided'
                    ? currentGuidedSpec.meaning
                    : currentWriteWord.meaning}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.guideToggleBtn}
                onPress={() => setShowGuide((g) => !g)}
              >
                <Text style={styles.guideToggleText}>
                  {showGuide ? 'Ẩn mẫu' : 'Hiện mẫu'}
                </Text>
              </TouchableOpacity>
            </View>

            {writeSubMode === 'guided' ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.guidedCharsScroll}
              >
                {GUIDED_STROKE_CHARACTERS.map((spec, idx) => {
                  const active =
                    idx === guidedCharIdx % GUIDED_STROKE_CHARACTERS.length;
                  return (
                    <TouchableOpacity
                      key={spec.hanzi}
                      style={[
                        styles.charTabBtn,
                        active && styles.charTabBtnActive,
                      ]}
                      onPress={() => {
                        setGuidedCharIdx(idx);
                        setGuidedStrokeIdx(0);
                        setStrokes([]);
                        setGuidedHint(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.charTabText,
                          active && styles.charTabTextActive,
                        ]}
                      >
                        {spec.hanzi}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : writeChars.length > 1 ? (
              <View style={styles.charTabsRow}>
                {writeChars.map((ch, idx) => {
                  const active = idx === charIdx;
                  return (
                    <TouchableOpacity
                      key={`${ch}-${idx}`}
                      style={[
                        styles.charTabBtn,
                        active && styles.charTabBtnActive,
                      ]}
                      onPress={() => {
                        setCharIdx(idx);
                        setStrokes([]);
                        setWriteEval(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.charTabText,
                          active && styles.charTabTextActive,
                        ]}
                      >
                        {ch}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {/* Compact 240x240 Mi-Zi-Ge Canvas */}
            <View style={styles.canvasWrap}>
              <View
                style={styles.mizigeBox}
                {...panResponder.panHandlers}
              >
                <Svg
                  width={CANVAS_SIZE}
                  height={CANVAS_SIZE}
                  style={StyleSheet.absoluteFill}
                >
                  <Line
                    x1={0}
                    y1={CANVAS_SIZE / 2}
                    x2={CANVAS_SIZE}
                    y2={CANVAS_SIZE / 2}
                    stroke="#D4E5D9"
                    strokeWidth={1.2}
                    strokeDasharray="5,5"
                  />
                  <Line
                    x1={CANVAS_SIZE / 2}
                    y1={0}
                    x2={CANVAS_SIZE / 2}
                    y2={CANVAS_SIZE}
                    stroke="#D4E5D9"
                    strokeWidth={1.2}
                    strokeDasharray="5,5"
                  />
                  <Line
                    x1={0}
                    y1={0}
                    x2={CANVAS_SIZE}
                    y2={CANVAS_SIZE}
                    stroke="#E3F0E7"
                    strokeWidth={1}
                    strokeDasharray="4,6"
                  />
                  <Line
                    x1={CANVAS_SIZE}
                    y1={0}
                    x2={0}
                    y2={CANVAS_SIZE}
                    stroke="#E3F0E7"
                    strokeWidth={1}
                    strokeDasharray="4,6"
                  />

                  {/* Guided mode: Completed grey template strokes + Next expected green dashed stroke & start dot */}
                  {writeSubMode === 'guided' &&
                    showGuide &&
                    currentGuidedSpec.strokes[guidedStrokeIdx] && (
                      <>
                        <Path
                          d={pointsToSvgPolyline(
                            currentGuidedSpec.strokes[guidedStrokeIdx]
                          )}
                          stroke="#1B9E5A"
                          strokeWidth={4}
                          strokeDasharray="7,5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          fill="none"
                        />
                        <Circle
                          cx={currentGuidedSpec.strokes[guidedStrokeIdx][0].x}
                          cy={currentGuidedSpec.strokes[guidedStrokeIdx][0].y}
                          r={6.5}
                          fill="#0E8A4B"
                        />
                      </>
                    )}

                  {strokes.map((d, idx) => (
                    <Path
                      key={idx}
                      d={d}
                      stroke="#153226"
                      strokeWidth={9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  ))}
                  {currentStroke ? (
                    <Path
                      d={currentStroke}
                      stroke="#0A694D"
                      strokeWidth={9}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  ) : null}
                </Svg>

                {showGuide ? (
                  <View pointerEvents="none" style={styles.watermarkCenter}>
                    <Text style={styles.watermarkChar}>{activeWriteChar}</Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={styles.writeToolsRow}>
              <Text style={styles.strokeCounterText}>
                {writeSubMode === 'guided'
                  ? `Nét chuẩn: ${guidedStrokeIdx}/${currentGuidedSpec.strokes.length} nét`
                  : expectedStrokeCount
                  ? `Đã viết: ${strokes.length}/${expectedStrokeCount} nét chuẩn`
                  : `Đã viết: ${strokes.length} nét`}
              </Text>

              <View style={styles.writeMiniBtns}>
                <TouchableOpacity
                  disabled={strokes.length === 0}
                  style={[
                    styles.miniToolBtn,
                    strokes.length === 0 && styles.disabledBtn,
                  ]}
                  onPress={() => {
                    setStrokes((prev) => prev.slice(0, -1));
                    setWriteEval(null);
                    if (writeSubMode === 'guided') {
                      setGuidedStrokeIdx((idx) => Math.max(0, idx - 1));
                      setGuidedHint(null);
                    }
                  }}
                >
                  <Text style={styles.miniToolText}>Lùi nét</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={strokes.length === 0 && !writeEval && !guidedHint}
                  style={[
                    styles.miniToolBtn,
                    strokes.length === 0 &&
                      !writeEval &&
                      !guidedHint &&
                      styles.disabledBtn,
                  ]}
                  onPress={() => {
                    setStrokes([]);
                    setWriteEval(null);
                    setGuidedStrokeIdx(0);
                    setGuidedHint(null);
                  }}
                >
                  <Text style={styles.miniToolText}>Xóa</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Evaluation or Guided Stroke Feedback Banner */}
            {writeSubMode === 'guided' && guidedHint ? (
              <View
                style={[
                  styles.writeEvalStrip,
                  guidedHint.ok
                    ? styles.writeEvalStripOk
                    : styles.writeEvalStripWarn,
                ]}
              >
                <Text
                  style={[
                    styles.writeEvalText,
                    { color: guidedHint.ok ? '#0C5C41' : '#9A4A06' },
                  ]}
                >
                  {guidedHint.text}
                </Text>
              </View>
            ) : null}

            {writeSubMode === 'lesson' && writeEval ? (
              <View
                style={[
                  styles.writeEvalStrip,
                  writeEval.passed
                    ? styles.writeEvalStripOk
                    : styles.writeEvalStripWarn,
                ]}
              >
                <View style={styles.writeEvalScoreBadge}>
                  <Text
                    style={[
                      styles.writeEvalScoreText,
                      { color: writeEval.passed ? '#0A694D' : '#B45309' },
                    ]}
                  >
                    {writeEval.score}đ
                  </Text>
                </View>
                <Text
                  style={[
                    styles.writeEvalText,
                    {
                      flex: 1,
                      color: writeEval.passed ? '#0C5C41' : '#9A4A06',
                    },
                  ]}
                >
                  {writeEval.feedback}
                </Text>
              </View>
            ) : null}
          </View>
        )}

        {/* 4. SENTENCE SCRAMBLE */}
        {mode === 'sentence' && currentSentenceWord && (
          <View style={styles.exerciseCard}>
            <View style={styles.sentencePromptBox}>
              <View style={styles.sentencePromptHeader}>
                <Text style={styles.promptLabel}>GHÉP CÂU</Text>
                {currentSentenceWord.example ? (
                  <TouchableOpacity
                    style={styles.listenHintPill}
                    onPress={() =>
                      speakChinese(currentSentenceWord.example!, false)
                    }
                  >
                    <SpeakerIcon size={14} color={Colors.primary} />
                    <Text style={styles.listenHintText}>Nghe</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <Text style={styles.sentenceViPrompt}>
                “{currentSentenceWord.translation || currentSentenceWord.meaning}”
              </Text>
            </View>

            {/* Answer Drop Zone */}
            <View
              style={[
                styles.answerSlotBox,
                sentenceChecked === true && styles.answerSlotOk,
                sentenceChecked === false && styles.answerSlotErr,
              ]}
            >
              {selectedTileIndices.length === 0 ? (
                <Text style={styles.slotPlaceholder}>
                  Chạm chữ bên dưới để ghép câu
                </Text>
              ) : (
                <View style={styles.tilesWrap}>
                  {selectedTileIndices.map((tileIdx, pos) => (
                    <TouchableOpacity
                      key={`picked-${tileIdx}-${pos}`}
                      style={styles.pickedTile}
                      onPress={() => {
                        setSentenceChecked(null);
                        setSelectedTileIndices((prev) =>
                          prev.filter((_, i) => i !== pos)
                        );
                      }}
                    >
                      <Text style={styles.pickedTileText}>
                        {scrambledTiles[tileIdx]?.ch}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* Available Scrambled Tiles */}
            <View style={styles.tilesWrap}>
              {scrambledTiles.map((item, idx) => {
                const used = selectedTileIndices.includes(idx);
                return (
                  <TouchableOpacity
                    key={`pool-${idx}`}
                    disabled={used}
                    style={[styles.poolTile, used && styles.poolTileUsed]}
                    onPress={() => {
                      setSentenceChecked(null);
                      setSelectedTileIndices((prev) => [...prev, idx]);
                    }}
                  >
                    <Text
                      style={[
                        styles.poolTileText,
                        used && styles.poolTileTextUsed,
                      ]}
                    >
                      {item.ch}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {sentenceChecked !== null ? (
              <View
                style={[
                  styles.feedbackStrip,
                  sentenceChecked
                    ? styles.feedbackStripOk
                    : styles.feedbackStripErr,
                ]}
              >
                <Text
                  style={[
                    styles.feedbackStripText,
                    sentenceChecked
                      ? { color: Colors.forestDark }
                      : { color: Colors.danger },
                  ]}
                >
                  {sentenceChecked
                    ? `Chính xác! ${currentSentenceWord.example}`
                    : `Đáp án chuẩn: ${currentSentenceWord.example}`}
                </Text>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Sticky Bottom Action Bar in Thumb Zone */}
      <View style={styles.bottomBar}>
        {(mode === 'quiz' || mode === 'listening') && (
          <TouchableOpacity
            activeOpacity={0.86}
            style={[
              styles.primaryBottomBtn,
              pickedId === null && styles.secondaryBottomState,
            ]}
            onPress={handleNextQuestion}
          >
            <Text
              style={[
                styles.primaryBottomText,
                pickedId === null && { color: Colors.textPrimary },
              ]}
            >
              {pickedId === null ? 'Bỏ qua ›' : 'Tiếp theo →'}
            </Text>
          </TouchableOpacity>
        )}

        {mode === 'writing' && (
          <>
            <TouchableOpacity
              activeOpacity={0.86}
              disabled={writeSubMode === 'lesson' && strokes.length === 0}
              style={[
                styles.primaryBottomBtn,
                { flex: 1.28 },
                writeSubMode === 'lesson' &&
                  strokes.length === 0 &&
                  styles.disabledBtn,
              ]}
              onPress={handleEvaluateWriting}
            >
              <CheckCircleIcon size={17} color={Colors.white} />
              <Text style={styles.primaryBottomText}>
                {writeSubMode === 'guided'
                  ? guidedStrokeIdx >= currentGuidedSpec.strokes.length
                    ? 'Chữ chuẩn kế →'
                    : 'Kiểm tra nét'
                  : writeEval?.passed
                  ? `Đạt ${writeEval.score}đ ✓`
                  : 'Chấm nét chữ'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.84}
              style={styles.nextSecondaryBtn}
              onPress={handleNextWriteTarget}
            >
              <Text style={styles.nextSecondaryText}>
                {writeSubMode === 'guided'
                  ? 'Đổi chữ ›'
                  : charIdx < writeChars.length - 1
                  ? 'Chữ kế ›'
                  : 'Từ tiếp →'}
              </Text>
            </TouchableOpacity>
          </>
        )}

        {mode === 'sentence' && (
          <>
            {sentenceChecked === null ? (
              <TouchableOpacity
                activeOpacity={0.86}
                disabled={selectedTileIndices.length === 0}
                style={[
                  styles.primaryBottomBtn,
                  selectedTileIndices.length === 0 && styles.disabledBtn,
                ]}
                onPress={handleCheckSentence}
              >
                <Text style={styles.primaryBottomText}>Kiểm tra câu</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                activeOpacity={0.86}
                style={styles.primaryBottomBtn}
                onPress={handleNextSentence}
              >
                <Text style={styles.primaryBottomText}>Tiếp theo →</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    </View>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0A4733',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
  },
  android: {
    elevation: 2,
  },
  default: {},
});

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#EAF5ED',
  },
  scrollArea: {
    flex: 1,
  },
  hubContent: {
    paddingHorizontal: 15,
    paddingTop: 8,
    paddingBottom: 24,
  },
  exerciseContent: {
    paddingHorizontal: 15,
    paddingTop: 8,
    paddingBottom: 14,
  },
  // View A: Practice Center Hub (Botanical Mộc Ngữ Cards)
  skillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1.2,
    paddingVertical: 11,
    paddingHorizontal: 13,
    marginBottom: 9,
    gap: 11,
    ...cardShadow,
  },
  skillIconTile: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vocabCharBadge: {
    width: 28,
    height: 32,
    borderRadius: 7,
    backgroundColor: SkillThemes.vocab.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vocabCharText: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.white,
  },
  skillBody: {
    flex: 1,
  },
  skillTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  skillTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#143326',
  },
  skillCountPill: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  skillDesc: {
    marginTop: 2,
    fontSize: 12,
    color: '#4B6959',
  },
  skillArrowCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // View B: Active Exercise Modes
  exerciseTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: 8,
  },
  backHubBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CFE4D5',
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  backHubText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#173A2B',
  },
  miniModeStrip: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CFE4D5',
    padding: 3,
  },
  miniModePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  miniModeActive: {
    backgroundColor: '#0A694D',
  },
  miniModeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4C6B5B',
  },
  miniModeTextActive: {
    color: Colors.white,
  },
  exerciseCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    padding: 15,
    ...cardShadow,
  },
  promptLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#5F7D6D',
    letterSpacing: 0.5,
  },
  listeningPromptBox: {
    backgroundColor: '#F3FAF6',
    borderWidth: 1,
    borderColor: '#CEE5D5',
    borderRadius: 18,
    padding: 15,
    alignItems: 'center',
    marginBottom: 12,
  },
  listenBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 6,
  },
  bigListenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#0A694D',
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  bigListenText: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.white,
  },
  slowListenBtn: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: '#C9E1D0',
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  slowListenText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0A694D',
  },
  revealedWordLine: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '800',
    color: '#143326',
  },
  quizPromptBox: {
    backgroundColor: '#F4FAF6',
    borderWidth: 1,
    borderColor: '#D5E8DA',
    borderRadius: 18,
    padding: 15,
    alignItems: 'center',
    marginBottom: 12,
  },
  quizHanzi: {
    marginTop: 2,
    fontSize: 48,
    fontWeight: '800',
    color: '#0D3B2A',
  },
  quizAudioChip: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E1F2E7',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  quizAudioText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0A694D',
  },
  optionsList: {
    gap: 9,
  },
  optionRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#F7FBF8',
    borderRadius: 15,
    borderWidth: 1.2,
    borderColor: '#D8EADD',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  optionCorrect: {
    backgroundColor: '#E3F5EA',
    borderColor: '#0A694D',
  },
  optionWrong: {
    backgroundColor: Colors.dangerSoft,
    borderColor: Colors.danger,
  },
  optionLetterCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CFE3D4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLetterText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#153628',
  },
  optionHanziLine: {
    fontSize: 17,
    fontWeight: '800',
    color: '#143326',
  },
  optionSubMeaning: {
    fontSize: 12.5,
    color: '#4F6E5E',
  },
  optionMeaningText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#143326',
  },
  // Writing Card
  writingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    padding: 14,
    ...cardShadow,
  },
  writeModeSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#EFF7F1',
    borderRadius: 999,
    padding: 3,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#D6E8DB',
  },
  writeModeBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: 'center',
  },
  writeModeBtnActive: {
    backgroundColor: '#0A694D',
  },
  writeModeBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#496A59',
  },
  writeModeBtnTextActive: {
    color: '#FFFFFF',
  },
  writeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  writeWordLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  writePinyin: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0A694D',
  },
  writeMeaning: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#203F31',
  },
  guideToggleBtn: {
    backgroundColor: '#F2F9F4',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CEE3D4',
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  guideToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#345847',
  },
  guidedCharsScroll: {
    gap: 7,
    paddingBottom: 8,
  },
  charTabsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  charTabBtn: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: '#F3FAF5',
    borderWidth: 1,
    borderColor: '#D2E6D7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  charTabBtnActive: {
    backgroundColor: '#0A694D',
    borderColor: '#0A694D',
  },
  charTabText: {
    fontSize: 19,
    fontWeight: '800',
    color: '#17382A',
  },
  charTabTextActive: {
    color: Colors.white,
  },
  canvasWrap: {
    alignItems: 'center',
    marginVertical: 4,
  },
  mizigeBox: {
    width: CANVAS_SIZE,
    height: CANVAS_SIZE,
    backgroundColor: '#F9FCFA',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#BFDACA',
    overflow: 'hidden',
  },
  watermarkCenter: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  watermarkChar: {
    fontSize: 168,
    fontWeight: '700',
    color: 'rgba(16, 62, 44, 0.12)',
  },
  writeToolsRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  strokeCounterText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#2F5543',
  },
  writeMiniBtns: {
    flexDirection: 'row',
    gap: 7,
  },
  miniToolBtn: {
    backgroundColor: '#F2F9F4',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CFE4D4',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  miniToolText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1B3D2E',
  },
  writeEvalStrip: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  writeEvalStripOk: {
    backgroundColor: '#E7F6ED',
    borderColor: '#B5DFC5',
  },
  writeEvalStripWarn: {
    backgroundColor: '#FFF7E8',
    borderColor: '#F3D299',
  },
  writeEvalScoreBadge: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(10, 105, 77, 0.18)',
  },
  writeEvalScoreText: {
    fontSize: 13,
    fontWeight: '900',
  },
  writeEvalText: {
    fontSize: 12.5,
    fontWeight: '700',
    lineHeight: 18,
  },
  // Sentence Scramble
  sentencePromptBox: {
    backgroundColor: '#F4FAF6',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D4E8DA',
    padding: 13,
    marginBottom: 12,
  },
  sentencePromptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  listenHintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E1F2E7',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  listenHintText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0A694D',
  },
  sentenceViPrompt: {
    fontSize: 16,
    fontWeight: '700',
    color: '#143326',
    lineHeight: 22,
  },
  answerSlotBox: {
    minHeight: 68,
    backgroundColor: '#F7FBF8',
    borderRadius: 15,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C5DEC9',
    padding: 11,
    justifyContent: 'center',
    marginBottom: 12,
  },
  answerSlotOk: {
    backgroundColor: '#E5F5EC',
    borderColor: '#0A694D',
    borderStyle: 'solid',
  },
  answerSlotErr: {
    backgroundColor: Colors.dangerSoft,
    borderColor: Colors.danger,
    borderStyle: 'solid',
  },
  slotPlaceholder: {
    fontSize: 13,
    color: '#6B8878',
    textAlign: 'center',
  },
  tilesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pickedTile: {
    backgroundColor: '#0A694D',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  pickedTileText: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.white,
  },
  poolTile: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: '#CBE2D2',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  poolTileUsed: {
    opacity: 0.3,
  },
  poolTileText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#153628',
  },
  poolTileTextUsed: {
    color: Colors.textMuted,
  },
  feedbackStrip: {
    marginTop: 12,
    borderRadius: 13,
    padding: 11,
  },
  feedbackStripOk: {
    backgroundColor: '#E5F5EC',
  },
  feedbackStripErr: {
    backgroundColor: Colors.dangerSoft,
  },
  feedbackStripText: {
    fontSize: 14,
    fontWeight: '700',
  },
  // Floating Botanical Thumb-Zone Bottom Bar
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 15,
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: '#EAF5ED',
  },
  primaryBottomBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0A694D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...cardShadow,
  },
  secondaryBottomState: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CDE2D3',
  },
  primaryBottomText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.white,
  },
  nextSecondaryBtn: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CDE2D3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextSecondaryText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#173A2B',
  },
  disabledBtn: {
    opacity: 0.42,
  },
});
