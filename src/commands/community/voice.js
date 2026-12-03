const { SlashCommandBuilder, ChannelType } = require('discord.js');
const db = require('../../database/db');

module.exports = {
  group: 'Cộng đồng',
  cooldown: 3,
  data: new SlashCommandBuilder()
    .setName('voice')
    .setDescription('Theo dõi hoạt động voice/Zoom/meeting')
    .setDMPermission(false)
    .addSubcommand((subcommand) => subcommand
      .setName('watch')
      .setDescription('DM cho tôi khi có người vào phòng voice được theo dõi')
      .addChannelOption((option) => option.setName('kenh').setDescription('Phòng voice hoặc Stage').setRequired(true)
        .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)))
    .addSubcommand((subcommand) => subcommand
      .setName('unwatch')
      .setDescription('Ngừng theo dõi phòng voice')
      .addChannelOption((option) => option.setName('kenh').setDescription('Phòng voice hoặc Stage').setRequired(true)
        .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice)))
    .addSubcommand((subcommand) => subcommand
      .setName('list')
      .setDescription('Xem các phòng voice đang theo dõi')),

  async execute(interaction) {
    const subcommand = interaction.options.getSubcommand();
    if (subcommand === 'list') {
      const rows = db.prepare('SELECT channelId FROM voice_channel_watches WHERE guildId = ? AND userId = ?')
        .all(interaction.guildId, interaction.user.id);
      const channels = rows.map((row) => interaction.guild.channels.cache.get(row.channelId))
        .filter(Boolean);
      return interaction.reply({
        content: channels.length ? `🔔 Đang theo dõi:\n${channels.map((channel) => `• ${channel}`).join('\n')}` : 'Bạn chưa theo dõi phòng voice nào.',
        ephemeral: true
      });
    }

    const channel = interaction.options.getChannel('kenh');
    if (subcommand === 'watch') {
      const result = db.prepare(`INSERT OR IGNORE INTO voice_channel_watches (guildId, userId, channelId, createdAt)
        VALUES (?, ?, ?, ?)`).run(interaction.guildId, interaction.user.id, channel.id, Date.now());
      return interaction.reply({
        content: result.changes ? `🔔 Đã theo dõi ${channel}; bot sẽ gửi DM khi có người tham gia.` : `Bạn đã theo dõi ${channel} rồi.`,
        ephemeral: true
      });
    }

    const removed = db.prepare('DELETE FROM voice_channel_watches WHERE guildId = ? AND userId = ? AND channelId = ?')
      .run(interaction.guildId, interaction.user.id, channel.id).changes;
    return interaction.reply({
      content: removed ? `Đã ngừng theo dõi ${channel}.` : `Bạn chưa theo dõi ${channel}.`,
      ephemeral: true
    });
  }
};
