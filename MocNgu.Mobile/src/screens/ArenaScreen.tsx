import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  ImageSourcePropType,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Colors, HskColors } from '../theme';
import {
  ArenaStandingsResponse,
  UserProfile,
  VocabWord,
} from '../types';
import {
  fetchArenaStandings,
  fetchLesson,
  saveArenaMatchResult,
} from '../services/api';
import { OFFLINE_VOCAB_BY_LEVEL } from '../data/offlineVocab';
import { speakChinese, stopSpeech } from '../utils/speech';
import {
  ArrowRightIcon,
  CheckCircleIcon,
  CrownGoldIcon,
  FlameIcon,
  HeadphonesIcon,
  RetryIcon,
  ShieldRankIcon,
  SpeakerIcon,
  SwordsIcon,
  TrophyIcon,
} from '../components/Icons';

const ARENA_HERO_BG = require('../../assets/arena/arena-hero.jpg');
const ARENA_COURT_BG = require('../../assets/arena/arena-court.jpg');
const FIRE_CLAW_FX = require('../../assets/arena/fire-claw.png');

export interface CompanionMeta {
  id: string;
  name: string;
  role: string;
  skillName: string;
  accent: string;
  softBg: string;
  facesRight: boolean;
  sprite: ImageSourcePropType;
}

// Official 6 Companions synced 1:1 with Desktop Models/ArenaCompanion.cs
const COMPANIONS: CompanionMeta[] = [
  {
    id: 'FireFox',
    name: 'Hỏa Hồ Ly',
    role: 'Hệ Lửa · Nhanh nhẹn',
    skillName: 'Hỏa Trảo Liên Kích',
    accent: '#EA580C',
    softBg: '#FFF1E6',
    facesRight: true,
    sprite: require('../../assets/arena/pet-firefox.png'),
  },
  {
    id: 'WaterDragon',
    name: 'Thủy Long',
    role: 'Hệ Nước · Phòng thủ',
    skillName: 'Thủy Long Xung Kích',
    accent: '#0284C7',
    softBg: '#E6F5FF',
    facesRight: false,
    sprite: require('../../assets/arena/pet-waterdragon.png'),
  },
  {
    id: 'IceWolf',
    name: 'Băng Lang',
    role: 'Hệ Băng · Khống chế',
    skillName: 'Băng Nha Phá Trận',
    accent: '#2563EB',
    softBg: '#ECF2FF',
    facesRight: true,
    sprite: require('../../assets/arena/pet-icewolf.png'),
  },
  {
    id: 'GoldPhoenix',
    name: 'Kim Phượng',
    role: 'Hệ Ánh Sáng · Hỗ trợ',
    skillName: 'Kim Vũ Quang Diệm',
    accent: '#D97706',
    softBg: '#FEF7E0',
    facesRight: true,
    sprite: require('../../assets/arena/pet-goldphoenix.png'),
  },
  {
    id: 'ForestStag',
    name: 'Lộc Linh',
    role: 'Hệ Mộc · Hồi phục',
    skillName: 'Mộc Linh Xung Phong',
    accent: '#15803D',
    softBg: '#E7F8EE',
    facesRight: false,
    sprite: require('../../assets/arena/pet-foreststag.png'),
  },
  {
    id: 'ShadowCat',
    name: 'Ảnh Miêu',
    role: 'Hệ Bóng Tối · Linh hoạt',
    skillName: 'Ảnh Trảo Tốc Kích',
    accent: '#7C3AED',
    softBg: '#F3EBFF',
    facesRight: true,
    sprite: require('../../assets/arena/pet-shadowcat.png'),
  },
];

type QuizBattleMode =
  | 'HanziToMeaning'
  | 'MeaningToHanzi'
  | 'ListeningToMeaning'
  | 'PinyinToMeaning';

interface BattleModeConfig {
  mode: QuizBattleMode;
  tag: string;
  title: string;
  desc: string;
  accent: string;
  bg: string;
  border: string;
}

const BATTLE_MODES: BattleModeConfig[] = [
  {
    mode: 'HanziToMeaning',
    tag: 'CHỮ HÁN',
    title: 'Đấu Nhanh Chữ Hán',
    desc: 'Nhìn chữ Hán, tung đòn chọn nghĩa',
    accent: '#0A694D',
    bg: '#ECF9F1',
    border: '#BFE5CE',
  },
  {
    mode: 'MeaningToHanzi',
    tag: 'PHẢN XẠ TỪ',
    title: 'Truy Tìm Chữ Hán',
    desc: 'Đọc nghĩa Việt, chọn đúng chữ Hán',
    accent: '#1D6FD8',
    bg: '#EEF5FF',
    border: '#C5DCFC',
  },
  {
    mode: 'ListeningToMeaning',
    tag: 'THÍNH ÂM',
    title: 'Nghe Âm Đối Quyết',
    desc: 'Nghe giọng đọc, bắt chuẩn nghĩa từ',
    accent: '#C96A08',
    bg: '#FFF6E8',
    border: '#F7D7AA',
  },
  {
    mode: 'PinyinToMeaning',
    tag: 'PHIÊN ÂM',
    title: 'Đấu Phiên Âm Pinyin',
    desc: 'Đọc chuẩn Pinyin và dấu thanh điệu',
    accent: '#7A3CE0',
    bg: '#F4EEFF',
    border: '#D8C5FC',
  },
];

interface ArenaQuestion {
  word: VocabWord;
  instruction: string;
  prompt: string;
  subHint: string;
  options: string[];
  correctIndex: number;
  isAudioMode: boolean;
}

