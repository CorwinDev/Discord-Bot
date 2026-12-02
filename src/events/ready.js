const { ActivityType } = require('discord.js');
const { abortStaleMatches } = require('../database/games');
const giveaways = require('../services/giveaways');
const { startBirthdayScheduler } = require('../services/birthdays');
const { runChecks, format } = require('../services/serverCheck');
const { logToStaff } = require('../services/modTools');
const { startVoiceHeartbeat } = require('../database/activity');
const { startDailyPlanScheduler } = require('../services/dailyPlans');

module.exports = {
  name: 'clientReady',
  once: true,
  execute(client) {
    console.log(`✅ Bot đã đăng nhập thành công: ${client.user.tag}`);
    // Đồng bộ slash command (chỉ gọi Discord khi danh sách lệnh đã đổi). Lỗi được báo lên webhook qua console.error.
    require('../services/commandSync').syncCommands(client).catch((err) => {
      console.error(`⚠️  Không tự đăng ký được slash command (lệnh mới có thể chưa hiện trên Discord): ${err.message}. Bạn có thể chạy "npm run deploy" thủ công.`);
    });
    const aborted = abortStaleMatches();
    if (aborted) console.log(`ℹ️  Đã huỷ ${aborted} trận dang dở từ lần chạy trước (không thưởng).`);
    giveaways.startScheduler(client);
    startBirthdayScheduler(client);
    startVoiceHeartbeat(client);
    startDailyPlanScheduler(client);
    // Kiểm tra cấu hình khi khởi động (không chặn bot nếu lỗi)
    for (const guild of client.guilds.cache.values()) {
      try {
        const issues = runChecks(guild).filter((x) => x.level === 'error');
        if (issues.length) {
          console.log(`⚠️  [${guild.name}] cấu hình cần chú ý:\n${format(issues)}`);
          logToStaff(guild, { content: `🛡️ **Kiểm tra cấu hình khi khởi động**\n${format(issues)}` });
        }
      } catch (err) { console.error('⚠️  Lỗi kiểm tra cấu hình:', err.message); }
    }
    client.user.setPresence({
      activities: [{ name: `${client.commands.size} lệnh | /help`, type: ActivityType.Watching }],
      status: 'online'
    });
  }
};