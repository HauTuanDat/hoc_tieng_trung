import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { HitSlop, Zen } from '../../theme';
import { BackArrowIcon, MicIcon, StopIcon } from '../../components/Icons';
import { speakingStyles as styles } from './speakingStyles';

export interface SpeakingRecorderDockProps {
  prevDisabled: boolean;
  isAtFirstWord?: boolean;
  nextDisabled: boolean;
  isCurrentlyRecording: boolean;
  startingMic: boolean;
  assessing: boolean;
  onPrevWord: () => void;
  onToggleRecord: () => void;
  onNextWord: () => void;
}

export function SpeakingRecorderDock({
  prevDisabled,
  isAtFirstWord = false,
  nextDisabled,
  isCurrentlyRecording,
  startingMic,
  assessing,
  onPrevWord,
  onToggleRecord,
  onNextWord,
}: SpeakingRecorderDockProps) {
  const micBusy = assessing || startingMic;

  return (
    <View style={styles.bottomDock}>
      {/* Left: Compact Back Word Button (dimmed when at first word) */}
      <View style={styles.dockSideLeft}>
        <TouchableOpacity
          activeOpacity={0.8}
          hitSlop={HitSlop.md}
          disabled={prevDisabled}
          style={[
            styles.prevSmallBtn,
            prevDisabled &&
              (isAtFirstWord ? styles.prevHidden : styles.disabledOpt),
          ]}
          onPress={onPrevWord}
          accessibilityRole="button"
          accessibilityLabel="Từ trước"
        >
          <BackArrowIcon size={18} color={Zen.ink} />
        </TouchableOpacity>
      </View>

      {/* Center: Large 66dp Circular Microphone Button (Mockup 03A) */}
      <View
        style={[
          styles.micHalo,
          isCurrentlyRecording && styles.micHaloRecording,
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.86}
          disabled={micBusy}
          style={[
            styles.micCircleBtn,
            isCurrentlyRecording && styles.micCircleRecording,
          ]}
          onPress={onToggleRecord}
          accessibilityRole="button"
          accessibilityLabel={
            assessing
              ? 'Đang chấm điểm phát âm'
              : startingMic
                ? 'Đang bật micro'
                : isCurrentlyRecording
                  ? 'Dừng thu âm và chấm điểm'
                  : 'Bắt đầu thu âm phát âm'
          }
        >
          {micBusy ? (
            <ActivityIndicator size="small" color={Zen.onPrimary} />
          ) : isCurrentlyRecording ? (
            <StopIcon size={24} color={Zen.onPrimary} />
          ) : (
            <MicIcon size={27} color={Zen.onPrimary} strokeWidth={2.2} />
          )}
        </TouchableOpacity>
      </View>

      {/* Right: Compact Next Pill "Tiếp →" */}
      <View style={styles.dockSideRight}>
        <TouchableOpacity
          activeOpacity={0.82}
          hitSlop={HitSlop.sm}
          disabled={nextDisabled}
          style={[styles.nextPillBtn, nextDisabled && styles.disabledOpt]}
          onPress={onNextWord}
          accessibilityRole="button"
          accessibilityLabel="Từ tiếp theo"
        >
          <Text style={styles.nextPillText}>Tiếp →</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
