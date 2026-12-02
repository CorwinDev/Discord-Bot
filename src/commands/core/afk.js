const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const db = require('../../database/db');

module.exports = {
  group: 'Tiện ích',
  cooldown: 3,
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription('Đặt hoặc dọn trạng thái không trực tuyến')
    .addSubcommand((sub) => sub.setName('set').setDescription('Đánh dấu bạn đang AFK')
      .addStringOption((option) => option.setName('ly-do').setDescription('Lý do AFK').setRequired(false).setMaxLength(100)))
    .addSubcommand((sub) => sub.setName('clear').setDescription('Thông báo bạn đã trở lại'))
    .addSubcommand((sub) => sub.setName('status').setDescription('Xem trạng thái AFK của bạn')),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    if (sub === 'clear') {
      const changed = db.prepare('DELETE FROM afk_states WHERE guildId = ? AND userId = ?')
        .run(interaction.guildId, interaction.user.id).changes;
      return interaction.reply({ content: changed ? '✅ Bạn đã trở lại!' : 'Bạn không đang AFK.', flags: MessageFlags.Ephemeral });
    }
    if (sub === 'status') {
      const row = db.prepare('SELECT * FROM afk_states WHERE guildId = ? AND userId = ?')
        .get(interaction.guildId, interaction.user.id);
      return interaction.reply({ content: row ? `Bạn đang AFK${row.message ? `: **${row.message}**` : ''}.` : 'Bạn không đang AFK.', flags: MessageFlags.Ephemeral });
    }

    const message = interaction.options.getString('ly-do')?.trim() || null;
    db.prepare(`INSERT INTO afk_states (guildId, userId, message, startedAt) VALUES (?, ?, ?, ?)
      ON CONFLICT(guildId, userId) DO UPDATE SET message=excluded.message, startedAt=excluded.startedAt`)
      .run(interaction.guildId, interaction.user.id, message, Date.now());
    return interaction.reply({ content: `🌙 Đã đặt AFK${message ? `: **${message}**` : ''}. Gửi tin nhắn khi quay lại để bot thông báo.`, flags: MessageFlags.Ephemeral });
  }
};
