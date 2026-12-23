import React, { useEffect, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, Text, View } from 'react-native';
import {
  BookOpenIcon, CalligraphyBrushIcon, CheckCircleIcon, GrammarListIcon,
  HeadphonesIcon, PuzzleIcon, SpeakerIcon, TargetIcon, TrophyIcon,
} from '../../components/Icons';
import type { BasicChineseLine, BasicLesson } from '../../data/basicCourse';
import { Zen } from '../../theme';
import { bookSections, pageSection, type BookPage, type CourseAnswers } from './basicCourseBook';
import { CourseReveal, courseLandscape, nativeMotion } from './BasicCourseUi';
import { styles } from './basicCourseStyles';

const chineseLanguage = Platform.OS === 'web' ? { lang: 'zh-CN' } : { accessibilityLanguage: 'zh-CN' };

const sectionIcons = {
  intro: BookOpenIcon,
  pronunciation: HeadphonesIcon,
  writing: CalligraphyBrushIcon,
  grammar: GrammarListIcon,
  words: BookOpenIcon,
  dialogue: HeadphonesIcon,
  practice: TargetIcon,
  question: PuzzleIcon,
  summary: TrophyIcon,
};

function SoundIcon({ playing, motion }: { playing: boolean; motion: boolean }) {
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!motion || !playing) {
      pulse.setValue(1);
      return;
    }
    const animate = (toValue: number) => Animated.timing(pulse, {
      toValue, duration: 340, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeMotion, isInteraction: false,
    });
    const loop = Animated.loop(Animated.sequence([animate(1.22), animate(1)]));
    loop.start();
    return () => loop.stop();
  }, [motion, playing, pulse]);

  return (
    <Animated.View style={{ transform: [{ scale: pulse }] }}>
      <SpeakerIcon color={playing ? Zen.onPrimary : Zen.primary} size={21} />
    </Animated.View>
  );
}

function ChineseLines({ lines, dialogue, interactive, motion, playing, onPlay }: {
  lines: readonly BasicChineseLine[]; dialogue?: boolean; interactive: boolean;
  motion: boolean; playing: number | null; onPlay: (index: number, text: string) => void;
}) {
  return (
    <View style={styles.lineGroup}>
      {lines.map(([hanzi, pinyin, meaning], index) => {
        const active = interactive && playing === index;
        const speaker = dialogue ? (index % 2 === 0 ? 'A' : 'B') : null;
        const icon = <SoundIcon playing={active} motion={motion} />;
        return (
          <View key={index} style={[styles.line, index > 0 && styles.lineDivider, !!speaker && index % 2 === 1 && styles.lineAlternate]}>
            {speaker && <Text style={styles.dialogueSpeaker}>{speaker}</Text>}
            <View style={styles.lineCopy}>
              <Text style={[styles.hanzi, dialogue && styles.hanziSentence]} {...chineseLanguage}>{hanzi}</Text>
              <Text style={styles.pinyin}>{pinyin}</Text>
              <Text style={styles.meaning}>{meaning}</Text>
            </View>
            {interactive ? (
              <Pressable accessibilityRole="button" accessibilityLabel={(active ? 'Dừng ' : 'Nghe ') + hanzi}
                onPress={() => onPlay(index, hanzi)}
                style={({ pressed }) => [styles.listen, active && styles.listenActive, pressed && styles.pressed]}>
                {icon}
              </Pressable>
            ) : <View style={styles.listen}>{icon}</View>}
          </View>
        );
      })}
    </View>
  );
}

function Question({ question, selected, interactive, motion, onAnswer }: {
  question: BasicLesson['questions'][number]; selected?: number; interactive: boolean;
  motion: boolean; onAnswer: (choice: number) => void;
}) {
  const correct = selected === question.answer;
  const [shake] = useState(() => new Animated.Value(0));
  const [attempts, setAttempts] = useState(0);
  useEffect(() => {
    if (!interactive || !motion || correct || attempts === 0) {
      shake.setValue(0);
      return;
    }
    const animation = Animated.timing(shake, {
      toValue: 1, duration: 230, easing: Easing.linear, useNativeDriver: nativeMotion, isInteraction: false,
    });
    shake.setValue(0);
    animation.start();
    return () => animation.stop();
  }, [attempts, correct, interactive, motion, shake]);

  return (
    <>
      <View style={styles.options} accessibilityLabel="Các đáp án">
        {question.choices.map((choice, index) => {
          const checked = index === selected;
          const choiceContent = (
            <>
              <Text aria-hidden style={styles.choiceLetter}>{String.fromCharCode(65 + index)}</Text>
              <Text style={styles.choiceText}>{choice}</Text>
              {checked && correct && <CheckCircleIcon size={20} color={Zen.primary} />}
            </>
          );
          const stateStyle = checked ? (correct ? styles.correct : styles.wrong) : undefined;
          return (
            <Animated.View key={index} style={checked && !correct && {
              transform: [{ translateX: shake.interpolate({ inputRange: [0, 0.2, 0.4, 0.62, 0.82, 1], outputRange: [0, -4, 4, -3, 2, 0] }) }],
            }}>
              {interactive ? (
                <Pressable accessibilityLabel={choice} accessibilityRole="button" accessibilityState={{ selected: checked, disabled: correct }}
                  onPress={() => {
                    if (correct) return;
                    setAttempts(count => count + 1);
                    onAnswer(index);
                  }}
                  style={({ pressed }) => [styles.option, stateStyle, pressed && !correct && styles.pressed]}>
                  {choiceContent}
                </Pressable>
              ) : <View style={[styles.option, stateStyle]}>{choiceContent}</View>}
            </Animated.View>
          );
        })}
      </View>
      {selected !== undefined && (
        <CourseReveal key={selected} motion={motion && interactive}>
          <Text accessibilityLiveRegion="polite" aria-live="polite" style={[styles.feedback, correct ? styles.correct : styles.wrong,
            { color: correct ? Zen.primary : Zen.danger }]}>
            {correct ? 'Chính xác! ' : 'Thử lại nhé. '}{question.explanation}
          </Text>
        </CourseReveal>
      )}
    </>
  );
}

