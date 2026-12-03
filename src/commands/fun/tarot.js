const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const core = require('../../config/core');
const { drawCards } = require('../../services/tarot');

const POSITIONS = {
  single: ['Thông điệp hôm nay'],
  three: ['Quá khứ', 'Hiện tại', 'Tương lai']
};

module.exports = {
  group: 'Giải trí',
  cooldown: 5,
  data: new SlashCommandBuilder()
    .setName('tarot')
    .setDescription('Rút bài Tarot Rider-Waite-Smith')
    .addSubcommand((subcommand) => subcommand
      .setName('single')
      .setDescription('Rút một lá bài cho câu hỏi hoặc tình huống')
      .addStringOption((option) => option.setName('cau-hoi').setDescription('Câu hỏi hoặc chủ đề').setMaxLength(200)))
    .addSubcommand((subcommand) => subcommand
      .setName('three')
      .setDescription('Trải bài ba lá: quá khứ - hiện tại - tương lai')
      .addStringOption((option) => option.setName('cau-hoi').setDescription('Câu hỏi hoặc chủ đề').setMaxLength(200))),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    const question = interaction.options.getString('cau-hoi')?.trim();
    const count = subcommand === 'three' ? 3 : 1;
    const positions = POSITIONS[subcommand];
    const draws = drawCards(count);

    const summary = new EmbedBuilder()
      .setColor(core.brandColor)
      .setTitle(subcommand === 'three' ? '🔮 Tarot — Quá khứ · Hiện tại · Tương lai' : '🔮 Tarot — Lá bài dành cho bạn')
      .setDescription(question ? `**Câu hỏi:** ${question}` : 'Hãy xem thông điệp phía dưới như một góc nhìn để tự suy ngẫm.')
      .setFooter({ text: 'Tarot chỉ mang tính biểu tượng và giải trí; không thay thế quyết định chuyên môn.' });

    if (count === 1) {
      const [draw] = draws;
      summary
        .addFields(
          { name: positions[0], value: `**${draw.name}** — ${draw.reversed ? 'Ngược chiều' : 'Thuận chiều'}` },
          { name: 'Thông điệp', value: draw.meaning }
        )
        .setThumbnail(draw.imageUrl);
      return interaction.reply({ embeds: [summary] });
    }

    const embeds = draws.map((draw, index) => new EmbedBuilder()
      .setColor(core.brandColor)
      .setTitle(`${positions[index]} · ${draw.name}`)
      .setDescription(`**${draw.reversed ? 'Ngược chiều' : 'Thuận chiều'}**\n${draw.meaning}`)
      .setImage(draw.imageUrl));

    return interaction.reply({ embeds: [summary, ...embeds] });
  }
};
