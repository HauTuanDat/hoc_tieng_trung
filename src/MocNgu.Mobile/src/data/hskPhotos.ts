import type { ImageSourcePropType } from 'react-native';
import type { VocabWord } from '../types';

export type HskPhoto = {
  source: ImageSourcePropType;
  columns: number;
  index: number;
  caption: string;
};

export type HskVisual = {
  photo: HskPhoto;
  usage: 'scene' | 'example' | 'board';
  cue?: string;
};

const scenes = new Map<string, HskPhoto>();

// Exam options must be literal scenes. Never fall back to a text board or example.
export function examPhoto(key: string): HskPhoto {
  const photo = scenes.get(key);
  if (!photo?.caption || photo.columns < 2) throw new Error('Missing exam photo: ' + key);
  return photo;
}

// Each entry corresponds to one square of the atlas in reading order.
// Match entire headwords only. Never use a radical or a partial gloss as an image key.
function addSheet(source: ImageSourcePropType, columns: number, rows: [string, string][]) {
  if (rows.length !== columns * columns) throw new Error('Invalid HSK photo sheet');
  rows.forEach(([keys, caption], index) => {
    const photo = { source, columns, index, caption };
    for (const key of keys.split(' ')) {
      if (!key || scenes.has(key)) throw new Error('Duplicate or missing photo key: ' + key);
      scenes.set(key, photo);
    }
  });
}

addSheet(require('../../assets/words/scenes/scene-1.png'), 4, [
  ['爱 母亲 妈妈 女儿 拥抱 抱 亲情 温暖 宝贝 爱护 关爱 亲密', 'Mẹ ôm con gái vào lòng.'],
  ['爸爸 父亲 父子 儿子 肩膀', 'Bố cõng con trai trên vai.'],
  ['包子', 'Bánh bao nóng trong xửng hấp.'],
  ['杯子 水 玻璃 透明', 'Chiếc cốc thủy tinh đựng nước.'],
  ['啊 哎呀 吃惊 惊讶 意外 惊人 哇', 'Cô ấy mở to mắt vì ngạc nhiên.'],
  ['爱好 画 绘画 画家 美术 艺术 创作 兴趣 色彩', 'Chàng trai vẽ phong cảnh bằng cọ và bảng màu.'],
  ['白色 白', 'Chiếc áo phông trắng.'],
  ['帮 帮忙 帮助 协助 扶 爱心 善良 热心 楼梯 台阶 老人', 'Cô gái dìu cụ già lên bậc thang.'],
  ['矮 高 身高 个子 比 比较 对比 旁边 差距 高度 相比 差别 差异', 'Người bên trái thấp hơn người bên phải.'],
  ['安静 静 暗示 手势', 'Cô gái ra hiệu giữ im lặng.'],
  ['搬 搬家 箱子', 'Hai người chuyển những thùng đồ vào nhà.'],
  ['安检 检查 行李', 'Nhân viên an ninh kiểm tra hành lý.'],
  ['安全带 安全 保护 扣 确保 保障 预防 防止', 'Cài dây an toàn trước khi xe chạy.'],
  ['安慰 哭 眼泪 伤心 悲伤 难过 难受 关心 同情 陪伴 支持 友情 友谊', 'Bạn ấy khóc và được bạn mình an ủi.'],
  ['岸 河流 河 弯曲', 'Bờ cỏ xanh chạy dọc mép sông.'],
  ['按摩 肌肉 放松 缓解', 'Xoa bóp vai để thư giãn.'],
]);

addSheet(require('../../assets/words/scenes/scene-2.png'), 5, [
  ['超市 购物 商品 市场 采购 日用品 食品 新鲜', 'Các quầy hàng trong siêu thị.'],
  ['出租车 打车 黄色', 'Chiếc taxi màu vàng.'],
  ['打电话 电话 拨打 通话 联系 通讯 通信', 'Anh ấy đang gọi điện thoại.'],
  ['大学 大学生 校园 本科 学院 楼 建筑物', 'Khuôn viên trường đại học.'],
  ['毕业 毕业生 学位 博士 硕士 庆祝 成功 成就 祝贺 恭喜 抛', 'Các sinh viên tung mũ trong lễ tốt nghiệp.'],
  ['米饭 饭 大米 碗', 'Một bát cơm trắng.'],
  ['饺子 盘子 盘', 'Một đĩa sủi cảo.'],
  ['鸡蛋', 'Trứng luộc và trứng còn nguyên vỏ.'],
  ['面条儿 筷子 条', 'Dùng đũa gắp từng sợi mì.'],
  ['面包 片', 'Ổ bánh mì cắt thành lát.'],
  ['咖啡 浓 香', 'Một tách cà phê.'],
  ['红茶', 'Tách trà đen có nước màu hổ phách.'],
  ['茶 绿茶 茶叶', 'Trà xanh và lá trà.'],
  ['奶茶 饮料', 'Ly trà sữa trân châu.'],
  ['牛奶', 'Một cốc sữa bò.'],
  ['菜 蔬菜 西红柿 番茄 黄瓜 辣椒 营养', 'Rau củ tươi.'],
  ['肉 美食 好吃 可口 美味', 'Đĩa thịt xào.'],
  ['生日 蛋糕 祝 祝福 点燃', 'Bánh sinh nhật có nến.'],
  ['饼干 巧克力 零食', 'Đĩa bánh quy sô cô la.'],
  ['冰激凌 甜 凉快', 'Kem ốc quế.'],
  ['花朵 鲜花 玫瑰 红 红色 花园 美丽', 'Những bông hoa hồng đỏ.'],
  ['鸟 动物', 'Chú chim đậu trên cành cây.'],
  ['大熊猫 竹子 可爱 动物园', 'Gấu trúc lớn ăn tre.'],
  ['大象 大 巨大 庞大', 'Chú voi to lớn trên đồng cỏ.'],
  ['马 匹 快', 'Ngựa phi nhanh trên đồng.'],
]);

addSheet(require('../../assets/words/scenes/scene-3.png'), 5, [
  ['包 棕色', 'Túi xách màu nâu.'],
  ['背包 书包 蓝', 'Ba lô màu xanh trên bàn học.'],
  ['本子 笔记本 页', 'Cuốn vở mở sẵn.'],
  ['笔 钢笔 纸 文具 书写 黑色', 'Một chiếc bút đen trên giấy.'],
  ['词典 字典 词语 词 词汇 含义 解释', 'Tra từ trong từ điển.'],
  ['班 班级 学生 上课 高中 集体 课堂 教学 专心 认真 集中 专注', 'Cả lớp chăm chú nghe giảng.'],
  ['老师 教 教师 数学 黑板 教育 教授 讲 讲解 说明 知识 指导 课程 角度', 'Cô giáo giảng bài trên bảng.'],
  ['教室 座位 排 整齐', 'Các dãy bàn ghế trong phòng học.'],
  ['考 考试 笔试 测试 考生 答案 回答 题目 成绩 分数 高考 试题 题 竞赛 期末 填写 检测', 'Thí sinh làm bài thi viết.'],
  ['图书馆 阅读 读书 自习 复习 学习 学 读者 学问 研究 书架 用功 勤奋', 'Sinh viên đọc sách trong thư viện.'],
  ['机场 降落 起飞 航班 航空 飞行 跑道 出发 出差', 'Máy bay ở sân bay.'],
  ['机票 护照 出国 旅行 证件 登机 签证 国际 出境 入境 海外 外国 旅客 手续', 'Hộ chiếu và vé máy bay.'],
  ['公交车 车站 站台 大巴 乘坐', 'Xe buýt dừng tại trạm.'],
  ['地铁 地下 车厢 轨道 列车', 'Tàu điện ngầm vào ga.'],
  ['船 船只 湖 游览 水面 公园', 'Thuyền trên mặt hồ.'],
  ['床 被子 枕头 卧室 床单 舒适 舒服 柔软', 'Chiếc giường với chăn và gối.'],
  ['厨房 锅', 'Căn bếp với bếp nấu và nồi.'],
  ['冰箱 保存 食物', 'Mở tủ lạnh để lấy thức ăn.'],
  ['灯 台灯 灯光 明亮 亮 光线 照明 暖和', 'Ánh sáng ấm từ đèn bàn.'],
  ['窗 窗户 阳光 晒 通风 空气', 'Cửa sổ mở đón nắng.'],
  ['门 门口 入口 木头', 'Cánh cửa gỗ.'],
  ['商场 百货 商业 消费者 品牌 顾客 热闹', 'Trung tâm thương mại đông người.'],
  ['路 道路 马路 街道 街 路上 交通 车辆 公路 来往 街头 堵车 拥挤', 'Dòng xe trên đường phố.'],
  ['村 农村 乡村 家乡 田 农田 农业 乡 村庄 传统 故乡', 'Làng quê bên cánh đồng.'],
  ['城市 城 都市 市 市区 现代 现代化 建筑 高层 发展', 'Thành phố với những tòa nhà cao tầng.'],
]);

