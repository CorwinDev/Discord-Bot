const db = require('../database/db');

/** Gửi tin vào kênh log của server (nếu đã cấu hình bằng guild_settings.logChannelId). */
async function notifyStaffLog(guild, content) {
  const row = db.prepare('SELECT logChannelId FROM guild_settings WHERE guildId = ?').get(guild.id);
  if (!row?.logChannelId) return false;
  const channel = guild.channels.cache.get(row.logChannelId)
    || await guild.channels.fetch(row.logChannelId).catch((error) => {
      console.error(`Không tải được kênh log Boost ${row.logChannelId}:`, error.message);
      return null;
    });
  if (!channel?.isTextBased()) {
    console.warn(`Kênh log Boost ${row.logChannelId} không khả dụng.`);
    return false;
  }
  try {
    await channel.send({ content, allowedMentions: { parse: [] } });
    return true;
  } catch (error) {
    console.error(`Không gửi được log Boost tới ${row.logChannelId}:`, error.message);
    return false;
  }
}
module.exports = { notifyStaffLog };
