const { ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
const { BoostCardBuilder } = require('canvas-forge');
const boosters = require('../database/boosters');
const db = require('../database/db');
const boosterPerks = require('./boosterPerks');
const { coin } = require('./coreUi');
const { notifyStaffLog } = require('./boosterNotify');
const gzw = require('../config/core');

const BOOST_TIERS = ['Không có', 'Level 1', 'Level 2', 'Level 3'];

function boostCount(guild) {
  return Number.isInteger(guild.premiumSubscriptionCount) ? guild.premiumSubscriptionCount : 0;
}

function boostTier(guild) {
  return BOOST_TIERS[guild.premiumTier] || 'Không rõ';
}

async function getAnnouncementChannel(guild, fallback) {
  const settings = db.prepare('SELECT boostChannelId FROM guild_settings WHERE guildId = ?').get(guild.id);
  if (settings?.boostChannelId) {
    const channel = guild.channels.cache.get(settings.boostChannelId)
      || await guild.channels.fetch(settings.boostChannelId).catch((error) => {
        console.error(`Không tải được kênh thông báo Boost ${settings.boostChannelId}:`, error.message);
        return null;
      });
    if (channel?.isTextBased()) return channel;
    console.warn(`Kênh thông báo Boost ${settings.boostChannelId} không khả dụng; dùng kênh dự phòng.`);
  }
  if (fallback?.isTextBased()) return fallback;
  return guild.systemChannel?.isTextBased() ? guild.systemChannel : null;
}

async function buildBoostCard(member, guild, isBoosting) {
  if (!member?.user) return null;
  try {
    const buffer = await new BoostCardBuilder()
      .setAvatar(member.displayAvatarURL({ extension: 'png', size: 256 }))
      .setUsername(member.displayName || member.user.username)
      .setGuildName(guild.name)
      .setBoostCount(boostCount(guild))
      .setTitleText(isBoosting ? 'Cảm ơn đã Boost!' : 'Cảm ơn bạn đã hỗ trợ!')
      .setSubtitleText(isBoosting ? 'Server hiện có {boostCount} lượt Boost' : 'Server hiện còn {boostCount} lượt Boost')
      .setAccentColor(isBoosting ? '#f47fff' : '#8c8c9c')
      .build();
    return new AttachmentBuilder(buffer, { name: 'boost-card.png' });
  } catch (error) {
    console.error(`Không tạo được ảnh Boost cho ${member.id}:`, error.message);
    return null;
  }
}

async function sendAnnouncement(guild, member, userId, isBoosting, result = null, fallback = null) {
  const channel = await getAnnouncementChannel(guild, fallback);
  if (!channel) {
    console.warn(`Không có kênh gửi thông báo ${isBoosting ? 'Boost' : 'Unboost'} trong ${guild.id}.`);
    return null;
  }

  const image = await buildBoostCard(member, guild, isBoosting);
  const embed = new EmbedBuilder()
    .setColor(isBoosting ? 0xf472d0 : 0x8c8c9c)
    .setTitle(isBoosting ? '💜 Cảm ơn Booster!' : '💜 Một lượt Boost đã kết thúc')
    .setDescription(isBoosting
      ? `Cảm ơn <@${userId}> đã nâng cấp **${guild.name}**!${result?.status === 'REWARDED'
        ? ` Bạn nhận **${coin(result.coins)}** theo chính sách thưởng Boost.`
        : ' Quyền lợi Booster đã được cấp; phần coin đang chờ quản trị viên xử lý.'}`
      : `Cảm ơn <@${userId}> vì đã hỗ trợ **${guild.name}**. Bạn luôn được chào đón quay lại Boost!`)
    .addFields(
      { name: 'Boost hiện tại', value: `${boostCount(guild)} · ${boostTier(guild)}`, inline: true },
      { name: 'Booster', value: `<@${userId}>`, inline: true }
    )
    .setTimestamp();
  if (image) embed.setImage('attachment://boost-card.png');

  try {
    return await channel.send({
      content: `<@${userId}>`,
      embeds: [embed],
      files: image ? [image] : [],
      allowedMentions: { users: [userId] }
    });
  } catch (error) {
    console.error(`Không gửi được thông báo ${isBoosting ? 'Boost' : 'Unboost'} tới ${channel.id}:`, error.message);
    return null;
  }
}

async function sendMemberDm(member, isBoosting, announcement = null) {
  if (!member?.send) return;
  const embed = new EmbedBuilder()
    .setColor(isBoosting ? 0xf472d0 : 0x8c8c9c)
    .setTitle(isBoosting ? 'Cảm ơn bạn đã Boost server!' : 'Trạng thái Boost đã kết thúc')
    .setDescription(isBoosting
      ? `Cảm ơn bạn đã hỗ trợ **${member.guild.name}**. Quyền lợi Booster đã được cập nhật.`
      : `Lượt Boost của bạn ở **${member.guild.name}** đã kết thúc. Role và quyền lợi đang hoạt động đã được gỡ; lịch sử và coin đã nhận vẫn được giữ.`)
    .setTimestamp();
  const components = announcement?.url
    ? [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel('Xem thông báo').setStyle(ButtonStyle.Link).setURL(announcement.url)
      )]
    : [];
  try {
    await member.send({ embeds: [embed], components });
  } catch (error) {
    console.warn(`Không gửi được DM ${isBoosting ? 'Boost' : 'Unboost'} tới ${member.id}:`, error.message);
  }
}