addSheet(require('../../assets/words/scenes/scene-4.png'), 5, [
  ['爱情 爱人 恋爱 男朋友 女朋友 丈夫 妻子 夫妻 夫妇 幸福 浪漫 约会 婚姻 陪 散步 共同 彼此 互相 喜欢', 'Đôi tình nhân nắm tay đi dạo.'],
  ['阿姨 女士 姑姑 中年 微笑 亲切 温柔 友好 笑容', 'Người phụ nữ trung niên tươi cười.'],
  ['奶奶 外婆 老年 老 年纪 年龄 围巾 长辈 退休', 'Bà đang đan khăn.'],
  ['哥哥 弟弟 兄弟 男孩儿 小伙子 大小 相似 从小', 'Anh trai bên trái và em trai bên phải.'],
  ['姐姐 妹妹 姐妹 女孩儿 一块儿', 'Chị gái bên trái và em gái bên phải.'],
  ['累 困 疲劳 辛苦 压力', 'Anh ấy mệt đến mức ngáp dài.'],
  ['担心 着急 烦恼 紧张 不安 焦虑 烦 疼 害怕 困扰 难题 困难 麻烦 担忧 发愁 愁', 'Cô ấy lo lắng, tay ôm trán.'],
  ['唉 哎 失望 悲观 灰心 失败 遗憾 可惜 情绪 低头 孤独', 'Anh ấy cúi đầu thở dài.'],
  ['生气 愤怒 不满 不耐烦 讨厌 严肃 抱怨 反对 表情 脾气', 'Cô ấy cau mày vì tức giận.'],
  ['笑 快乐 开心 愉快 欢乐 高兴 兴奋 满意 心情 乐观 幽默', 'Cô ấy cười rất vui.'],
  ['吃 午饭 午餐 用餐 饮食 食欲', 'Dùng đũa ăn mì.'],
  ['饱 满足 完 肚子', 'Ăn no đến mức xoa bụng.'],
  ['喝 渴 瓶子 矿泉水 补充 运动员 汗', 'Uống nước sau khi tập luyện.'],
  ['尝 味道 汤 勺子 品尝 尝试 烫 咸 淡 味觉', 'Nếm thử một thìa canh.'],
  ['厨师 做饭 炒 技术 技巧 职业', 'Đầu bếp đang xào rau.'],
  ['篮球 球 球场 投', 'Ném bóng vào rổ.'],
  ['跑 跑步 奔跑 锻炼 运动 健身 体育 身体 健康 坚持 努力 速度 加速 快速 训练 体力 前进', 'Chạy bộ để rèn luyện sức khỏe.'],
  ['棒球 打', 'Đánh bóng chày.'],
  ['踢 足球 比赛 球队 操场 参赛 竞争 赛场 球迷', 'Cầu thủ đá bóng trên sân.'],
  ['游 游泳', 'Bơi trong bể.'],
  ['打扫 扫 卫生 清洁 清理 家务 干净 收拾 劳动 保持 整理', 'Quét dọn sàn nhà.'],
  ['安装 空调 修 修理 维修 师傅 工具 修复 工人 机器 保修', 'Thợ đang lắp máy điều hòa.'],
  ['包裹 包装 快递 寄 邮寄 打包', 'Buộc dây gói bưu kiện.'],
  ['昂贵 贵 项链 珠宝 黄金 宝贵 珍贵 价格 品质 高级 高档', 'Chiếc vòng cổ đắt tiền.'],
  ['熬夜 加班 深夜 勤劳 夜晚 夜 夜间 作业 忙碌', 'Thức khuya làm bài.'],
]);

addSheet(require('../../assets/words/scenes/scene-5.png'), 5, [
  ['白领 办公 上班 职员 员工 业务 办事 办理 处理 上网 网上 网络 互联网 在线 输入 软件 邮箱 文件 信息 网站 网页 屏幕', 'Nhân viên làm việc trên máy tính.'],
  ['办公室 部门 单位 企业 同事 行业 职场 岗位 机构 团队 成员 集团 人员 组织', 'Văn phòng có nhiều bàn làm việc.'],
  ['案例 会议 开会 讨论 分析 计划 安排 方案 策划 策略 项目 材料 任务 参与 解决 办法 方法 资料 意见 交流 沟通 表格 数据 财务 统计 计算 设计 经理 主管 领导 管理 经营 决策 总结 过程 情况 参考 建议 考虑 商量 决定 规划 调查 部分 原因 因素 目标 目的 改进 选择 内容', 'Cả nhóm cùng phân tích tài liệu.'],
  ['报告 增加 增长 上升 提高 提升 进步 上涨 趋势 比例 百分点 图表 表现 表明 显示 演讲 发言 展示 公布 发表 汇报 讲座 经济 利润 收入 成本 数字 成果 效果 结果 效率 数量 产量 达到 逐渐 扩大 变化 变动 倍 倍增 预测 现象 形势 水平 程度 进展 证明 不断 持续 改善', 'Người thuyết trình chỉ vào biểu đồ tăng trưởng.'],
  ['合作 握手 合同 签 同意 签字 签订 协议 客户 交易 生意 买卖 谈判 条件 商务 商人 信任 答应 保证 确认 接受 伙伴 关系 达成 约定 承诺 尊重 诚实 承担 责任 双方 联合', 'Hai đối tác bắt tay sau khi thỏa thuận.'],
  ['采访 记者 新闻 报道 访问 媒体 提问 话筒 麦克风 对话 表达 听取 看法 观点 话题 谈 说 讲述 询问 语言 消息 发布 反应 答 对方 答复 交谈 现场 表示', 'Phóng viên phỏng vấn người đàn ông.'],
  ['报纸 报刊 报社 文章 标题 版 文字 编辑 作者 广告 通知 公告', 'Một tờ báo in.'],
  ['打印 打印机 复印 份 文档 书面', 'Máy in đang in tài liệu.'],
  ['按 开关 向上 操作 手指 指 点击', 'Dùng ngón tay nhấn nút thang máy.'],
  ['手表 时间 分钟 小时 时刻 秒 准时 按时 现在 时候 点 时 早晚 提前 迟到 等待 及时 马上 一会儿 暂时 时间表 久 期间 长期 短期 限制 当时 之前 之后 以前 以后 最近 时期 目前 此时 平时 通常 终于 立刻 立即 赶快 一下 仍然 赶紧 赶 截止 期限 赶上', 'Xem giờ trên đồng hồ đeo tay.'],
  ['保安 值班 职责 守', 'Nhân viên bảo vệ đang trực.'],
  ['护士 病房 住院 病人 患者 照顾 关怀 治疗 医疗 康复 恢复 病情 保健', 'Y tá chăm sóc bệnh nhân trong phòng bệnh.'],
  ['发烧 感冒 体温 测量 测 诊断 温度', 'Đo thân nhiệt để kiểm tra sốt.'],
  ['药 药品 药物 急救 医药 治 疾病 备用 救助', 'Hộp thuốc và đồ sơ cứu.'],
  ['步行 走 走路 经过 穿过 人行道 红绿灯 行人 遵守 脚步 步 前往 通行', 'Người đi bộ qua đường khi đèn xanh.'],
  ['仓库 货物 储存 存放 保管 物品 货 大量 足够 排列 分类 许多 丰富', 'Những kệ hàng trong kho.'],
  ['厂 工厂 生产 制造 产品 产业 工业 工程 工程师 质量 技能 加工 产出 厂家 厂商 科技', 'Công nhân trên dây chuyền sản xuất.'],
  ['货车 装 运 出口 进口 贸易 运送 配送 供应', 'Chuyển hàng lên xe tải.'],
  ['拆 拆除 破坏 建设 改造 机械 建造 设施 损坏', 'Máy xúc phá dỡ công trình.'],
  ['插座 插 电 电源 电器 连接 电力', 'Phích cắm và ổ điện.'],
  ['彩虹', 'Cầu vồng trên cánh đồng.'],
  ['暴雨 雨 伞 阴 雨水 湿 潮湿 气候', 'Người đi đường che ô trong mưa lớn.'],
  ['傍晚 美景 风景 美好 景色', 'Ánh hoàng hôn trên núi.'],
  ['月亮 月光 半夜 暗 黑暗 晚上', 'Trăng sáng giữa đêm.'],
  ['草原 草 草地 绿色 天空 云 广阔 自然 大自然 环境 土地 远方 风光 生态', 'Đồng cỏ xanh rộng lớn.'],
]);

