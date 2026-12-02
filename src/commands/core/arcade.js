const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const eco = require('../../database/economy');
const gzw = require('../../config/core');

const symbols = [
  { name: 'Bầu', value: 'bau', emoji: '🎃' },
  { name: 'Cua', value: 'cua', emoji: '🦀' },
  { name: 'Tôm', value: 'tom', emoji: '🦐' },
  { name: 'Cá', value: 'ca', emoji: '🐟' },
  { name: 'Gà', value: 'ga', emoji: '🐓' },
  { name: 'Hươu', value: 'huou', emoji: '🦌' }
];

module.exports = {
  group: 'GZW CORE',
  cooldown: 3,
  data: new SlashCommandBuilder()
    .setName('arcade')
    .setDescription('Chơi game giải trí bằng tiền ảo')
    .addSubcommand((sub) => sub.setName('bau-cua').setDescription('Dự đoán 1 trong 6 linh vật')
      .addStringOption((option) => option.setName('linh-vat').setDescription('Linh vật bạn chọn').setRequired(true).addChoices(...symbols)))
    .addSubcommand((sub) => sub.setName('mine').setDescription('Chọn ô an toàn; 1 ô chứa mìn')
      .addIntegerOption((option) => option.setName('o').setDescription('Chọn ô từ 1 đến 9').setRequired(true).setMinValue(1).setMaxValue(9)))
    .addSubcommand((sub) => sub.setName('tower').setDescription('Leo tháp, chọn tầng để tiếp tục'))
    .addSubcommand((sub) => sub.setName('horse').setDescription('Đua ngựa dự đoán con thắng')
      .addIntegerOption((option) => option.setName('ngua').setDescription('Số ngựa').setRequired(true).addChoices({ name: 'Ngựa 1', value: 1 }, { name: 'Ngựa 2', value: 2 }, { name: 'Ngựa 3', value: 3 })))
    .addSubcommand((sub) => sub.setName('boss').setDescription('Đánh boss ngẫu nhiên nhận thưởng')),

  async execute(interaction) {
    const guildId = interaction.guildId;
    const userId = interaction.user.id;
    const sub = interaction.options.getSubcommand();
    let title;
    let description;
    let reward = 0;

    if (sub === 'bau-cua') {
      title = '🎲 Bầu cua';
      const pick = interaction.options.getString('linh-vat');
      const chosen = symbols.find((item) => item.value === pick);
      const rolled = symbols[Math.floor(Math.random() * symbols.length)];
      const win = rolled.value === pick;
      if (win) reward = 40;
      description = `Bạn chọn ${chosen.emoji} **${chosen.name}**. Kết quả: ${rolled.emoji} **${rolled.name}**. ${win ? 'Bạn thắng!' : 'Chúc may mắn lần sau.'}`;
    } else if (sub === 'mine') {
      title = '💣 Dò mìn';
      const bomb = Math.floor(Math.random() * 9) + 1;
      const pick = interaction.options.getInteger('o');
      if (pick !== bomb) reward = 35;
      description = `Bot chọn ô **${bomb}** làm mìn. Lượt mò ngẫu nhiên của bạn rơi vào ô **${pick}**. ${pick !== bomb ? 'Tránh mìn thành công!' : 'Đạp phải mìn!'}`;
    } else if (sub === 'tower') {
      title = '🗼 Leo tháp';
      const height = 1 + Math.floor(Math.random() * 8);
      const survived = Math.random() > 0.35;
      reward = survived ? 20 * height : 10;
      description = survived
        ? `Bạn leo được **${height}/8 tầng** và giữ vững đến đỉnh nhánh!`
        : `Bạn leo được **${height}/8 tầng** rồi rơi ở tầng kế tiếp. Đừng bỏ cuộc!`;
    } else if (sub === 'horse') {
      title = '🐎 Đua ngựa';
      const pick = interaction.options.getInteger('ngua');
      const winner = 1 + Math.floor(Math.random() * 3);
      if (pick === winner) reward = 50;
      description = `Bạn chọn Ngựa **${pick}**. Ngựa **${winner}** về nhất. ${pick === winner ? 'Chiến thắng!' : 'Ngựa khác đã bứt tốc trước.'}`;
    } else {
      title = '🐲 Đánh boss';
      const damage = 30 + Math.floor(Math.random() * 71);
      const win = damage >= 75;
      reward = win ? 80 : 15;
      description = `Phe bạn gây **${damage} sát thương** lên Boss. ${win ? 'Boss bị đánh bại!' : 'Boss còn máu; lần sau mạnh hơn nhé.'}`;
    }

    if (reward > 0) {
      eco.addCoins(guildId, userId, reward, 'arcade', sub, `arcade:${sub}:${Date.now()}:${userId}`);
    }
    const wallet = eco.getWallet(guildId, userId);
    const embed = new EmbedBuilder().setColor(gzw.brandColor).setTitle(title).setDescription(description)
      .addFields({ name: 'Thưởng', value: reward ? `+${reward} tiền ảo` : 'Không có thưởng', inline: true }, { name: 'Số dư', value: `${wallet.balance.toLocaleString('vi-VN')} tiền ảo`, inline: true });
    return interaction.reply({ embeds: [embed] });
  }
};
