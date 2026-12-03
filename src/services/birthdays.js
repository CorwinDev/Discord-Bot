const db = require('../database/db');
const gzw = require('../config/core');
const { EmbedBuilder } = require('discord.js');

/** Chúc mừng sinh nhật mỗi ngày (UTC+7), mỗi người chỉ một lần/năm. Quét mỗi 30 phút nên bot tắt/mở lại không bỏ sót. */
async function runBirthdayTick(client, timestamp = Date.now()) {
  const now = new Date(timestamp + gzw.utcOffsetHours * 3600000);
  const [day, month, year] = [now.getUTCDate(), now.getUTCMonth() + 1, now.getUTCFullYear()];
  const leapYear = (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
  const rows = db.prepare('SELECT * FROM birthdays WHERE month = ? AND lastAnnouncedYear < ?')
    .all(month, year)
    .filter((row) => row.day === day || (!leapYear && month === 2 && day === 28 && row.day === 29));
  for (const row of rows) {
    try {
      const guild = client.guilds.cache.get(row.guildId);
      if (!guild) continue;
      const settings = db.prepare('SELECT birthdayChannelId FROM guild_settings WHERE guildId = ?').get(row.guildId);
      const configured = settings?.birthdayChannelId
        ? guild.channels.cache.get(settings.birthdayChannelId) || await guild.channels.fetch(settings.birthdayChannelId).catch(() => null)
        : null;
      const channel = configured?.isTextBased()
        ? configured
        : guild.channels.cache.find((item) => item.name === gzw.community.birthdayChannelName && item.isTextBased()) || guild.systemChannel;
      if (!channel) continue;

      let member;
      try {
        member = await guild.members.fetch(row.userId);
      } catch (error) {
        if (Number(error.code) === 10007) {
          db.prepare('DELETE FROM birthdays WHERE guildId = ? AND userId = ?').run(row.guildId, row.userId);
          continue;
        }
        throw error;
      }
      const ageText = row.year ? ` — **${year - row.year} tuổi**` : '';
      const embed = new EmbedBuilder().setColor(0xf472b6).setTitle('🎂 Happy Birthday!')
        .setDescription(`Chúc mừng sinh nhật ${member}${ageText}! Cả server chúc bạn một ngày thật vui 🎉`)
        .setThumbnail(member.displayAvatarURL({ size: 256 }));
      await channel.send({ embeds: [embed], allowedMentions: { users: [member.id] } });
      db.prepare('UPDATE birthdays SET lastAnnouncedYear = ? WHERE guildId = ? AND userId = ?')
        .run(year, row.guildId, row.userId);
    } catch (error) {
      console.error(`⚠️ Không thể gửi thông báo sinh nhật cho ${row.userId} trong ${row.guildId}:`, error);
    }
  }
}

function startBirthdayScheduler(client) {
  runBirthdayTick(client).catch((error) => console.error('⚠️ birthday tick:', error));
  return setInterval(() => runBirthdayTick(client).catch((error) => console.error('⚠️ birthday tick:', error)), 30 * 60000);
}

module.exports = { startBirthdayScheduler, runBirthdayTick };