addSheet(require('../../assets/words/scenes/scene-6.png'), 5, [
  ['八', 'Số tám.'],
  ['百', 'Một trăm.'],
  ['家庭 家人 家 大家 亲人 亲戚 合影 团圆 亲属 大人', 'Cả gia đình chụp ảnh chung.'],
  ['孩子 小孩儿 儿童 父母 陪同 童年 成长 小时候 培养', 'Bố mẹ cùng con đọc sách.'],
  ['爷爷 外公 眼镜', 'Ông đeo kính và mỉm cười.'],
  ['你好 打招呼 招手 遇见 见面 欢迎', 'Hai bạn vẫy tay chào nhau.'],
  ['吧 边 一边 请教 怎么办 为什么 问题 怎么样 懂 明白 借 提醒 学会', 'Hai bạn ngồi cạnh nhau trao đổi bài.'],
  ['汉语 中文 普通话 教材 例子 举例 比如 例如 语法 示范', 'Cô giáo hướng dẫn trên bảng.'],
  ['请 邀请 进 进来 进去 来 过来 客人 招待 热情 礼貌 接待 好客 让 请客', 'Anh ấy mời khách vào trong.'],
  ['不 不要 禁止 拒绝 阻止 不行 不许 停 停止 不用 否认 不必 不得 取消', 'Giơ tay ra hiệu dừng lại.'],
  ['房子 房屋 建 住 居住 住宅 院子 屋子 房东', 'Ngôi nhà có khoảng sân nhỏ.'],
  ['客厅 沙发 家具 布置 里面 墙 日常', 'Ghế sofa trong phòng khách.'],
  ['电影院 观众 观看 播放 影片 娱乐 座', 'Khán giả xem phim ở rạp.'],
  ['手机 短信 号码', 'Điện thoại di động.'],
  ['火车 高铁 铁路 动车 长途', 'Tàu cao tốc chạy trên đường ray.'],
  ['苹果', 'Một quả táo đỏ.'],
  ['水果 种类 各种 西瓜 葡萄 多样 丰富多彩 品种 一些', 'Giỏ trái cây nhiều loại.'],
  ['鱼 海鲜', 'Con cá nằm trên đĩa.'],
  ['盐', 'Muối trắng đựng trong đĩa nhỏ.'],
  ['香蕉', 'Một nải chuối.'],
  ['旅游 游客 旅途 拍 拍照 照相 摄影 相机 照片 景点 参观 景区 背景 镜头 记录 户外 旅程 放假 假期 度假 纪念 目的地 体验 经历 欣赏', 'Du khách chụp ảnh phong cảnh.'],
  ['海 海洋 海岸 沙子 海面 夏天', 'Sóng biển tràn lên bờ cát.'],
  ['山 山顶 山峰 山区 森林 远 挑战 景观', 'Đỉnh núi nhìn từ xa.'],
  ['秋天 叶子 树林 树木 季节 树', 'Lá cây chuyển vàng vào mùa thu.'],
  ['春天 开花 植物 生长', 'Cây nở hoa vào mùa xuân.'],
]);

addSheet(require('../../assets/words/scenes/scene-7.png'), 5, [
  ['您 尊敬 拜访', 'Cúi chào người lớn tuổi.'],
  ['好 不错 棒 赞成 表扬 肯定 优秀 优点 好处 正确 对 厉害 鼓励 可以 行 称赞 优良 出色 信心 自信', 'Giơ ngón tay cái để khen.'],
  ['吗 呢 谁 什么 哪 哪个 哪里 哪儿 哪些 怎么 问 说话 谈话 告诉 还是 说法 好奇 疑问 是否 聊', 'Hai người bạn hỏi chuyện nhau.'],
  ['谢谢 感谢 礼物 感激 收到 感动 接 赠送 递 惊喜 回报 珍惜', 'Cô gái nhận quà và nói lời cảm ơn.'],
  ['不客气 客气', 'Anh ấy mỉm cười đáp lời cảm ơn.'],
  ['对不起 抱歉 不好意思 道歉 错 认错 承认 失误', 'Cúi đầu xin lỗi.'],
  ['没关系 原谅 算了 不要紧 放心 理解', 'Cô ấy xua tay bảo không sao.'],
  ['没事 摔 受伤 自行车 平安 小心', 'Người bị ngã ra hiệu mình vẫn ổn.'],
  ['请问 提出 主动 积极', 'Giơ tay xin phép hỏi.'],
  ['再见 告别 离开 分别 分开', 'Vẫy tay tạm biệt ở sân ga.'],
  ['早 早上 早晨 清晨 太阳 日 上午 晴 天气 开始 希望', 'Mặt trời mọc vào buổi sáng.'],
  ['中国 国家 国 古代 历史 著名 名胜 古老 伟大', 'Vạn Lý Trường Thành ở Trung Quốc.'],
  ['北京 首都 文化', 'Cố Cung ở Bắc Kinh.'],
  ['我 自己 本人 叫 名字 姓 姓名 自我 个人 人 男士 青年 年轻', 'Chỉ vào mình để tự giới thiệu.'],
  ['认识 朋友 见 交际 交往', 'Bắt tay làm quen.'],
  ['付 结账 消费 购买 支付 商家 费用 花费 收费', 'Khách đưa tiền thanh toán tại quầy.'],
  ['钱 人民币 元 块 现金 资金 工资 金钱 货币 财产 财富 存款 贷款 投资 支出 奖金 利息 富有 金额 价钱', 'Tiền nhân dân tệ trong ví.'],
  ['药店', 'Dược sĩ ở hiệu thuốc.'],
  ['早饭 早餐 粥 豆浆 油条', 'Bữa sáng với cháo, quẩy và sữa đậu nành.'],
  ['晚饭 晚餐 聚餐 过节 分享', 'Gia đình ăn tối cùng nhau.'],
  ['酒店 宾馆 旅馆 住宿 入住 预订 大厅 服务 预定', 'Lối vào khách sạn.'],
  ['过年 新年 拜年 红包 灯笼 节日 习俗 风俗 吉祥 年夜饭 祝愿', 'Chúc Tết và nhận lì xì.'],
  ['颜色 彩色 铅笔 鲜艳 五颜六色', 'Hàng bút chì nhiều màu.'],
  ['开车 司机 驾驶 车速 汽车 车主 行驶', 'Người lái xe cầm vô lăng.'],
  ['小学 小学生 小朋友 上学 放学 同学 开学 学期', 'Các bạn nhỏ đeo cặp đến trường.'],
]);

