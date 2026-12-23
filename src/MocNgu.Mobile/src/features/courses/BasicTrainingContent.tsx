import React, { useEffect, useState } from 'react';
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, Switch, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CheckCircleIcon, CloseIcon, HeadphonesIcon, SpeakerIcon, TrophyIcon } from '../../components/Icons';
import { BASIC_AUDIO_VOICES } from '../../data/basicCourseAudio';
import type { BasicChineseLine, BasicLesson } from '../../data/basicCourse';
import { hskVisual } from '../../data/hskPhotos';
import { HskPhotoView } from '../vocab/HskPhotoView';
import { CourseButton, courseLandscape, nativeMotion } from './BasicCourseUi';
import { memoryStatus, wordKey, type ChoiceQuestion, type CourseMemory, type TrainingRun } from './basicTraining';
import { trainingCycles, trainingRates, vocabularyRepeatSeconds, type VoiceSettings } from './basicTrainingProgress';
import { trainingColors as c, trainingStyles as s } from './basicTrainingStyles';

const chinese = Platform.OS === 'web' ? { lang: 'zh-CN' } : { accessibilityLanguage: 'zh-CN' };
const wordStatus = ['Làm quen', 'Nhận diện nghĩa', 'Nhận diện chữ', 'Nghe hiểu', 'Thanh điệu', 'Dùng trong câu'] as const;
export const quizLabels = {
  meaning: wordStatus[1], hanzi: wordStatus[2], listen: wordStatus[3], pinyin: wordStatus[4],
  sentence: wordStatus[5], 'sentence-listen': 'Nghe hội thoại', order: 'Trật tự câu', check: 'Kiểm tra cuối bài',
} as const;

export function TrainingIconButton({ label, onPress, children, soft }: {
  label: string; onPress: () => void; children: React.ReactNode; soft?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [s.iconButton, soft && s.iconButtonSoft, pressed && s.iconPressed]}>{children}</Pressable>;
}

export function TrainingIntro({ lesson, run, review }: { lesson: BasicLesson; run: TrainingRun; review: boolean }) {
  return (
    <View style={s.intro}>
      <Image source={courseLandscape} resizeMode="cover" accessible={false} style={s.introArt} />
      <View style={s.introCopy}>
        <Text style={s.label}>{review ? 'Ôn tập cá nhân' : 'Bài ' + lesson.id + ' · Học cơ bản'}</Text>
        <Text accessibilityRole="header" style={s.title}>{lesson.title}</Text>
        <Text style={s.body}>{review ? 'Gặp lại những từ cần củng cố qua các dạng câu hỏi khác nhau.' : lesson.goal}</Text>
        <View style={s.introStats}>
          <View style={s.chip}><Text style={s.chipLabel}>{review ? run.steps.length - 2 : lesson.vocabulary.length} từ và cụm từ</Text></View>
          <View style={s.chip}><Text style={s.chipLabel}>Phát âm tự động</Text></View>
        </View>
      </View>
    </View>
  );
}

function Hanzi({ value, compact }: { value: string; compact?: boolean }) {
  const { width } = useWindowDimensions();
  const length = Array.from(value).length;
  const size = length <= 2 ? (width >= 400 ? 68 : 60) : length <= 4 ? (width >= 400 ? 54 : 49) : length <= 8 ? 36 : 27;
  const fontSize = compact ? Math.min(52, size) : size;
  return <Text {...chinese} style={[s.hanzi, { fontSize, lineHeight: Math.round(fontSize * 1.24) }]}>{value}</Text>;
}

const barHeights = [7, 15, 22, 13, 8];
function VoiceWave({ playing, motion }: { playing: boolean; motion: boolean }) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!playing || !motion) {
      value.setValue(0);
      return;
    }
    const rise = (toValue: number) => Animated.timing(value, {
      toValue, duration: 330, easing: Easing.inOut(Easing.sin), useNativeDriver: nativeMotion, isInteraction: false,
    });
    const loop = Animated.loop(Animated.sequence([rise(1), rise(0)]));
    loop.start();
    return () => loop.stop();
  }, [motion, playing, value]);
  return <View aria-hidden style={s.wave}>{barHeights.map((height, i) => (
    <Animated.View key={i} style={[s.bar, { height, opacity: playing ? 1 : 0.6,
      transform: [{ scaleY: value.interpolate({ inputRange: [0, 1], outputRange: i % 2 ? [0.85, 0.5] : [0.55, 1] }) }] }]} />
  ))}</View>;
}

export type VoiceUi = {
  playing: boolean; voice: 'female' | 'male'; error: boolean; motion: boolean; onReplay: () => void;
};

