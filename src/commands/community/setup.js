const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const db = require('../../database/db');
const { postSetupPanel } = require('../../services/werewolf');

function canPost(channel, member) {
  if (!channel?.isTextBased()) return false;
  return channel.permissionsFor(member)?.has([
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.EmbedLinks
  ]) === true;
}

module.exports = {
  group: 'Cộng đồng (Quản trị)',
  cooldown: 5,
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Cấu hình các kênh cộng đồng')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand((subcommand) => subcommand.setName('social').setDescription('Cấu hình kênh confession và ghép đôi')
      .addChannelOption((option) => option.setName('confession-channel').setDescription('Kênh nhận confession').setRequired(true).addChannelTypes(ChannelType.GuildText))
      .addChannelOption((option) => option.setName('tinder-channel').setDescription('Kênh dùng /social discover').setRequired(true).addChannelTypes(ChannelType.GuildText))
      .addChannelOption((option) => option.setName('feedback-channel').setDescription('Kênh nhận feedback (tùy chọn)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((subcommand) => subcommand.setName('werewolf').setDescription('Đăng bảng tạo game Ma Sói')
      .addChannelOption((option) => option.setName('kenh').setDescription('Kênh bảng Ma Sói').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((subcommand) => subcommand.setName('birthday').setDescription('Cấu hình kênh gửi lời chúc sinh nhật')
      .addChannelOption((option) => option.setName('kenh').setDescription('Kênh sinh nhật').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((subcommand) => subcommand.setName('boost').setDescription('Cấu hình kênh thông báo Boost/Unboost')
      .addChannelOption((option) => option.setName('kenh').setDescription('Kênh nhận thông báo Boost').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((subcommand) => subcommand.setName('voice').setDescription('Cấu hình thông báo voice và Zoom/meeting')
      .addChannelOption((option) => option.setName('kenh').setDescription('Kênh nhận thông báo').setRequired(true).addChannelTypes(ChannelType.GuildText))
      .addBooleanOption((option) => option.setName('vao').setDescription('Thông báo khi vào voice').setRequired(false))
      .addBooleanOption((option) => option.setName('roi').setDescription('Thông báo khi rời voice').setRequired(false))
      .addBooleanOption((option) => option.setName('chuyen').setDescription('Thông báo khi chuyển phòng').setRequired(false))
      .addBooleanOption((option) => option.setName('video').setDescription('Thông báo khi bật camera').setRequired(false))
      .addBooleanOption((option) => option.setName('live').setDescription('Thông báo khi bật livestream').setRequired(false))),

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ content: 'Bạn cần quyền Quản lý máy chủ để dùng lệnh setup.', flags: MessageFlags.Ephemeral });
    }

    const subcommand = interaction.options.getSubcommand();
    if (subcommand === 'voice') {
      const channel = interaction.options.getChannel('kenh');
      const me = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
      const permissions = me && channel.permissionsFor(me);
      if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
        return interaction.reply({ content: 'Bot cần View Channel, Send Messages và Embed Links trong kênh thông báo voice.', flags: MessageFlags.Ephemeral });
      }
      const join = interaction.options.getBoolean('vao') ?? true;
      const leave = interaction.options.getBoolean('roi') ?? true;
      const switchChannel = interaction.options.getBoolean('chuyen') ?? true;
      const video = interaction.options.getBoolean('video') ?? true;
      const stream = interaction.options.getBoolean('live') ?? true;
      db.prepare(`INSERT INTO voice_notify_settings
        (guildId, channelId, notifyJoin, notifyLeave, notifySwitch, notifyVideo, notifyStream, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(guildId) DO UPDATE SET channelId = excluded.channelId,
          notifyJoin = excluded.notifyJoin, notifyLeave = excluded.notifyLeave,
          notifySwitch = excluded.notifySwitch, notifyVideo = excluded.notifyVideo,
          notifyStream = excluded.notifyStream, updatedAt = excluded.updatedAt`)
        .run(interaction.guildId, channel.id, join ? 1 : 0, leave ? 1 : 0, switchChannel ? 1 : 0, video ? 1 : 0, stream ? 1 : 0, Date.now());
      return interaction.reply({ content: `✅ Đã cấu hình theo dõi voice tại ${channel}.`, flags: MessageFlags.Ephemeral });
    }
    if (subcommand === 'birthday') {
      const channel = interaction.options.getChannel('kenh');
      const me = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
      const permissions = me && channel.permissionsFor(me);
      if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
        return interaction.reply({ content: 'Bot cần View Channel, Send Messages và Embed Links trong kênh sinh nhật.', flags: MessageFlags.Ephemeral });
      }
      db.prepare(`INSERT INTO guild_settings (guildId, birthdayChannelId)
        VALUES (?, ?)
        ON CONFLICT(guildId) DO UPDATE SET birthdayChannelId = excluded.birthdayChannelId`)
        .run(interaction.guildId, channel.id);
      return interaction.reply({ content: `✅ Đã cấu hình kênh sinh nhật tại ${channel}.`, flags: MessageFlags.Ephemeral });
    }
    if (subcommand === 'boost') {
      const channel = interaction.options.getChannel('kenh');
      const me = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
      if (!me) return interaction.reply({ content: 'Bot chưa tải được thông tin thành viên trong server.', flags: MessageFlags.Ephemeral });
      if (!channel?.isTextBased() || !channel.permissionsFor(me)?.has([
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles
      ])) {
        return interaction.reply({ content: 'Bot cần View Channel, Send Messages, Embed Links và Attach Files trong kênh thông báo Boost.', flags: MessageFlags.Ephemeral });
      }
      db.prepare(`INSERT INTO guild_settings (guildId, boostChannelId)
        VALUES (?, ?)
        ON CONFLICT(guildId) DO UPDATE SET boostChannelId = excluded.boostChannelId`)
        .run(interaction.guildId, channel.id);
      return interaction.reply({ content: `✅ Đã cấu hình thông báo Boost/Unboost tại ${channel}.`, flags: MessageFlags.Ephemeral });
    }
    if (subcommand === 'werewolf') {
      const channel = interaction.options.getChannel('kenh');
      const me = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
      const permissions = me && channel.permissionsFor(me);
      if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
        return interaction.reply({ content: 'Bot cần View Channel, Send Messages và Embed Links trong kênh đã chọn.', flags: MessageFlags.Ephemeral });
      }
      db.prepare(`INSERT INTO werewolf_settings (guildId, channelId, updatedAt) VALUES (?, ?, ?)
        ON CONFLICT (guildId) DO UPDATE SET channelId = excluded.channelId, updatedAt = excluded.updatedAt`)
        .run(interaction.guildId, channel.id, Date.now());
      await postSetupPanel(interaction.guild, channel);
      return interaction.reply({ content: `✅ Đã cấu hình bảng Ma Sói tại ${channel}.`, flags: MessageFlags.Ephemeral });
    }
    if (subcommand !== 'social') return interaction.reply({ content: 'Subcommand không hợp lệ.', flags: MessageFlags.Ephemeral });
    const me = interaction.guild.members.me || await interaction.guild.members.fetchMe().catch(() => null);
    if (!me) return interaction.reply({ content: 'Bot chưa tải được thông tin thành viên trong server.', flags: MessageFlags.Ephemeral });
    const confessionChannel = interaction.options.getChannel('confession-channel');
    const tinderChannel = interaction.options.getChannel('tinder-channel');
    const feedbackChannel = interaction.options.getChannel('feedback-channel');
    if (!canPost(confessionChannel, me) || !canPost(tinderChannel, me) || (feedbackChannel && !canPost(feedbackChannel, me))) {
      return interaction.reply({ content: 'Bot cần View Channel, Send Messages và Embed Links trong các kênh đã chọn.', flags: MessageFlags.Ephemeral });
    }
    const tinderPermissions = tinderChannel.permissionsFor(me);
    if (!tinderPermissions?.has([
      PermissionFlagsBits.CreatePrivateThreads,
      PermissionFlagsBits.ManageThreads,
      PermissionFlagsBits.SendMessagesInThreads
    ])) {
      return interaction.reply({ content: 'Bot cần quyền Create Private Threads, Manage Threads và Send Messages in Threads trong kênh Tinder.', flags: MessageFlags.Ephemeral });
    }
    db.prepare(`INSERT INTO social_settings (guildId, confessionChannelId, tinderChannelId, feedbackChannelId, updatedAt)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(guildId) DO UPDATE SET confessionChannelId = excluded.confessionChannelId,
        tinderChannelId = excluded.tinderChannelId, feedbackChannelId = excluded.feedbackChannelId, updatedAt = excluded.updatedAt`)
      .run(interaction.guildId, confessionChannel.id, tinderChannel.id, feedbackChannel?.id || null, Date.now());
    return interaction.reply({ content: `✅ Confession: ${confessionChannel}\n✅ Khám phá hồ sơ: ${tinderChannel}${feedbackChannel ? `\n✅ Feedback: ${feedbackChannel}` : ''}`, flags: MessageFlags.Ephemeral });
  }
};