addSheet(require('../../assets/words/scenes/scene-8.png'), 5, [
  ['科学 实验 实验室 科研 医学 生物 研究生 研发 研制 细菌 观察 发现 证据 成分 探索 科目 学科 细胞', 'Các nhà khoa học làm việc với kính hiển vi.'],
  ['机器人 智能 人工智能 高科技 高新技术 自动 数字化 新型 创新 先进 发明 创造 未来 科幻 模拟 多媒体 时代', 'Robot giữa những màn hình công nghệ.'],
  ['计算机 搜索 搜 查 查找 查询 查看 网址 浏览器 链接 联网 线上 电子版 键盘 鼠标 搜集 用户 账号 存储 系统 发送 邮件 回复 下载 上传 地址 网友 键 程序', 'Tìm kiếm thông tin trên máy tính.'],
  ['扫码 二维码 扫描 便捷 方便 快捷', 'Quét mã QR tại quầy thanh toán.'],
  ['卡 银行卡 信用卡 银行 余额 汇款 金融 账户 理财 卡片 提取', 'Dùng thẻ tại máy ATM.'],
  ['发电 风力 太阳能 能源 新能源 低碳 再生 节能 资源 环保 利用', 'Pin mặt trời và tua bin gió.'],
  ['种植 绿化 培育 泥 土 土壤 挖 生命力 种子 埋', 'Cô gái trồng cây non.'],
  ['农民 农产品 水稻 庄稼 种地 收获 丰收 成熟 有机 粮食 产地', 'Nông dân thu hoạch lúa.'],
  ['污染 烟 排放 有害 气体 严重 危害 灰尘', 'Khói bốc lên từ ống khói nhà máy.'],
  ['垃圾 回收 桶 塑料', 'Phân loại rác vào các thùng riêng.'],
  ['法 法律 法院 法官 律师 规定 规则 违法 违反 处罚 罚 公平 正义 权利 权力 义务 判断 罪 法规 法定 合法 公正 制度 罚款 争议 纠纷 平等 原则 违规 允许 权', 'Búa thẩm phán và cán cân công lý.'],
  ['政府 政策 政治 代表 大会 闭幕式 开幕 主席 公务员 官员 出席 大使 立场 公众 国旗 讲话 主张 人民 群众 社会 民主 全体 改革 制定', 'Đại biểu dự hội nghị.'],
  ['警察 交警 公安 指挥 秩序', 'Cảnh sát điều tiết giao thông.'],
  ['消防 火灾 救援 扑灭 火 着火 烧 紧急 危险 灾害 灾 灭 救 灾区 救灾 求救 求助 突发 救命 勇敢 受灾 燃烧', 'Lính cứu hỏa dùng vòi nước dập lửa.'],
  ['轮椅 残疾 公益 同伴 轮子 互助', 'Người ngồi xe lăn và bạn đồng hành.'],
  ['夜市 小吃 特色 人群 观光 人山人海 众人 排队 市民 聚集 众多 餐饮 烧烤 居民 当地 游人', 'Khu chợ đêm đông đúc.'],
  ['博物馆 展览 展出 参展 观赏 骨头 考古 古迹 科普 学者', 'Bạn nhỏ xem bộ xương khủng long ở bảo tàng.'],
  ['瓷器 工艺 精美 文物 制品 图案 材质 品 形状 外形 外观', 'Chiếc bình sứ hoa văn xanh.'],
  ['毛笔 国画 书画 书法 图画 大师 技艺 传承 才华 细心 创意 作品 描绘 画面 文艺', 'Họa sĩ vẽ tranh thủy mặc bằng bút lông.'],
  ['戏曲 戏 京剧 戏剧 扮演 演员 角色 服装 演出 表演 演 化妆 艺人 主演 形象 排练 民俗', 'Diễn viên kinh kịch hóa trang biểu diễn.'],
  ['金牌 运动会 奖 奖牌 奖品 荣誉 获奖 赢 赢得 胜 胜利 夺取 冠军 排名 战胜 最佳 奖励 获得 大赛 击败 金子 夺 自豪 骄傲 优异', 'Vận động viên khoe huy chương vàng.'],
  ['钢琴 琴 弹 音乐 乐器 乐曲 曲 演奏 练 练习', 'Nghệ sĩ chơi đàn piano.'],
  ['歌手 歌声 歌唱 演唱 舞台 动听 好听 歌曲 民歌 声音 上台 偶像 明星 才能 流行 出名 名气 音量', 'Ca sĩ biểu diễn trên sân khấu.'],
  ['拍摄 导演 摄像 录像 录制 摄像头 影视 纪录片 电视台 视频 制作 录 场景 电视剧', 'Đạo diễn theo dõi cảnh quay.'],
  ['排球 体育馆 队 队员 队长 团结 赛事 场馆 场地 对手 配合', 'Hai đội thi đấu bóng chuyền.'],
]);

addSheet(require('../../assets/words/scenes/scene-9.png'), 5, [
  ['耳机 听力 听觉 收听 声 录音 耳朵', 'Tai nghe chụp tai.'],
  ['闹钟 定时 起 钟头 响', 'Đồng hồ báo thức chỉ bảy giờ.'],
  ['洗衣机 洗 清洗 家电', 'Máy giặt và giỏ quần áo.'],
  ['浴室 洗手间 卫生间 厕所 洗澡 自来水', 'Phòng tắm có bồn rửa và vòi sen.'],
  ['牙刷 牙 刷 牙膏 洗漱 口腔', 'Bàn chải và kem đánh răng.'],
  ['外套 大衣 上衣 保暖 厚 厚度', 'Áo khoác mùa đông.'],
  ['毛衣 灰色 暖', 'Áo len xám.'],
  ['皮鞋 鞋 双 皮', 'Đôi giày da nâu.'],
  ['西装 领带 衬衫 正式 男性 男子 面试 应聘 求职 帅 招聘 就业', 'Người đàn ông mặc vest, thắt cà vạt.'],
  ['裤子 牛仔裤 口袋', 'Quần bò xanh.'],
  ['火锅 辣 热量 聚会 豆腐 中餐 加热', 'Nồi lẩu và các đĩa đồ ăn.'],
  ['橘子 橙子 酸', 'Cam và quýt.'],
  ['牛', 'Bò đang gặm cỏ.'],
  ['羊', 'Cừu trên đồng cỏ.'],
  ['鸭子 浮', 'Vịt bơi trên mặt nước.'],
  ['狼 野生', 'Sói trong rừng.'],
  ['鲨鱼', 'Cá mập dưới biển.'],
  ['乌龟 缓慢 慢 长寿 爬', 'Rùa bò lên tảng đá.'],
  ['熊 野外 强壮 体重', 'Gấu nâu trong rừng.'],
  ['鸡', 'Gà trong sân.'],
  ['十字路口 路口 路线 拐 方向 路况 路面 机动车', 'Giao lộ nhìn từ trên cao.'],
  ['车库 停车 停车场 车位 倒车 位置', 'Ô tô đỗ trong bãi xe.'],
  ['打雷 雷 闪电 闪 风雨 灾难', 'Tia sét trên bầu trời đêm.'],
  ['岛 海域 地理 陆地 地形 周围 四周', 'Hòn đảo giữa biển.'],
  ['滑雪 冬天 寒冷 寒冬 低温 零下 滑 冰 滑行 山坡', 'Trượt tuyết trên sườn núi.'],
]);

