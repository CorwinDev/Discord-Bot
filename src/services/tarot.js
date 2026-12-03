const crypto = require('crypto');

const IMAGE_BASE = 'https://raw.githubusercontent.com/seven102161/elaine-tarot-cards/main/cards';

const majors = [
  ['ar00', 'Kẻ Khờ', 'Khởi đầu, tự do, tin tưởng', 'Bốc đồng, do dự, thiếu chuẩn bị'],
  ['ar01', 'Nhà Ảo Thuật', 'Sáng tạo, kỹ năng, hành động', 'Dối trá, lúng túng, năng lượng phân tán'],
  ['ar02', 'Nữ Tư Tế', 'Trực giác, bí mật, trí tuệ nội tâm', 'Bị che khuất, lạnh nhạt, thiếu tin tưởng bản thân'],
  ['ar03', 'Nữ Hoàng', 'Dưỡng nuôi, sáng tạo, sung túc', 'Phụ thuộc, trì trệ, thiếu tự chăm sóc'],
  ['ar04', 'Hoàng Đế', 'Quyền lực, kỷ luật, ổn định', 'Cứng nhắc, độc đoán, mất kiểm soát'],
  ['ar05', 'Giáo Hoàng', 'Truyền thống, học hỏi, định hướng', 'Phản kháng, thay đổi cách nhìn, tự tìm con đường'],
  ['ar06', 'Người Yêu', 'Tình yêu, hòa hợp, lựa chọn', 'Mất cân bằng, quyết định sai, rạn nứt'],
  ['ar07', 'Cỗ Xe', 'Chiến thắng, ý chí, kiểm soát', 'Mất phương hướng, xung đột, quá hung hăng'],
  ['ar08', 'Sức Mạnh', 'Dũng cảm, kiên nhẫn, lòng trắc ẩn', 'Nghi ngờ bản thân, nhút nhát, sợ hãi'],
  ['ar09', 'Ẩn Sĩ', 'Nội quan, tự tìm hiểu, trí tuệ', 'Cô lập, né tránh giúp đỡ, lạc lối'],
  ['ar10', 'Bánh Xe Số Mệnh', 'Thay đổi, cơ hội, chu kỳ', 'Trì hoãn, phản kháng thay đổi, vận xui'],
  ['ar11', 'Công Lý', 'Công bằng, thật thà, quả báo', 'Thiên lệch, bất công, né tránh trách nhiệm'],
  ['ar12', 'Người Treo Ngược', 'Chờ đợi, góc nhìn mới, buông bỏ', 'Trì hoãn vô ích, hy sinh sai, cố chấp'],
  ['ar13', 'Thần Chết', 'Kết thúc, chuyển hóa, tái sinh', 'Bám víu quá khứ, thay đổi bị trì hoãn'],
  ['ar14', 'Tiết Độ', 'Cân bằng, kiên nhẫn, hòa hợp', 'Mất cân bằng, cực đoan, mệt mỏi'],
  ['ar15', 'Con Quỷ', 'Ham muốn, cám dỗ, ràng buộc', 'Thoát khỏi xiềng xích, tỉnh thức, đối diện'],
  ['ar16', 'Tòa Tháp', 'Thay đổi đột ngột, thức tỉnh, giải phóng', 'Tránh né bùng nổ, xây lại chậm'],
  ['ar17', 'Ngôi Sao', 'Hy vọng, cảm hứng, chữa lành', 'Bi quan, mất niềm tin, thất vọng'],
  ['ar18', 'Mặt Trăng', 'Trực giác, tiềm thức, điều chưa rõ', 'Sợ hãi lộ ra, nhìn rõ, bình tĩnh'],
  ['ar19', 'Mặt Trời', 'Niềm vui, thành công, năng lượng', 'Thành công chậm, vui vẻ tạm lắng'],
  ['ar20', 'Phán Xét', 'Tỉnh thức, hồi sinh, gọi mời', 'Tự nghi ngờ, bỏ qua tiếng nói nội tâm'],
  ['ar21', 'Thế Giới', 'Hoàn thành, viên mãn, đỉnh cao', 'Chưa khép lại, trì hoãn, thiếu closure']
].map(([code, name, upright, reversed]) => ({
  code, name, upright, reversed, imageUrl: `${IMAGE_BASE}/${code}.jpg`
}));

const suits = [
  { code: 'wa', name: 'Quyền trượng', element: 'Hành động, tham vọng và sáng tạo',
    upright: 'thể hiện động lực, nhiệt huyết và ý chí bắt đầu', reversed: 'cho thấy trì hoãn, kiệt sức hoặc thiếu định hướng' },
  { code: 'cu', name: 'Cốc', element: 'Cảm xúc, tình cảm và trực giác',
    upright: 'thể hiện sự kết nối, cảm xúc và sự nuôi dưỡng', reversed: 'cho thấy cảm xúc hỗn loạn, tránh né hoặc cạn kiệt' },
  { code: 'pe', name: 'Tiền xu', element: 'Tài chính, công việc và đời sống vật chất',
    upright: 'thể hiện nền tảng, tài nguyên và tiến bộ thực tế', reversed: 'cho thấy bất ổn, lãng phí hoặc chăm sóc thiếu bản thân' },
  { code: 'sw', name: 'Kiếm', element: 'Suy nghĩ, giao tiếp và quyết định',
    upright: 'thể hiện sự rõ ràng, phân tích và hành động qua lý trí', reversed: 'cho thấy nhầm lẫn, lo âu, tranh cãi hoặc nói thiếu chừng mực' }
];

const ranks = [
  ['ac', 'Ace', 'một khởi đầu mới'],
  ['02', 'Hai', 'cân bằng lựa chọn'],
  ['03', 'Ba', 'bùng nổ kết quả'],
  ['04', 'Bốn', 'ổn định nền tảng'],
  ['05', 'Năm', 'xung đột và thử thách'],
  ['06', 'Sáu', 'hòa giải và tiến về phía trước'],
  ['07', 'Bảy', 'kiểm tra chiến lược'],
  ['08', 'Tám', 'tập trung và rèn luyện'],
  ['09', 'Chín', 'đạt được phẩm chất riêng'],
  ['10', 'Mười', 'hoàn tất chu kỳ'],
  ['pa', 'Tỳ nữ', 'tin nhắn, học hỏi và cơ hội mới'],
  ['kn', 'Hiệp sĩ', 'chủ động, di chuyển và theo đuổi'],
  ['qu', 'Hậu', 'nuôi dưỡng, cảm nhận và trưởng thành'],
  ['ki', 'Vua', 'lãnh đạo, kết quả và kiểm soát']
];

const minors = suits.flatMap((suit) => ranks.map(([code, rankName, rankMeaning]) => {
  const rankLabel = rankName === 'Ace' ? 'Át' : rankName;
  const name = `${suit.name} ${rankLabel}`;
  return {
    code: `${suit.code}${code}`,
    name,
    upright: `${rankMeaning}; ${suit.upright}.`,
    reversed: `${rankMeaning} đang bị nghịch chuyển; ${suit.reversed}.`,
    imageUrl: `${IMAGE_BASE}/${suit.code}${code}.jpg`
  };
}));

const cards = [...majors, ...minors];

function shuffleCards(randomInt = (max) => crypto.randomInt(max)) {
  const deck = [...cards];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function drawCards(count, randomInt = (max) => crypto.randomInt(max)) {
  return shuffleCards(randomInt).slice(0, count).map((card) => {
    const reversed = randomInt(100) < 28;
    return { ...card, reversed, meaning: reversed ? card.reversed : card.upright };
  });
}

module.exports = { cards, majors, minors, drawCards };
