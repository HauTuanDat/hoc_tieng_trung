import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { HitSlop, Zen, ZenRadius, ZenSpace } from '../../theme';
import { VocabWord } from '../../types';
import { speakChinese } from '../../utils/speech';
import { CloseIcon, SpeakerIcon } from '../../components/Icons';
import { reportMediaUrlFailed } from '../../services/storageAndClient';
import {
  VocabVisualInfo,
  peekWordVisual,
  prefetchLessonVisuals,
  subscribeVocabVisuals,
} from './vocabImageService';
import { HskPhotoView } from './HskPhotoView';

function buildFastImageSource(uri: string): ImageSourcePropType {
  if (Platform.OS === 'web') {
    return { uri };
  }
  return { uri, cache: 'force-cache' };
}

export interface WordThumbAvatarProps {
  word: VocabWord;
  level: number;
  size?: number;
}

export function WordThumbAvatar(props: WordThumbAvatarProps) {
  return <WordThumbAvatarContent key={props.word.id + ':' + props.word.hanzi} {...props} />;
}

function WordThumbAvatarContent({
  word,
  level,
  size = 56,
}: WordThumbAvatarProps) {
  const [, setTick] = useState(0);
  const [useFallback, setUseFallback] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    return subscribeVocabVisuals(() => setTick((n) => n + 1));
  }, []);


  const visual = peekWordVisual(word, level);
  const url = useFallback ? visual.fallbackImageUrl || null : visual.imageUrl;

  if (visual.local && !failed) {
    return (
      <View style={[styles.thumbWrap, { width: size, height: size, borderRadius: Math.round(size * 0.24) }]}>
        <HskPhotoView visual={visual.local} hanzi={word.hanzi} thumbnail onError={() => setFailed(true)} />
      </View>
    );
  }

  if (!url || failed) {
    return (
      <View
        style={[
          styles.thumbFallback,
          { width: size, height: size, borderRadius: Math.round(size * 0.24) },
        ]}
      >
        <Text style={{ fontSize: Math.round(size * 0.42) }}>
          {visual.visualEmoji}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.thumbWrap,
        { width: size, height: size, borderRadius: Math.round(size * 0.24) },
      ]}
    >
      {visual.cropContextScene ? (
        <Image
          source={buildFastImageSource(url)}
          fadeDuration={0}
          style={{
            width: Math.round(size * 1.12),
            height: Math.round(size * 1.45),
            marginTop: -Math.round(size * 0.06),
          }}
          resizeMode="cover"
          onError={() => {
            reportMediaUrlFailed(url);
            if (!useFallback && visual.fallbackImageUrl) setUseFallback(true);
            else setFailed(true);
          }}
        />
      ) : (
        <Image
          source={buildFastImageSource(url)}
          fadeDuration={0}
          style={styles.mainImage}
          resizeMode="cover"
          onError={() => {
            reportMediaUrlFailed(url);
            if (!useFallback && visual.fallbackImageUrl) setUseFallback(true);
            else setFailed(true);
          }}
        />
      )}
    </View>
  );
}

export interface VocabVisualCardProps {
  word: VocabWord;
  level: number;
  lessonWords?: VocabWord[];
  /** Controlled active-recall hide state (toggled from ••• sheet) */
  hiddenForRecall?: boolean;
  onRevealRecall?: () => void;
  /** Optional subtle action button (e.g. •••) anchored cleanly at top-left of the frame */
  topCornerOverlay?: React.ReactNode;
  /** Clean frameless white background for Single-Word flashcard layout */
  cleanFrame?: boolean;
  /** Hide inline 💡 radical memory tip (e.g. rendered inside collapsible card instead) */
  hideRadicalTip?: boolean;
  /** Optional central word cluster placed between the 4:3 painting and 💡 radical tip */
  children?: React.ReactNode;
}

export function VocabVisualCard(props: VocabVisualCardProps) {
  return <VocabVisualCardContent key={props.word.id + ':' + props.word.hanzi} {...props} />;
}