addSheet(require('../../assets/words/scenes/scene-10.png'), 5, [
  ['上 上来 上去 登', 'Cô gái bước lên cầu thang.'],
  ['下 下来 下去 下面', 'Chàng trai bước xuống cầu thang.'],
  ['直 立 全身 身 一身 正面', 'Anh ấy đứng thẳng.'],
  ['手 五 伸', 'Một bàn tay với năm ngón.'],
  ['眼睛 眼 视觉 眼前 目光 眉毛 脸', 'Đôi mắt đang nhìn thẳng.'],
  ['长 短 长短 长度 尺寸', 'Bút bên trái dài, bút bên phải ngắn.'],
  ['头 鼻子 嘴 嘴巴 侧 面部 头发 人体', 'Nhìn nghiêng để thấy mũi, miệng và tai.'],
  ['跳舞 跳 舞蹈 优美 动作 姿势', 'Cô gái múa trên sân khấu.'],
  ['出 出门 出去 出来 出入 回头 转身', 'Chàng trai đeo ba lô bước qua cửa.'],
  ['门票 售票员 检票 券', 'Nhân viên đưa vé xem phim.'],
  ['月 星期 星期天 星期日 日期 日历 周 月份 年初 年底 纪念日 节假日 周末 今天 昨天 明天 号 当天 今年 近日 年终 中期 上旬 下旬', 'Ngày được khoanh đỏ trên tờ lịch.'],
  ['记得 忘 忘记 记 记忆 回忆 印象 怀疑 思考 猜测 猜 感觉 想象 头脑 脑子 大脑 想念 思念 认知', 'Cô ấy đang cố nhớ lại.'],
  ['介绍 新人 熟人 各位 面前', 'Giới thiệu đồng nghiệp với nhau.'],
  ['送 拿 转交 捐赠 赠', 'Đưa quà bằng hai tay.'],
  ['左 左边 右 右边 指示 选 拐弯 迷路', 'Mũi tên vàng chỉ trái, mũi tên xanh chỉ phải.'],
  ['肺 肺炎 患 胸 外科 内科 体检', 'Bác sĩ chỉ vào phổi trên phim chụp.'],
  ['毫升 化学', 'Thí nghiệm với các dung dịch màu.'],
  ['中药 中医', 'Thầy thuốc cân dược liệu.'],
  ['救护车 伤员 发病 抢救 急诊', 'Xe cứu thương trước cửa bệnh viện.'],
  ['吵 争吵 吵架 争论 矛盾 冲突 激烈 批评 指责', 'Hai người tranh cãi.'],
  ['客服 热线 咨询 投诉 预约', 'Nhân viên tư vấn đeo tai nghe.'],
  ['登记 注册', 'Nhân viên lễ tân đón khách.'],
  ['健身房 力量 力 用力 强 力气 有劲 重量 举 使劲 减压 力度', 'Tập tạ trong phòng gym.'],
  ['围棋 棋子 游戏 有意思 智力 轮流', 'Gia đình chơi cờ vây.'],
  ['求婚 订婚 戒指 结婚', 'Chàng trai quỳ gối cầu hôn.'],
]);

// The original Mộc Ngữ photographic set is bundled too, so offline learners
// get the same picture as online learners, even on the very first visit.
const originals: Record<string, ImageSourcePropType> = {
  '电脑': require('../../assets/words/scenes/computer.jpg'),
  '狗': require('../../assets/words/scenes/dog.jpg'),
  '猫': require('../../assets/words/scenes/cat.jpg'),
  '书': require('../../assets/words/scenes/book.jpg'),
  '下雨': require('../../assets/words/scenes/raining.jpg'),
  '学校': require('../../assets/words/scenes/school.jpg'),
  '衣服': require('../../assets/words/scenes/clothes.jpg'),
  '医生': require('../../assets/words/scenes/doctor.jpg'),
  '医院': require('../../assets/words/scenes/hospital.jpg'),
  '生病': require('../../assets/words/scenes/fall-ill.jpg'),
  '看病': require('../../assets/words/scenes/see-doctor.jpg'),
  '你': require('../../assets/words/scenes/you.jpg'),
  '女': require('../../assets/words/scenes/female-student.jpg'),
  '先生': require('../../assets/words/scenes/mr-wang.jpg'),
  '病': require('../../assets/words/scenes/illness.jpg'),
  '白天': require('../../assets/words/scenes/daytime.jpg'),
  '个': require('../../assets/words/scenes/one-apple.jpg'),
  '两': require('../../assets/words/scenes/two-apples.jpg'),
  '天': require('../../assets/words/scenes/sky.jpg'),
  '中学': require('../../assets/words/scenes/middle-school.jpg'),
  '中学生': require('../../assets/words/scenes/middle-school-student.jpg'),
  '下班': require('../../assets/words/scenes/finish-work.jpg'),
  '它': require('../../assets/words/scenes/it-cat.jpg'),
  '工作': require('../../assets/words/scenes/work.jpg'),
  '公司': require('../../assets/words/scenes/company.jpg'),
  '好看': require('../../assets/words/scenes/nice-looking.jpg'),
  '半': require('../../assets/words/scenes/half-apple.jpg'),
  '唱': require('../../assets/words/scenes/sing.jpg'),
  '车': require('../../assets/words/scenes/car.jpg'),
  '穿': require('../../assets/words/scenes/wear-clothes.jpg'),
  '到': require('../../assets/words/scenes/arrive.jpg'),
  '电视': require('../../assets/words/scenes/television.jpg'),
  '电影': require('../../assets/words/scenes/movie.jpg'),
  '店': require('../../assets/words/scenes/shop.jpg'),
  '东西': require('../../assets/words/scenes/belongings.jpg'),
  '读': require('../../assets/words/scenes/read-text.jpg'),
  '多': require('../../assets/words/scenes/many-apples.jpg'),
  '饭店': require('../../assets/words/scenes/restaurant.jpg'),
  '房间': require('../../assets/words/scenes/room.jpg'),
  '飞机': require('../../assets/words/scenes/airplane.jpg'),
  '歌': require('../../assets/words/scenes/song.jpg'),
  '给': require('../../assets/words/scenes/give.jpg'),
  '汉字': require('../../assets/words/scenes/chinese-character.jpg'),
  '好玩儿': require('../../assets/words/scenes/fun-game.jpg'),
  '后': require('../../assets/words/scenes/behind-house.jpg'),
  '回': require('../../assets/words/scenes/return-home.jpg'),
  '开': require('../../assets/words/scenes/open-door.jpg'),
  '看见': require('../../assets/words/scenes/catch-sight.jpg'),
  '课': require('../../assets/words/scenes/lesson.jpg'),
  '了': require('../../assets/words/scenes/completed-meal.jpg'),
  '冷': require('../../assets/words/scenes/cold-weather.jpg'),
  '里': require('../../assets/words/scenes/inside-box.jpg'),
  '买': require('../../assets/words/scenes/buy.jpg'),
  '卖': require('../../assets/words/scenes/sell.jpg'),
  '忙': require('../../assets/words/scenes/busy.jpg'),
  '男': require('../../assets/words/scenes/male-student.jpg'),
  '你们': require('../../assets/words/scenes/you-plural.jpg'),
  '起床': require('../../assets/words/scenes/get-up.jpg'),
  '前': require('../../assets/words/scenes/in-front-car.jpg'),
  '去': require('../../assets/words/scenes/go-to-school.jpg'),
  '热': require('../../assets/words/scenes/hot-weather.jpg'),
  '商店': require('../../assets/words/scenes/store.jpg'),
  '书店': require('../../assets/words/scenes/bookstore.jpg'),
  '睡': require('../../assets/words/scenes/sleep.jpg'),
  '睡觉': require('../../assets/words/scenes/go-to-bed.jpg'),
  '他': require('../../assets/words/scenes/he.jpg'),
  '他们': require('../../assets/words/scenes/they-students.jpg'),
  '它们': require('../../assets/words/scenes/they-animals.jpg'),
  '她': require('../../assets/words/scenes/she.jpg'),
  '她们': require('../../assets/words/scenes/they-women.jpg'),
  '听': require('../../assets/words/scenes/listen.jpg'),
  '听见': require('../../assets/words/scenes/hear.jpg'),
  '外': require('../../assets/words/scenes/outside-box.jpg'),
  '外边': require('../../assets/words/scenes/outside.jpg'),
  '玩': require('../../assets/words/scenes/play-together.jpg'),
  '晚': require('../../assets/words/scenes/late-night.jpg'),
  '我们': require('../../assets/words/scenes/we.jpg'),
  '下课': require('../../assets/words/scenes/finish-class.jpg'),
  '小': require('../../assets/words/scenes/small-backpack.jpg'),
  '写': require('../../assets/words/scenes/write.jpg'),
  '新': require('../../assets/words/scenes/new-clothes.jpg'),
  '休息': require('../../assets/words/scenes/rest.jpg'),
  '雪': require('../../assets/words/scenes/snow.jpg'),
  '一半': require('../../assets/words/scenes/eat-half.jpg'),
  '椅子': require('../../assets/words/scenes/chair.jpg'),
  '在': require('../../assets/words/scenes/be-at-home.jpg'),
  '找': require('../../assets/words/scenes/look-for.jpg'),
  '正在': require('../../assets/words/scenes/in-progress-reading.jpg'),
  '桌子': require('../../assets/words/scenes/table.jpg'),
  '坐': require('../../assets/words/scenes/sit.jpg'),
  '饭馆': require('../../assets/words/scenes/eatery.jpg'),
  '后面': require('../../assets/words/scenes/behind-car.jpg'),
  '火车站': require('../../assets/words/scenes/railway-station.jpg'),
  '前面': require('../../assets/words/scenes/in-front-tree.jpg'),
};

