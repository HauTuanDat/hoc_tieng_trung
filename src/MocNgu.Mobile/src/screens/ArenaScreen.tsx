import { buildOptimizedHsk1Lesson } from '../data/hsk1OptimizedRoadmap';
import { scheduleSrsReview } from '../features/vocab/mobileGuidedSession';
import React, {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';
import { ArenaStandingsResponse, UserProfile, VocabWord } from '../types';
import {
  fetchArenaStandings,
  fetchDashboard,
  fetchLesson,
  peekCachedDashboard,
  peekCachedStandings,
  saveArenaMatchResult,
} from '../services/api';
import { OFFLINE_VOCAB_BY_LEVEL } from '../data/offlineVocab';
import { prepareListeningVoice, speakChinese, speakListeningChinese, stopSpeech } from '../utils/speech';
import { useFocusModeWhile } from '../navigation/FocusModeContext';
import {
  ArenaDamagePopup,
  ArenaPeriod,
  ArenaQuestion,
  buildArenaQuestions,
  COMPANIONS,
  CompanionMeta,
  CRIT_BOT_DMG,
  BASE_BOT_DMG,
  getCompanionCombatStats,
  getCounterDamage,
  makeGuidHex,
  MAX_HP,
  QuizBattleMode,
  RANKED_QUESTION_SECONDS,
  hasBattleModel,
  ROUND_LIMIT,
  retryArenaQuestions,
  ULTIMATE_MAX_CHARGE,
} from '../features/arena/arenaData';
import { ArenaLobbyView } from '../features/arena/ArenaLobbyView';
import {
  ArenaBattleCourtView,
  ArenaSummaryView,
} from '../features/arena/ArenaBattleCourtView';
import {
  BongProgressState,
  chooseArenaCompanion,
  creditArenaStreak,
  getCompanionBonus,
  hydrateBongProgress,
  peekBongProgress,
  recordArenaStageWin,
  subscribeBongProgress,
} from '../features/pet/bongProgressStore';
import {
  animateQuestion,
  ArenaTurnPhase,
  getAttackTiming,
  lunge,
  RANKED_ANSWER_REVEAL_MS,
  recoverFromAttack,
} from '../features/arena/arenaBattleMotion';
import { ArenaTrail } from '../features/arena/ArenaTrail';
import { arenaStageRating, getNextArenaStage } from '../features/arena/arenaProgression';
import { BongHouseModal } from '../features/pet/BongHouseModal';

export type { CompanionMeta } from '../features/arena/arenaData';

interface Props {
  user: UserProfile;
  isActive?: boolean;
  level: number;
  page: number;
  onChangeLevel: (lv: number) => void;
  onOpenProfile: () => void;
}

export function ArenaScreen({
  user,
  isActive = true,
  level,
  page,
  onChangeLevel,
  onOpenProfile,
}: Props) {
  const [phase, setPhase] = useState<'lobby' | 'trail' | 'battle' | 'summary'>(
    'lobby'
  );
  const [roundPage, setRoundPage] = useState(page);
  const [startError, setStartError] = useState<string | null>(null);
  const [botPetId, setBotPetId] = useState<string>(COMPANIONS[1].id);
  const [petModalOpen, setPetModalOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [bong, setBong] = useState<BongProgressState>(() =>
    peekBongProgress(user?.id || 0)
  );
  const [streak, setStreak] = useState(() => peekCachedDashboard()?.streakDays ?? user.streakDays ?? 0);

  useEffect(() => {
    let active = true;
    void hydrateBongProgress(user).then(state => { if (active) setBong(state); });
    const unsubscribe = subscribeBongProgress(() =>
      setBong(peekBongProgress(user?.id || 0))
    );
    return () => { active = false; unsubscribe(); };
  }, [user]);

  useEffect(() => {
    if (!isActive) return;
    let active = true;
    void fetchDashboard(user, true).then(async result => {
      if (!active) return;
      setStreak(result.streakDays);
      await creditArenaStreak(user, result.studiedDates, result.streakDays);
    }).catch(() => {
      if (!active) return;
      setStreak(peekCachedDashboard()?.streakDays ?? user.streakDays ?? 0);
    });
    return () => { active = false; };
  }, [isActive, user]);

  const [practiceSelected, setPracticeSelected] = useState(false);
  const [period, setPeriod] = useState<ArenaPeriod>('week');
  const [standings, setStandings] = useState<ArenaStandingsResponse | null>(
    () => peekCachedStandings('week')
  );
  const [standingsRevision, setStandingsRevision] = useState(0);
  const [loadingStandings, setLoadingStandings] = useState(
    () => !peekCachedStandings('week')
  );
  const [standingsError, setStandingsError] = useState<string | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);

  // Active Match State
  const [activeMode, setActiveMode] =
    useState<QuizBattleMode>('Mixed');
  const [questions, setQuestions] = useState<ArenaQuestion[]>([]);
  const [qIdx, setQIdx] = useState(0);
  const [turnPhase, setTurnPhase] = useState<ArenaTurnPhase>('entering');
  const [reducedMotion, setReducedMotion] = useState(false);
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
  const [damagePopup, setDamagePopup] = useState<ArenaDamagePopup | null>(null);
  const [matchDurationSec, setMatchDurationSec] = useState(0);
  const [playerWon, setPlayerWon] = useState(true);
  const [isRetryRound, setIsRetryRound] = useState(false);
  const isPractice = practiceSelected || isRetryRound;
  const [rage, setRage] = useState(0);
  const [usedFiftyFifty, setUsedFiftyFifty] = useState(false);
  const [eliminatedOptions, setEliminatedOptions] = useState<number[]>([]);
  const [shadowDodgeReady, setShadowDodgeReady] = useState(true);
  const [isUltimateFx, setIsUltimateFx] = useState(false);

  const [earnedStars, setEarnedStars] = useState(0);
  const [stageNotice, setStageNotice] = useState('');
  const finishedMatchRef = useRef(false);

  const matchStartTimeRef = useRef(0);
  const matchIdRef = useRef('');
  const resolvingRef = useRef<boolean>(false);
  const turnAnimationRef = useRef<Animated.CompositeAnimation | null>(null);
  const [questionProgress] = useState(() => new Animated.Value(0));
  const [idleBob] = useState(() => new Animated.Value(0));
  const [playerMotion] = useState(() => new Animated.Value(0));
  const [botMotion] = useState(() => new Animated.Value(0));
  const [impactProgress] = useState(() => new Animated.Value(0));

  const playerPet: CompanionMeta =
    COMPANIONS.find((c) => c.id === bong.selectedCompanion) || COMPANIONS[0];
  const petBonus = getCompanionBonus(bong, playerPet.id);
  const playerStats = getCompanionCombatStats(playerPet, petBonus.bonusHp, petBonus.bonusDamage);
  const playerMaxHp = playerStats.hp;
  const botPet: CompanionMeta =
    COMPANIONS.find((c) => c.id === botPetId) || COMPANIONS[1];
  const botMaxHp = getCompanionCombatStats(botPet).hp;
  const currentQ = questions[qIdx];
  const speakQuestionWord = currentQ?.isAudioMode ? speakListeningChinese : speakChinese;
  useEffect(() => {
    if (isActive && phase === 'trail') prepareListeningVoice();
  }, [isActive, phase]);
  const lastRound = useRef<ArenaQuestion[]>([]);
  const pendingTurn = useRef<(() => void) | null>(null);

  const continuePractice = () => {
    const resume = pendingTurn.current;
    pendingTurn.current = null;
    resume?.();
  };

  const stopTurnAnimation = useCallback(() => {
    const animation = turnAnimationRef.current;
    turnAnimationRef.current = null;
    animation?.stop();
  }, []);

  const runTurnAnimation = useCallback(
    (animation: Animated.CompositeAnimation, onFinished: () => void) => {
      stopTurnAnimation();
      turnAnimationRef.current = animation;
      animation.start(({ finished }) => {
        if (turnAnimationRef.current !== animation) return;
        turnAnimationRef.current = null;
        if (finished) onFinished();
      });
    },
    [stopTurnAnimation]
  );

  const handleQuitBattle = useCallback(() => {
    matchIdRef.current = '';
    pendingTurn.current = null;
    stopTurnAnimation();
    stopSpeech();
    setPhase('lobby');
  }, [stopTurnAnimation]);

  useFocusModeWhile(isActive && phase !== 'lobby', () => {
    if (!startingMatch) handleQuitBattle();
  });

  useEffect(() => {
    let current = true;
    const cached = peekCachedStandings(period);
    async function loadStandings() {
      try {
        const result = await fetchArenaStandings(user, period, true);
        if (!current) return;
        setStandings(result);
        setStandingsError(null);
      } catch (error) {
        if (!current) return;
        setStandings(cached);
        setStandingsError(
          cached
            ? null
            : error instanceof Error
              ? error.message
              : 'Chưa tải được bảng xếp hạng lúc này.'
        );
      } finally {
        if (current) setLoadingStandings(false);
      }
    }
    void loadStandings();
    return () => {
      current = false;
    };
  }, [period, standingsRevision, user]);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReducedMotion(enabled);
      })
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReducedMotion
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (phase === 'battle' && turnPhase === 'entering') {
      runTurnAnimation(
        animateQuestion(questionProgress, true, reducedMotion),
        () => {
          resolvingRef.current = false;
          setTurnPhase('answering');
        }
      );
    }
  }, [phase, turnPhase, questionProgress, reducedMotion, runTurnAnimation]);

  // Gentle idle motion while the arena is open.
  useEffect(() => {
    if (phase !== 'battle' || reducedMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(idleBob, {
          toValue: -5,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(idleBob, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
      idleBob.setValue(0);
    };
  }, [phase, idleBob, reducedMotion]);

  // This starts after the entrance animation, including the first question.
  useEffect(() => {
    if (
      phase === 'battle' &&
      turnPhase === 'answering' &&
      currentQ?.isAudioMode
    ) {
      speakListeningChinese(currentQ.word.hanzi);
    }
  }, [phase, turnPhase, currentQ]);

  const questionSeconds =
    RANKED_QUESTION_SECONDS + (playerPet.id === 'IceWolf' ? 3 : 0);

  useEffect(
    () => () => {
      stopTurnAnimation();
      stopSpeech();
    },
    [stopTurnAnimation]
  );

  const playAttack = (
    side: 'player' | 'bot',
    { revealAnswer, ultimate }: { revealAnswer: boolean; ultimate: boolean },
    onImpact: () => void,
    onFinished: () => void
  ) => {
    const attacker = side === 'player' ? playerMotion : botMotion;
    const defender = side === 'player' ? botMotion : playerMotion;
    const timing = getAttackTiming(hasBattleModel(side === 'player' ? playerPet.id : botPet.id), ultimate);
    setCombatLog('');
    setTurnPhase('hiding');
    runTurnAnimation(
      animateQuestion(questionProgress, false, reducedMotion, revealAnswer ? RANKED_ANSWER_REVEAL_MS : 0),
      () => {
        setTurnPhase('attacking');
        runTurnAnimation(lunge(attacker, reducedMotion, timing), () => {
          onImpact();
          runTurnAnimation(
            recoverFromAttack(
              attacker,
              defender,
              impactProgress,
              reducedMotion,
              timing
            ),
            onFinished
          );
        });
      }
    );
  };

  const startBattle = async (
    mode: QuizBattleMode,
    retryFlag = false,
    targetPage = roundPage
  ) => {
    if (startingMatch) return;
    setStartError(null);
    setStartingMatch(true);
    try {
      const safePage = Math.max(1, targetPage);
      const saved = await hydrateBongProgress(user);
      if (!retryFlag && safePage > getNextArenaStage(saved.arenaStages, level)) {
        setStartError(`Vượt màn ${safePage - 1} để mở màn ${safePage}.`);
        setPhase('trail');
        return;
      }
      let finalQuestions: ArenaQuestion[];
      if (retryFlag) {
        finalQuestions = retryArenaQuestions(questions, missedWords);
      } else {
        const loadPage = async (pageNumber: number) => {
          try {
            return (await fetchLesson(user, level, pageNumber)).words;
          } catch {
            if (level === 1) return buildOptimizedHsk1Lesson(pageNumber, new Set()).words;
            return (OFFLINE_VOCAB_BY_LEVEL[level] ?? [])
              .slice((pageNumber - 1) * 15, pageNumber * 15)
              .map((w) => ({ ...w, learned: false }));
          }
        };
        const pool = await loadPage(safePage);
        finalQuestions = buildArenaQuestions(pool, mode, ROUND_LIMIT, lastRound.current);
        // Small lessons may need extra options, never targets from a different lesson.
        if (finalQuestions.length === 0 && safePage > 1 && pool.length) {
          const extra = await loadPage(safePage - 1);
          finalQuestions = buildArenaQuestions(pool, mode, ROUND_LIMIT, lastRound.current, extra);
        }
        if (finalQuestions.length) lastRound.current = finalQuestions;
      }
      if (finalQuestions.length === 0) {
        setStartError(mode === 'Cloze'
          ? 'Bài này chưa đủ câu mẫu. Hãy chọn bài khác hoặc thử chế độ tổng hợp.'
          : 'Chưa đủ từ để tạo trận đấu. Hãy thử bài khác.');
        setPhase('trail');
        return;
      }
      setRoundPage(safePage);

      const rivalCandidates = COMPANIONS.filter((c) => c.id !== playerPet.id);
      const rival =
        rivalCandidates[Math.floor(Math.random() * rivalCandidates.length)] ||
        COMPANIONS[1];

      matchIdRef.current = makeGuidHex();
      matchStartTimeRef.current = Date.now();
      finishedMatchRef.current = false;
      stopTurnAnimation();
      resolvingRef.current = true;
      questionProgress.setValue(0);
      playerMotion.setValue(0);
      botMotion.setValue(0);
      impactProgress.setValue(0);
      setTurnPhase('entering');
      setSecondsLeft(questionSeconds);

      setActiveMode(mode);
      setBotPetId(rival.id);
      setQuestions(finalQuestions);
      setQIdx(0);
      setPlayerHp(playerMaxHp);
      setBotHp(getCompanionCombatStats(rival).hp);
      setCombo(0);
      setMaxCombo(0);
      setCorrectCount(0);
      setAnsweredCount(0);
      setMissedWords([]);
      setPickedOption(null);
      setTimedOutTurn(false);
      setDamagePopup(null);
      setIsRetryRound(retryFlag);
      setRage(0);
      setUsedFiftyFifty(false);
      setEliminatedOptions([]);
      setShadowDodgeReady(true);
      setIsUltimateFx(false);
      setEarnedStars(0);
      setStageNotice('');
      setCombatLog('');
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
    if (finishedMatchRef.current) return;
    finishedMatchRef.current = true;
    const finishedMatchId = matchIdRef.current;
    stopSpeech();
    const elapsedSec = Math.max(
      1,
      Math.round((Date.now() - matchStartTimeRef.current) / 1000)
    );
    setMatchDurationSec(elapsedSec);
    setPlayerWon(won);
    if (won && !isRetryRound) {
      const bonusStars = playerPet.id === 'Bong' ? 7 : 5;
      try {
        const cleared = await recordArenaStageWin(user, level, roundPage, arenaStageRating(finalCorrect, finalAnswered), bonusStars);
        if (cleared && matchIdRef.current === finishedMatchId) {
          setEarnedStars(bonusStars);
          setStageNotice(`Đã vượt màn ${roundPage}`);
        }
      } catch {
        if (matchIdRef.current === finishedMatchId) {
          setStageNotice('Chưa lưu được tiến độ màn. Bạn có thể đấu lại để lưu.');
        }
      }
    }
    if (matchIdRef.current === finishedMatchId) setPhase('summary');

    if (!isRetryRound && finalAnswered > 0) {
      void saveArenaMatchResult(user, {
        matchId: finishedMatchId,
        level: `HSK ${level}`,
        mode: activeMode,
        totalQuestions: finalAnswered,
        correctCount: finalCorrect,
        durationSeconds: elapsedSec,
        isPractice,
      }).then(() => {
        setLoadingStandings(true);
        setStandingsRevision((value) => value + 1);
      }).catch(() => {});
    }
  };

  const handleUseFiftyFifty = () => {
    if (
      playerPet.id !== 'GoldPhoenix' ||
      usedFiftyFifty ||
      resolvingRef.current ||
      turnPhase !== 'answering' ||
      !currentQ
    ) {
      return;
    }
    const wrongIndices = currentQ.options
      .map((_, i) => i)
      .filter(
        (i) => i !== currentQ.correctIndex && !eliminatedOptions.includes(i)
      );
    if (wrongIndices.length >= 2) {
      setEliminatedOptions([wrongIndices[0], wrongIndices[1]]);
      setUsedFiftyFifty(true);
      setCombatLog('✨ Kim Phượng soi sáng: đã loại 2 đáp án sai!');
    }
  };

  const handleCastUltimate = () => {
    if (
      rage < ULTIMATE_MAX_CHARGE ||
      resolvingRef.current ||
      turnPhase !== 'answering' ||
      phase !== 'battle' ||
      !currentQ
    ) {
      return;
    }
    resolvingRef.current = true;
    setIsUltimateFx(true);
    const damage = playerPet.ultimateBurstDmg + petBonus.bonusDamage;
    const nextBotHp = Math.max(0, botHp - damage);
    playAttack(
      'player',
      { revealAnswer: false, ultimate: true },
      () => {
        setRage(0);
        setBotHp(nextBotHp);

        const heal =
          { Bong: 8, WaterDragon: 10, ForestStag: 18 }[playerPet.id] ?? 0;
        let bonus = '';
        if (heal) {
          setPlayerHp((hp) => Math.min(playerMaxHp, hp + heal));
          bonus = ` · Hồi ${heal} HP`;
        } else if (playerPet.id === 'IceWolf' && !isPractice) {
          setSecondsLeft((seconds) => seconds + 5);
          bonus = ' · +5 giây';
        } else if (playerPet.id === 'GoldPhoenix') {
          setUsedFiftyFifty(false);
          bonus = ' · Hồi 50/50';
        } else if (playerPet.id === 'ShadowCat') {
          setShadowDodgeReady(true);
          bonus = ' · Nạp né đòn';
        }

        setDamagePopup({ side: 'bot', text: `−${damage} HP`, crit: true });
        setCombatLog(`${playerPet.skillName}${bonus}`);
      },
      () => {
        setIsUltimateFx(false);
        setDamagePopup(null);
        setCombatLog('');
        if (!isPractice && nextBotHp <= 0) {
          void finishMatch(correctCount, Math.max(1, answeredCount), true);
        } else {
          setTurnPhase('entering');
        }
      }
    );
  };

  const handleResolveTurn = (optionIdx: number | null) => {
    if (resolvingRef.current || turnPhase !== 'answering' || !currentQ) return;
    if (optionIdx !== null && eliminatedOptions.includes(optionIdx)) return;
    resolvingRef.current = true;

    const timedOut = optionIdx === null;
    const correct = !timedOut && optionIdx === currentQ.correctIndex;
    setPickedOption(optionIdx);
    setTimedOutTurn(timedOut);

    if (!correct) {
      void scheduleSrsReview({
        user, level, page: roundPage, word: currentQ.word, kind: 'word',
        passed: false, isReviewAttempt: isRetryRound, issueNote: 'Đấu trường',
      });
    }
    if (isPractice) {
      pendingTurn.current = () => applyAnswer(correct);
      setTurnPhase('reviewing');
      speakQuestionWord(currentQ.word.hanzi);
      return;
    }
    applyAnswer(correct);
  };

  const applyAnswer = (correct: boolean) => {
    const nextAnswered = answeredCount + 1;
    const nextCorrect = correct ? correctCount + 1 : correctCount;
    const nextCombo = correct ? combo + 1 : 0;
    const critical = nextCombo >= 3;
    const fireBonus = playerPet.id === 'FireFox' && critical ? 6 : 0;
    const heals =
      correct && playerPet.id === 'ForestStag' && nextCombo % 3 === 0;
    const dodged =
      !correct &&
      !isPractice &&
      playerPet.id === 'ShadowCat' &&
      shadowDodgeReady;

    const attackDamage =
      playerStats.attack +
      (critical ? CRIT_BOT_DMG - BASE_BOT_DMG : 0) +
      fireBonus;
    const counterDamage =
      isPractice || dodged
        ? 0
        : getCounterDamage(botPet, playerPet);
    const outOfQuestions = qIdx + 1 >= questions.length;
    const perfectRound = outOfQuestions && nextCorrect === questions.length;
    const nextBotHp = correct
      ? perfectRound
        ? 0
        : Math.max(0, botHp - attackDamage)
      : botHp;
    const nextPlayerHp = correct
      ? heals
        ? Math.min(playerMaxHp, playerHp + 10)
        : playerHp
      : Math.max(0, playerHp - counterDamage);
    const correctLabel = currentQ.options[currentQ.correctIndex] || '';

    playAttack(
      correct ? 'player' : 'bot',
      { revealAnswer: !isPractice, ultimate: false },
      () => {
        setAnsweredCount(nextAnswered);
        setCorrectCount(nextCorrect);
        setCombo(nextCombo);
        if (correct) {
          setBotHp(nextBotHp);
          setPlayerHp(nextPlayerHp);
          setMaxCombo(Math.max(maxCombo, nextCombo));
          setRage(Math.min(ULTIMATE_MAX_CHARGE, rage + 1));
          setDamagePopup({
            side: 'bot',
            text: critical
              ? `Chí mạng −${attackDamage}`
              : `−${attackDamage} HP`,
            crit: critical,
          });
        } else {
          setPlayerHp(nextPlayerHp);
          if (dodged) setShadowDodgeReady(false);
          setMissedWords((previous) =>
            previous.some((word) => word.hanzi === currentQ.word.hanzi)
              ? previous
              : [...previous, currentQ.word]
          );
          setDamagePopup({
            side: 'player',
            text: dodged
              ? 'Né đòn'
              : isPractice
                ? 'Chưa đúng'
                : `−${counterDamage} HP`,
          });
        }

        setCombatLog(
          correct
            ? `${correctLabel}${heals ? ' · Hồi 10 HP' : ''}`
            : `Đáp án đúng: ${correctLabel}`
        );
        if (!isPractice) speakQuestionWord(currentQ.word.hanzi);
      },
      () => {
        setDamagePopup(null);
        const playerKnockedOut = !isPractice && nextPlayerHp <= 0;
        const botKnockedOut = !isPractice && nextBotHp <= 0;
        if (playerKnockedOut || botKnockedOut || outOfQuestions) {
          const reachedGoal = nextCorrect >= Math.ceil(questions.length * 0.6);
          const won = isPractice
            ? reachedGoal
            : !playerKnockedOut && (botKnockedOut || nextBotHp <= nextPlayerHp || reachedGoal);
          void finishMatch(nextCorrect, nextAnswered, won);
          return;
        }

        setPickedOption(null);
        setTimedOutTurn(false);
        setEliminatedOptions([]);
        setCombatLog('');
        setSecondsLeft(questionSeconds);
        setQIdx(qIdx + 1);
        setTurnPhase('entering');
      }
    );
  };

  const resolveTimeout = useEffectEvent(() => handleResolveTurn(null));
  useEffect(() => {
    if (phase !== 'battle' || turnPhase !== 'answering' || isPractice) return;
    const second = setTimeout(() => {
      if (resolvingRef.current) return;
      setSecondsLeft(secondsLeft - 1);
      if (secondsLeft <= 1) resolveTimeout();
    }, 1000);
    return () => clearTimeout(second);
  }, [phase, turnPhase, isPractice, secondsLeft]);

  if (phase === 'trail') {
    return (
      <ArenaTrail
        user={user}
        pet={playerPet}
        level={level}
        page={getNextArenaStage(bong.arenaStages, level)}
        stageRatings={bong.arenaStages[level] ?? []}
        mode={activeMode}
        practice={practiceSelected}
        starting={startingMatch}
        error={startError}
        onBack={handleQuitBattle}
        onStart={(selectedPage) =>
          void startBattle(activeMode, false, selectedPage)
        }
      />
    );
  }

  if (phase === 'battle' && currentQ) {
    return (
      <ArenaBattleCourtView
        level={level}
        userName={user.fullName || user.username}
        currentQ={currentQ}
        qIdx={qIdx}
        totalQuestions={questions.length}
        missedIndices={questions.flatMap((q, i) => missedWords.includes(q.word) ? [i] : [])}
        onContinue={continuePractice}
        playerPet={playerPet}
        botPet={botPet}
        playerHp={playerHp}
        playerMaxHp={playerMaxHp}
        botHp={botHp}
        botMaxHp={botMaxHp}
        combo={combo}
        rage={rage}
        isUltimateFx={isUltimateFx}
        usedFiftyFifty={usedFiftyFifty}
        eliminatedOptions={eliminatedOptions}
        shadowDodgeReady={shadowDodgeReady}
        isPractice={isPractice}
        isRetryRound={isRetryRound}
        turnPhase={turnPhase}
        questionProgress={questionProgress}
        reducedMotion={reducedMotion}
        secondsLeft={secondsLeft}
        pickedOption={pickedOption}
        timedOutTurn={timedOutTurn}
        combatLog={combatLog}
        damagePopup={damagePopup}
        idleBob={idleBob}
        playerMotion={playerMotion}
        botMotion={botMotion}
        impactProgress={impactProgress}
        onQuitBattle={handleQuitBattle}
        onResolveTurn={handleResolveTurn}
        onCastUltimate={handleCastUltimate}
        onUseFiftyFifty={handleUseFiftyFifty}
      />
    );
  }

  if (phase === 'summary') {
    return (
      <ArenaSummaryView
        level={level}
        playerPet={playerPet}
        playerWon={playerWon}
        isPractice={isPractice}
        isRetryRound={isRetryRound}
        earnedStars={earnedStars}
        stageNotice={stageNotice}
        correctCount={correctCount}
        answeredCount={answeredCount}
        maxCombo={maxCombo}
        matchDurationSec={matchDurationSec}
        missedWords={missedWords}
        onRetryMissed={() => {
          void startBattle(activeMode, true);
        }}
        onRematch={() => {
          void startBattle(activeMode);
        }}
        onBackToLobby={() => setPhase('lobby')}
        onBackToTrail={() => setPhase('trail')}
      />
    );
  }

  return (
    <>
      <ArenaLobbyView
        level={level}
        activeMode={activeMode}
        onSelectMode={setActiveMode}
        user={user}
        onOpenProfile={onOpenProfile}
        playerPet={playerPet}
        ownedCompanions={bong.ownedCompanions}
        streak={streak}
        streakCredits={bong.streakCredits}
        petModalOpen={petModalOpen}
        isPractice={practiceSelected}
        period={period}
        standings={standings}
        loadingStandings={loadingStandings}
        standingsError={standingsError}
        startingMatch={startingMatch}
        petLevel={petBonus.level}
        petBonusHp={petBonus.bonusHp}
        petBonusDamage={petBonus.bonusDamage}
        stars={bong.stars}
        onOpenUpgrade={() => setUpgradeModalOpen(true)}
        onChangeLevel={onChangeLevel}
        onSetPetModalOpen={setPetModalOpen}
        onSelectPet={async petId => {
          try {
            return await chooseArenaCompanion(user, petId);
          } catch {
            return { ok: false, message: 'Chưa lưu được linh thú. Hãy thử lại.' };
          }
        }}
        onSetIsPractice={setPracticeSelected}
        onSetPeriod={(next) => {
          if (next === period) return;
          setLoadingStandings(true);
          setStandingsError(null);
          setPeriod(next);
        }}
        onRetryStandings={() => {
          setLoadingStandings(true);
          setStandingsRevision((value) => value + 1);
        }}
        onPrepareBattle={(mode) => {
          setStartError(null);
          setActiveMode(mode);
          setPhase('trail');
        }}
      />
      <BongHouseModal
        visible={upgradeModalOpen}
        user={user}
        initialTab="arena"
        onClose={() => setUpgradeModalOpen(false)}
      />
    </>
  );
}