export function BookPageContent({ page, lesson, answers, interactive, motion, wide, playing, onPlay, onAnswer }: {
  page: BookPage; lesson: BasicLesson; answers: CourseAnswers; interactive: boolean; motion: boolean;
  wide: boolean; playing: number | null; onPlay: (index: number, text: string) => void;
  onAnswer: (index: number, choice: number) => void;
}) {
  const section = pageSection(page);
  const Icon = sectionIcons[section];
  const lineProps = { interactive, motion, playing, onPlay };
  const counter = page.kind === 'question' ? `Câu ${page.index + 1}/${lesson.questions.length}`
    : page.kind === 'words' ? `${page.start + 1}–${page.end} / ${lesson.vocabulary.length} từ` : null;
  const title = [styles.pageTitle, wide && styles.pageTitleWide];
  if (page.kind === 'summary') {
    const knowledgeCount = lesson.pronunciation.length + (lesson.grammar?.length ?? 0);
    const correct = lesson.questions.filter((question, index) => answers[index] === question.answer).length;
    return (
      <View style={[styles.pageBlock, styles.summary]}>
        <CourseReveal motion={interactive && motion}>
          <View style={styles.summaryBadge}><TrophyIcon color={Zen.primary} size={42} /></View>
        </CourseReveal>
        <Text accessibilityRole="header" style={[title, styles.summaryTitle]}>{page.title}</Text>
        <Text style={[styles.pageLead, styles.summaryTitle]}>Bạn đã học xong bài {lesson.id}. Hãy thử dùng một mẫu câu vừa học trong cuộc trò chuyện hôm nay.</Text>
        <View style={styles.stats}>
          {[
            { value: knowledgeCount, label: 'Mục kiến thức' },
            { value: lesson.vocabulary.length, label: 'Từ và cụm từ' },
            { value: `${correct}/${lesson.questions.length}`, label: 'Câu đúng' },
          ].map(stat => (
            <View key={stat.label} style={styles.stat}>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }
  return (
    <View style={styles.pageBlock}>
      <View style={styles.pageHeader}>
        <View style={styles.sectionIcon}><Icon color={Zen.primary} size={19} /></View>
        <Text style={styles.pageHeaderLabel}>{bookSections[section]}</Text>
        {counter && <Text style={styles.pageHeaderMeta}>{counter}</Text>}
      </View>
      <Text accessibilityRole="header" style={title}>{page.title}</Text>
      {page.kind === 'intro' && (
        <>
          <Text style={styles.introSource} {...chineseLanguage}>{lesson.sourceTitle}</Text>
          <View style={[styles.introArt, wide && styles.introArtWide]}>
            <Image source={courseLandscape} accessible={false} resizeMode="cover" style={styles.introImage} />
          </View>
          <View style={styles.goalCard}>
            <Text style={styles.goalLabel}>Sau bài này, bạn có thể</Text>
            <Text style={styles.prose}>{lesson.goal}</Text>
          </View>
          <Text style={styles.introMeta}>{lesson.vocabulary.length} từ và cụm từ · {lesson.questions.length} câu kiểm tra</Text>
        </>
      )}
      {page.kind === 'knowledge' && (
        <>
          <Text style={styles.prose}>{page.block.explanation}</Text>
          {!!page.block.examples?.length && (
            <>
              <Text accessibilityRole="header" style={styles.goalLabel}>Nghe ví dụ</Text>
              <ChineseLines lines={page.block.examples} {...lineProps} />
            </>
          )}
        </>
      )}
      {page.kind === 'words' && <ChineseLines lines={lesson.vocabulary.slice(page.start, page.end)} {...lineProps} />}
      {page.kind === 'dialogue' && <ChineseLines lines={lesson.dialogue.lines} dialogue {...lineProps} />}
      {page.kind === 'practice' && lesson.practice.map((task, index) => (
        <View key={task} style={styles.practiceRow}>
          <Text style={styles.practiceNumber}>{index + 1}.</Text>
          <Text style={[styles.prose, styles.practiceText]}>{task}</Text>
        </View>
      ))}
      {page.kind === 'question' && (
        <Question question={lesson.questions[page.index]} selected={answers[page.index]}
          interactive={interactive} motion={motion} onAnswer={choice => onAnswer(page.index, choice)} />
      )}
    </View>
  );
}
