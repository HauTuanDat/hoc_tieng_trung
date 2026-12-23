import { examPhoto } from '../../data/hskPhotos';

// Each key is a separate photograph on a bundled vocabulary sheet.
const photoKeys = [
  '爱', '爸爸', '包子', '杯子', '爱好', '帮', '安静', '搬', '安检', '岸',
  '超市', '出租车', '毕业', '米饭', '饺子', '鸡蛋', '面条儿', '面包', '咖啡', '牛奶',
  '菜', '生日', '饼干', '冰激凌', '花朵', '鸟', '大熊猫', '大象', '马', '包',
  '背包', '笔', '词典', '老师', '考', '机票', '公交车', '地铁', '船', '床',
  '冰箱', '灯', '窗', '门', '村', '城市', '奶奶', '生气', '笑', '篮球',
  '跑', '棒球', '踢', '游', '打扫', '安装', '包裹', '昂贵', '报告', '采访',
  '报纸', '打印', '手表', '保安', '发烧', '药', '步行', '厂', '货车', '彩虹',
  '家庭', '爷爷', '房子', '鱼', '香蕉', '旅游', '海', '山', '秋天', '春天',
  '早', '中国', '北京', '认识', '钱', '早饭', '酒店', '过年', '颜色', '科学',
  '机器人', '种植', '垃圾', '警察', '消防', '博物馆', '瓷器', '毛笔', '金牌', '钢琴',
  '排球', '闹钟', '洗衣机', '牙刷', '皮鞋', '裤子', '火锅', '牛', '羊', '鸭子',
  '乌龟', '打雷', '岛', '滑雪', '跳舞', '毫升', '健身房', '围棋',
] as const;
type PhotoKey = typeof photoKeys[number];
const extra = Object.fromEntries(photoKeys.map(key => {
  const photo = examPhoto(key);
  return [key, { label: photo.caption.replace(/\.$/, ''), source: photo.source, photo }];
})) as Record<PhotoKey, { label: string; source: ReturnType<typeof examPhoto>['source']; photo: ReturnType<typeof examPhoto> }>;

export const scenes = {
  ...extra,
  'cat': { label: 'Con mèo', source: require('../../../assets/exam-scenes/cat.jpg') },
  'dog': { label: 'Con chó', source: require('../../../assets/exam-scenes/dog.jpg') },
  'chair': { label: 'Ghế dựa', source: require('../../../assets/exam-scenes/chair.jpg') },
  'tea': { label: 'Ly trà', source: require('../../../assets/exam-scenes/tea.jpg') },
  'airplane': { label: 'Máy bay', source: require('../../../assets/exam-scenes/airplane.jpg') },
  'book': { label: 'Quyển sách', source: require('../../../assets/exam-scenes/book.jpg') },
  'one-apple': { label: 'Một quả táo', source: require('../../../assets/exam-scenes/one-apple.jpg') },
  'fruit': { label: 'Giỏ trái cây', source: require('../../../assets/exam-scenes/fruit.jpg') },
  'computer': { label: 'Máy tính', source: require('../../../assets/exam-scenes/computer.jpg') },
  'doctor': { label: 'Bác sĩ', source: require('../../../assets/exam-scenes/doctor.jpg') },
  'hospital': { label: 'Bệnh viện', source: require('../../../assets/exam-scenes/hospital.jpg') },
  'school': { label: 'Trường học', source: require('../../../assets/exam-scenes/school.jpg') },
  'mobile-phone': { label: 'Điện thoại di động', source: require('../../../assets/exam-scenes/mobile-phone.jpg') },
  'raining': { label: 'Trời mưa', source: require('../../../assets/exam-scenes/raining.jpg') },
  'snow': { label: 'Tuyết rơi', source: require('../../../assets/exam-scenes/snow.jpg') },
  'clothes': { label: 'Quần áo', source: require('../../../assets/exam-scenes/clothes.jpg') },
  'write': { label: 'Viết bằng bút', source: require('../../../assets/exam-scenes/write.jpg') },
  'in-progress-reading': { label: 'Đọc sách', source: require('../../../assets/exam-scenes/in-progress-reading.jpg') },
  'movie': { label: 'Xem phim tại rạp', source: require('../../../assets/exam-scenes/movie.jpg') },
  'sing': { label: 'Hát với micro', source: require('../../../assets/exam-scenes/sing.jpg') },
  'sleep': { label: 'Ngủ', source: require('../../../assets/exam-scenes/sleep.jpg') },
  'drink': { label: 'Uống nước', source: require('../../../assets/exam-scenes/drink.jpg') },
  'car': { label: 'Ô tô', source: require('../../../assets/exam-scenes/car.jpg') },
  'cook': { label: 'Nấu ăn', source: require('../../../assets/exam-scenes/cook.jpg') },
  'listen': { label: 'Nghe nhạc', source: require('../../../assets/exam-scenes/listen.jpg') },
  'buy': { label: 'Mua hàng', source: require('../../../assets/exam-scenes/buy.jpg') },
  'work': { label: 'Làm việc', source: require('../../../assets/exam-scenes/work.jpg') },
  'see-doctor': { label: 'Đi khám bệnh', source: require('../../../assets/exam-scenes/see-doctor.jpg') },
  'go-to-school': { label: 'Đi học', source: require('../../../assets/exam-scenes/go-to-school.jpg') },
  'railway-station': { label: 'Ga tàu hỏa', source: require('../../../assets/exam-scenes/railway-station.jpg') },
  'train': { label: 'Tàu hỏa', source: require('../../../assets/exam-scenes/train.jpg') },
  'lunch': { label: 'Ăn trưa', source: require('../../../assets/exam-scenes/lunch.jpg') },
};

export type Scene = keyof typeof scenes;