function VocabVisualCardContent({
  word,
  level,
  lessonWords,
  hiddenForRecall = false,
  onRevealRecall,
  topCornerOverlay,
  cleanFrame = false,
  hideRadicalTip = false,
  children,
}: VocabVisualCardProps) {
  const { height: screenHeight } = useWindowDimensions();
  const [, setTick] = useState(0);
  const [useFallbackUrl, setUseFallbackUrl] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    return subscribeVocabVisuals(() => {
      setTick((n) => n + 1);
    });
  }, []);


  const visual: VocabVisualInfo = peekWordVisual(word, level);
  const localImage = visual.local?.photo.source;
  const activeUrl = localImage
    ? null
    : useFallbackUrl
      ? visual.fallbackImageUrl || null
      : visual.imageUrl;
  const source =
    localImage ?? (activeUrl ? buildFastImageSource(activeUrl) : null);
  const showPhoto = source && !imageFailed;
  const isSquareImage = Boolean(visual.isSquare);
  const frameMaxHeight = cleanFrame
    ? Math.max(125, Math.min(278, (screenHeight - 365) * 0.53))
    : screenHeight < 760
      ? 192
      : 220;

  // Locate current index & immediate next word for zero-flicker GPU bitmap pre-decode
  const currentIdx = useMemo(() => {
    if (!lessonWords || lessonWords.length === 0) return -1;
    return lessonWords.findIndex(
      (w) => w.id === word.id || w.hanzi === word.hanzi
    );
  }, [lessonWords, word.id, word.hanzi]);

  const nextWordUrl = useMemo(() => {
    if (
      !lessonWords ||
      currentIdx < 0 ||
      currentIdx + 1 >= lessonWords.length
    ) {
      return null;
    }
    return peekWordVisual(lessonWords[currentIdx + 1], level).imageUrl;
  }, [lessonWords, currentIdx, level]);

  // Only start sequential 3-word lookahead prefetch AFTER the active card finishes painting
  useEffect(() => {
    if (!imageReady || !lessonWords || currentIdx < 0) return;
    const t = setTimeout(() => {
      void prefetchLessonVisuals(lessonWords, level, currentIdx + 1, 3);
    }, 60);
    return () => clearTimeout(t);
  }, [imageReady, lessonWords, currentIdx, level]);

  // Fast 2.2s watchdog failover so an unreachable host never hangs <Image> for 20s
  useEffect(() => {
    if (!imageLoading || !activeUrl || imageReady) return;
    const timer = setTimeout(() => {
      if (!useFallbackUrl && visual.fallbackImageUrl) {
        reportMediaUrlFailed(activeUrl);
        setUseFallbackUrl(true);
      }
    }, 2200);
    return () => clearTimeout(timer);
  }, [
    imageLoading,
    activeUrl,
    imageReady,
    useFallbackUrl,
    visual.fallbackImageUrl,
  ]);

  const handleImageLoaded = () => {
    setImageLoading(false);
    setImageReady(true);
  };

  const handleImageError = () => {
    if (activeUrl) {
      reportMediaUrlFailed(activeUrl);
    }
    if (!useFallbackUrl && visual.fallbackImageUrl) {
      setUseFallbackUrl(true);
      return;
    }
    setImageFailed(true);
    setImageLoading(false);
  };

  return (
    <View style={styles.root}>
      {/* 1. Clean 4:3 Warm-Paper Visual Frame (0 overlapping badges; tap = Lightbox) */}
      {hiddenForRecall ? (
        <View style={styles.recallWrap}>
          <TouchableOpacity
            activeOpacity={0.86}
            style={styles.recallHiddenBox}
            onPress={onRevealRecall}
            accessibilityRole="button"
            accessibilityLabel="Chạm để hiện tranh minh họa"
          >
            <Text style={styles.recallHiddenTitle}>
              🧠 Thử hình dung nghĩa của «{word.hanzi}»
            </Text>
            <Text style={styles.recallHiddenSub}>
              Chạm vào khung này để mở lại tranh minh họa
            </Text>
          </TouchableOpacity>
          {topCornerOverlay ? (
            <View style={styles.cornerOverlaySlot}>{topCornerOverlay}</View>
          ) : null}
        </View>
      ) : showPhoto && source ? (
        <View style={styles.frameOuter}>
          <TouchableOpacity
            activeOpacity={0.92}
            style={[
              styles.imageFrame,
              cleanFrame && styles.cleanImageFrame,
              isSquareImage
                ? {
                    width: '100%',
                    maxWidth: frameMaxHeight,
                    aspectRatio: 1,
                    alignSelf: 'center',
                  }
                : {
                    maxHeight: frameMaxHeight,
                    aspectRatio: 4 / 3,
                  },
            ]}
            onPress={() => setZoomOpen(true)}
            accessibilityRole="imagebutton"
            accessibilityLabel={`Phóng to ảnh minh họa từ ${word.hanzi}. ${visual.caption}`}
          >
            {visual.local ? (
              <HskPhotoView visual={visual.local} hanzi={word.hanzi} onLoad={handleImageLoaded} onError={handleImageError} />
            ) : visual.cropContextScene && activeUrl ? (
              <View style={styles.contextCropViewport}>
                <Image
                  source={source}
                  fadeDuration={0}
                  style={styles.contextCroppedImage}
                  resizeMode="cover"
                  onLoad={handleImageLoaded}
                  onLoadStart={() => {
                    if (!imageReady) setImageLoading(true);
                  }}
                  onLoadEnd={handleImageLoaded}
                  onError={handleImageError}
                />
              </View>
            ) : (
              <Image
                source={source}
                fadeDuration={0}
                style={styles.mainImage}
                resizeMode={cleanFrame ? 'contain' : 'cover'}
                onLoad={handleImageLoaded}
                onLoadStart={() => {
                  if (!imageReady) setImageLoading(true);
                }}
                onLoadEnd={handleImageLoaded}
                onError={handleImageError}
              />
            )}

            {/* Pre-decode the immediate next card's bitmap into GPU memory once current card is visible */}
            {imageReady && nextWordUrl ? (
              <Image
                source={buildFastImageSource(nextWordUrl)}
                fadeDuration={0}
                style={styles.hiddenPredecodeImg}
              />
            ) : null}

            {imageLoading && !imageReady ? (
              <View style={styles.loaderOverlay}>
                <ActivityIndicator size="small" color={Zen.primary} />
              </View>
            ) : null}
          </TouchableOpacity>
          {visual.local?.usage === 'board' && visual.local.cue === word.example?.trim() && word.translation ? (
            <Text style={styles.captionText}>{word.translation}</Text>
          ) : visual.local?.usage !== 'board' && visual.local?.cue ? (
            <Text style={styles.captionText}>{visual.local.cue}</Text>
          ) : null}

          {topCornerOverlay ? (
            <View style={styles.cornerOverlaySlot}>{topCornerOverlay}</View>
          ) : null}
        </View>
      ) : cleanFrame ? (
        <View style={[styles.fallback, { height: frameMaxHeight }]}>
          <Text style={{ fontSize: frameMaxHeight * 0.5 }}>
            {visual.visualEmoji}
          </Text>
        </View>
      ) : topCornerOverlay ? (
        <View style={styles.noPhotoTopRow}>{topCornerOverlay}</View>
      ) : null}

      {/* 2. Optional Central Word Cluster Slot (Hanzi + Pinyin/Audio + Meaning) */}
      {children}

      {/* 3. Gentle Radical / Associative Memory Hook Box */}
      {!hiddenForRecall && !hideRadicalTip && visual.radicalMemoryTip ? (
        <View style={styles.memoryTipBox}>
          <Text style={styles.memoryTipText}>💡 {visual.radicalMemoryTip}</Text>
        </View>
      ) : null}

      {/* Full-size Lightbox Modal when user taps directly on the painting */}
      <Modal
        visible={zoomOpen && Boolean(showPhoto)}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setZoomOpen(false)}
        >
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <ScrollView contentContainerStyle={styles.modalContent}>
              <View style={styles.modalHeader}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  style={styles.modalWordRow}
                  onPress={() => speakChinese(word.hanzi, false)}
                >
                  <Text style={styles.modalHanzi}>{word.hanzi}</Text>
                  <Text style={styles.modalPinyin}>{word.pinyin}</Text>
                  <SpeakerIcon size={17} color={Zen.primary} />
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.8}
                  hitSlop={HitSlop.md}
                  style={styles.modalCloseBtn}
                  onPress={() => setZoomOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Đóng phóng to tranh"
                >
                  <CloseIcon size={18} color={Zen.ink} />
                </TouchableOpacity>
              </View>

              <Text style={styles.modalMeaning}>{word.meaning}</Text>

              {visual.local ? (
                <View style={styles.squareModal}>
                  <HskPhotoView visual={visual.local} hanzi={word.hanzi} />
                </View>
              ) : source ? (
                <View style={styles.modalImageWrap}>
                  <Image
                    source={source}
                    fadeDuration={0}
                    style={styles.modalImage}
                    resizeMode="contain"
                  />
                </View>
              ) : null}

              {visual.caption ? (
                <Text style={styles.modalCaption}>{visual.caption}</Text>
              ) : null}

              {visual.radicalMemoryTip ? (
                <View style={styles.memoryTipBox}>
                  <Text style={styles.memoryTipText}>
                    💡 {visual.radicalMemoryTip}
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: ZenSpace.sm,
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    aspectRatio: 1,
    alignSelf: 'center',
    backgroundColor: '#FFF8E8',
    borderRadius: '50%',
  },
  frameOuter: {
    position: 'relative',
    width: '100%',
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cleanImageFrame: {
    borderWidth: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
  },
  cornerOverlaySlot: {
    position: 'absolute',
    top: 10,
    left: 10,
    zIndex: 2,
  },
  noPhotoTopRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  mainImage: {
    width: '100%',
    height: '100%',
  },
  hiddenPredecodeImg: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    pointerEvents: 'none',
  },
  contextCropViewport: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  contextCroppedImage: {
    width: '100%',
    height: '138%',
    marginTop: '-4%',
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(250, 246, 236, 0.55)',
  },
  recallWrap: {
    position: 'relative',
  },
  recallHiddenBox: {
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Zen.borderStrong,
    backgroundColor: Zen.paper,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  recallHiddenTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: Zen.ink,
    textAlign: 'center',
  },
  recallHiddenSub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  captionText: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '600',
    color: Zen.inkMuted,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  memoryTipBox: {
    backgroundColor: Zen.paper,
    borderRadius: ZenRadius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
  },
  memoryTipText: {
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '500',
    color: Zen.inkMuted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 46, 34, 0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '95%',
    backgroundColor: Zen.surface,
    borderRadius: ZenRadius.xl,
    padding: ZenSpace.lg,
    gap: ZenSpace.sm,
  },
  modalContent: { gap: ZenSpace.sm },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: ZenSpace.sm,
  },
  modalWordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
  },
  modalHanzi: {
    fontSize: 24,
    lineHeight: 31,
    fontWeight: '800',
    color: Zen.ink,
  },
  modalPinyin: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
    color: Zen.primary,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Zen.surfaceSubtle,
    borderWidth: 1,
    borderColor: Zen.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalMeaning: {
    fontSize: 15.5,
    lineHeight: 22,
    fontWeight: '700',
    color: Zen.ink,
  },
  squareModal: { alignSelf: 'center', width: '100%', maxWidth: 320, aspectRatio: 1,
    borderRadius: ZenRadius.md, overflow: 'hidden' },
  modalImageWrap: {
    width: '100%',
    aspectRatio: 4 / 3,
    maxHeight: 260,
    borderRadius: ZenRadius.md,
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  modalCaption: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
    color: Zen.inkMuted,
    textAlign: 'center',
  },
  thumbWrap: {
    overflow: 'hidden',
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbFallback: {
    backgroundColor: Zen.paper,
    borderWidth: 1,
    borderColor: Zen.paperBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