for (const [key, source] of Object.entries(originals)) {
  scenes.set(key, { source, columns: 1, index: 0, caption: '' });
}

// A short phrase links the target to an object or action that is visible.
// Do not silently infer a word's meaning by matching fragments of its spelling.
const contexts = new Map<string, { photo: HskPhoto; phrase: string }>();
function connect(anchor: string, phrases: Record<string, string>) {
  const photo = scenes.get(anchor);
  if (!photo) throw new Error('Missing HSK scene: ' + anchor);
  for (const [word, phrase] of Object.entries(phrases)) contexts.set(word, { photo, phrase });
}

connect('书', { 课本: '课本', 图书: '图书', 课文: '课文', 本: '一本书', 这: '这本书' });
connect('仓库', { 摆放: '货物摆放整齐', 摆: '把货物摆好', 存: '储存货物', 库: '库里的货物' });
connect('时间', {
  下午: '下午三点', 中午: '中午十二点', 到达: '准时到达', 等到: '等到八点',
  直到: '直到中午', 不时: '不时地看表', 此刻: '此刻', 左右: '九点左右',
  后天: '后天上午', 前天: '前天下午', 晚点: '晚点到', 看: '看时间',
  分: '十点十分', 已: '已经十点了', 仍: '仍在等', 今后: '今后要准时',
  迟: '迟了十分钟', 从: '从十点开始', 再说: '稍后再说', 曾: '曾经的时间',
  不久: '不久以前', 稍: '稍等片刻', 先: '先看时间',
});
connect('下雨', {
  一直: '一直在下雨', 快要: '快要下雨', 可能: '可能下雨', 阵雨: '阵雨',
  降水: '降水', 不止: '雨下个不止', 虽然: '虽然下雨了', 也: '今天也下雨了',
  因为: '因为下雨了', 忽然: '忽然下雨了', 常常: '这里常常下雨', 有时: '有时下雨',
  但: '但外面下雨了', 但是: '但是下雨了', 只好: '下雨了，只好等', 突然: '突然下雨了',
  刚: '刚下雨', 以及: '雨以及风', 并: '今天并没下雨', 不但: '不但下雨，还刮风',
});
connect('学习', {
  只有: '只有努力学习', 为了: '为了学习', 自学: '自学', 需要: '需要学习',
  功课: '复习功课', 一定: '一定要学习', 用心: '用心学习', 好学: '好学',
  念书: '念书', 学分: '学分', 学年: '学年', 下功夫: '下功夫',
  应该: '应该好好学习', 地: '认真地学习', 并且: '读书并且做笔记', 必须: '必须努力学习',
  越: '越学越喜欢', 刚刚: '刚刚开始学习', 总: '总在学习', 一般: '一般在这里学习',
});
connect('苹果', {
  那个: '那个苹果', 这个: '这个苹果', 没有: '没有别的水果', 少: '苹果很少',
  单: '单个苹果', 剩余: '剩余一个苹果', 只: '只有一个苹果。',
});
connect('水果', { 这些: '这些水果', 那些: '那些水果', 一点儿: '少吃一点儿', 有些: '有些水果', 挑选: '挑选水果' });
connect('水', { 饮用水: '饮用水', 液体: '液体', 口: '一口水' });
connect('笑', { 非常: '非常开心', 心里: '心里很高兴', 这么: '这么开心', 好笑: '好笑', 极为: '极为开心' });
connect('好', {
  觉得: '我觉得很好', 好好: '好好干', 这样: '这样很好', 就是: '就是这样',
  同样: '同样好', 好评: '好评', 点赞: '点赞', 认同: '认同',
  夸奖: '夸奖', 赞赏: '赞赏',
});
connect('运动', {
  经常: '经常运动', 起来: '跑起来', 继续: '继续跑', 一路: '一路跑',
  全力: '全力奔跑', 自律: '自律', 汗水: '汗水',
});
connect('我们', { 一起: '我们一起' });
connect('办公室', { 同时: '同时工作', 里头: '办公室里头' });
connect('上课', {
  点名: '点名', 师生: '师生', 学员: '学员', 选修: '选修课',
  补课: '补课', 补习: '补习', 听众: '讲课的听众',
});
connect('毕业', {
  顺利: '顺利毕业', 留学生: '留学生', 典礼: '毕业典礼', 学历: '学历',
  奖学金: '毕业时获得奖学金', 最终: '最终毕业',
});
connect('大学', { 留学: '出国留学', 学费: '学费', 就读: '就读大学' });
connect('字典', {
  意思: '什么意思', 用法: '这个词的用法', 语文: '语文', 语音: '语音',
  读音: '读音', 句子: '句子', 音节: '音节', 句: '例句',
});
connect('学校', { 入学: '入学', 升学: '升学', 初中: '初中', 附近: '学校附近' });
connect('天气', { 预报: '天气预报' });
connect('太阳', { 晴朗: '晴朗的早晨' });
connect('过年', { 明年: '明年过年', 去年: '去年过年', 亲朋好友: '亲朋好友', 前年: '前年过年', 后年: '后年过年' });
connect('妈妈', {
  母女: '母女', 深厚: '母爱深厚', 的: '妈妈的爱', 和: '妈妈和女儿',
  亲: '亲爱的妈妈', 有: '有妈妈陪着',
});
connect('安慰', { 感情: '感情很深', 泪水: '泪水', 失恋: '失恋', 伴随: '泪水伴随悲伤' });
connect('家人', { 孙女: '孙女', 子女: '子女', 儿女: '儿女' });
connect('同学', { 少年: '少年', 少儿: '少儿' });
connect('妹妹', { 一同: '一同走' });
connect('钱', {
  多少: '多少钱？', 高价: '高价', 零花钱: '零花钱', 运费: '运费',
  定价: '定价', 售价: '售价',
});
connect('爷爷', { 姥爷: '姥爷', 养老: '养老', 岁: '爷爷几岁了？' });
connect('女士', { 漂亮: '漂亮的女士' });
connect('阿姨', { 小姐: '李小姐', 女性: '女性', 女子: '女子', 大妈: '大妈' });
connect('爱情', { 情感: '情感', 好感: '好感', 老公: '老公' });
connect('父母', { 故事: '给孩子讲故事' });
connect('握手', { 相互: '相互信任', 相信: '相信对方', 相同: '目标相同', 成立: '成立合作关系', 信: '信得过对方' });
connect('说话', {
  聊天儿: '她们在聊天儿', 听说: '听说了吗', 半天: '说了半天', 怎样: '怎样说',
  口语: '口语', 言语: '言语', 可是: '可是为什么呢', 或者: '咖啡或者茶',
  能否: '能否告诉我', 好像: '她好像有话要说', 大概: '大概几点见面', 说话: '她们在说话。',
  事: '说一件事',
});
connect('会议', {
  想法: '讨论新想法', 小组: '小组开会', 召开: '召开会议', 采纳: '采纳建议',
  分工: '分工', 提供: '提供意见', 研讨: '研讨', 调研: '调研',
  指出: '指出问题', 采用: '采用这个方案', 收集: '收集数据', 负责: '负责人',
  负责人: '负责人', 采取: '采取措施', 措施: '采取措施', 流程: '工作流程',
  采集: '研究人员在采集数据', 细节: '讨论细节',
});
connect('请问', { 知道: '谁知道', 请假: '请假' });
connect('不', { 适合: '不适合', 不宜: '不宜', 没法儿: '没法儿去', 无: '无法进入', 无法: '无法进入' });
connect('支付', { 低价: '低价购买', 便宜: '很便宜', 退还: '退还', 账单: '账单', 收取: '收取费用' });
connect('房子', {
  房租: '每月房租', 租金: '房子的租金', 住址: '我的住址', 住房: '新住房',
  租: '出租房屋', 出租: '出租房屋', 房价: '房价上涨',
});
connect('买', { 二手: '二手商品' });
connect('超市', { 用品: '生活用品', 出售: '出售', 促销: '促销' });
connect('工作', { 工作日: '工作日', 参加: '参加工作', 职工: '职工', 从业: '从业' });
connect('报告', {
  销售: '销售量', 销量: '销量', 物价: '物价上涨', 大幅: '大幅增长',
  加倍: '加倍', 预计: '预计增长', 平均: '平均水平', 增强: '增强',
  占比: '占比', 总数: '总数', 总计: '总计', 进度: '进度',
  总体: '总体上升', 低于: '低于预期',
});
connect('合作', { 签名: '签名', 会见: '会见', 诚信: '诚信' });
connect('采访', { 访谈: '访谈', 进行: '进行采访' });
connect('实验室', { 理科: '理科', 物理: '物理', 试验: '试验' });
connect('电脑', {
  打开: '打开电脑', 开机: '开机', 关机: '关机', 电子书: '电子书',
  更新: '更新版本', 版本: '更新版本',
});
connect('计算机', {
  使用: '使用电脑', 应用: '应用程序', 网购: '网购', 添加: '添加好友',
  浏览: '浏览网页', 修改: '修改文件', 设置: '更改设置', 密码: '账号密码',
});
connect('手机', {
  删除: '删除短信', 充值: '充值', 话费: '话费', 留言: '留言',
  转发: '转发消息', 用: '使用手机', 台: '一台手机', 发: '发短信',
  平台: '手机平台',
});
connect('工厂', { 劳动力: '劳动力', 工序: '工序' });
connect('大自然', { 大地: '大地', 郊外: '郊外', 空地: '空地', 到处: '到处都是草' });
connect('城市', {
  中心: '城市中心', 城区: '城区', 城镇: '城镇', 本地: '本地',
  人口: '人口', 大厦: '高楼大厦', 当代: '当代城市', 发达: '经济发达',
});
connect('故乡', { 老家: '老家', 地区: '农村地区' });
connect('请', { 这里: '来这里', 入: '入口在这里', 这边: '这边请' });
connect('公路', { 路边: '路边', 路过: '路过' });
connect('开车', { 高速: '高速公路', 远离: '远离危险' });
connect('车站', { 等候: '等候', 乘客: '乘客', 换乘: '换乘', 客车: '客车' });
connect('车', { 出行: '出行' });
connect('飞机', { 空中: '空中', 天上: '在天上飞', 飞: '飞机起飞', 架: '一架飞机' });
connect('机场', { 转机: '转机' });
connect('旅游', {
  出游: '出游', 游玩: '出去游玩', 暑假: '放暑假', 休假: '休假去旅行',
  假日: '假日旅行', 旅行社: '旅行社的游客', 行程: '行程', 一路顺风: '一路顺风',
  外出: '外出旅游', 次: '一次旅行', 想: '我想去旅行。',
});
connect('月亮', { 月球: '月球', 晚安: '晚安' });
connect('米饭', { 主食: '主食', 饭: '一碗饭' });
connect('蛋糕', { 甜品: '甜品' });
connect('医院', { 出院: '出院' });
connect('担心', {
  感到: '感到担心', 难度: '难度很大', 有点儿: '有点儿担心', 痛: '头很痛',
  难以: '难以决定', 只能: '只能等',
});
connect('失望', { 白白: '白白等了一天', 败: '比赛失败了', 输: '比赛输了', 没: '我没赢。' });
connect('冬天', { 降温: '降温' });
connect('爱好', { 感兴趣: '感兴趣', 喜爱: '喜爱画画' });
connect('打招呼', { 碰见: '碰见了朋友', 遇到: '遇到朋友', 迎接: '迎接朋友' });
connect('图书馆', { 书房: '书房' });
connect('球场', { 结束: '比赛结束', 出场: '出场' });
connect('金牌', { 取得: '取得第一名', 得到: '得到奖励', 第: '第一名' });
connect('歌手', { 举行: '举行演唱会', 歌词: '歌词' });
connect('电视', { 收看: '收看电视', 节目: '电视节目' });
connect('写', {
  写作: '写作', 笔记: '记笔记', 日记: '写日记', 字: '写字',
  再: '再写一遍', 把: '把字写下来', 封: '一封信', 遍: '再写一遍',
  中: '写在中间', 才: '刚才写完', 着: '写着写着',
});
connect('医生', { 好转: '病情好转', 咳嗽: '咳嗽' });
connect('睡觉', { 睡眠: '睡眠', 做梦: '做梦' });
connect('寒冷', { 北方: '北方很冷', 气温: '气温很低' });
connect('窗户', { 外面: '窗户外面', 窗台: '窗户下的窗台', 透过: '透过窗户' });
connect('热', { 高温: '高温', 炎热: '炎热' });
connect('打扫', { 清扫: '清扫' });
connect('高', { 高于: '身高高于对方' });
connect('跑步', {
  正: '正在跑步', 摆脱: '跑步摆脱压力', 动: '动起来', 太: '跑得太快了',
  迅速: '迅速跑过去', 加快: '加快脚步', 常: '常去跑步', 更加: '跑得更加快',
});
connect('生日', { 年: '一年一次', 每: '每年的生日' });
connect('游泳', { 能: '我能游泳', 池: '游泳池', 会: '我会游泳。' });
connect('哥哥', { 与: '哥哥与弟弟' });
connect('题', { 标准: '标准答案', 难: '难题' });
connect('老师', { 就算: '就算不懂也可以问老师' });
connect('电影', { 部: '一部电影', 场: '一场电影' });

