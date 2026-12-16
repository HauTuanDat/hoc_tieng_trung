import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Colors, HskColors } from '../theme';
import { LessonCatalogItem, UserProfile } from '../types';
import { fetchLessonCatalog } from '../services/api';
import { CheckCircleIcon, ChevronDownIcon } from './Icons';

interface Props {
  user: UserProfile;
  level: number;
  page: number;
  lastPage: number;
  lessonTitle?: string;
  rightBadgeText?: string;
  disabled?: boolean;
  onBack?: () => void;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
}

export function LessonHeaderBar({
  user,
  level,
  page,
  lastPage,
  lessonTitle,
  rightBadgeText,
  disabled = false,
  onBack,
  onChangeLevel,
  onChangePage,
}: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [previewLevel, setPreviewLevel] = useState(level);
  const [catalog, setCatalog] = useState<LessonCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const levelColor = HskColors[level]?.main || Colors.primary;
  const cleanTopic = (lessonTitle || `Bài ${page}`).replace(
    /^Bài\s+\d+\s*:\s*/i,
    ''
  );

  useEffect(() => {
    if (!modalOpen) return;
    let active = true;
    setLoadingCatalog(true);
    fetchLessonCatalog(
      user,
      previewLevel,
      previewLevel === level ? lastPage : 1
    )
      .then((list) => {
        if (active) setCatalog(list);
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, previewLevel, user, level, lastPage]);

  const openPicker = () => {
    if (disabled) return;
    setPreviewLevel(level);
    setModalOpen(true);
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.topRow}>
        <View style={styles.leftCluster}>
          {onBack ? (
            <TouchableOpacity
              activeOpacity={0.78}
              disabled={disabled}
              style={styles.backIconBtn}
              onPress={onBack}
            >
              <Text style={styles.backIconText}>←</Text>
            </TouchableOpacity>
          ) : null}

          {/* Unified Single-Row Level + Lesson + Topic Capsule Selector */}
          <TouchableOpacity
            activeOpacity={0.82}
            disabled={disabled}
            style={styles.selectorBtn}
            onPress={openPicker}
          >
            <View style={[styles.levelDot, { backgroundColor: levelColor }]} />
            <Text style={styles.selectorLevel}>HSK {level}</Text>
            <Text style={styles.selectorDivider}>·</Text>
            <Text style={styles.selectorLesson} numberOfLines={1}>
              {cleanTopic && cleanTopic !== `Bài ${page}`
                ? `Bài ${page} · ${cleanTopic}`
                : `Bài ${page}${lastPage > 1 ? `/${lastPage}` : ''}`}
            </Text>
            <ChevronDownIcon size={14} color="#144935" />
          </TouchableOpacity>
        </View>

        {/* Quick Prev / Next Arrows + Right Counter Pill */}
        <View style={styles.rightCluster}>
          {lastPage > 1 && (
            <View style={styles.stepGroup}>
              <TouchableOpacity
                disabled={disabled || page <= 1}
                style={[
                  styles.stepBtn,
                  (disabled || page <= 1) && styles.stepDisabled,
                ]}
                onPress={() => onChangePage(page - 1)}
              >
                <Text style={styles.stepText}>‹</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={disabled || page >= lastPage}
                style={[
                  styles.stepBtn,
                  (disabled || page >= lastPage) && styles.stepDisabled,
                ]}
                onPress={() => onChangePage(page + 1)}
              >
                <Text style={styles.stepText}>›</Text>
              </TouchableOpacity>
            </View>
          )}

          {rightBadgeText ? (
            <View style={styles.badgePill}>
              <Text style={styles.badgeText}>{rightBadgeText}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* iOS Bottom Sheet Modal for Picking HSK Level & Any Lesson */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={styles.backdropDismiss}
            activeOpacity={1}
            onPress={() => setModalOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Chọn cấp độ & bài học</Text>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setModalOpen(false)}
              >
                <Text style={styles.closeBtnText}>Đóng</Text>
              </TouchableOpacity>
            </View>

            {/* HSK 1-6 Level Row */}
            <View style={styles.levelGrid}>
              {[1, 2, 3, 4, 5, 6].map((lv) => {
                const active = lv === previewLevel;
                const c = HskColors[lv]?.main || Colors.primary;
                return (
                  <TouchableOpacity
                    key={lv}
                    style={[
                      styles.levelChoice,
                      active && { backgroundColor: c, borderColor: c },
                    ]}
                    onPress={() => setPreviewLevel(lv)}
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

            {/* Full Scrollable Lesson Topic List */}
            {loadingCatalog ? (
              <View style={styles.loadingArea}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.loadingLabel}>
                  Đang tải danh sách bài HSK {previewLevel}...
                </Text>
              </View>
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
                      activeOpacity={0.8}
                      style={[
                        styles.lessonItem,
                        isCurrent && styles.lessonItemActive,
                      ]}
                      onPress={() => {
                        if (previewLevel !== level) {
                          onChangeLevel(previewLevel);
                        }
                        onChangePage(item.page);
                        setModalOpen(false);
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
                            (isCurrent || isDone) &&
                              styles.lessonNumTextHighlight,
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
                        <CheckCircleIcon size={18} color={Colors.primary} />
                      ) : isCurrent ? (
                        <Text style={styles.playingTag}>Đang mở</Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leftCluster: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  backIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIconText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#123D2C',
  },
  selectorBtn: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 8,
    minHeight: 38,
  },
  levelDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  selectorLevel: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#123D2C',
  },
  selectorDivider: {
    fontSize: 13,
    color: '#789184',
    fontWeight: '700',
  },
  selectorLesson: {
    flexShrink: 1,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1D3B2F',
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D6E9DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: {
    opacity: 0.35,
  },
  stepText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#123D2C',
    marginTop: -2,
  },
  badgePill: {
    backgroundColor: '#E1F3E7',
    borderWidth: 1,
    borderColor: '#C1E4CD',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0E5C3E',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 38, 28, 0.42)',
    justifyContent: 'flex-end',
  },
  backdropDismiss: {
    flex: 1,
  },
  sheet: {
    backgroundColor: '#F3FAF5',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '78%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  closeBtn: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 14,
  },
  closeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  levelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  levelChoice: {
    width: '31.5%',
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
  },
  levelChoiceText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  levelChoiceTextActive: {
    color: Colors.white,
  },
  loadingArea: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 8,
  },
  loadingLabel: {
    fontSize: 13.5,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  lessonList: {
    maxHeight: 380,
  },
  lessonListContent: {
    gap: 8,
    paddingBottom: 12,
  },
  lessonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  lessonItemActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primarySoft,
  },
  lessonNumBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.subCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lessonNumBadgeActive: {
    backgroundColor: Colors.primary,
  },
  lessonNumBadgeDone: {
    backgroundColor: '#D6EFE1',
  },
  lessonNumText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  lessonNumTextHighlight: {
    color: Colors.white,
  },
  lessonItemTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  lessonItemTitleActive: {
    color: Colors.forestDark,
    fontWeight: '800',
  },
  lessonItemMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
    fontWeight: '600',
  },
  playingTag: {
    fontSize: 11.5,
    fontWeight: '800',
    color: Colors.primaryDark,
  },
});
