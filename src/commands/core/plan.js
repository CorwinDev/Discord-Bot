const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const plans = require('../../services/dailyPlans');
const eco = require('../../database/economy');

module.exports = {
  group: 'Tiện ích',
  cooldown: 3,
  data: new SlashCommandBuilder()
    .setName('plan')
    .setDescription('Quản lý kế hoạch và check-in trong ngày')
    .setDMPermission(false)
    .addSubcommand((sub) => sub.setName('add').setDescription('Thêm việc hôm nay')
      .addStringOption((option) => option.setName('noidung').setDescription('Công việc cần làm').setRequired(true).setMinLength(2).setMaxLength(150))
      .addStringOption((option) => option.setName('gio').setDescription('Khung giờ, ví dụ 21:30').setRequired(false).setMaxLength(5)))
    .addSubcommand((sub) => sub.setName('list').setDescription('Xem kế hoạch hôm nay'))
    .addSubcommand((sub) => sub.setName('done').setDescription('Check-in hoàn thành công việc')
      .addStringOption((option) => option.setName('noidung').setDescription('Nội dung công việc đã hoàn thành').setRequired(true).setMinLength(2).setMaxLength(150))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'add') {
      const title = interaction.options.getString('noidung').trim();
      const timeSlot = interaction.options.getString('gio')?.trim() || null;
      if (timeSlot && !/^([01]\d|2[0-3]):[0-5]\d$/.test(timeSlot)) {
        return interaction.reply({ content: 'Giờ không hợp lệ. Dùng định dạng 24 giờ, ví dụ `21:30`.', flags: MessageFlags.Ephemeral });
      }
      plans.addPlan(interaction.guildId, interaction.user.id, title, timeSlot);
      await eco.progressQuests(interaction.guildId, interaction.user.id, 'plan', 1);
      return interaction.reply({
        content: `✅ Đã thêm: **${title}**${timeSlot ? ` · ${timeSlot}` : ''}. Bot sẽ nhắc${timeSlot ? ` vào khung giờ` : ' và check-in buổi tối'}.`,
        flags: MessageFlags.Ephemeral
      });
    }

    if (sub === 'done') {
      const title = interaction.options.getString('noidung').trim();
      const changed = plans.completePlan(interaction.guildId, interaction.user.id, title);
      return interaction.reply({
        content: changed ? `🌟 Check-in thành công: **${title}**.` : 'Không tìm thấy công việc đang chờ với nội dung này.',
        flags: MessageFlags.Ephemeral
      });
    }

    const rows = plans.listPlans(interaction.guildId, interaction.user.id);
    const embed = new EmbedBuilder().setColor(0x31a89c).setTitle('📋 Kế hoạch hôm nay')
      .setDescription(rows.length
        ? rows.map((row) => `${row.status === 'done' ? '✅' : '▫️'} ${row.timeSlot ? `**${row.timeSlot}** · ` : ''}${row.title}${row.status === 'missed' ? ' · chưa hoàn thành' : ''}`).join('\n')
        : 'Hôm nay chưa có công việc. Dùng `/plan add` để bắt đầu.');
    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }
};