connect('步行', {
  沿: '沿着街道走', 路人: '过马路的路人', 道: '人行道', 往: '往前走',
  行走: '在街上行走', 前方: '走向前方', 离: '离家很近',
});
connect('大熊猫', { 国宝: '中国的国宝', 养: '饲养大熊猫' });
connect('衣服', { 试: '试衣服', 换: '换衣服', 件: '一件衣服' });
connect('面包', { 切: '切面包' });
connect('现金', { 张: '一张钞票' });
connect('饭馆', { 餐厅: '餐厅里' });
connect('篮球', { 得分: '投篮得分' });

const numbers: Record<string, string> = {
  零: '0', 一: '1', 二: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 九: '9',
  十: '10', 千: '1 000', 万: '10 000', 亿: '100 000 000',
};

const cues: Record<string, string> = {
  左: 'Mũi tên vàng chỉ trái', 左边: 'Bên trái là mũi tên vàng', 右: 'Mũi tên xanh chỉ phải', 右边: 'Bên phải là mũi tên xanh',
  长: 'Bút dài bên trái', 短: 'Bút ngắn bên phải',
  矮: 'Bên trái thấp hơn', 高: 'Bên phải cao hơn', 比: '她比我高。', 哥哥: 'Anh trai bên trái',
  弟弟: 'Em trai bên phải', 姐姐: 'Chị gái bên trái', 妹妹: 'Em gái bên phải',
  吧: '请你帮我吧。', 很: '我很好！', 吗: '你好吗？', 呢: '你呢？', 不客气: '不客气！',
  对不起: '对不起！', 没关系: '没关系。', 没事: '我没事！', 请: '请进！', 请问: '请问……',
  岸: 'Bờ cỏ sát mép nước', 暗示: 'Ra hiệu giữ im lặng', 案例: 'Cùng phân tích một trường hợp',
  百分点: 'Từ 5% lên 6% là tăng 1 điểm phần trăm',
};

