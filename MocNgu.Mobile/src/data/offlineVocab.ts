import { VocabWord } from '../types';

export const OFFLINE_VOCAB_BY_LEVEL: Record<number, Omit<VocabWord, 'learned'>[]> = {
  1: [
    { id: 101, hanzi: '家庭', pinyin: 'jiātíng', meaning: 'Gia đình', example: '我爱我的家庭。', translation: 'Tôi yêu gia đình của tôi.' },
    { id: 102, hanzi: '爸爸', pinyin: 'bàba', meaning: 'Bố, ba', example: '我爸爸是医生。', translation: 'Bố tôi là bác sĩ.' },
    { id: 103, hanzi: '妈妈', pinyin: 'māma', meaning: 'Mẹ, má', example: '妈妈做的菜很好吃。', translation: 'Món mẹ nấu rất ngon.' },
    { id: 104, hanzi: '你好', pinyin: 'nǐ hǎo', meaning: 'Xin chào', example: '你好，我叫小明。', translation: 'Xin chào, mình tên là Tiểu Minh.' },
    { id: 105, hanzi: '谢谢', pinyin: 'xièxie', meaning: 'Cảm ơn', example: '非常感谢你的帮助！', translation: 'Vô cùng cảm ơn sự giúp đỡ của bạn!' },
    { id: 106, hanzi: '老师', pinyin: 'lǎoshī', meaning: 'Giáo viên', example: '王老师教我们汉语。', translation: 'Thầy Vương dạy chúng tôi tiếng Trung.' },
    { id: 107, hanzi: '朋友', pinyin: 'péngyou', meaning: 'Bạn bè', example: '他是我的好朋友。', translation: 'Cậu ấy là bạn thân của tôi.' },
    { id: 108, hanzi: '喜欢', pinyin: 'xǐhuan', meaning: 'Thích', example: '我很喜欢学习中文。', translation: 'Tôi rất thích học tiếng Trung.' },
    { id: 109, hanzi: '学校', pinyin: 'xuéxiào', meaning: 'Trường học', example: '我们早上八点去学校。', translation: 'Chúng tôi đi học lúc 8 giờ sáng.' },
    { id: 110, hanzi: '苹果', pinyin: 'píngguǒ', meaning: 'Quả táo', example: '我想买三个红苹果。', translation: 'Tôi muốn mua ba quả táo đỏ.' },
    { id: 111, hanzi: '喝茶', pinyin: 'hē chá', meaning: 'Uống trà', example: '爷爷喜欢在早上喝茶。', translation: 'Ông nội thích uống trà vào buổi sáng.' },
    { id: 112, hanzi: '大', pinyin: 'dà', meaning: 'Lớn, to', example: '这个房间非常大。', translation: 'Căn phòng này vô cùng rộng lớn.' },
  ],
  2: [
    { id: 201, hanzi: '爱好', pinyin: 'àihào', meaning: 'Sở thích', example: '你的爱好是什么？', translation: 'Sở thích của bạn là gì?' },
    { id: 202, hanzi: '运动', pinyin: 'yùndòng', meaning: 'Thể thao, vận động', example: '每天运动对身体好。', translation: 'Vận động mỗi ngày rất tốt cho sức khỏe.' },
    { id: 203, hanzi: '旅游', pinyin: 'lǚyóu', meaning: 'Du lịch', example: '今年夏天我想去北京旅游。', translation: 'Mùa hè năm nay tôi muốn đi Bắc Kinh du lịch.' },
    { id: 204, hanzi: '准备', pinyin: 'zhǔnbèi', meaning: 'Chuẩn bị', example: '我准备好参加考试了。', translation: 'Tôi đã chuẩn bị sẵn sàng tham gia kỳ thi.' },
    { id: 205, hanzi: '帮助', pinyin: 'bāngzhù', meaning: 'Giúp đỡ', example: '朋友之间应该互相帮助。', translation: 'Bạn bè nên giúp đỡ lẫn nhau.' },
    { id: 206, hanzi: '快乐', pinyin: 'kuàilè', meaning: 'Vui vẻ, hạnh phúc', example: '祝你生日快乐！', translation: 'Chúc bạn sinh nhật vui vẻ!' },
  ],
  3: [
    { id: 301, hanzi: '环境', pinyin: 'huánjìng', meaning: 'Môi trường', example: '这里的学习环境很安静。', translation: 'Môi trường học tập ở đây rất yên tĩnh.' },
    { id: 302, hanzi: '经验', pinyin: 'jīngyàn', meaning: 'Kinh nghiệm', example: '他有丰富的工作经验。', translation: 'Anh ấy có kinh nghiệm làm việc phong phú.' },
    { id: 303, hanzi: '努力', pinyin: 'nǔlì', meaning: 'Nỗ lực, cố gắng', example: '只要努力就一定会成功。', translation: 'Chỉ cần nỗ lực nhất định sẽ thành công.' },
    { id: 304, hanzi: '文化', pinyin: 'wénhuà', meaning: 'Văn hóa', example: '我对中国传统文化很感兴趣。', translation: 'Tôi rất hứng thú với văn hóa truyền thống Trung Quốc.' },
  ],
  4: [
    { id: 401, hanzi: '坚持', pinyin: 'jiānchí', meaning: 'Kiên trì', example: '学习语言最重要的是坚持。', translation: 'Học ngoại ngữ quan trọng nhất là sự kiên trì.' },
    { id: 402, hanzi: '交流', pinyin: 'jiāoliú', meaning: 'Giao lưu, trao đổi', example: '用中文交流越来越自然了。', translation: 'Giao tiếp bằng tiếng Trung ngày càng tự nhiên hơn.' },
    { id: 403, hanzi: '发展', pinyin: 'fāzhǎn', meaning: 'Phát triển', example: '科技发展改变了我们的生活。', translation: 'Sự phát triển công nghệ đã thay đổi cuộc sống chúng ta.' },
  ],
  5: [
    { id: 501, hanzi: '目标', pinyin: 'mùbiāo', meaning: 'Mục tiêu', example: '明确的目标让人更有动力。', translation: 'Mục tiêu rõ ràng giúp con người có thêm động lực.' },
    { id: 502, hanzi: '欣赏', pinyin: 'xīnshǎng', meaning: 'Thưởng thức, tán thưởng', example: '我们一起欣赏美丽的山水。', translation: 'Chúng tôi cùng nhau thưởng thức non nước tươi đẹp.' },
  ],
  6: [
    { id: 601, hanzi: '脚踏实地', pinyin: 'jiǎo tà shí dì', meaning: 'Chân đạp đất bằng (Thực tế, vững chắc)', example: '做事要脚踏实地，一步一步来。', translation: 'Làm việc phải thực tế vững chắc, đi từng bước một.' },
    { id: 602, hanzi: '持之以恒', pinyin: 'chí zhī yǐ héng', meaning: 'Bền bỉ kiên trì đến cùng', example: '学习汉语需要持之以恒的精神。', translation: 'Học tiếng Hán cần tinh thần bền bỉ đến cùng.' },
  ],
};