interface Props {
  user: UserProfile;
  level: number;
  page: number;
  onChangeLevel: (lv: number) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const ROUND_LIMIT = 10;
const RANKED_QUESTION_SECONDS = 15;
const MAX_HP = 100;
const PLAYER_DMG_ON_MISTAKE = 25;
const BASE_BOT_DMG = 10;
const CRIT_BOT_DMG = 14;

function makeGuidHex(): string {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 32; i++) {
    out += hex[Math.floor(Math.random() * 16)];
  }
  return out;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildArenaQuestions(
  pool: VocabWord[],
  mode: QuizBattleMode,
  count = ROUND_LIMIT
): ArenaQuestion[] {
  const uniqueMap = new Map<string, VocabWord>();
  for (const w of pool) {
    if (w.hanzi && w.meaning && !uniqueMap.has(w.hanzi)) {
      uniqueMap.set(w.hanzi, w);
    }
  }
  const cleanPool = Array.from(uniqueMap.values());
  if (cleanPool.length < 4) return [];

  const targets = shuffleArray(cleanPool).slice(
    0,
    Math.min(count, cleanPool.length)
  );

  return targets.map((target) => {
    const distractors = shuffleArray(
      cleanPool.filter(
        (cand) =>
          cand.hanzi !== target.hanzi &&
          cand.meaning.trim().toLowerCase() !==
            target.meaning.trim().toLowerCase()
      )
    ).slice(0, 3);

    const fourWords = shuffleArray([target, ...distractors]);
    const correctIndex = Math.max(
      0,
      fourWords.findIndex((w) => w.hanzi === target.hanzi)
    );

    if (mode === 'MeaningToHanzi') {
      return {
        word: target,
        instruction: 'Chọn chữ Hán đúng với nghĩa:',
        prompt: target.meaning,
        subHint: '',
        options: fourWords.map((w) => w.hanzi),
        correctIndex,
        isAudioMode: false,
      };
    }

    if (mode === 'ListeningToMeaning') {
      return {
        word: target,
        instruction: 'Nghe phát âm và chọn nghĩa đúng:',
        prompt: '🔊 Chạm để nghe lại',
        subHint: '',
        options: fourWords.map((w) => w.meaning),
        correctIndex,
        isAudioMode: true,
      };
    }

    if (mode === 'PinyinToMeaning') {
      return {
        word: target,
        instruction: 'Đọc Pinyin và chọn nghĩa đúng:',
        prompt: target.pinyin,
        subHint: '',
        options: fourWords.map((w) => w.meaning),
        correctIndex,
        isAudioMode: false,
      };
    }

    return {
      word: target,
      instruction: 'Chọn nghĩa tiếng Việt của chữ Hán:',
      prompt: target.hanzi,
      subHint: target.pinyin,
      options: fourWords.map((w) => w.meaning),
      correctIndex,
      isAudioMode: false,
    };
  });
}

export function ArenaScreen({ user, level, page, onChangeLevel }: Props) {
  const [phase, setPhase] = useState<'lobby' | 'battle' | 'summary'>('lobby');
  const [selectedPetId, setSelectedPetId] = useState<string>(COMPANIONS[0].id);
  const [botPetId, setBotPetId] = useState<string>(COMPANIONS[3].id);
  const [petModalOpen, setPetModalOpen] = useState(false);

  const [isPractice, setIsPractice] = useState(false);
  const [period, setPeriod] = useState<'week' | 'month' | 'all'>('week');
  const [standings, setStandings] = useState<ArenaStandingsResponse | null>(
    null
  );
  const [loadingStandings, setLoadingStandings] = useState(true);
  const [startingMatch, setStartingMatch] = useState(false);

  // Active Match State
  const [activeMode, setActiveMode] =
    useState<QuizBattleMode>('HanziToMeaning');
  const [questions, setQuestions] = useState<ArenaQuestion[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [playerHp, setPlayerHp] = useState(MAX_HP);
  const [botHp, setBotHp] = useState(MAX_HP);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [missedWords, setMissedWords] = useState<VocabWord[]>([]);
  const [pickedOption, setPickedOption] = useState<number | null>(null);
  const [timedOutTurn, setTimedOutTurn] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RANKED_QUESTION_SECONDS);
  const [combatLog, setCombatLog] = useState('');
  const [damagePopup, setDamagePopup] = useState<{
    side: 'player' | 'bot';
    text: string;
    crit?: boolean;
  } | null>(null);
  const [matchDurationSec, setMatchDurationSec] = useState(0);
  const [playerWon, setPlayerWon] = useState(true);
  const [isRetryRound, setIsRetryRound] = useState(false);

  const matchStartTimeRef = useRef<number>(Date.now());
  const matchIdRef = useRef<string>(makeGuidHex());
  const resolvingRef = useRef<boolean>(false);
  const nextTurnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Smooth Native-Driver Animations for Companions & Attack VFX
  const idleBob = useRef(new Animated.Value(0)).current;
  const playerShiftX = useRef(new Animated.Value(0)).current;
  const botShiftX = useRef(new Animated.Value(0)).current;
  const clawOpacity = useRef(new Animated.Value(0)).current;
  const clawScale = useRef(new Animated.Value(0.6)).current;

  const playerPet =
    COMPANIONS.find((c) => c.id === selectedPetId) || COMPANIONS[0];
  const botPet = COMPANIONS.find((c) => c.id === botPetId) || COMPANIONS[3];
  const currentQ = questions[qIdx];

  const refreshStandings = async (targetPeriod = period) => {
    setLoadingStandings(true);
    try {
      const res = await fetchArenaStandings(user, targetPeriod);
      setStandings(res);
    } finally {
      setLoadingStandings(false);
    }
  };

  useEffect(() => {
    void refreshStandings(period);
  }, [user, period]);

  // Continuous gentle breathing/floating bob in battle
  useEffect(() => {
    if (phase !== 'battle') return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(idleBob, {
          toValue: -5,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(idleBob, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      idleBob.setValue(0);
    };
  }, [phase]);

  // Auto-play audio in ListeningToMeaning mode
  useEffect(() => {
    if (
      phase === 'battle' &&
      currentQ?.isAudioMode &&
      pickedOption === null &&
      !timedOutTurn
    ) {
      speakChinese(currentQ.word.hanzi, false);
    }
  }, [phase, qIdx, currentQ]);

  // Ranked Countdown Timer per round
  useEffect(() => {
    if (
      phase !== 'battle' ||
      isPractice ||
      pickedOption !== null ||
      timedOutTurn ||
      !currentQ
    ) {
      return;
    }

    setSecondsLeft(RANKED_QUESTION_SECONDS);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleResolveTurn(null, true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [phase, qIdx, isPractice, currentQ]);

  useEffect(() => {
    return () => {
      if (nextTurnTimerRef.current) clearTimeout(nextTurnTimerRef.current);
      stopSpeech();
    };
  }, []);

  const triggerPlayerAttackAnim = () => {
    clawScale.setValue(0.55);
    clawOpacity.setValue(1);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(playerShiftX, {
          toValue: 44,
          duration: 160,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(playerShiftX, {
          toValue: 0,
          duration: 220,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(110),
        Animated.timing(botShiftX, {
          toValue: 14,
          duration: 70,
          useNativeDriver: true,
        }),
        Animated.timing(botShiftX, {
          toValue: -10,
          duration: 70,
          useNativeDriver: true,
        }),
        Animated.timing(botShiftX, {
          toValue: 0,
          duration: 80,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.timing(clawScale, {
          toValue: 1.15,
          duration: 210,
          useNativeDriver: true,
        }),
        Animated.timing(clawOpacity, {
          toValue: 0,
          duration: 220,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  };

  const triggerBotCounterAnim = () => {
    Animated.parallel([
      Animated.sequence([
        Animated.timing(botShiftX, {
          toValue: -44,
          duration: 160,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(botShiftX, {
          toValue: 0,
          duration: 220,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(110),
        Animated.timing(playerShiftX, {
          toValue: -14,
          duration: 70,
          useNativeDriver: true,
        }),
        Animated.timing(playerShiftX, {
          toValue: 10,
          duration: 70,
          useNativeDriver: true,
        }),
        Animated.timing(playerShiftX, {
          toValue: 0,
          duration: 80,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  };

  const startBattle = async (
    mode: QuizBattleMode,
    customWords?: VocabWord[],
    retryFlag = false
  ) => {
    if (startingMatch) return;
    setStartingMatch(true);
    try {
      let pool: VocabWord[] = customWords ? [...customWords] : [];
      const fallback = (
        OFFLINE_VOCAB_BY_LEVEL[level] ||
        OFFLINE_VOCAB_BY_LEVEL[1] ||
        []
      ).map((w) => ({ ...w, learned: false }));

      if (!customWords) {
        try {
          const curLesson = await fetchLesson(user, level, page);
          pool.push(...curLesson.words);
          if (curLesson.lastPage > 1) {
            const adjPage = page < curLesson.lastPage ? page + 1 : 1;
            const adjLesson = await fetchLesson(user, level, adjPage);
            pool.push(...adjLesson.words);
          }
        } catch {
          // Fallback pool added below
        }
      }
      pool.push(...fallback);

      const built = customWords
        ? buildArenaQuestions(
            pool,
            mode,
            Math.max(1, Math.min(ROUND_LIMIT, customWords.length))
          ).filter((q) => customWords.some((cw) => cw.hanzi === q.word.hanzi))
        : buildArenaQuestions(pool, mode, ROUND_LIMIT);

      const finalQuestions =
        built.length > 0 ? built : buildArenaQuestions(fallback, mode, 6);
      if (finalQuestions.length === 0) return;

      const rivalCandidates = COMPANIONS.filter((c) => c.id !== selectedPetId);
      const rival =
        rivalCandidates[Math.floor(Math.random() * rivalCandidates.length)] ||
        COMPANIONS[1];

      matchIdRef.current = makeGuidHex();
      matchStartTimeRef.current = Date.now();
      resolvingRef.current = false;

      setActiveMode(mode);
      setBotPetId(rival.id);
      setQuestions(finalQuestions);
      setQIdx(0);
      setPlayerHp(MAX_HP);
      setBotHp(MAX_HP);
      setCombo(0);
      setMaxCombo(0);
      setCorrectCount(0);
      setAnsweredCount(0);
      setMissedWords([]);
      setPickedOption(null);
      setTimedOutTurn(false);
      setDamagePopup(null);
      setIsRetryRound(retryFlag);
      setCombatLog(
        `⚔️ ${playerPet.name} đối đầu ${rival.name}! Chọn đáp án đúng để tung chiêu!`
      );
      setPhase('battle');
    } finally {
      setStartingMatch(false);
    }
  };

  const finishMatch = async (
    finalCorrect: number,
    finalAnswered: number,
    won: boolean
  ) => {
    stopSpeech();
    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - matchStartTimeRef.current) / 1000)
    );
    setMatchDurationSec(elapsedSec);
    setPlayerWon(won);
    setPhase('summary');

    if (!isRetryRound && finalAnswered > 0) {
      await saveArenaMatchResult(user, {
        matchId: matchIdRef.current,
        level: `HSK ${level}`,
        mode: activeMode,
        totalQuestions: finalAnswered,
        correctCount: finalCorrect,
        durationSeconds: elapsedSec,
        isPractice,
      });
      void refreshStandings(period);
    }
  };

  const handleResolveTurn = (optionIdx: number | null, isTimeout = false) => {
    if (resolvingRef.current || !currentQ) return;
    resolvingRef.current = true;

    if (optionIdx !== null) {
      setPickedOption(optionIdx);
    }
    if (isTimeout) {
      setTimedOutTurn(true);
    }

    const ok = !isTimeout && optionIdx === currentQ.correctIndex;
    const nextAnswered = answeredCount + 1;
    const nextCorrect = ok ? correctCount + 1 : correctCount;
    setAnsweredCount(nextAnswered);
    if (ok) setCorrectCount(nextCorrect);

    speakChinese(currentQ.word.hanzi, false);

    let nextPlayerHp = playerHp;
    let nextBotHp = botHp;

    if (ok) {
      const nextCombo = combo + 1;
      setCombo(nextCombo);
      if (nextCombo > maxCombo) setMaxCombo(nextCombo);

      const isCrit = nextCombo >= 3;
      const dmg = isCrit ? CRIT_BOT_DMG : BASE_BOT_DMG;
      const isLastPerfect =
        qIdx + 1 >= questions.length && nextCorrect >= questions.length;
      nextBotHp = isLastPerfect ? 0 : Math.max(0, botHp - dmg);
      setBotHp(nextBotHp);

      setDamagePopup({
        side: 'bot',
        text: isCrit ? `CHÍ MẠNG -${dmg}` : `-${dmg} HP`,
        crit: isCrit,
      });
      setCombatLog(
        `⚡ ${playerPet.name} tung ${playerPet.skillName}! ${botPet.name} mất ${dmg} HP`
      );
      triggerPlayerAttackAnim();
    } else {
      setCombo(0);
      setMissedWords((prev) =>
        prev.some((w) => w.hanzi === currentQ.word.hanzi)
          ? prev
          : [...prev, currentQ.word]
      );
      const dmg = isPractice ? 0 : PLAYER_DMG_ON_MISTAKE;
      nextPlayerHp = Math.max(0, playerHp - dmg);
      setPlayerHp(nextPlayerHp);

      setDamagePopup({
        side: 'player',
        text: isPractice ? 'Trượt nhịp' : `-${dmg} HP`,
      });
      const correctLabel = currentQ.options[currentQ.correctIndex] || '';
      setCombatLog(
        `${isTimeout ? '⏰ Hết giờ!' : '🛡 Chưa đúng!'} Đáp án: ${
          currentQ.word.hanzi
        } (${currentQ.word.pinyin}) · ${correctLabel}`
      );
      triggerBotCounterAnim();
    }

    nextTurnTimerRef.current = setTimeout(() => {
      setDamagePopup(null);
      const playerKnockedOut = !isPractice && nextPlayerHp <= 0;
      const outOfQuestions = qIdx + 1 >= questions.length;

      if (playerKnockedOut || outOfQuestions) {
        const won =
          !playerKnockedOut &&
          (nextBotHp <= playerHp ||
            nextCorrect >= Math.ceil(questions.length * 0.6));
        resolvingRef.current = false;
        void finishMatch(nextCorrect, nextAnswered, won);
      } else {
        setPickedOption(null);
        setTimedOutTurn(false);
        setQIdx((prev) => prev + 1);
        resolvingRef.current = false;
      }
    }, 1150);
  };

  // ==========================================================================
  // PHASE 2: LIVE ANIMATED PET BATTLE COURT (Zero-Scroll Single Screen!)
  // ==========================================================================
  if (phase === 'battle' && currentQ) {
    const playerHpPct = Math.max(0, Math.round((playerHp / MAX_HP) * 100));
    const botHpPct = Math.max(0, Math.round((botHp / MAX_HP) * 100));

    return (
      <View style={styles.battleRoot}>
        {/* 1. Top Battle HUD Bar */}
        <View style={styles.battleHudRow}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.quitPillBtn}
            onPress={() => {
              if (nextTurnTimerRef.current)
                clearTimeout(nextTurnTimerRef.current);
              resolvingRef.current = false;
              stopSpeech();
              setPhase('lobby');
            }}
          >
            <Text style={styles.quitPillText}>✕ Rời trận</Text>
          </TouchableOpacity>

          <View style={styles.roundCenterCluster}>
            <Text style={styles.roundPillText}>
              {isRetryRound ? 'Ôn lại' : 'Hiệp'} {qIdx + 1}/{questions.length}
            </Text>
            {combo >= 2 ? (
              <View style={styles.comboPill}>
                <FlameIcon size={13} color="#EA580C" />
                <Text style={styles.comboPillText}>×{combo}</Text>
              </View>
            ) : null}
          </View>

          <View
            style={[
              styles.timerPill,
              !isPractice && secondsLeft <= 5 && styles.timerPillUrgent,
            ]}
          >
            <Text
              style={[
                styles.timerPillText,
                !isPractice && secondsLeft <= 5 && styles.timerPillTextUrgent,
              ]}
            >
              {isPractice ? 'Tự luyện' : `${secondsLeft}s`}
            </Text>
          </View>
        </View>

        {/* 2. Scenic 3D Arena Court Stage with Animated Companions & HP Bars */}
        <View style={styles.courtCard}>
          <Image
            source={ARENA_COURT_BG}
            style={styles.courtBgImage}
            resizeMode="cover"
          />
          <View style={styles.courtDarkOverlay} />

          {/* Top Fighter HP Bars */}
          <View style={styles.hpBarsRow}>
            {/* Player HP */}
            <View style={styles.fighterHudLeft}>
              <View style={styles.fighterNameRow}>
                <Text style={styles.fighterName} numberOfLines={1}>
                  {playerPet.name}
                </Text>
                <Text style={styles.hpNumText}>{playerHp}</Text>
              </View>
              <View style={styles.hpTrack}>
                <View
                  style={[
                    styles.hpFillPlayer,
                    { width: `${playerHpPct}%` },
                    playerHp <= 25 && { backgroundColor: '#EF4444' },
                  ]}
                />
              </View>
            </View>

            <View style={styles.vsCircle}>
              <Text style={styles.vsText}>VS</Text>
            </View>

            {/* Rival Bot HP */}
            <View style={styles.fighterHudRight}>
              <View style={styles.fighterNameRow}>
                <Text style={styles.hpNumText}>{botHp}</Text>
                <Text style={styles.fighterName} numberOfLines={1}>
                  {botPet.name}
                </Text>
              </View>
              <View style={styles.hpTrack}>
                <View style={[styles.hpFillBot, { width: `${botHpPct}%` }]} />
              </View>
            </View>
          </View>

          {/* Animated Fighter Sprites on the Court */}
          <View style={styles.fightersStage}>
            {/* Left: Player Companion (Always faces Right) */}
            <View style={styles.fighterSlot}>
              {damagePopup?.side === 'player' ? (
                <View style={styles.dmgBadgePlayer}>
                  <Text style={styles.dmgBadgeText}>{damagePopup.text}</Text>
                </View>
              ) : null}

              <Animated.View
                style={{
                  transform: [
                    { translateX: playerShiftX },
                    { translateY: idleBob },
                    { scaleX: playerPet.facesRight ? 1 : -1 },
                  ],
                }}
              >
                <Image
                  source={playerPet.sprite}
                  style={styles.petSprite}
                  resizeMode="contain"
                />
              </Animated.View>
              <View style={styles.groundShadow} />
            </View>

            {/* Right: Opponent Companion (Always faces Left) */}
            <View style={styles.fighterSlot}>
              {damagePopup?.side === 'bot' ? (
                <View
                  style={[
                    styles.dmgBadgeBot,
                    damagePopup.crit && styles.dmgBadgeCrit,
                  ]}
                >
                  <Text style={styles.dmgBadgeText}>{damagePopup.text}</Text>
                </View>
              ) : null}

              <Animated.View
                style={{
                  transform: [
                    { translateX: botShiftX },
                    { translateY: idleBob },
                    { scaleX: botPet.facesRight ? -1 : 1 },
                  ],
                }}
              >
                <Image
                  source={botPet.sprite}
                  style={styles.petSprite}
                  resizeMode="contain"
                />
              </Animated.View>

              {/* Fire-Claw Slash Effect Overlay on Enemy Hit */}
              <Animated.Image
                source={FIRE_CLAW_FX}
                pointerEvents="none"
                resizeMode="contain"
                style={[
                  styles.clawFxOverlay,
                  {
                    opacity: clawOpacity,
                    transform: [{ scale: clawScale }],
                  },
                ]}
              />
              <View style={styles.groundShadow} />
            </View>
          </View>
        </View>

        {/* 3. Question Prompt Card */}
        <View style={styles.questionCard}>
          <Text style={styles.questionInstruction}>{currentQ.instruction}</Text>

          {currentQ.isAudioMode ? (
            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.audioPromptPill}
              onPress={() => speakChinese(currentQ.word.hanzi, false)}
            >
              <View style={styles.audioPromptCircle}>
                <SpeakerIcon size={20} color="#0A694D" />
              </View>
              <Text style={styles.audioPromptLabel}>Nghe lại phát âm mẫu</Text>
            </TouchableOpacity>
          ) : (
            <Text
              style={[
                styles.questionPromptHero,
                activeMode === 'MeaningToHanzi' && styles.questionPromptMeaning,
              ]}
              numberOfLines={2}
            >
              {currentQ.prompt}
            </Text>
          )}

          {currentQ.subHint ? (
            <Text style={styles.questionSubHint}>{currentQ.subHint}</Text>
          ) : null}

          <Text style={styles.combatLogText} numberOfLines={2}>
            {combatLog}
          </Text>
        </View>

        {/* 4. 4 Thumb-Zone Answer Option Buttons */}
        <View style={styles.optionsList}>
          {currentQ.options.map((optText, idx) => {
            const revealed = pickedOption !== null || timedOutTurn;
            const isCorrectOpt = idx === currentQ.correctIndex;
            const isWrongPick =
              pickedOption === idx && idx !== currentQ.correctIndex;

            return (
              <TouchableOpacity
                key={`${qIdx}-${idx}`}
                activeOpacity={0.85}
                disabled={revealed}
                style={[
                  styles.optionBtn,
                  revealed && isCorrectOpt && styles.optionBtnCorrect,
                  revealed && isWrongPick && styles.optionBtnWrong,
                ]}
                onPress={() => handleResolveTurn(idx, false)}
              >
                <View
                  style={[
                    styles.optionLetterCircle,
                    revealed && isCorrectOpt && styles.optionLetterCorrect,
                    revealed && isWrongPick && styles.optionLetterWrong,
                  ]}
                >
                  <Text
                    style={[
                      styles.optionLetterText,
                      revealed &&
                        (isCorrectOpt || isWrongPick) && { color: '#FFFFFF' },
                    ]}
                  >
                    {revealed && isCorrectOpt
                      ? '✓'
                      : revealed && isWrongPick
                        ? '✕'
                        : OPTION_LETTERS[idx]}
                  </Text>
                </View>

                <Text
                  style={[
                    styles.optionValueText,
                    activeMode === 'MeaningToHanzi' && styles.optionValueHanzi,
                    revealed && isCorrectOpt && styles.optionValueCorrect,
                    revealed && isWrongPick && styles.optionValueWrong,
                  ]}
                  numberOfLines={2}
                >
                  {optText}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  }

  // ==========================================================================
  // PHASE 3: POST-MATCH VICTORY & REVIEW SUMMARY
  // ==========================================================================
  if (phase === 'summary') {
    const accPct =
      answeredCount > 0
        ? Math.round((correctCount / answeredCount) * 100)
        : 0;

    return (
      <ScrollView
        style={styles.screenRoot}
        contentContainerStyle={styles.summaryScroll}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summaryCard}>
          <View
            style={[
              styles.outcomeBannerPill,
              !playerWon && styles.outcomeBannerDefeat,
            ]}
          >
            <TrophyIcon
              size={17}
              color={playerWon ? '#0A694D' : '#B45309'}
            />
            <Text
              style={[
                styles.outcomeBannerText,
                !playerWon && { color: '#92400E' },
              ]}
            >
              {isPractice
                ? 'HOÀN THÀNH LƯỢT LUYỆN'
                : playerWon
                  ? 'CHIẾN THẮNG ĐẤU TRƯỜNG!'
                  : 'TRẬN ĐẤU KẾT THÚC'}
            </Text>
          </View>

          <Image
            source={playerPet.sprite}
            style={styles.summaryPetImage}
            resizeMode="contain"
          />

          <Text style={styles.summaryHeadline}>
            {correctCount}/{answeredCount} hiệp chính xác
          </Text>
          <Text style={styles.summarySubline}>
            {isPractice || isRetryRound
              ? 'Chế độ tự luyện không ảnh hưởng điểm xếp hạng'
              : `Đã cộng +${correctCount} điểm vào Bảng xếp hạng HSK ${level}`}
          </Text>

          <View style={styles.summaryStatsRow}>
            <View style={styles.summaryStatBox}>
              <Text style={styles.summaryStatVal}>{accPct}%</Text>
              <Text style={styles.summaryStatLab}>Chính xác</Text>
            </View>
            <View style={styles.summaryStatBox}>
              <Text style={styles.summaryStatVal}>×{maxCombo}</Text>
              <Text style={styles.summaryStatLab}>Chuỗi Combo</Text>
            </View>
            <View style={styles.summaryStatBox}>
              <Text style={styles.summaryStatVal}>{matchDurationSec}s</Text>
              <Text style={styles.summaryStatLab}>Thời gian</Text>
            </View>
          </View>

          {/* Missed Vocabulary Quick Audio Review */}
          {missedWords.length > 0 ? (
            <View style={styles.missedSection}>
              <Text style={styles.missedTitle}>
                Từ cần ôn lại ({missedWords.length}) · Chạm để nghe
              </Text>
              {missedWords.map((w) => (
                <TouchableOpacity
                  key={w.hanzi}
                  activeOpacity={0.8}
                  style={styles.missedWordRow}
                  onPress={() => speakChinese(w.hanzi, false)}
                >
                  <SpeakerIcon size={15} color="#157A50" />
                  <Text style={styles.missedHanzi}>{w.hanzi}</Text>
                  <Text style={styles.missedPinyin}>{w.pinyin}</Text>
                  <Text style={styles.missedMeaning} numberOfLines={1}>
                    {w.meaning}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {/* Action Buttons */}
          <View style={styles.summaryActionsCol}>
            {missedWords.length >= 2 ? (
              <TouchableOpacity
                activeOpacity={0.86}
                style={styles.retryMissedBtn}
                onPress={() => startBattle(activeMode, missedWords, true)}
              >
                <RetryIcon size={16} color="#8C4A08" />
                <Text style={styles.retryMissedText}>
                  Đấu ôn lại {missedWords.length} từ vừa sai
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              activeOpacity={0.88}
              style={styles.rematchPrimaryBtn}
              onPress={() => startBattle(activeMode)}
            >
              <SwordsIcon size={18} color="#FFFFFF" />
              <Text style={styles.rematchPrimaryText}>Đấu trận mới</Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.82}
              style={styles.backLobbyBtn}
              onPress={() => setPhase('lobby')}
            >
              <Text style={styles.backLobbyText}>Về sảnh Đấu trường</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    );
  }

  // ==========================================================================
  // PHASE 1: ARENA LOBBY (Synced with Desktop GameMapView + Botanical Mobile UI)
  // ==========================================================================
  const meStats = standings?.me || {
    rankText: '—',
    points: 0,
    matchesPlayed: 0,
    accuracyText: '—',
  };

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.lobbyScroll}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Scenic Arena Hero Banner + Overlapping Player Stats Card */}
        <View style={styles.heroBannerWrap}>
          <View style={styles.heroImageFrame}>
            <Image
              source={ARENA_HERO_BG}
              style={styles.heroImage}
              resizeMode="cover"
            />
            <View style={styles.heroScrim} />

            <View style={styles.heroCenterTitleBox}>
              <View style={styles.heroTitleRow}>
                <CrownGoldIcon size={22} />
                <Text style={styles.heroMainTitle}>
                  Đấu Trường <Text style={styles.heroHskGold}>HSK</Text>
                </Text>
              </View>
              <View style={styles.heroRibbonPill}>
                <Text style={styles.heroRibbonText}>
                  Thu phục từ vựng · Linh thú tranh tài!
                </Text>
              </View>
            </View>
          </View>

          {/* Overlapping Player Stats Bar */}
          <View style={styles.playerStatsBar}>
            <View style={styles.statCol}>
              <View style={styles.statIconRow}>
                <ShieldRankIcon size={15} />
                <Text style={styles.statValue}>{meStats.rankText}</Text>
              </View>
              <Text style={styles.statCaption}>Hạng</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: '#0A694D' }]}>
                {meStats.points}
              </Text>
              <Text style={styles.statCaption}>Điểm</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statCol}>
              <Text style={styles.statValue}>{meStats.matchesPlayed}</Text>
              <Text style={styles.statCaption}>Trận đấu</Text>
            </View>

            <View style={styles.statDivider} />

            <View style={styles.statCol}>
              <Text style={styles.statValue}>{meStats.accuracyText}</Text>
              <Text style={styles.statCaption}>Chính xác</Text>
            </View>
          </View>
        </View>

        {/* 2. Active Companion Selector Card */}
        <TouchableOpacity
          activeOpacity={0.86}
          style={styles.companionCard}
          onPress={() => setPetModalOpen(true)}
        >
          <View
            style={[
              styles.companionAvatarBox,
              { backgroundColor: playerPet.softBg },
            ]}
          >
            <Image
              source={playerPet.sprite}
              style={styles.companionThumb}
              resizeMode="contain"
            />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.companionEyebrow}>LINH THÚ ĐỒNG HÀNH</Text>
            <Text style={styles.companionName}>{playerPet.name}</Text>
            <Text style={styles.companionRole}>{playerPet.role}</Text>
          </View>

          <View style={styles.changePetPill}>
            <Text style={styles.changePetText}>Đổi thú ▾</Text>
          </View>
        </TouchableOpacity>

        {/* 3. HSK Level Strip + Ranked / Practice Toggle */}
        <View style={styles.setupControlsRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hskStrip}
          >
            {[1, 2, 3, 4, 5, 6].map((lv) => {
              const active = lv === level;
              const c = HskColors[lv]?.main || Colors.primary;
              return (
                <TouchableOpacity
                  key={lv}
                  activeOpacity={0.84}
                  style={[
                    styles.hskPill,
                    active && styles.hskPillActive,
                  ]}
                  onPress={() => onChangeLevel(lv)}
                >
                  <View
                    style={[
                      styles.hskDot,
                      { backgroundColor: active ? '#7CF2B3' : c },
                    ]}
                  />
                  <Text
                    style={[
                      styles.hskPillText,
                      active && styles.hskPillTextActive,
                    ]}
                  >
                    HSK {lv}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.rankedSwitchCard}>
          <TouchableOpacity
            activeOpacity={0.84}
            style={[
              styles.rankedSwitchBtn,
              !isPractice && styles.rankedSwitchBtnActive,
            ]}
            onPress={() => setIsPractice(false)}
          >
            <SwordsIcon
              size={15}
              color={!isPractice ? '#FFFFFF' : '#355848'}
            />
            <Text
              style={[
                styles.rankedSwitchText,
                !isPractice && styles.rankedSwitchTextActive,
              ]}
            >
              Đấu xếp hạng (15s)
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.84}
            style={[
              styles.rankedSwitchBtn,
              isPractice && styles.rankedSwitchBtnActive,
            ]}
            onPress={() => setIsPractice(true)}
          >
            <Text
              style={[
                styles.rankedSwitchText,
                isPractice && styles.rankedSwitchTextActive,
              ]}
            >
              Tự luyện (Không giờ)
            </Text>
          </TouchableOpacity>
        </View>

        {/* 4. 2x2 Touch-First Battle Modes Grid */}
        <Text style={styles.sectionHeading}>Chọn chế độ xuất chiến</Text>
        <View style={styles.modesGrid}>
          {BATTLE_MODES.map((m) => (
            <TouchableOpacity
              key={m.mode}
              activeOpacity={0.85}
              disabled={startingMatch}
              style={[
                styles.modeTile,
                { backgroundColor: m.bg, borderColor: m.border },
              ]}
              onPress={() => startBattle(m.mode)}
            >
              <View style={styles.modeTileTop}>
                <Text style={[styles.modeTag, { color: m.accent }]}>
                  {m.tag}
                </Text>
                {m.mode === 'ListeningToMeaning' ? (
                  <HeadphonesIcon size={16} color={m.accent} />
                ) : (
                  <SwordsIcon size={16} color={m.accent} />
                )}
              </View>

              <Text style={styles.modeTitle}>{m.title}</Text>
              <Text style={styles.modeDesc} numberOfLines={2}>
                {m.desc}
              </Text>

              <View
                style={[styles.modeStartPill, { backgroundColor: m.accent }]}
              >
                <Text style={styles.modeStartText}>Vào trận</Text>
                <ArrowRightIcon size={13} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* 5. Live Leaderboard Synced 1:1 with Desktop SQL QuizHistory */}
        <View style={styles.leaderboardCard}>
          <View style={styles.lbHeaderRow}>
            <View style={styles.lbTitleCluster}>
              <TrophyIcon size={18} color="#D97706" />
              <Text style={styles.lbTitle}>Bảng xếp hạng</Text>
            </View>

            <View style={styles.lbPeriodTabs}>
              {(
                [
                  { key: 'week', label: 'Tuần' },
                  { key: 'month', label: 'Tháng' },
                  { key: 'all', label: 'Tất cả' },
                ] as const
              ).map((t) => {
                const active = period === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    style={[
                      styles.lbPeriodBtn,
                      active && styles.lbPeriodBtnActive,
                    ]}
                    onPress={() => setPeriod(t.key)}
                  >
                    <Text
                      style={[
                        styles.lbPeriodText,
                        active && styles.lbPeriodTextActive,
                      ]}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {loadingStandings ? (
            <View style={styles.lbLoadingBox}>
              <ActivityIndicator size="small" color={Colors.primary} />
            </View>
          ) : !standings || standings.entries.length === 0 ? (
            <Text style={styles.lbEmptyText}>
              Chưa có trận xếp hạng nào trong kỳ này. Hãy đấu trận đầu tiên để
              chiếm Top #1!
            </Text>
          ) : (
            <View style={styles.lbRowsWrap}>
              {standings.entries.map((row, idx) => (
                <View
                  key={`${row.rank}-${idx}`}
                  style={[styles.lbRow, row.isMe && styles.lbRowMe]}
                >
                  <View
                    style={[
                      styles.lbRankBadge,
                      row.rank === 1 && { backgroundColor: '#FEF08A' },
                      row.rank === 2 && { backgroundColor: '#E2E8F0' },
                      row.rank === 3 && { backgroundColor: '#FED7AA' },
                    ]}
                  >
                    <Text style={styles.lbRankText}>#{row.rank}</Text>
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.lbPlayerName,
                        row.isMe && { color: '#0A694D', fontWeight: '800' },
                      ]}
                      numberOfLines={1}
                    >
                      {row.name}
                    </Text>
                    <Text style={styles.lbPlayerMeta}>
                      {row.attempts} trận · Chính xác {row.accuracy}
                    </Text>
                  </View>

                  <Text style={styles.lbPointsText}>{row.points} đ</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Companion Selection Bottom Sheet Modal */}
      <Modal
        visible={petModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPetModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setPetModalOpen(false)}
          />
          <View style={styles.petSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeaderRow}>
              <Text style={styles.sheetTitle}>Chọn Linh Thú Đồng Hành</Text>
              <TouchableOpacity
                style={styles.sheetCloseBtn}
                onPress={() => setPetModalOpen(false)}
              >
                <Text style={styles.sheetCloseText}>Đóng</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.petGrid}>
              {COMPANIONS.map((pet) => {
                const selected = pet.id === selectedPetId;
                return (
                  <TouchableOpacity
                    key={pet.id}
                    activeOpacity={0.85}
                    style={[
                      styles.petChoiceCard,
                      selected && {
                        borderColor: '#0A694D',
                        borderWidth: 2,
                        backgroundColor: '#EFFAF3',
                      },
                    ]}
                    onPress={() => {
                      setSelectedPetId(pet.id);
                      setPetModalOpen(false);
                    }}
                  >
                    <View
                      style={[
                        styles.petChoiceArtBox,
                        { backgroundColor: pet.softBg },
                      ]}
                    >
                      <Image
                        source={pet.sprite}
                        style={styles.petChoiceImg}
                        resizeMode="contain"
                      />
                    </View>
                    <Text style={styles.petChoiceName} numberOfLines={1}>
                      {pet.name}
                    </Text>
                    <Text style={styles.petChoiceRole} numberOfLines={1}>
                      {pet.role}
                    </Text>
                    {selected ? (
                      <View style={styles.petActiveCheck}>
                        <CheckCircleIcon size={16} color="#0A694D" />
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const softShadow = Platform.select({
  ios: {
    shadowColor: '#0E3F2B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
  android: { elevation: 3 },
  default: {},
});

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#EAF5ED',
  },
  lobbyScroll: {
    paddingHorizontal: 15,
    paddingTop: 6,
    paddingBottom: 24,
  },

  // Lobby Hero Banner & Overlapping Stats Strip
  heroBannerWrap: {
    marginBottom: 12,
  },
  heroImageFrame: {
    height: 142,
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#173A5E',
    ...softShadow,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(12, 35, 58, 0.28)',
  },
  heroCenterTitleBox: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 18,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  heroMainTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: 'rgba(9, 24, 44, 0.65)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  heroHskGold: {
    color: '#FCD34D',
  },
  heroRibbonPill: {
    marginTop: 5,
    backgroundColor: '#DC2626',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  heroRibbonText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  playerStatsBar: {
    marginHorizontal: 10,
    marginTop: -22,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    paddingVertical: 11,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    ...softShadow,
  },
  statCol: {
    alignItems: 'center',
    flex: 1,
  },
  statIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#123829',
  },
  statCaption: {
    fontSize: 11,
    fontWeight: '600',
    color: '#5B7667',
    marginTop: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#E1EDE5',
  },

  // Companion Selector Card
  companionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    padding: 12,
    marginBottom: 11,
    ...softShadow,
  },
  companionAvatarBox: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  companionThumb: {
    width: 52,
    height: 52,
  },
  companionEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: '#157A50',
    letterSpacing: 0.4,
  },
  companionName: {
    fontSize: 16.5,
    fontWeight: '900',
    color: '#0D4631',
    marginTop: 1,
  },
  companionRole: {
    fontSize: 12,
    fontWeight: '600',
    color: '#567263',
    marginTop: 1,
  },
  changePetPill: {
    backgroundColor: '#ECF8F0',
    borderWidth: 1,
    borderColor: '#C9E5D3',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  changePetText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0E5C3E',
  },

  // HSK Strip & Ranked Toggle
  setupControlsRow: {
    marginBottom: 9,
  },
  hskStrip: {
    gap: 7,
  },
  hskPill: {
    height: 36,
    paddingHorizontal: 13,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hskPillActive: {
    backgroundColor: '#0A694D',
    borderColor: '#0A694D',
  },
  hskDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  hskPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#173F2E',
  },
  hskPillTextActive: {
    color: '#FFFFFF',
  },
  rankedSwitchCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    padding: 4,
    marginBottom: 13,
  },
  rankedSwitchBtn: {
    flex: 1,
    height: 36,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  rankedSwitchBtnActive: {
    backgroundColor: '#0A694D',
  },
  rankedSwitchText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#3B5C4B',
  },
  rankedSwitchTextActive: {
    color: '#FFFFFF',
  },

  // 2x2 Battle Modes Grid
  sectionHeading: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F4430',
    marginBottom: 9,
  },
  modesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 15,
  },
  modeTile: {
    width: '48.6%',
    borderRadius: 20,
    borderWidth: 1.2,
    padding: 13,
    justifyContent: 'space-between',
    ...softShadow,
  },
  modeTileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  modeTag: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  modeTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#152F24',
    marginBottom: 3,
  },
  modeDesc: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4E685B',
    lineHeight: 16.5,
    marginBottom: 11,
  },
  modeStartPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 5.5,
  },
  modeStartText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  // Leaderboard Card
  leaderboardCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    padding: 15,
    ...softShadow,
  },
  lbHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 11,
    gap: 8,
  },
  lbTitleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  lbTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#113F2D',
  },
  lbPeriodTabs: {
    flexDirection: 'row',
    backgroundColor: '#EEF7F1',
    borderRadius: 12,
    padding: 2.5,
  },
  lbPeriodBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 10,
  },
  lbPeriodBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  lbPeriodText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#567465',
  },
  lbPeriodTextActive: {
    color: '#0A694D',
    fontWeight: '800',
  },
  lbLoadingBox: {
    paddingVertical: 18,
    alignItems: 'center',
  },
  lbEmptyText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#567264',
    textAlign: 'center',
    lineHeight: 18.5,
    paddingVertical: 10,
  },
  lbRowsWrap: {
    gap: 7,
  },
  lbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F7FBF8',
    borderRadius: 14,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: '#E3EFE7',
  },
  lbRowMe: {
    backgroundColor: '#E9F8EF',
    borderColor: '#B8E4C9',
  },
  lbRankBadge: {
    minWidth: 34,
    height: 28,
    borderRadius: 10,
    backgroundColor: '#EAF3ED',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  lbRankText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#1D3B2E',
  },
  lbPlayerName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1B362A',
  },
  lbPlayerMeta: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#5C7769',
    marginTop: 1,
  },
  lbPointsText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0A694D',
  },

  // ==========================================================================
  // LIVE BATTLE COURT STYLES (Zero-scroll single-screen layout!)
  // ==========================================================================
  battleRoot: {
    flex: 1,
    backgroundColor: '#EAF5ED',
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 8,
    justifyContent: 'space-between',
  },
  battleHudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quitPillBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  quitPillText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#3D5B4C',
  },
  roundCenterCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roundPillText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F4833',
  },
  comboPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#FFF1E0',
    borderWidth: 1,
    borderColor: '#F9C99A',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
  },
  comboPillText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#C2410C',
  },
  timerPill: {
    minWidth: 56,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  timerPillUrgent: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  timerPillText: {
    fontSize: 13,
    fontWeight: '900',
    color: '#0A694D',
  },
  timerPillTextUrgent: {
    color: '#DC2626',
  },

  courtCard: {
    height: 174,
    borderRadius: 22,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1.5,
    borderColor: '#C9E2D2',
    backgroundColor: '#1E3A2F',
    justifyContent: 'space-between',
    padding: 11,
    ...softShadow,
  },
  courtBgImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  courtDarkOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(10, 28, 22, 0.22)',
  },
  hpBarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 3,
  },
  fighterHudLeft: {
    flex: 1,
    backgroundColor: 'rgba(15, 34, 28, 0.68)',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  fighterHudRight: {
    flex: 1,
    backgroundColor: 'rgba(15, 34, 28, 0.68)',
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  fighterNameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  fighterName: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
    maxWidth: '74%',
  },
  hpNumText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: '#A7F3D0',
  },
  hpTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
  },
  hpFillPlayer: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#22C55E',
  },
  hpFillBot: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#F97316',
  },
  vsCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FACC15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#78350F',
  },
  fightersStage: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    paddingBottom: 2,
    zIndex: 2,
  },
  fighterSlot: {
    width: 112,
    alignItems: 'center',
    justifyContent: 'flex-end',
    position: 'relative',
  },
  petSprite: {
    width: 88,
    height: 92,
  },
  groundShadow: {
    width: 62,
    height: 10,
    borderRadius: 31,
    backgroundColor: 'rgba(0, 0, 0, 0.32)',
    marginTop: -6,
  },
  clawFxOverlay: {
    position: 'absolute',
    width: 78,
    height: 78,
    top: 8,
  },
  dmgBadgePlayer: {
    position: 'absolute',
    top: -10,
    zIndex: 5,
    backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dmgBadgeBot: {
    position: 'absolute',
    top: -10,
    zIndex: 5,
    backgroundColor: '#EA580C',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  dmgBadgeCrit: {
    backgroundColor: '#D97706',
    borderWidth: 1,
    borderColor: '#FEF08A',
  },
  dmgBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#FFFFFF',
  },

  // Question Prompt & Options
  questionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
    ...softShadow,
  },
  questionInstruction: {
    fontSize: 12,
    fontWeight: '700',
    color: '#567364',
  },
  questionPromptHero: {
    fontSize: 34,
    fontWeight: '900',
    color: '#0C4F36',
    textAlign: 'center',
    marginTop: 3,
  },
  questionPromptMeaning: {
    fontSize: 21,
    lineHeight: 27,
  },
  questionSubHint: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#1A7B53',
    marginTop: 1,
  },
  audioPromptPill: {
    marginTop: 7,
    marginBottom: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#E6F6EC',
    borderWidth: 1,
    borderColor: '#BCE2CA',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  audioPromptCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioPromptLabel: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0C563B',
  },
  combatLogText: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    color: '#3B5E4D',
    textAlign: 'center',
  },

  optionsList: {
    gap: 7,
  },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.2,
    borderColor: '#D6E9DA',
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 48,
    ...softShadow,
  },
  optionBtnCorrect: {
    backgroundColor: '#E5F8EC',
    borderColor: '#1E9E5A',
  },
  optionBtnWrong: {
    backgroundColor: '#FEF2F2',
    borderColor: '#EF4444',
  },
  optionLetterCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ECF6EF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLetterCorrect: {
    backgroundColor: '#1E9E5A',
  },
  optionLetterWrong: {
    backgroundColor: '#EF4444',
  },
  optionLetterText: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#174A36',
  },
  optionValueText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '700',
    color: '#1B362A',
  },
  optionValueHanzi: {
    fontSize: 20,
    fontWeight: '800',
  },
  optionValueCorrect: {
    color: '#0C5A38',
    fontWeight: '800',
  },
  optionValueWrong: {
    color: '#B91C1C',
  },

  // ==========================================================================
  // SUMMARY SCREEN STYLES
  // ==========================================================================
  summaryScroll: {
    paddingHorizontal: 15,
    paddingTop: 10,
    paddingBottom: 24,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    padding: 18,
    alignItems: 'center',
    ...softShadow,
  },
  outcomeBannerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E3F6EB',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  outcomeBannerDefeat: {
    backgroundColor: '#FEF3C7',
  },
  outcomeBannerText: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#0A694D',
    letterSpacing: 0.4,
  },
  summaryPetImage: {
    width: 108,
    height: 108,
    marginTop: 10,
  },
  summaryHeadline: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0C4F36',
    marginTop: 6,
  },
  summarySubline: {
    fontSize: 13,
    fontWeight: '600',
    color: '#4F6C5D',
    marginTop: 3,
    textAlign: 'center',
  },
  summaryStatsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 9,
    marginTop: 14,
  },
  summaryStatBox: {
    flex: 1,
    backgroundColor: '#F3FAF5',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCECE0',
    paddingVertical: 10,
    alignItems: 'center',
  },
  summaryStatVal: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0E5238',
  },
  summaryStatLab: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#5A7567',
    marginTop: 2,
  },
  missedSection: {
    width: '100%',
    marginTop: 15,
    backgroundColor: '#FFF9EE',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F5DCB4',
    padding: 12,
    gap: 7,
  },
  missedTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#8C4A08',
    marginBottom: 2,
  },
  missedWordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  missedHanzi: {
    fontSize: 16,
    fontWeight: '800',
    color: '#15392A',
  },
  missedPinyin: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1A7B53',
  },
  missedMeaning: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#4D6659',
    textAlign: 'right',
  },
  summaryActionsCol: {
    width: '100%',
    gap: 9,
    marginTop: 16,
  },
  retryMissedBtn: {
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F4C97A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  retryMissedText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#8C4A08',
  },
  rematchPrimaryBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0A694D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  rematchPrimaryText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  backLobbyBtn: {
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F2FAF4',
    borderWidth: 1,
    borderColor: '#D4E8DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backLobbyText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1A533C',
  },

  // Companion Modal Sheet
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 38, 28, 0.45)',
    justifyContent: 'flex-end',
  },
  petSheet: {
    backgroundColor: '#F3FAF5',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#C5DACB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 17.5,
    fontWeight: '900',
    color: '#0E4832',
  },
  sheetCloseBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  sheetCloseText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#426152',
  },
  petGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  petChoiceCard: {
    width: '31.6%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D6E9DA',
    padding: 9,
    alignItems: 'center',
    position: 'relative',
  },
  petChoiceArtBox: {
    width: 66,
    height: 66,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  petChoiceImg: {
    width: 58,
    height: 58,
  },
  petChoiceName: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#133D2C',
  },
  petChoiceRole: {
    fontSize: 10,
    fontWeight: '600',
    color: '#5C7768',
    marginTop: 1,
  },
  petActiveCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
  },
});