function senseKey(key: string, level: number, meaning: string) {
  switch (key) {
    case '花':
      if (/^(?:bông )?hoa(?:$|[,; (])/iu.test(meaning)) return '花朵';
      if (/tiêu tiền|chi tiền|tốn tiền|chi tiêu/iu.test(meaning)) return '支付';
      return '';
    case '过': return /^qua|đi qua/iu.test(meaning) ? '穿过' : '';
    case '喂': return level === 1 ? '打电话' : '';
    case '别': return level === 2 ? '不要' : '告别';
    case '等': return level === 2 ? '时间' : '';
    case '过去': return level === 2 ? '穿过' : '';
    case '面': return level === 5 ? '面条儿' : '';
    case '站': return level === 3 ? '车站' : '立';
    case '乘': return level === 4 ? '乘坐' : '';
    case '支': return level === 5 ? '笔' : '';
    case '很': return '好';
    case '哪里 (哪儿)': return '哪里';
    default: return key;
  }
}

// For function words, a concrete noun in the actual sentence can provide
// context. Keep the sentence visible so it cannot be mistaken for the definition.
const exampleSubject = new RegExp([
  '应用程序|公共汽车|参加比赛|办公室|照相机|实验室|红绿灯|飞机场|运动会|电视台|图书馆|大学生|科学家|运动员|年轻人',
  '运动场|博物馆|机器人|人民币|公交车|大熊猫|电影院|火车站|出租车|自行车|教室|学校|同事|市民|医生',
  '护士|病人|工人|农民|员工|观众|教授|记者|警察|歌手|司机|乘客|游客|顾客|客人',
  '客户|老板|奶奶|爷爷|亲人|家人|父母|母亲|父亲|丈夫|夫妇|妻子|夫妻|哥哥|妈妈',
  '姐姐|弟弟|妹妹|朋友|女儿|儿子|小孩|女孩|男孩|孩子|女生|男生|老人|作业|上课',
  '读书|考试|语言|中文|汉语|比赛|运动|足球|篮球|游泳|吃饭|唱歌|照片|旅行|旅游',
  '食物|衣服|天气|下雨|手机|飞机|房间|房子|电视|电影|音乐|电脑|公司|研究|报告',
  '经济|项目|合作|建议|计划|会议|数据|文章|报纸|法律|政府|国家|环境|生产|交通',
  '开车|工作|教育|健康|新闻|污染|眼睛|感冒|跑步|胜利|礼物|批评|生气|笑容|哭了',
  '紧张|帮助|下班|惊讶|生病|着急|笑了|聊天|拍照|电话|喝水|桌上|看表|想起|流泪',
  '眼泪|读者|市区|图书|书店|书架|银行|气温|雨伞|雨水|街道|老师|工厂|火灾|农业',
  '经理|报道|学生|学习|中国|城市|奶茶|水果|公园|大学|超市|商场|担心|开心|伤心',
  '高兴|厨房|手表|卧室|医院|机场|车站|面包|包子|苹果|香蕉|牛奶|饺子|米饭|咖啡',
  '冰箱|行李|机票|护照|书包|蛋糕|生日|下雪|太阳|月亮|春天|秋天|火车|地铁|汽车',
  '词典|字典|桌子|椅子|北京|上海|海边|海洋|合同|同学|爸爸',
].join('|'));
const subjectAliases: Record<string, string> = {
  唱歌: '歌手', 公共汽车: '公交车', 飞机场: '机场', 下雪: '雪', 海边: '海', 上海: '城市', 应用程序: '计算机',
  照相机: '相机', 乘客: '公交车', 男孩: '男孩儿', 女孩: '女孩儿', 小孩: '小孩儿', 吃饭: '吃', 喝水: '喝',
  参加比赛: '比赛', 运动场: '操场', 哭了: '哭', 笑了: '笑', 桌上: '桌子', 看表: '手表', 聊天: '说话',
  流泪: '眼泪', 图书: '书', 想起: '记忆', 气温: '天气', 雨伞: '伞', 男生: '男', 女生: '女', 老板: '经理',
};

export function hskVisual(word: Pick<VocabWord, 'hanzi' | 'meaning' | 'example'>, level: number): HskVisual | undefined {
  if (!Number.isInteger(level) || level < 1 || level > 6) return;
  const key = word.hanzi.trim().normalize('NFC').replace(/\d+$/, '');
  const context = contexts.get(key);
  if (context) return context.phrase === key ? { photo: context.photo, usage: 'scene' }
    : { photo: context.photo, usage: 'example', cue: context.phrase };
  const photo = scenes.get(senseKey(key, level, word.meaning.trim().normalize('NFC')));
  if (photo) return { photo, usage: 'scene', cue: cues[key] };

  const example = word.example?.trim();
  const sentence = example && example.includes(key) && example.length <= 32 ? example : undefined;
  const number = numbers[key];
  const subject = !number && sentence?.replaceAll(key, ' ').match(exampleSubject)?.[0];
  if (subject) {
    const context = scenes.get(subjectAliases[subject] ?? subject);
    if (context) return { photo: context, usage: 'example', cue: sentence };
  }
  return studyNote(key, sentence, word.meaning);
}

const noteSource = require('../../assets/words/scenes/scene-11.png');

// Each background has an empty writing surface. A subject hint only selects
// stationery here, never the object that is supposed to illustrate a word.
function studyNote(key: string, sentence: string | undefined, meaning: string): HskVisual {
  const number = numbers[key];
  const gloss = meaning.split(/[,;（(]/)[0].trim();
  const cue = number ?? sentence ?? (gloss && gloss.length <= 34 ? gloss : key);
  const topic = key + (sentence ?? '');
  const themes: [RegExp, number][] = [
    [/年|月|日|时|周|晚|期|早|昨|今|曾|暂|久|刻|以前|以后/, 7],
    [/饭|汤|食|吃|喝|味|菜|饼|餐|米|肉|果|糖/, 14],
    [/音乐|舞|听|歌曲|声音|音量|响|录音/, 11],
    [/山|海|植物|树|自然|动物|花|环境|水|野|生长/, 4],
    [/旅游|地图|路|北|东|西|南|地区|地方|车|站|岛|世界|国家/, 12],
    [/钱|价格|费|数|量|率|减|加|倍|计算|经济|比例|平方/, 10],
    [/感情|爱情|想念|爱|亲|感动|心情|开心|希望|喜欢/, 5],
    [/技术|系统|网络|手机|科技|电脑|数字|信息|软件/, 8],
    [/试验|科学|研究|医|化学|健康|身体|病|药/, 15],
    [/工作|公司|管理|会议|计划|产品|企业|任务|单位|部门/, 9],
    [/颜色|画|艺术|形状|设计|色彩/, 6],
    [/诗|文化|传统|历史|字|语言|文学/, 13],
    [/学习|老师|同学|学生|学校|课|教育|考试/, 1],
  ];
  const neutral = [0, 2, 3];
  const index = number ? 10 : themes.find(([pattern]) => pattern.test(topic))?.[1]
    ?? neutral[key.charCodeAt(0) % neutral.length] ?? 0;
  return { photo: { source: noteSource, columns: 4, index, caption: meaning }, usage: 'board', cue };
}
