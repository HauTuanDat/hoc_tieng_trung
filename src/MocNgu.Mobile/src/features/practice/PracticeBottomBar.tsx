import React, { useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { HitSlop, HskColors, Zen } from '../../theme';
import { UserProfile } from '../../types';
import { useLessonCatalog } from '../courses/useLessonCatalog';
import {
  GUIDED_STROKE_CHARACTERS,
  HandwritingEvaluation,
} from '../../utils/handwritingEval';
import {
  AppEmptyState,
  AppErrorState,
  AppInlineLoader,
} from '../../components/feedback/AppStateViews';
import {
  BackArrowIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  CloseIcon,
  EyeIcon,
  SpeakerIcon,
} from '../../components/Icons';
import { getModeHeaderLabel } from './practiceHelpers';
import { PracticeMode, practiceStyles as styles } from './practiceStyles';

export interface PracticeSessionHeaderProps {
  mode: Exclude<PracticeMode, 'hub'>;
  writeSubMode: 'lesson' | 'guided';
  currentStep: number;
  totalSteps: number;
  showGuide?: boolean;
  correctCount?: number;
  answeredCount?: number;
  hasSentenceAudio?: boolean;
  onBackHub: () => void;
  onPressTitle: () => void;
  onToggleGuide?: () => void;
  onPlaySentenceAudio?: () => void;
}

export function PracticeSessionHeader({
  mode,
  writeSubMode,
  currentStep,
  totalSteps,
  showGuide = true,
  correctCount = 0,
  answeredCount = 0,
  hasSentenceAudio = false,
  onBackHub,
  onPressTitle,
  onToggleGuide,
  onPlaySentenceAudio,
}: PracticeSessionHeaderProps) {
  const safeTotal = Math.max(1, totalSteps);
  const safeCurrent = Math.min(safeTotal, Math.max(1, currentStep));
  const label = getModeHeaderLabel(mode, writeSubMode);

  return (
    <View style={styles.sessionHeaderRow}>
      <TouchableOpacity
        activeOpacity={0.75}
        style={styles.headerCircleBtn}
        hitSlop={HitSlop.md}
        onPress={onBackHub}
        accessibilityRole="button"
        accessibilityLabel="Về sảnh Luyện tập"
      >
        <BackArrowIcon size={20} color={Zen.ink} />
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.72}
        style={styles.headerCenterBtn}
        hitSlop={HitSlop.sm}
        onPress={onPressTitle}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${safeCurrent} trên ${safeTotal}, chạm để đổi chế độ hoặc bài học`}
      >
        <Text style={styles.headerCenterTitle} numberOfLines={1}>
          {label} · {safeCurrent}/{safeTotal}
        </Text>
        <ChevronDownIcon size={13} color={Zen.inkMuted} />
      </TouchableOpacity>

      <View style={styles.headerRightSlot}>
        {mode === 'writing' && onToggleGuide ? (
          <TouchableOpacity
            activeOpacity={0.78}
            style={[
              styles.guidePillBtn,
              showGuide && styles.guidePillBtnActive,
            ]}
            hitSlop={HitSlop.sm}
            onPress={onToggleGuide}
            accessibilityRole="button"
            accessibilityLabel={showGuide ? 'Ẩn chữ mẫu' : 'Hiện chữ mẫu'}
          >
            <EyeIcon
              size={15}
              color={showGuide ? Zen.primary : Zen.inkMuted}
              off={!showGuide}
            />
            <Text
              style={[
                styles.guidePillText,
                showGuide && styles.guidePillTextActive,
              ]}
            >
              Mẫu
            </Text>
          </TouchableOpacity>
        ) : mode === 'sentence' && hasSentenceAudio && onPlaySentenceAudio ? (
          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.headerCircleBtn}
            hitSlop={HitSlop.md}
            onPress={onPlaySentenceAudio}
            accessibilityRole="button"
            accessibilityLabel="Nghe câu mẫu"
          >
            <SpeakerIcon size={18} color={Zen.primary} />
          </TouchableOpacity>
        ) : (mode === 'quiz' || mode === 'listening') && answeredCount > 0 ? (
          <View style={styles.scoreMiniPill}>
            <Text style={styles.scoreMiniPillText}>
              ✓ {correctCount}/{answeredCount}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export interface PracticeBottomBarProps {
  mode: Exclude<PracticeMode, 'hub'>;
  pickedId: number | null;
  isQuizSelectionCorrect: boolean;
  writeSubMode: 'lesson' | 'guided';
  strokesCount: number;
  guidedStrokeIdx: number;
  guidedTotalStrokes: number;
  writeEval: HandwritingEvaluation | null;
  sentenceChecked: boolean | null;
  selectedTilesCount: number;
  onNextQuestion: () => void;
  onEvaluateWriting: () => void;
  onNextWriteTarget: () => void;
  onCheckSentence: () => void;
  onNextSentence: () => void;
}

export function PracticeBottomBar({
  mode,
  pickedId,
  isQuizSelectionCorrect,
  writeSubMode,
  strokesCount,
  guidedStrokeIdx,
  guidedTotalStrokes,
  writeEval,
  sentenceChecked,
  selectedTilesCount,
  onNextQuestion,
  onEvaluateWriting,
  onNextWriteTarget,
  onCheckSentence,
  onNextSentence,
}: PracticeBottomBarProps) {
  // Quiz & Listening: 0 bottom buttons before answer or when right (auto-advances after 550ms).
  // Only show 1 single CTA "Tiếp theo →" when learner picked a wrong option!
  if (mode === 'quiz' || mode === 'listening') {
    if (pickedId === null || isQuizSelectionCorrect) {
      return null;
    }
    return (
      <View style={styles.bottomBar}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.primaryBottomBtn}
          onPress={onNextQuestion}
          accessibilityRole="button"
        >
          <Text style={styles.primaryBottomText}>Tiếp theo →</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Writing (Mockup 03B): Strictly 1 single CTA button ("Chấm nét chữ" -> "Tiếp theo →")
  if (mode === 'writing') {
    const readyForNext =
      writeSubMode === 'guided'
        ? guidedStrokeIdx >= guidedTotalStrokes
        : writeEval !== null;
    const isDisabled =
      !readyForNext && writeSubMode === 'lesson' && strokesCount === 0;

    return (
      <View style={styles.bottomBar}>
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={isDisabled}
          style={[styles.primaryBottomBtn, isDisabled && styles.disabledBtn]}
          onPress={readyForNext ? onNextWriteTarget : onEvaluateWriting}
          accessibilityRole="button"
        >
          <Text style={styles.primaryBottomText}>
            {readyForNext ? 'Tiếp theo →' : 'Chấm nét chữ'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Sentence Scramble: SentenceArrangeStage renders its own glossy 3D action CTA
  return null;
}

export interface PracticeWritingSheetOptions {
  writeSubMode: 'lesson' | 'guided';
  guidedCharIdx: number;
  onSelectSubMode: (subMode: 'lesson' | 'guided') => void;
  onSelectGuidedChar: (idx: number) => void;
}

export interface PracticeConfigSheetProps {
  visible: boolean;
  onClose: () => void;
  user: UserProfile;
  level: number;
  page: number;
  lastPage: number;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  writingOptions?: PracticeWritingSheetOptions;
}

export function PracticeConfigSheet(props: PracticeConfigSheetProps) {
  return props.visible ? <PracticeConfigSheetContent key={props.level} {...props} /> : null;
}

function PracticeConfigSheetContent({
  visible,
  onClose,
  user,
  level,
  page,
  lastPage,
  onChangeLevel,
  onChangePage,
  writingOptions,
}: PracticeConfigSheetProps) {
  const [previewLevel, setPreviewLevel] = useState(level);
  const [retryTick, setRetryTick] = useState(0);

  const { catalog, loading: loadingCatalog, error: catalogError } = useLessonCatalog(
    user, previewLevel, visible && writingOptions?.writeSubMode !== 'guided',
    previewLevel === level ? lastPage : 1, retryTick
  );

  const showGuidedPicker =
    writingOptions && writingOptions.writeSubMode === 'guided';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <TouchableOpacity
          style={styles.backdropDismiss}
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Đóng bảng chọn"
        />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {writingOptions
                ? 'Chế độ Tập viết & Bài học'
                : 'Chọn cấp độ & bài học'}
            </Text>
            <TouchableOpacity
              style={styles.sheetCloseBtn}
              hitSlop={HitSlop.md}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <CloseIcon size={18} color={Zen.inkMuted} />
            </TouchableOpacity>
          </View>

          {writingOptions ? (
            <>
              <Text style={styles.sheetSectionLabel}>Chế độ luyện viết</Text>
              <View style={styles.sheetSegmentRow}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.sheetSegmentBtn,
                    writingOptions.writeSubMode === 'lesson' &&
                      styles.sheetSegmentBtnActive,
                  ]}
                  onPress={() => writingOptions.onSelectSubMode('lesson')}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.sheetSegmentText,
                      writingOptions.writeSubMode === 'lesson' &&
                        styles.sheetSegmentTextActive,
                    ]}
                  >
                    Từ bài học
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.sheetSegmentBtn,
                    writingOptions.writeSubMode === 'guided' &&
                      styles.sheetSegmentBtnActive,
                  ]}
                  onPress={() => writingOptions.onSelectSubMode('guided')}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.sheetSegmentText,
                      writingOptions.writeSubMode === 'guided' &&
                        styles.sheetSegmentTextActive,
                    ]}
                  >
                    Luyện nét chuẩn
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}

          {showGuidedPicker && writingOptions ? (
            <View>
              <Text style={styles.sheetSectionLabel}>
                Chọn chữ cơ bản để luyện thứ tự nét
              </Text>
              <View style={styles.guidedGrid}>
                {GUIDED_STROKE_CHARACTERS.map((spec, idx) => {
                  const active =
                    idx ===
                    writingOptions.guidedCharIdx %
                      GUIDED_STROKE_CHARACTERS.length;
                  return (
                    <TouchableOpacity
                      key={spec.hanzi}
                      activeOpacity={0.8}
                      style={[
                        styles.guidedCharTile,
                        active && styles.guidedCharTileActive,
                      ]}
                      onPress={() => {
                        writingOptions.onSelectGuidedChar(idx);
                        onClose();
                      }}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[
                          styles.guidedCharTileHanzi,
                          active && styles.guidedCharTileHanziActive,
                        ]}
                      >
                        {spec.hanzi}
                      </Text>
                      <Text style={styles.guidedCharTilePinyin}>
                        {spec.pinyin}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : (
            <>
              {lastPage > 1 && previewLevel === level ? (
                <View style={styles.stepRow}>
                  <TouchableOpacity
                    disabled={page <= 1}
                    style={[styles.stepBtn, page <= 1 && styles.disabledBtn]}
                    onPress={() => {
                      onChangePage(page - 1);
                      onClose();
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.stepText}>‹ Bài trước</Text>
                  </TouchableOpacity>
                  <Text style={styles.stepMeta}>
                    Bài {page}/{lastPage}
                  </Text>
                  <TouchableOpacity
                    disabled={page >= lastPage}
                    style={[
                      styles.stepBtn,
                      page >= lastPage && styles.disabledBtn,
                    ]}
                    onPress={() => {
                      onChangePage(page + 1);
                      onClose();
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.stepText}>Bài sau ›</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <View style={styles.levelGrid}>
                {[1, 2, 3, 4, 5, 6].map((lv) => {
                  const active = lv === previewLevel;
                  const c = HskColors[lv]?.main || Zen.primary;
                  return (
                    <TouchableOpacity
                      key={lv}
                      style={[
                        styles.levelChoice,
                        active && { backgroundColor: c, borderColor: c },
                      ]}
                      onPress={() => setPreviewLevel(lv)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[
                          styles.levelChoiceText,
                          active && styles.levelChoiceTextActive,
                        ]}
                      >
                        HSK {lv}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {loadingCatalog ? (
                <AppInlineLoader
                  label={`Đang tải danh sách bài HSK ${previewLevel}…`}
                />
              ) : catalogError ? (
                <AppErrorState
                  message={catalogError}
                  onRetry={() => setRetryTick((n) => n + 1)}
                />
              ) : catalog.length === 0 ? (
                <AppEmptyState
                  title={`Chưa có bài học HSK ${previewLevel}`}
                  message="Hãy chọn cấp HSK khác nhé."
                />
              ) : (
                <ScrollView
                  style={styles.lessonList}
                  contentContainerStyle={styles.lessonListContent}
                  showsVerticalScrollIndicator={false}
                >
                  {catalog.map((item) => {
                    const isCurrent =
                      previewLevel === level && item.page === page;
                    const isDone =
                      item.totalWords > 0 &&
                      item.learnedWords >= item.totalWords;
                    return (
                      <TouchableOpacity
                        key={item.page}
                        accessibilityRole="button"
                        accessibilityLabel={`HSK ${previewLevel}, bài ${item.page}, ${item.learnedWords} trên ${item.totalWords} từ đã thuộc`}
                        accessibilityState={{ selected: isCurrent }}
                        activeOpacity={0.82}
                        style={[
                          styles.lessonItem,
                          isCurrent && styles.lessonItemActive,
                        ]}
                        onPress={() => {
                          if (previewLevel !== level) {
                            onChangeLevel(previewLevel);
                          }
                          onChangePage(item.page);
                          onClose();
                        }}
                      >
                        <View
                          style={[
                            styles.lessonNumBadge,
                            isCurrent && styles.lessonNumBadgeActive,
                            !isCurrent && isDone && styles.lessonNumBadgeDone,
                          ]}
                        >
                          <Text
                            style={[
                              styles.lessonNumText,
                              isCurrent && styles.lessonNumTextActive,
                              !isCurrent && isDone && styles.lessonNumTextDone,
                            ]}
                          >
                            {item.page}
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.lessonItemTitle,
                              isCurrent && styles.lessonItemTitleActive,
                            ]}
                            numberOfLines={1}
                          >
                            {item.title.replace(/^Bài\s+\d+\s*:\s*/i, '')}
                          </Text>
                          <Text style={styles.lessonItemMeta}>
                            {item.learnedWords}/{item.totalWords} từ
                          </Text>
                        </View>
                        {isDone ? (
                          <CheckCircleIcon size={18} color={Zen.primary} />
                        ) : isCurrent ? (
                          <Text style={styles.playingTag}>Đang mở</Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
