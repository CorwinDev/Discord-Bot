const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const db = require('../../database/db');
const core = require('../../config/core');

const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

module.exports = {
  group: 'Cộng đồng',
  cooldown: 5,
  data: new SlashCommandBuilder()
    .setName('birthday')
    .setDescription('Quản lý sinh nhật trong server')
    .setDMPermission(false)
    .addSubcommand((subcommand) => subcommand
      .setName('set')
      .setDescription('Đặt ngày sinh; năm sinh là tùy chọn')
      .addIntegerOption((option) => option.setName('ngay').setDescription('Ngày').setRequired(true).setMinValue(1).setMaxValue(31))
      .addIntegerOption((option) => option.setName('thang').setDescription('Tháng').setRequired(true).setMinValue(1).setMaxValue(12))
      .addIntegerOption((option) => option.setName('nam').setDescription('Năm sinh (tùy chọn)').setMinValue(1900).setMaxValue(new Date().getFullYear())))
    .addSubcommand((subcommand) => subcommand
      .setName('remove')
      .setDescription('Xoá ngày sinh đã đặt'))
    .addSubcommand((subcommand) => subcommand
      .setName('upcoming')
      .setDescription('Sinh nhật sắp tới trong server')
      .addIntegerOption((option) => option.setName('gioi-han').setDescription('Số người hiển thị').setMinValue(1).setMaxValue(25)))
    .addSubcommand((subcommand) => subcommand
      .setName('list')
      .setDescription('Danh sách sinh nhật trong server')
      .addIntegerOption((option) => option.setName('thang').setDescription('Lọc theo tháng').setMinValue(1).setMaxValue(12))
      .addIntegerOption((option) => option.setName('gioi-han').setDescription('Số người hiển thị (tối đa 25)').setMinValue(1).setMaxValue(25)))
    .addSubcommand((subcommand) => subcommand
      .setName('show')
      .setDescription('Xem sinh nhật của thành viên')
      .addUserOption((option) => option.setName('nguoi').setDescription('Thành viên cần xem'))),

  async execute(interaction) {
    const guildId = interaction.guild.id;
    const userId = interaction.user.id;
    const subcommand = interaction.options.getSubcommand();

    if (subcommand === 'set') {
      const day = interaction.options.getInteger('ngay');
      const month = interaction.options.getInteger('thang');
      const year = interaction.options.getInteger('nam');
      if (day > DAYS[month - 1]) {
        return interaction.reply({ content: '❌ Ngày không hợp lệ với tháng đã chọn.', ephemeral: true });
      }
      if (year) {
        const birthDate = new Date(Date.UTC(year, month - 1, day));
        if (birthDate.getUTCFullYear() !== year || birthDate.getUTCMonth() !== month - 1 || birthDate.getUTCDate() !== day) {
          return interaction.reply({ content: '❌ Ngày sinh không hợp lệ với năm đã chọn.', ephemeral: true });
        }
        if (birthDate.getTime() >= Date.now()) {
          return interaction.reply({ content: '❌ Năm sinh phải trước thời điểm hiện tại.', ephemeral: true });
        }
      }
      db.prepare(`INSERT INTO birthdays (guildId, userId, day, month, year, lastAnnouncedYear)
        VALUES (?, ?, ?, ?, ?, 0)
        ON CONFLICT (guildId, userId) DO UPDATE SET
          day = excluded.day, month = excluded.month, year = excluded.year, lastAnnouncedYear = 0`)
        .run(guildId, userId, day, month, year);
      return interaction.reply({
        content: `🎂 Đã lưu sinh nhật của bạn: **${day}/${month}${year ? `/${year}` : ''}**.`,
        ephemeral: true
      });
    }

    if (subcommand === 'remove') {
      const removed = db.prepare('DELETE FROM birthdays WHERE guildId = ? AND userId = ?')
        .run(guildId, userId).changes;
      return interaction.reply({
        content: removed ? '✅ Đã xoá ngày sinh của bạn.' : 'ℹ️ Bạn chưa đặt sinh nhật.',
        ephemeral: true
      });
    }

    const now = new Date(Date.now() + core.utcOffsetHours * 3600000);
    const today = (now.getUTCMonth() + 1) * 100 + now.getUTCDate();
    const allRows = db.prepare('SELECT * FROM birthdays WHERE guildId = ?').all(guildId);

    if (subcommand === 'show') {
      const target = interaction.options.getUser('nguoi') || interaction.user;
      const row = allRows.find((item) => item.userId === target.id);
      if (!row) {
        return interaction.reply({ content: `${target} chưa đặt sinh nhật.`, ephemeral: true, allowedMentions: { parse: [] } });
      }
      let detail = `${row.day}/${row.month}`;
      if (row.year) {
        const age = now.getUTCFullYear() - row.year - (row.month * 100 + row.day > today ? 1 : 0);
        detail += `/${row.year} — **${age} tuổi**`;
      }
      return interaction.reply({
        content: `🎂 **Sinh nhật ${target}:** ${detail}`,
        ephemeral: true,
        allowedMentions: { parse: [] }
      });
    }

    if (subcommand === 'list') {
      const month = interaction.options.getInteger('thang');
      const matchingRows = allRows
        .filter((row) => !month || row.month === month)
        .sort((a, b) => a.month - b.month || a.day - b.day || a.userId.localeCompare(b.userId));
      if (!matchingRows.length) return interaction.reply({ content: 'Chưa có sinh nhật phù hợp.', ephemeral: true });
      const limit = interaction.options.getInteger('gioi-han') || 25;
      const rows = matchingRows.slice(0, limit);
      const embed = new EmbedBuilder().setColor(core.brandColor)
        .setTitle(month ? `🎂 Sinh nhật tháng ${month}` : '🎂 Danh sách sinh nhật')
        .setDescription(rows.map((row) => `• <@${row.userId}> — ${row.day}/${row.month}${row.year ? `/${row.year}` : ''}`).join('\n'));
      if (matchingRows.length > rows.length) {
        embed.setFooter({ text: `Đang hiển thị ${rows.length}/${matchingRows.length}. Dùng gioi-han để xem thêm (tối đa 25).` });
      }
      return interaction.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
    }

    const limit = interaction.options.getInteger('gioi-han') || 10;
    const rows = allRows
      .map((row) => ({ ...row, key: row.month * 100 + row.day }))
      .map((row) => ({ ...row, order: row.key >= today ? row.key : row.key + 1300 }))
      .sort((a, b) => a.order - b.order)
      .slice(0, limit);
    const embed = new EmbedBuilder().setColor(core.brandColor).setTitle('🎂 Sinh nhật sắp tới')
      .setDescription(rows.length
        ? rows.map((row) => `• <@${row.userId}> — ${row.day}/${row.month}${row.year ? `/${row.year}` : ''}`).join('\n')
        : 'Chưa có ai đặt sinh nhật.');
    return interaction.reply({ embeds: [embed], ephemeral: true, allowedMentions: { parse: [] } });
  }
};
