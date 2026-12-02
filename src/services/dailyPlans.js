const db = require('../database/db');
const gzw = require('../config/core');

const OFFSET_MS = gzw.utcOffsetHours * 3600000;
const dayKey = (timestamp = Date.now()) => Math.floor((timestamp + OFFSET_MS) / 86400000);

const eveningSent = new Set();

function localTimeParts(timestamp = Date.now()) {
  const date = new Date(timestamp + OFFSET_MS);
  return {
    time: `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`,
    hour: date.getUTCHours()
  };
}

function addPlan(guildId, userId, title, timeSlot) {
  const now = Date.now();
  db.prepare(`INSERT OR IGNORE INTO daily_plans
    (guildId, userId, dayKey, title, timeSlot, status, createdAt)
    VALUES (?, ?, ?, ?, ?, 'pending', ?)`)
    .run(guildId, userId, dayKey(now), title.trim(), timeSlot || null, now);
}

function listPlans(guildId, userId) {
  return db.prepare(`SELECT * FROM daily_plans
    WHERE guildId = ? AND userId = ? AND dayKey = ?
    ORDER BY CASE WHEN timeSlot IS NULL THEN '99:99' ELSE timeSlot END, createdAt`)
    .all(guildId, userId, dayKey());
}

function completePlan(guildId, userId, title) {
  return db.prepare(`UPDATE daily_plans SET status = 'done', completedAt = ?
    WHERE guildId = ? AND userId = ? AND dayKey = ? AND title = ? AND status = 'pending'`)
    .run(Date.now(), guildId, userId, dayKey(), title).changes;
}

async function sendReminder(client, userId, guildId, plan) {
  const user = await client.users.fetch(userId).catch(() => null);
  if (!user) return;
  await user.send(`⏰ Nhắc lịch hôm nay: **${plan.title}**${plan.timeSlot ? ` · khung giờ ${plan.timeSlot}` : ''}\nDùng /plan done noidung:<nội dung> khi hoàn thành.`).catch(() => {});
}

async function tick(client) {
  const now = Date.now();
  const { time, hour } = localTimeParts(now);
  const due = db.prepare(`SELECT * FROM daily_plans
    WHERE status = 'pending' AND dayKey = ? AND remindedAt IS NULL
      AND timeSlot IS NOT NULL AND timeSlot <= ?`).all(dayKey(now), time);

  for (const plan of due) {
    await sendReminder(client, plan.userId, plan.guildId, plan);
    db.prepare('UPDATE daily_plans SET remindedAt = ? WHERE guildId = ? AND userId = ? AND dayKey = ? AND title = ?')
      .run(now, plan.guildId, plan.userId, plan.dayKey, plan.title);
  }

  if (hour === 21) {
    const key = `${dayKey(now)}:evening`;
    if (!eveningSent.has(key)) {
      eveningSent.add(key);
      const pending = db.prepare(`SELECT * FROM daily_plans
        WHERE status = 'pending' AND dayKey = ?`).all(dayKey(now));
    for (const plan of pending) {
      const user = await client.users.fetch(plan.userId).catch(() => null);
      if (!user) continue;
      await user.send(`🌙 Check-in buổi tối: bạn đã hoàn thành **${plan.title}** chưa?\nDùng /plan done noidung:<nội dung> để xác nhận.`).catch(() => {});
      }
    }
  }
}

function startDailyPlanScheduler(client) {
  tick(client).catch(() => {});
  const timer = setInterval(() => tick(client).catch(() => {}), 60000);
  timer.unref();
  return timer;
}

module.exports = { dayKey, addPlan, listPlans, completePlan, startDailyPlanScheduler };