function VoiceButton({ audio }: { audio: VoiceUi }) {
  const label = audio.error ? 'Bật âm thanh' : audio.playing ? (audio.voice === 'female' ? 'Đang phát · Giọng nữ' : 'Đang phát · Giọng nam') : 'Nghe phát âm';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={audio.onReplay}
      style={({ pressed }) => [s.audio, pressed && s.iconPressed]}>
      {audio.playing ? <VoiceWave playing motion={audio.motion} /> : <SpeakerIcon size={20} color={c.jade} />}
      <Text style={s.audioLabel}>{label}</Text>
    </Pressable>
  );
}

export function LearnWord({ line, position, total, group, audio }: {
  line: BasicChineseLine; position: number; total: number; group: number; audio: VoiceUi;
}) {
  const [hanzi, pinyin, meaning] = line;
  const visual = hskVisual({ hanzi, meaning, example: undefined }, 1);
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <>
      <View style={s.stage}>
        <View style={s.chip}><Text style={s.chipLabel}>Làm quen · Nhóm {group + 1}</Text></View>
        <Text accessibilityRole="header" style={s.questionTitle}>Từ mới {position}/{total}</Text>
      </View>
      <View style={s.flash}>
        {visual?.usage === 'scene' && !imageFailed && <View style={s.art}>
          <HskPhotoView visual={visual} hanzi={hanzi} onError={() => setImageFailed(true)} />
        </View>}
        <Hanzi value={hanzi} />
        <Text style={s.pinyin}>{pinyin}</Text>
        <Text style={s.gloss}>{meaning}</Text>
        <VoiceButton audio={audio} />
        {audio.error && <Text style={s.inlineError}>Chạm để thử phát lại.</Text>}
      </View>
    </>
  );
}

function Feedback({ question, correct }: { question: ChoiceQuestion; correct: boolean }) {
  return (
    <View accessibilityLiveRegion="polite" aria-live="polite" style={[s.feedback, correct ? s.correct : s.wrong]}>
      <Text style={[s.feedbackTitle, { color: correct ? c.success : c.error }]}>
        {correct ? 'Chính xác!' : 'Bạn chọn chưa đúng'}
      </Text>
      {!correct && <Text style={s.feedbackText}>Đáp án đúng · {question.choices[question.answer]}</Text>}
      {question.hint && <Text style={s.feedbackLine}>
        <Text {...chinese}>{question.hint[0]}</Text>{' · '}{question.hint[1]}{' · '}{question.hint[2]}
      </Text>}
      {question.explanation && <Text style={s.feedbackText}>{question.explanation}</Text>}
    </View>
  );
}

