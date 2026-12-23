import { ReviewLink } from './WordReview';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  BookOpenIcon,
  GearIcon,
  HeadphonesIcon,
  MicIcon,
  PenBrushIcon,
  PuzzleIcon,
} from '../../components/Icons';
import { Cap } from '../../components/StudyIcons';
import { Gloss } from '../../components/Gloss';
import { UserProfile, VocabWord } from '../../types';
import { PracticeConfigSheet } from './PracticeBottomBar';
import { PracticeMode } from './practiceStyles';
import { PracticeSkillArtwork } from './PracticeSkillArtwork';

export type PracticeSkill =
  | 'writing'
  | 'quiz'
  | 'reading'
  | 'listening'
  | 'sentence'
  | 'speaking'
  | 'exam';

const skills = {
  writing: {
    title: 'Viết chữ Hán',
    description: 'Theo bài hoặc tập nét với 30 chữ',
    color: '#A6362B',
    tint: '#FCE6E7',
    surface: '#FFF5F5',
    icon: PenBrushIcon,
  },
  quiz: {
    title: 'Trắc nghiệm',
    description: 'Nhìn chữ, chọn nghĩa đúng nhất',
    color: '#088444',
    tint: '#DCF6E5',
    surface: '#F2FBF5',
    icon: BookOpenIcon,
  },
  reading: {
    title: 'Đọc hiểu',
    description: 'Tìm ý chính và chi tiết',
    color: '#155574', tint: '#DBF1FD', surface: '#F1FAFF', icon: BookOpenIcon,
  },
  listening: {
    title: 'Luyện nghe',
    description: 'Nghe hội thoại và trả lời câu hỏi',
    color: '#674AC9',
    tint: '#EDE7FF',
    surface: '#F8F5FF',
    icon: HeadphonesIcon,
  },
  sentence: {
    title: 'Xếp câu',
    description: '24 chủ đề HSK 1–6',
    color: '#946300',
    tint: '#FFF3CA',
    surface: '#FFFCF1',
    icon: PuzzleIcon,
  },
  speaking: {
    title: 'Luyện nói AI',
    description: 'Thu âm và nhận điểm tham khảo',
    color: '#1554BC',
    tint: '#E0EDFF',
    surface: '#F1F7FF',
    icon: MicIcon,
  },
  exam: {
    title: 'Đề luyện HSK',
    description: 'Ôn từ, nghe và đọc theo cấp độ',
    color: '#A64211',
    tint: '#FFEAD8',
    surface: '#FFF8EC',
    icon: Cap,
  },
} satisfies Record<
  PracticeSkill,
  {
    title: string;
    description: string;
    color: string;
    tint: string;
    surface: string;
    icon: React.ComponentType<{ size?: number; color: string }>;
  }
>;

export interface PracticeHubViewProps {
  user: UserProfile;
  level: number;
  page: number;
  lastPage: number;
  firstWord?: VocabWord;
  onChangeLevel: (lv: number) => void;
  onChangePage: (p: number) => void;
  onOpenMode: (nextMode: PracticeMode) => void;
  onOpenSpeaking?: (word?: VocabWord) => void;
}

