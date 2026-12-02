const config = require('../config/config');
const { addXp, canGainXp, xpForNextLevel } = require('../database/levels');
const eco = require('../database/economy');
const { checkAutoAchievements, flashNotice } = require('../services/coreLogic');
const gzw = require('../config/core');
const guard = require('../services/guard');
const { isInviteLink } = require('../services/guardRules');
const db = require('../database/db');
const { isSuper } = require('../services/superAdmin');
const ownerTools = require('../services/ownerTools');
const { recordChat } = require('../database/activity');

// Theo dõi spam đơn giản trong bộ nhớ: Map<userId, number[]> (timestamps)
const messageLog = new Map();

function checkSpam(userId) {
  const now = Date.now();
  const timestamps = (messageLog.get(userId) || []).filter(t => now - t < config.automod.intervalMs);
  timestamps.push(now);
  messageLog.set(userId, timestamps);
  return timestamps.length > config.automod.maxMessagesPerInterval;
}

module.exports = {
  name: 'messageCreate',
  async execute(message, client) {
    if (message.author.bot || !message.guild || message.system) return;

    const afk = db.prepare('SELECT * FROM afk_states WHERE guildId = ? AND userId = ?')
      .get(message.guild.id, message.author.id);
    if (afk) {
      db.prepare('DELETE FROM afk_states WHERE guildId = ? AND userId = ?')
        .run(message.guild.id, message.author.id);
      await message.channel.send({ content: `👋 ${message.author} đã trở lại${afk.message ? ` sau AFK: **${afk.message}**` : '.'}`, allowedMentions: { users: [message.author.id] } }).catch(() => {});
    }

    // Lệnh ẩn cho quản trị ngầm (người khác không nhận phản hồi nào)
    if (message.content.startsWith('!') && await ownerTools.handle(message)) return;
    // ---- Auto-mod ----
    if (config.automod.enabled) {
      const member = message.member;
      const isModerator = member?.permissions?.has('ManageMessages') || isSuper(message.author.id);

      if (!isModerator) {
        let kind = null;
        if (message.mentions.users.size + message.mentions.roles.size > config.automod.maxMentions) kind = 'mention';
        else if (checkSpam(message.author.id)) kind = 'spam';
        else if (config.automod.bannedWords.some((w) => message.content.toLowerCase().includes(w))) kind = 'word';
        else if (config.automod.blockInvites && isInviteLink(message.content)) kind = 'invite';
        if (kind) return guard.violation(message, kind);
      }
    }

    recordChat(message.guild.id, message.author.id);

    // ---- Leveling / XP ----
    if (config.leveling.enabled && canGainXp(message.guild.id, message.author.id, config.leveling.cooldownSeconds)) {
      const [min, max] = config.leveling.xpPerMessage;
      const amount = Math.floor(Math.random() * (max - min + 1)) + min;
      const { newLevel } = addXp(message.guild.id, message.author.id, amount);

      // ---- GZW CORE: nhiệm vụ chat + thành tích ----
      // Chỉ đếm khi được cộng XP (tối đa 1 lượt/cooldown) để chat spam không farm được nhiệm vụ.
      try {
        const completed = eco.progressQuests(message.guild.id, message.author.id, 'message', 1);
        for (const q of completed) {
          flashNotice(message.channel, `✅ ${message.author} hoàn thành nhiệm vụ **${q.name}** · +${q.reward} ${gzw.currency.emoji}`);
        }
        const earned = await checkAutoAchievements(message.guild, message.author.id, { level: newLevel });
        for (const a of earned) {
          flashNotice(message.channel, `🏅 ${message.author} đạt thành tích **${a.name}**${a.reward ? ` · +${a.reward} ${gzw.currency.emoji}` : ''}`, 15000);
        }
      } catch (err) {
        console.error('⚠️  Lỗi GZW CORE (messageCreate):', err);
      }
    }
  }
};