export function TrainingQuestion({ question, feedback, listenText, pausedAudio, review, audio, onAnswer, onTextHint }: {
  question: ChoiceQuestion; feedback?: TrainingRun['feedback']; listenText: boolean; pausedAudio: boolean; review: boolean;
  audio: VoiceUi; onAnswer: (choice: number) => void; onTextHint: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const compact = question.choices.length === 4 && question.choices.every(choice => choice.length <= (width <= 375 ? 14 : 17));
  const offset = Math.max(0, Math.min(72, (height - 660) * 0.45));
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!feedback || !audio.motion) return;
    anim.setValue(0);
    const animation = Animated.timing(anim, {
      toValue: 1, duration: 250, easing: Easing.out(Easing.cubic), useNativeDriver: nativeMotion, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [anim, audio.motion, feedback]);
  const listen = !!question.listenOnly;
  const display = listenText && listen ? question.hint?.[0] : question.display;
  const compactHanzi = question.kind === 'meaning' || question.kind === 'pinyin' || listen || question.kind === 'sentence';

  return (
    <>
      <View style={s.stage}>
        <View style={s.chip}><Text style={s.chipLabel}>{review ? 'Ôn lại · ' : ''}{quizLabels[question.kind]}</Text></View>
        <Text accessibilityRole="header" style={s.questionTitle}>{question.prompt}</Text>
      </View>
      {(display || listen || question.audio) && (
        <View style={[s.flash, s.flashPractice]}>
          {display && (compactHanzi ? <Hanzi value={display} compact /> : <Text style={s.gloss}>{display}</Text>)}
          {!feedback && (question.audio || question.kind === 'hanzi') && (
            listen ? (
              <>
                <VoiceButton audio={audio} />
                {(audio.error || pausedAudio) && !listenText && (
                  <Pressable accessibilityRole="button" onPress={onTextHint} style={s.audio}>
                    <Text style={s.audioLabel}>Đọc chữ thay vì nghe</Text>
                  </Pressable>
                )}
              </>
            ) : question.kind === 'hanzi' ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Gợi ý phát âm" onPress={audio.onReplay} style={s.audio}>
                <HeadphonesIcon color={c.jade} size={18} /><Text style={s.audioLabel}>Gợi ý phát âm</Text>
              </Pressable>
            ) : <VoiceButton audio={audio} />
          )}
        </View>
      )}
      {question.kind === 'hanzi' && !feedback && !display && (
        <Pressable accessibilityRole="button" accessibilityLabel="Gợi ý phát âm" onPress={audio.onReplay} style={s.audio}>
          <HeadphonesIcon color={c.jade} size={18} /><Text style={s.audioLabel}>Gợi ý phát âm</Text>
        </Pressable>
      )}
      <View accessibilityLabel="Các đáp án" style={[s.options, compact && s.grid, offset > 0 && { marginTop: offset }]}>
        {question.choices.map((choice, index) => {
          const selected = feedback?.choice === index;
          const correct = !!feedback && index === question.answer;
          const wrong = selected && !feedback?.correct;
          return (
            <Animated.View key={index} style={[s.optionSlot, compact && { flexBasis: '47%', flexGrow: 1 }, selected && audio.motion && {
              transform: wrong ? [{ translateX: anim.interpolate({ inputRange: [0, 0.24, 0.49, 0.72, 1], outputRange: [0, -5, 4, -2, 0] }) }]
                : [{ scale: anim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.025, 1] }) }],
            }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={choice}
                accessibilityState={{ selected, disabled: !!feedback }}
                aria-disabled={!!feedback} onPress={() => { if (!feedback) onAnswer(index); }}
                style={state => [s.option, !feedback && (('hovered' in state && state.hovered === true) || state.pressed) && s.optionHover, correct && s.correct, wrong && s.wrong]}>
                <View aria-hidden style={s.letter}><Text style={s.letterText}>{String.fromCharCode(65 + index)}</Text></View>
                <Text {...(question.choiceHanzi ? chinese : {})} style={[s.optionText, question.choiceHanzi && s.optionHanzi]}>{choice}</Text>
                {correct && <CheckCircleIcon size={17} color={c.success} />}
                {wrong && <CloseIcon size={17} color={c.error} />}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
      {feedback && <Feedback question={question} correct={feedback.correct} />}
    </>
  );
}

export function TrainingOrder({ question, picked, feedback, onPick, onUndo }: {
  question: ChoiceQuestion & { order: NonNullable<ChoiceQuestion['order']> }; picked: number[];
  feedback?: TrainingRun['feedback']; onPick: (index: number) => void; onUndo: () => void;
}) {
  return (
    <>
      <View style={s.stage}>
        <View style={s.chip}><Text style={s.chipLabel}>{quizLabels.order}</Text></View>
        <Text accessibilityRole="header" style={s.questionTitle}>{question.prompt}</Text>
      </View>
      <View style={[s.flash, s.flashPractice]}>
        <Text style={s.gloss}>{question.display}</Text>
        <Text style={s.progressLabel}>Chạm vào từng từ theo thứ tự.</Text>
      </View>
      <View style={s.wordList}>
        <View style={s.listRow}>
          <Text accessibilityLiveRegion="polite" style={[s.gloss, s.listCopy]} {...(picked.length ? chinese : {})}>
            {picked.length ? picked.map(index => question.order.tiles[index]).join(' ') : '＿ ＿ ＿'}
          </Text>
        </View>
      </View>
      <View style={s.settingChoices} accessibilityLabel="Các thẻ từ">
        {question.order.tiles.map((tile, index) => (
          <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Ghép ${tile} · Thẻ ${index + 1}`}
            disabled={!!feedback || picked.includes(index)} onPress={() => onPick(index)}
            style={({ pressed }) => [s.settingOption, picked.includes(index) && s.settingSelected, pressed && s.iconPressed]}>
            <Text style={[s.optionHanzi, s.settingOptionText]} {...chinese}>{tile}</Text>
          </Pressable>
        ))}
      </View>
      {picked.length > 0 && !feedback && <CourseButton label="Xóa từ cuối" onPress={onUndo} />}
      {feedback && <Feedback question={question} correct={feedback.correct} />}
    </>
  );
}

export function TrainingSummary({ lesson, run, memory, completed, total, showWords }: {
  lesson: BasicLesson; run: TrainingRun; memory: CourseMemory; completed: number; total: number; showWords: boolean;
}) {
  const words = [...new Set(run.steps.flatMap(step => 'word' in step ? [step.word] : []))];
  const statuses = words.map(index => memoryStatus(memory[wordKey(lesson.vocabulary[index])]));
  const remembered = statuses.filter(status => status === 'Đang ghi nhớ' || status === 'Đã thành thạo').length;
  const needsReview = statuses.filter(status => status === 'Cần ôn tập').length;
  const seconds = Math.round(run.timeMs / 1000);
  const metrics = [
    [words.length, 'Từ đã học'], [remembered, 'Đang nhớ'], [needsReview, 'Cần ôn'],
    [run.right, 'Câu đúng'], [run.wrong, 'Câu sai'], [Math.round(run.right * 100 / Math.max(1, run.right + run.wrong)) + '%', 'Chính xác'],
    [seconds < 60 ? seconds + ' giây' : Math.floor(seconds / 60) + 'p ' + seconds % 60 + 's', 'Thời gian học'],
    [completed + '/' + total, 'Tiến độ khóa'],
  ];
  return (
    <>
      <View style={s.summaryTop}>
        <View style={s.summaryBadge}><TrophyIcon size={39} color={c.jade} /></View>
        <Text accessibilityRole="header" style={[s.title, s.centered]}>Hoàn thành bài học</Text>
        <Text style={[s.body, s.centered]}>Mỗi lần nhớ lại giúp bạn giữ từ lâu hơn.</Text>
      </View>
      <View style={s.metrics}>
        {metrics.map(([value, title]) => <View key={title} style={s.metric}>
          <Text style={s.metricNumber}>{value}</Text><Text style={s.metricLabel}>{title}</Text>
        </View>)}
      </View>
      {showWords && <View style={s.wordList}>
        {words.map((index, position) => {
          const [hanzi, pinyin, meaning] = lesson.vocabulary[index];
          return <View key={index} style={s.listRow}>
            <Text {...chinese} style={s.listHanzi}>{hanzi}</Text>
            <View style={s.listCopy}><Text style={s.label}>{pinyin}</Text><Text style={s.progressLabel}>{meaning}</Text></View>
            <Text style={s.progressLabel}>{statuses[position]}</Text>
          </View>;
        })}
      </View>}
    </>
  );
}

function SettingChoices<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void;
}) {
  return <View style={s.settingGroup} accessibilityLabel={label}>
    <Text style={s.settingLabel}>{label}</Text>
    <View style={s.settingChoices}>
      {options.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: value === option.value }}
        onPress={() => onChange(option.value)} style={[s.settingOption, value === option.value && s.settingSelected]}>
        <Text style={s.settingOptionText}>{option.label}</Text>
      </Pressable>)}
    </View>
  </View>;
}

export function TrainingSettings({ settings, muted, onSettings, onMute, onClose }: {
  settings: VoiceSettings; muted: boolean; onSettings: (settings: VoiceSettings) => void; onMute: () => void; onClose: () => void;
}) {
  return <Modal transparent visible animationType="none" onRequestClose={onClose}>
    <View style={s.modalBackdrop}>
      <SafeAreaView edges={['bottom']} style={s.modal} accessibilityViewIsModal>
        <ScrollView contentContainerStyle={s.modalContent}>
          <View style={s.modalHeader}>
            <Text accessibilityRole="header" style={s.modalTitle}>Cài đặt âm thanh</Text>
            <TrainingIconButton label="Đóng cài đặt âm thanh" onPress={onClose}><CloseIcon color={c.jade} /></TrainingIconButton>
          </View>
          <View style={s.settingsRow}>
            <Text style={s.settingLabel}>Tự động phát âm</Text>
            <Switch accessibilityLabel="Tự động phát âm" value={settings.auto} trackColor={{ true: c.emerald }}
              onValueChange={auto => onSettings({ ...settings, auto })} />
          </View>
          <View style={s.settingsRow}>
            <Text style={s.settingLabel}>Tạm dừng âm thanh</Text>
            <Switch accessibilityLabel="Tạm dừng âm thanh" value={muted} onValueChange={onMute} trackColor={{ true: c.emerald }} />
          </View>
          <SettingChoices label="Giọng đọc" value={settings.voice} onChange={voice => onSettings({ ...settings, voice })} options={[
            { value: 'alternate', label: 'Luân phiên' }, { value: 'female', label: 'Giọng nữ' }, { value: 'male', label: 'Giọng nam' },
          ]} />
          <Text style={s.progressLabel}>{BASIC_AUDIO_VOICES[0]} và {BASIC_AUDIO_VOICES[1]} · Phát ngoại tuyến</Text>
          <SettingChoices label="Tốc độ" value={settings.rate} onChange={rate => onSettings({ ...settings, rate })}
            options={trainingRates.map(value => ({ value, label: value.toFixed(2).replace(/0$/, '') + '×' }))} />
          <Text style={s.progressLabel}>Thẻ từ vựng tự phát mỗi {vocabularyRepeatSeconds} giây.</Text>
          <SettingChoices label="Chu kỳ lặp trong câu luyện" value={settings.cycle} onChange={cycle => onSettings({ ...settings, cycle })}
            options={trainingCycles.map(value => ({ value, label: value + ' giây' }))} />
          <CourseButton label="Xong" primary onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </View>
  </Modal>;
}