function timestampText(timestamp) {
  return timestamp ? `<t:${Math.floor(timestamp / 1000)}:F>` : 'không rõ';
}

function memberLogDetails(guild, userId, isBoosting, member = null) {
  return [
    `${isBoosting ? '💜 Boost mới' : '↘️ Boost kết thúc'}: <@${userId}> (\`${userId}\`)`,
    `Boost bắt đầu: ${timestampText(member?.premiumSinceTimestamp)}`,
    `Tài khoản tạo: ${timestampText(member?.user?.createdTimestamp)}`,
    `Vào server: ${timestampText(member?.joinedTimestamp)}`,
    `Boost hiện tại: ${boostCount(guild)} · ${boostTier(guild)}`
  ].join('\n');
}

/**
 * Ghi nhận Discord-confirmed boosts once across both the system-message and member-update events.
 */
async function handleBoost(guild, userId, key, source, channel = null, eventMember = null) {
  const result = boosters.recordBoost(guild.id, userId, key, source);
  const member = eventMember || guild.members.cache.get(userId)
    || await guild.members.fetch(userId).catch((error) => {
      console.warn(`Không tải được thành viên Boost ${userId}:`, error.message);
      return null;
    });

  await boosterPerks.grantPerks(guild, userId).catch((error) => {
    console.error('Không cấp được quyền lợi Booster:', error);
  });
  if (!result.ok) return result;

  const announcement = await sendAnnouncement(guild, member, userId, true, result, channel);
  await sendMemberDm(member, true, announcement);
  let log = memberLogDetails(guild, userId, true, member);
  if (result.status === 'PENDING') {
    log += `\n🔎 Lượt Boost #${result.id} đang chờ thưởng; xử lý bằng \`/booster-admin grant id:${result.id}\`.`;
  }
  await notifyStaffLog(guild, log);
  return result;
}

async function handleUnboost(oldMember, newMember = oldMember) {
  const guild = newMember.guild;
  const userId = newMember.id;
  await boosterPerks.revokePerks(guild, userId);
  const announcement = await sendAnnouncement(guild, newMember, userId, false);
  await sendMemberDm(newMember, false);
  await notifyStaffLog(guild, memberLogDetails(guild, userId, false, oldMember));
  return announcement;
}

module.exports = { handleBoost, handleUnboost };
