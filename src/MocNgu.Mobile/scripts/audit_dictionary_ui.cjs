// UI audit with native modules simulated. No changes to user storage.
const {
  stub,
  dict,
  guest,
  online,
  pageContains,
  storage,
  setAi
} = require('./audit_dictionary.cjs');
const React = require('react');
const {
  act
} = React;
global.IS_REACT_ACT_ENVIRONMENT = true;
// Supply the matching react-test-renderer via NODE_PATH or a temporary test installation.
const {
  createRequire
} = require('node:module');
const renderer = createRequire(require.resolve('react-test-renderer'));
const rendererReact = renderer.resolve('react');
if (rendererReact !== require.resolve('react')) stub(rendererReact, React);
const {
  create
} = renderer('react-test-renderer');
const assert = require('node:assert/strict');
const actions = [];
const audioModes = [];
let allowCopy = false;
let recordFails = false;
const speak = (...args) => actions.push(['speech', ...args]);
const recorder = {
  record: () => actions.push(['record']),
  stop: async () => {},
  prepareToRecordAsync: async () => { if (recordFails) throw Error('no input'); },
  uri: 'file://test.wav'
};
stub('react-native', {
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'Touchable',
  ScrollView: 'Scroll',
  TextInput: 'Input',
  Modal: ({
    visible,
    children
  }) => visible ? children : null,
  ActivityIndicator: 'Spin',
  StyleSheet: {
    create: x => x,
    absoluteFill: {}
  },
  Platform: {
    OS: 'ios',
    select: x => x.ios
  }
});
stub('react-native-svg', {
  __esModule: true,
  default: 'Svg',
  Line: 'Line',
  Path: 'Path',
  Rect: 'Rect',
  Polygon: 'Polygon',
  Circle: 'Circle'
});
stub('expo-audio', {
  RecordingPresets: {
    HIGH_QUALITY: {}
  },
  IOSOutputFormat: {},
  AudioQuality: {},
  useAudioRecorder: () => recorder,
  useAudioRecorderState: () => ({}),
  getRecordingPermissionsAsync: async () => ({
    granted: true
  }),
  setAudioModeAsync: async o => audioModes.push(o.allowsRecording)
});
stub('expo-clipboard', {
  setStringAsync: async () => {
    if (!allowCopy) throw Error('clipboard unavailable');
    return true;
  }
});
stub('../src/services/aiScoringService.ts', {
  transcribeFreeChineseSpeech: async () => ({
    ok: true,
    transcript: '你好。'
  })
});
stub('../src/utils/speech.ts', {
  speakChinese: speak,
  speakChineseAtRate: speak,
  stopSpeech() {}
});
stub('../src/components/Icons.tsx', new Proxy({}, {
  get: () => 'Icon'
}));
stub('../src/features/vocab/VocabVisualCard.tsx', {
  WordThumbAvatar: () => null
});
const {
  DictionaryView
} = require('../src/features/dictionary/DictionaryView.tsx');
let ui;
const wait = n => act(async () => {
  await new Promise(resolve => setTimeout(resolve, n));
});
async function mount(user) {
  if (ui) await act(async () => ui.unmount());
  await act(async () => {
    ui = create(React.createElement(DictionaryView, {
      user,
      specialtyLearned: new Set(),
      onBack() {},
      onPracticeWriting: w => actions.push(['write', w.hanzi]),
      onPracticeSpeaking: w => actions.push(['speak', w.hanzi]),
      onOpenLessonCard: w => actions.push(['lesson', w.hanzi, w.lessonPage, pageContains(w)])
    }));
  });
}
const find = fn => ui.root.findAll(n => typeof n.type === 'string' && fn(n))[0];
const get = label => find(n => n.props.accessibilityLabel?.startsWith(label)) || find(n => n.type === 'Text' && n.children.join('').startsWith(label));
const click = async label => {
  let el = get(label);
  assert.ok(el, label);
  while (!el.props.onPress) el = el.parent;
  assert.ok(!el.props.disabled);
  await act(async () => el.props.onPress());
};
const value = () => ui.root.findByType('Input').props.value;
const edit = async txt => {
  await act(async () => ui.root.findByType('Input').props.onChangeText(txt));
  await wait(200);
};
const close = () => click('Đóng chi tiết từ điển');
async function drawCharacter(char) {
  const {
    writingStrokes
  } = require('../src/features/practice/translationWriting.ts');
  const event = p => ({
    nativeEvent: {
      locationX: p.x * 224 / 240,
      locationY: p.y * 224 / 240
    }
  });
  await click('Vẽ tay chữ Hán');
  for (const stroke of writingStrokes(char)) {
    await act(async () => {
      const pad = find(n => n.props.onResponderGrant).props;
      pad.onResponderGrant(event(stroke[0]));
      for (const point of stroke.slice(1)) pad.onResponderMove(event(point));
      pad.onResponderRelease();
    });
  }
  await click('Chọn chữ ' + char + ' nghĩa');
}
async function run() {
  // Detail, sounds and links to lessons from two different entry points.
  await mount(guest);
  await click('Xem chi tiết từ 学习');
  await click('Nghe chuẩn từ 学习');
  await click('Nghe chậm từ 学习');
  await click('Sao chép mục từ này');
  assert.ok(!get('Đã chép') && get('Chưa sao chép được'));
  allowCopy = true;
  await click('Sao chép mục từ này');
  assert.ok(get('Đã chép'));
  await click('Chiết tự (2)');
  await click('Từ ghép (');
  await click('Tra từ ghép ');
  await close();
  await click('Xem chi tiết từ 学习');
  await click('📖 Xem từ này');
  await edit('学习');
  await click('Xem chi tiết từ 学习');
  await click('📖 Xem từ này');
  assert.deepEqual(actions.filter(a => a[0] === 'lesson'), [['lesson','学习',14,true],['lesson','学习',14,true]]);
  await edit('重');
  await click('Xem chi tiết từ 重 chóng');
  await click('zhòng · HSK 4');
  assert.ok(get('Xem chi tiết từ 重 zhòng'));
  await close();
  await edit('xue xi');
  assert.ok(get('Xem chi tiết từ 学习'));
  await edit('学习');
  // Notebook, search history and scope filters.
  await click('Lưu 学习 vào Sổ tay');
  await click('Sổ tay');
  assert.ok(get('Bỏ 学习 khỏi Sổ tay'));
  await edit('xuexi');
  assert.ok(get('Xem chi tiết từ 学习'));
  await edit('xue xi');
  assert.ok(get('Xem chi tiết từ 学习'));
  await edit('');
  await click('Bỏ 学习 khỏi Sổ tay');
  assert.ok(get('Sổ tay từ đã lưu (0'));
  await click('Từ điển');
  await click('Xóa lịch sử');
  assert.ok(!get('Vừa tra gần đây'));
  await click('HSK 6');
  assert.ok(!get('Xem chi tiết từ 学习'));
  await edit('学习');
  assert.ok(!get('Xem chi tiết từ 学习'));
  await click('Tất cả');
  await wait(210);
  await click('Xem chi tiết từ 学习');
  await click('Tập viết nét chữ 学习');
  await click('Xem chi tiết từ 学习');
  await click('Luyện phát âm từ 学习');
  await edit('谢');
  await click('Xem chi tiết từ 谢 ');
  await click('Lưu vào Sổ tay');
  assert.ok(get('Đã lưu trong Sổ tay'));
  await click('Đã lưu trong Sổ tay');
  await close();
  await edit('谢谢');
  await click('Xem chi tiết từ 谢谢');
  assert.ok(get('24 nét'));
  await close();
  // Draw real median paths on the simulated pad and select the matching candidates.
  await edit('');
  await drawCharacter('你');
  await drawCharacter('好');
  assert.equal(value(), '你好');
  await wait(210);
  assert.ok(get('Xem chi tiết từ 你好'));
  await edit('xin chào');
  await click('Vẽ tay chữ Hán');
  await click('Chọn chữ 好 nghĩa');
  assert.equal(value(), '好');
  await click('Vẽ tay chữ Hán');
  await click('Tra từ mới');
  await click('Chọn chữ 学 nghĩa');
  assert.equal(value(), '学');
  await edit('');
  await click('28 bộ thủ');
  await click('Bộ Thủy ');
  await click('Xem thêm (40/');
  await click('9+ nét');
  await click('Đóng bảng vẽ tay');
  await click('Tra từ bằng giọng nói');
  await wait(235);
  await click('Tra từ bằng giọng nói');
  assert.ok(!actions.some(a => a[0] === 'record'));
  assert.deepEqual(audioModes, []);
  // Seed the saved list with the same item format the translation view writes.
  const {
    extractChineseWordBreakdown
  } = require('../src/features/practice/translationEngine.ts');
  const translated = ['早上好', '学习'].map(q => {
    const chip = extractChineseWordBreakdown(q).chips[0];
    return {...dict.vocabWordToDictionaryItem(chip, chip.levelNum),lessonPage:undefined};
  });
  storage.set('44:notebook', JSON.stringify(translated));
  await mount(online);
  await click('Sổ tay');
  await click('Xem chi tiết từ 早上好');
  assert.ok(get('Bỏ 早上好 khỏi Sổ tay'));
  await click('Đã lưu trong Sổ tay');
  assert.ok(!get('Bỏ 早上好 khỏi Sổ tay'));
  await close();
  await click('Xem chi tiết từ 学习');
  assert.ok(get('📖 Xem từ này'));
  await close();
  await click('Từ điển');
  // Deliver the AI response after editing the query.
  await edit('太空站');
  let resolve;
  setAi(() => new Promise(r => {
    resolve = r;
  }));
  await click('Tra từ điển AI mở rộng cho 太空站');
  await edit('电脑');
  await act(async () => resolve({
    status: 'ok',
    reply: 'CHỮ_HÁN: 太空站\nPINYIN: tàikōngzhàn\nNGHĨA: trạm vũ trụ'
  }));
  assert.equal(value(), '电脑');
  assert.ok(!get('Nghe chuẩn từ 太空站'));
  if (get('Đóng chi tiết từ điển')) await close();
  await click('Tra từ bằng giọng nói');
  await wait(235);
  await click('Tra từ bằng giọng nói');
  await wait(210);
  assert.equal(value(), '你好');
  assert.deepEqual(audioModes, [true,false]);
  recordFails = true;
  await click('Tra từ bằng giọng nói');
  assert.deepEqual(audioModes, [true,false,true,false]);
  recordFails = false;
  await click('Tra từ bằng giọng nói');
  await mount(guest);
  assert.deepEqual(audioModes, [true,false,true,false,true,false]);
  console.log('Dictionary UI assertions passed, including late AI, clipboard, saved words, drawing and audio cleanup.');
}
run().catch(err => {
  console.error(err);
  process.exitCode = 1;
}).finally(async () => {
  if (ui) await act(async () => ui.unmount());
});