export function PracticeHubView({
  user,
  level,
  page,
  lastPage,
  firstWord,
  onChangeLevel,
  onChangePage,
  onOpenMode,
  onOpenSpeaking,
}: PracticeHubViewProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const singleColumn = width < 300 || fontScale > 1.3;
  const compact = width < 360;
  const counts: Partial<Record<PracticeSkill, string>> = {
    writing: `${user.writingCount ?? 0} lượt`,
    listening: `${user.listeningCount ?? 0} lượt`,
    sentence: `${user.sentenceCount ?? 0} câu`,
  };

  const rows: PracticeSkill[][] = [
    ['listening', 'reading'],
    onOpenSpeaking ? ['speaking', 'writing'] : ['writing'],
    ['quiz', 'sentence'],
    ['exam'],
  ];

  return (
    <View style={styles.root}>
      <Gloss colors={['#F4F8F6', '#EDF5EF']} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          compact && styles.compactContent,
        ]}
      >
        <View style={styles.header}>
          <View style={styles.intro}>
            <Text style={styles.title} accessibilityRole="header">
              Luyện tập
            </Text>
            <Text style={styles.subtitle}>
              HSK {level} · Bài {page} · Chọn kỹ năng
            </Text>
          </View>
          <Pressable
            style={({ pressed }) => [
              styles.settings,
              pressed && styles.pressed,
            ]}
            onPress={() => setSheetOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Cài đặt luyện tập"
            accessibilityHint={`Đổi cấp HSK ${level} hoặc bài ${page}`}
          >
            <GearIcon size={24} color="#213E63" />
          </Pressable>
        </View>

        <ReviewLink user={user} open={() => onOpenMode('review')} />
        <View style={styles.grid}>
          {rows.map((row) => (
            <View
              key={row[0]}
              style={[styles.row, singleColumn && styles.singleColumn]}
            >
              {row.map((kind) => {
                const {
                  title,
                  description,
                  icon: Icon,
                  tint,
                  color,
                  surface,
                } = skills[kind];
                const count = counts[kind]?.startsWith('0 ') ? undefined : counts[kind];
                if (kind === 'exam') return (
                  <Pressable key={kind} testID="practice-skill-exam" accessibilityRole="button"
                    accessibilityLabel="Đề luyện HSK, thi thử từ cấp 1 đến cấp 6" onPress={() => onOpenMode('exam')}
                    style={({ pressed }) => [styles.exam, { backgroundColor: surface }, pressed && styles.pressed]}>
                    <View style={[styles.icon, { backgroundColor: tint }]}><Icon size={26} color={color} /></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{title}</Text>
                      <Text style={styles.description}>66 đề HSK 3.0 · Cấp 1–6</Text>
                    </View>
                    <Text style={{ fontSize: 26, color }}>›</Text>
                  </Pressable>
                );
                return (
                  <Pressable
                    key={kind}
                    testID={`practice-skill-${kind}`}
                    style={({ pressed }) => [
                      styles.card,
                      { backgroundColor: surface },
                      compact && styles.compactCard,
                      singleColumn && styles.fullCard,
                      pressed && styles.pressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={title}
                    accessibilityHint={
                      count ? `${description}. ${count} đã luyện` : description
                    }
                    onPress={() =>
                      kind === 'speaking'
                        ? onOpenSpeaking?.(firstWord)
                        : onOpenMode(kind)
                    }
                  >
                    <Gloss colors={['#FFFFFFBA', '#FFFFFF24']} />
                    <View style={styles.cardTop}>
                      <View style={[styles.icon, { backgroundColor: tint }]}>
                        <Icon size={26} color={color} />
                      </View>
                      {count && <Text style={styles.counter}>{count}</Text>}
                    </View>
                    <Text style={styles.cardTitle}>{title}</Text>
                    <Text style={styles.description}>{description}</Text>
                    <PracticeSkillArtwork kind={kind} />
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>
      <PracticeConfigSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        user={user}
        level={level}
        page={page}
        lastPage={lastPage}
        onChangeLevel={onChangeLevel}
        onChangePage={onChangePage}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EDF5EF' },
  content: {
    width: '100%',
    maxWidth: 660,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 24,
  },
  compactContent: { paddingHorizontal: 11, paddingTop: 12 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 14,
    paddingHorizontal: 3,
  },
  intro: { flex: 1 },
  title: { color: '#092D32', fontSize: 28, lineHeight: 35, fontWeight: '900' },
  subtitle: {
    color: '#516173',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    marginTop: 4,
  },
  settings: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F9FFFC',
    borderColor: '#FFFFFF',
    borderWidth: 1,
    boxShadow: '0 5px 14px #20483820',
  },
  exam: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13,
    borderRadius: 20, borderWidth: 1.5, borderColor: '#FFFFFF', boxShadow: '0 5px 14px #1C493019' },
  grid: { gap: 11 },
  row: { flexDirection: 'row', gap: 12 },
  singleColumn: { flexDirection: 'column' },
  card: {
    flex: 1,
    minWidth: 0,
    minHeight: 168,
    paddingHorizontal: 13,
    paddingTop: 11,
    paddingBottom: 45,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    boxShadow: '0 5px 14px #1C493019',
  },
  compactCard: { paddingHorizontal: 11 },
  fullCard: { flex: 0 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.985 }] },
  cardTop: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: 8,
  },
  icon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
    color: '#294452',
    backgroundColor: '#E9F0F0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
  },
  cardTitle: {
    color: '#092D32',
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '800',
  },
  description: {
    color: '#4F6071',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
    marginTop: 4,
  },
});
