import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LessonCatalogItem, UserProfile } from '../../types';
import { fetchLessonCatalog, peekCachedCatalog } from '../../services/api';
import { LearnerBar } from '../../components/LearnerBar';
import { Gloss, gold } from '../../components/Gloss';
import { BackArrowIcon, ChevronRightIcon } from '../../components/Icons';
import { Gamepad } from '../../components/StudyIcons';
import { BATTLE_MODES, CompanionMeta, QuizBattleMode } from './arenaData';

interface TrailProps {
  user: UserProfile;
  pet: CompanionMeta;
  level: number;
  page: number;
  stageRatings: readonly number[];
  mode: QuizBattleMode;
  practice: boolean;
  starting: boolean;
  error: string | null;
  onBack: () => void;
  onStart: (page: number) => void;
}

// Centers along the painted stone path, in percent of the map area.
const stops = [
  [12, 55],
  [30, 51],
  [48, 46],
  [65, 43],
  [85, 39],
  [74, 33],
];

function lessonName(item: LessonCatalogItem) {
  const topic = item.title.replace(/^Bài\s+\d+\s*[:·-]?\s*/i, '').trim();
  return `Bài ${item.page}${topic ? ': ' + topic : ''}`;
}

export function ArenaTrail({
  user,
  pet,
  level,
  page,
  stageRatings,
  mode,
  practice,
  starting,
  error,
  onBack,
  onStart,
}: TrailProps) {
  const [catalog, setCatalog] = useState<LessonCatalogItem[]>(
    () => peekCachedCatalog(level) || []
  );
  const [selection, setSelection] = useState(page);
  const [picker, setPicker] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [hint, setHint] = useState('');
  const [mapGroup, setMapGroup] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    fetchLessonCatalog(user, level)
      .then((items) => {
        if (!live) return;
        setCatalog(items);
        setFailed(!items.length);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [user, level, retry]);

  const unlocked = stageRatings.length + 1;
  const selectedPage = Math.min(selection, unlocked, catalog.at(-1)?.page ?? 1);
  const index = Math.max(0, catalog.findIndex(item => item.page === selectedPage));
  const lesson = catalog[index];
  const lastGroup = Math.max(0, Math.ceil(catalog.length / stops.length) - 1);
  const visibleGroup = Math.min(lastGroup, mapGroup ?? Math.floor(index / stops.length));
  const offset = visibleGroup * stops.length;
  const modeTitle = BATTLE_MODES.find((item) => item.mode === mode)?.title;

  function choose(item: LessonCatalogItem) {
    if (item.page > unlocked) {
      setHint(
        `Vượt màn ${item.page - 1} trong Đấu trường để mở màn ${item.page}.`
      );
    } else {
      setSelection(item.page);
      setMapGroup(null);
      setHint('');
    }
    setPicker(false);
  }

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      <ImageBackground
        source={require('../../../assets/arena/lesson-trail.jpg')}
        resizeMode="stretch"
        imageStyle={{ width: '100%', height: '100%' }}
        style={s.map}
      >
        <View style={s.header}>
          <Pressable
            disabled={starting}
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Về sảnh game"
            style={s.back}
          >
            <BackArrowIcon color="white" size={24} />
          </Pressable>
          <Gamepad size={32} />
          <Text style={s.title}>Lộ trình Đấu trường</Text>
        </View>
        <LearnerBar user={user} map />
        <View style={s.post} />
        <View style={s.sign}>
          <Gloss colors={['#DE934E', '#A75C2C', '#753C1C']} />
          <Text style={s.signTitle}>HSK {level}</Text>
          <Text style={s.signSub}>{Math.min(stageRatings.length, catalog.length)}/{catalog.length} màn đã vượt</Text>
        </View>
        <View style={s.treasure}>
          <View style={s.lid} />
          <View style={s.chest}>
            <View style={s.lock} />
          </View>
        </View>
        {catalog.slice(offset, offset + stops.length).map((item, i) => {
          const [x, y] = stops[i];
          const selected = item.page === lesson?.page;
          const locked = item.page > unlocked;
          const earned = stageRatings[item.page - 1] ?? 0;
          return (
            <Pressable
              key={item.page}
              onPress={() => choose(item)}
              disabled={starting}
              style={[s.marker, { left: `${x - 7.5}%`, top: `${y}%` }]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`Màn ${item.page}, ${lessonName(item)}, ${locked ? 'đã khóa' : earned ? 'đã vượt, ' + earned + ' trên 3 sao' : 'sẵn sàng'}`}
            >
              {selected && (
                <Image
                  style={[s.pin, i === 4 && { left: '65%', top: -39 }]}
                  source={user.avatarUrl ? { uri: user.avatarUrl } : pet.thumbnail}
                  resizeMode="contain"
                />
              )}
              <View
                style={[s.button, selected && s.current, locked && s.locked]}
              >
                <Gloss
                  colors={
                    selected
                      ? gold
                      : locked
                        ? ['#E7EBF6', '#848CA1']
                        : ['#B2FF62', '#3FDB15', '#159905']
                  }
                />
                <Text style={s.number}>{locked ? '🔒' : item.page}</Text>
              </View>
              {!locked && (
                <Text style={s.rating}>
                  {'★'.repeat(earned)}
                  <Text style={s.empty}>{'★'.repeat(3 - earned)}</Text>
                </Text>
              )}
            </Pressable>
          );
        })}
        {lastGroup > 0 && (
          <View style={s.mapNavigation}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xem chặng trước"
              disabled={visibleGroup === 0 || starting}
              onPress={() => setMapGroup(visibleGroup - 1)}
              style={s.mapNavButton}
            >
              <Text style={[s.mapNavText, visibleGroup === 0 && s.navMuted]}>‹ Trước</Text>
            </Pressable>
            <Text style={s.mapNavText}>Màn {offset + 1}–{Math.min(offset + stops.length, catalog.length)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Xem chặng sau"
              disabled={visibleGroup === lastGroup || starting}
              onPress={() => setMapGroup(visibleGroup + 1)}
              style={s.mapNavButton}
            >
              <Text style={[s.mapNavText, visibleGroup === lastGroup && s.navMuted]}>Sau ›</Text>
            </Pressable>
          </View>
        )}
        <View style={s.footer}>
          <View style={s.info}>
            {lesson ? (
              <>
                <Text style={s.mode}>
                  {modeTitle} · {practice ? 'Đạt 60% để vượt màn' : 'Thắng để vượt màn'}
                </Text>
                <Pressable
                  style={s.lesson}
                  accessibilityRole="button"
                  accessibilityLabel="Chọn màn đấu"
                  onPress={() => setPicker(true)}
                  disabled={starting}
                >
                  <Text style={s.books}>📚</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.topic} numberOfLines={2}>
                      {lessonName(lesson)}
                    </Text>
                    <Text style={s.meta}>
                      Màn {lesson.page} · {(stageRatings[lesson.page - 1] ?? 0) > 0 ? 'Đã vượt' : 'Sẵn sàng'}
                    </Text>
                  </View>
                  <ChevronRightIcon size={18} color="#183353" />
                </Pressable>
                {!!(error || hint) && (
                  <Text style={s.hint} accessibilityLiveRegion="polite">
                    {error || hint}
                  </Text>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Bắt đầu màn ${lesson.page}`}
                  disabled={starting || lesson.page > unlocked}
                  onPress={() => onStart(lesson.page)}
                  style={s.start}
                >
                  <Gloss colors={gold} />
                  {starting ? (
                    <ActivityIndicator color="#833600" />
                  ) : (
                    <>
                      <View>
                        <Gamepad size={36} />
                      </View>
                      <Text style={s.startText}>Vào màn {lesson.page}</Text>
                    </>
                  )}
                </Pressable>
              </>
            ) : failed ? (
              <Pressable
                style={s.lesson}
                onPress={() => {
                  setFailed(false);
                  setRetry((n) => n + 1);
                }}
              >
                <Text style={s.topic}>Chưa tải được bài. Thử lại</Text>
              </Pressable>
            ) : (
              <ActivityIndicator size="large" color="#214083" />
            )}
          </View>
          <Image source={pet.thumbnail} style={s.pet} resizeMode="contain" />
        </View>
      </ImageBackground>
      <Modal
        transparent
        visible={picker}
        animationType="fade"
        onRequestClose={() => setPicker(false)}
      >
        <View style={s.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPicker(false)}
          />
          <View style={s.sheet}>
            <View style={s.sheetTitle}>
              <Text style={s.topic}>Màn đấu HSK {level}</Text>
              <Pressable hitSlop={8} onPress={() => setPicker(false)}>
                <Text style={s.topic}>Đóng</Text>
              </Pressable>
            </View>
            <ScrollView>
              {catalog.map((item) => (
                <Pressable
                  accessibilityRole="button"
                  key={item.page}
                  style={s.option}
                  onPress={() => choose(item)}
                >
                  <Text style={s.topic}>
                    {item.page > unlocked
                      ? '🔒 '
                      : stageRatings[item.page - 1]
                        ? '✓ '
                        : ''}
                    Màn {item.page} · {item.title.replace(/^Bài\s+\d+\s*[:·-]?\s*/i, '')}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const shadow = {
  textShadowColor: '#183968',
  textShadowOffset: { width: 0, height: 2 },
  textShadowRadius: 4,
};
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#8FD8FF' },
  content: { flexGrow: 1, alignItems: 'center' },
  map: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 620,
    minHeight: 610,
    paddingHorizontal: 9,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    minHeight: 51,
  },
  title: { fontSize: 21, fontWeight: '900', color: 'white', ...shadow },
  back: {
    position: 'absolute',
    left: 0,
    backgroundColor: '#164D87B8',
    width: 43,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
  },
  sign: {
    position: 'absolute',
    top: '24%',
    left: '4%',
    transform: [{ rotate: '-6deg' }],
    borderWidth: 3,
    borderColor: '#915226',
    borderRadius: 9,
    overflow: 'hidden',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    boxShadow: '0 4px 2px #53290789',
  },
  signTitle: { fontSize: 19, color: 'white', fontWeight: '900', ...shadow },
  signSub: { fontSize: 11, color: 'white', fontWeight: '700' },
  post: {
    position: 'absolute',
    top: '23%',
    left: '9%',
    width: 13,
    height: '18%',
    backgroundColor: '#8D4A1B',
    borderRadius: 3,
    borderLeftWidth: 4,
    borderLeftColor: '#C97A37',
  },
  treasure: {
    position: 'absolute',
    top: '20%',
    right: '3%',
    transform: [{ rotate: '5deg' }],
    width: 44,
    boxShadow: '0 4px 10px 4px #FFDA32',
  },
  lid: {
    height: 15,
    backgroundColor: '#FE8120',
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    borderWidth: 3,
    borderColor: '#FFCF34',
  },
  chest: {
    backgroundColor: '#C04B0C',
    borderColor: '#FFAB11',
    borderWidth: 3,
    borderTopWidth: 1,
    height: 19,
    alignItems: 'center',
    borderRadius: 3,
  },
  lock: {
    marginTop: -5,
    width: 11,
    height: 12,
    backgroundColor: '#70361A',
    borderColor: '#FFDD33',
    borderWidth: 4,
    borderRadius: 3,
  },
  marker: {
    position: 'absolute',
    width: '15%',
    alignItems: 'center',
    marginTop: -22,
    minHeight: 52,
  },
  button: {
    width: '94%',
    maxWidth: 74,
    overflow: 'hidden',
    borderRadius: '50%',
    height: 41,
    borderColor: '#EFFFA8',
    borderWidth: 2,
    borderBottomWidth: 6,
    borderBottomColor: '#218621',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 4px #4B381970',
  },
  current: {
    borderColor: '#FFFCCA',
    borderBottomColor: '#EA7600',
    boxShadow: '0 0 12px 4px #FFF348',
  },
  mapNavigation: {
    position: 'absolute', left: '12%', right: '12%', top: '61%',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 6, borderRadius: 20, backgroundColor: '#EFFAFFEB',
  },
  mapNavButton: { minHeight: 40, paddingHorizontal: 7, justifyContent: 'center' },
  mapNavText: { color: '#153567', fontSize: 12, fontWeight: '800' },
  navMuted: { color: '#63748A' },
  locked: { borderColor: '#CFD6E7', borderBottomColor: '#62697A' },
  pin: {
    position: 'absolute',
    width: 38,
    height: 38,
    top: -44,
    borderRadius: 20,
    backgroundColor: '#FFF3A7',
    borderWidth: 2,
    borderColor: 'white',
    boxShadow: '0 1px 7px #FFAE00',
  },
  number: { color: 'white', fontWeight: '900', fontSize: 21, ...shadow },
  rating: {
    marginTop: -9,
    fontSize: 15,
    fontWeight: '900',
    color: '#FFD400',
    ...shadow,
  },
  empty: { color: '#C2CADB' },
  footer: {
    position: 'absolute',
    bottom: '5%',
    left: 2,
    right: 10,
    justifyContent: 'center',
    minHeight: 145,
  },
  pet: { position: 'absolute', width: '26%', height: 145, bottom: 0 },
  info: { marginLeft: '26%', gap: 10 },
  mode: {
    fontWeight: '800',
    fontSize: 12,
    color: '#153567',
    textAlign: 'center',
    backgroundColor: '#EFFAFFDB',
    borderRadius: 12,
    padding: 5,
    alignSelf: 'center',
  },
  lesson: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 18,
    padding: 10,
    backgroundColor: '#F6FCFFF5',
    borderWidth: 1.5,
    borderColor: 'white',
    boxShadow: '0 4px 8px #15457744',
  },
  books: { fontSize: 26 },
  topic: { fontSize: 14, fontWeight: '800', color: '#142C4C' },
  meta: { fontSize: 11.5, color: '#415673', marginTop: 4 },
  hint: {
    backgroundColor: '#FFFADE',
    color: '#753813',
    padding: 6,
    borderRadius: 8,
    fontSize: 12,
  },
  start: {
    flexDirection: 'row',
    gap: 9,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 59,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: '#FFF0A2',
    borderBottomColor: '#E1780B',
    borderBottomWidth: 5,
    overflow: 'hidden',
    marginHorizontal: 10,
    boxShadow: '0 4px 7px #7B400455',
  },
  startText: {
    color: 'white',
    fontSize: 23,
    fontWeight: '900',
    ...shadow,
    textShadowColor: '#D45400',
  },
  overlay: {
    flex: 1,
    backgroundColor: '#15284F77',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 600,
    maxHeight: '74%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    backgroundColor: 'white',
    paddingBottom: 32,
  },
  sheetTitle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  option: { paddingVertical: 14, borderBottomWidth: 1, borderColor: '#DCE6FC' },
});
