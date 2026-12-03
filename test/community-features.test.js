const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GZW_DB_PATH = ':memory:';

const db = require('../src/database/db');
const birthdayCommand = require('../src/commands/community/birthday');
const socialCommand = require('../src/commands/community/social');
const voiceCommand = require('../src/commands/community/voice');
const { runBirthdayTick } = require('../src/services/birthdays');
const { onVoiceStateUpdate } = require('../src/database/activity');
const werewolf = require('../src/services/werewolf');

function fakeChannel(id, name, onSend = async () => {}) {
  const sent = [];
  return {
    id,
    name,
    sent,
    isTextBased: () => true,
    toString: () => `<#${id}>`,
    async send(payload) {
      sent.push(payload);
      await onSend(payload);
      return {
        id: String(10000000000000000 + sent.length),
        async edit(updated) { this.updated = updated; }
      };
    }
  };
}

function makeInteraction({
  guildId = 'guild-test', userId = 'user-test', subcommand, content = null,
  user, guild, integers = {}, targetUser = null
}) {
  const replies = [];
  let modal;
  const interaction = {
    guildId,
    channelId: 'tinder-channel',
    user: user || { id: userId, username: userId, toString: () => `<@${userId}>` },
    guild: guild || { id: guildId, channels: { cache: new Map(), fetch: async () => null } },
    fields: { getTextInputValue: () => content },
    options: {
      getSubcommand: () => subcommand,
      getString: () => content,
      getInteger: (name) => integers[name] ?? null,
      getUser: () => targetUser
    },
    async reply(payload) { replies.push(payload); },
    async showModal(value) { modal = value.toJSON(); }
  };
  return { interaction, replies, get modal() { return modal; } };
}

test('birthday scheduler handles leap dates, posts embeds and retries failed sends', async () => {
  const guildId = 'birthday-guild';
  const leapUserId = 'birthday-leap';
  const normalUserId = 'birthday-normal';
  db.prepare('DELETE FROM birthdays WHERE guildId = ?').run(guildId);
  db.prepare('INSERT INTO birthdays (guildId, userId, day, month, year, lastAnnouncedYear) VALUES (?, ?, 29, 2, 2000, 0)')
    .run(guildId, leapUserId);
  db.prepare('INSERT INTO birthdays (guildId, userId, day, month, year, lastAnnouncedYear) VALUES (?, ?, 28, 2, 2001, 0)')
    .run(guildId, normalUserId);
  db.prepare(`INSERT INTO guild_settings (guildId, birthdayChannelId) VALUES (?, ?)
    ON CONFLICT(guildId) DO UPDATE SET birthdayChannelId = excluded.birthdayChannelId`)
    .run(guildId, 'birthday-channel');

  const failedUsers = new Set([leapUserId]);
  const channel = fakeChannel('birthday-channel', 'birthdays', async (payload) => {
    if (payload.embeds[0].toJSON().description.includes(leapUserId) && failedUsers.has(leapUserId)) {
      throw new Error('simulated Discord send failure');
    }
  });
  const guild = {
    channels: { cache: new Map([[channel.id, channel]]), fetch: async (id) => id === channel.id ? channel : null },
    members: {
      fetch: async (id) => ({ id, toString: () => `<@${id}>`, displayAvatarURL: () => 'https://example.invalid/avatar.png' })
    }
  };
  const client = { guilds: { cache: new Map([[guildId, guild]]) } };
  const nonLeapTimestamp = Date.UTC(2026, 1, 28, 12) - 7 * 3600000;

  const originalError = console.error;
  console.error = () => {};
  try {
    await runBirthdayTick(client, nonLeapTimestamp);
    assert.equal(db.prepare('SELECT lastAnnouncedYear FROM birthdays WHERE guildId = ? AND userId = ?')
      .get(guildId, leapUserId).lastAnnouncedYear, 0);
    assert.equal(db.prepare('SELECT lastAnnouncedYear FROM birthdays WHERE guildId = ? AND userId = ?')
      .get(guildId, normalUserId).lastAnnouncedYear, 2026);

    failedUsers.clear();
    await runBirthdayTick(client, nonLeapTimestamp);
    assert.equal(db.prepare('SELECT lastAnnouncedYear FROM birthdays WHERE guildId = ? AND userId = ?')
      .get(guildId, leapUserId).lastAnnouncedYear, 2026);
    assert.ok(channel.sent.every((payload) => payload.embeds[0].toJSON().title === '🎂 Happy Birthday!'));

    db.prepare('UPDATE birthdays SET lastAnnouncedYear = 0 WHERE guildId = ? AND userId = ?')
      .run(guildId, leapUserId);
    const leapYearTimestamp = Date.UTC(2028, 1, 28, 12) - 7 * 3600000;
    await runBirthdayTick(client, leapYearTimestamp);
    assert.equal(db.prepare('SELECT lastAnnouncedYear FROM birthdays WHERE guildId = ? AND userId = ?')
      .get(guildId, leapUserId).lastAnnouncedYear, 0);
    await runBirthdayTick(client, leapYearTimestamp + 24 * 3600000);
    assert.equal(db.prepare('SELECT lastAnnouncedYear FROM birthdays WHERE guildId = ? AND userId = ?')
      .get(guildId, leapUserId).lastAnnouncedYear, 2028);
  } finally {
    console.error = originalError;
  }
});

test('birthday scheduler deletes only confirmed departed members and retries transient lookup failures', async () => {
  const guildId = 'birthday-fetch-errors';
  const departedId = 'birthday-departed';
  const transientId = 'birthday-transient';
  db.prepare('DELETE FROM birthdays WHERE guildId = ?').run(guildId);
  db.prepare('INSERT INTO birthdays (guildId, userId, day, month, year, lastAnnouncedYear) VALUES (?, ?, 1, 1, NULL, 0)')
    .run(guildId, departedId);
  db.prepare('INSERT INTO birthdays (guildId, userId, day, month, year, lastAnnouncedYear) VALUES (?, ?, 1, 1, NULL, 0)')
    .run(guildId, transientId);
  const channel = fakeChannel('birthday-fetch-channel', 'birthdays');
  db.prepare(`INSERT INTO guild_settings (guildId, birthdayChannelId) VALUES (?, ?)
    ON CONFLICT(guildId) DO UPDATE SET birthdayChannelId = excluded.birthdayChannelId`)
    .run(guildId, channel.id);
  let transientFails = true;
  const guild = {
    channels: { cache: new Map([[channel.id, channel]]), fetch: async () => channel },
    members: {
      fetch: async (id) => {
        if (id === departedId) throw Object.assign(new Error('Unknown Member'), { code: 10007 });
        if (transientFails) throw Object.assign(new Error('Temporary API failure'), { code: 500 });
        return { id, toString: () => `<@${id}>`, displayAvatarURL: () => 'https://example.invalid/avatar.png' };
      }
    }
  };
  const client = { guilds: { cache: new Map([[guildId, guild]]) } };
  const timestamp = Date.UTC(2026, 0, 1, 12) - 7 * 3600000;
  const originalError = console.error;
  console.error = () => {};
  try {
    await runBirthdayTick(client, timestamp);
    assert.equal(db.prepare('SELECT * FROM birthdays WHERE guildId = ? AND userId = ?').get(guildId, departedId), undefined);
    assert.equal(db.prepare('SELECT lastAnnouncedYear FROM birthdays WHERE guildId = ? AND userId = ?')
      .get(guildId, transientId).lastAnnouncedYear, 0);

    transientFails = false;
    await runBirthdayTick(client, timestamp);
    assert.equal(db.prepare('SELECT lastAnnouncedYear FROM birthdays WHERE guildId = ? AND userId = ?')
      .get(guildId, transientId).lastAnnouncedYear, 2026);
  } finally {
    console.error = originalError;
  }
});

test('birthday set, show, list, upcoming and remove commands update and display records', async () => {
  const guildId = 'birthday-command-guild';
  const userId = 'birthday-command-user';
  const user = { id: userId, username: userId, toString: () => `<@${userId}>` };
  const set = makeInteraction({
    guildId, user, subcommand: 'set', integers: { ngay: 1, thang: 1, nam: 2000 }
  });
  await birthdayCommand.execute(set.interaction);
  const saved = db.prepare('SELECT * FROM birthdays WHERE guildId = ? AND userId = ?').get(guildId, userId);
  assert.equal(saved.day, 1);
  assert.equal(saved.month, 1);
  assert.equal(saved.year, 2000);

  const show = makeInteraction({ guildId, user, subcommand: 'show' });
  await birthdayCommand.execute(show.interaction);
  assert.match(show.replies[0].content, /1\/1\/2000/);
  assert.match(show.replies[0].content, /tuổi/);

  const list = makeInteraction({ guildId, user, subcommand: 'list' });
  await birthdayCommand.execute(list.interaction);
  assert.match(list.replies[0].embeds[0].toJSON().description, /1\/1\/2000/);

  const upcoming = makeInteraction({ guildId, user, subcommand: 'upcoming' });
  await birthdayCommand.execute(upcoming.interaction);
  assert.match(upcoming.replies[0].embeds[0].toJSON().description, /1\/1\/2000/);

  const remove = makeInteraction({ guildId, user, subcommand: 'remove' });
  await birthdayCommand.execute(remove.interaction);
  assert.equal(db.prepare('SELECT 1 FROM birthdays WHERE guildId = ? AND userId = ?').get(guildId, userId), undefined);
});

test('voice flow announces join, switch, media and leave exactly once and persists duration', async () => {
  const guildId = 'voice-guild';
  const user = { id: 'voice-user', username: 'VoiceUser', bot: false, displayAvatarURL: () => 'https://example.invalid/avatar.png' };
  const watchedJoiner = { id: 'watcher-join', send: async (message) => dms.push(message) };
  const watchedSwitcher = { id: 'watcher-switch', send: async (message) => dms.push(message) };
  const dms = [];
  const logChannel = fakeChannel('voice-log', 'voice-log');
  const voiceA = { id: 'voice-a', name: 'Zoom room A', isTextBased: () => false, toString: () => '<#voice-a>' };
  const voiceB = { id: 'voice-b', name: 'Meeting room B', isTextBased: () => false, toString: () => '<#voice-b>' };
  const channels = new Map([[logChannel.id, logChannel], [voiceA.id, voiceA], [voiceB.id, voiceB]]);
  const guild = {
    id: guildId,
    name: 'Voice Test',
    client: { users: { fetch: async (id) => id === watchedJoiner.id ? watchedJoiner : watchedSwitcher } },
    channels: { cache: channels, fetch: async (id) => channels.get(id) || null }
  };
  db.prepare('DELETE FROM voice_sessions WHERE guildId = ?').run(guildId);
  db.prepare('DELETE FROM voice_totals WHERE guildId = ?').run(guildId);
  db.prepare('DELETE FROM voice_notify_settings WHERE guildId = ?').run(guildId);
  db.prepare('DELETE FROM voice_channel_watches WHERE guildId = ?').run(guildId);
  db.prepare(`INSERT INTO voice_notify_settings
    (guildId, channelId, notifyJoin, notifyLeave, notifySwitch, notifyVideo, notifyStream, updatedAt)
    VALUES (?, ?, 1, 1, 1, 1, 1, ?)`).run(guildId, logChannel.id, Date.now());
  db.prepare('INSERT INTO voice_channel_watches (guildId, userId, channelId, createdAt) VALUES (?, ?, ?, ?)')
    .run(guildId, watchedJoiner.id, voiceA.id, Date.now());
  db.prepare('INSERT INTO voice_channel_watches (guildId, userId, channelId, createdAt) VALUES (?, ?, ?, ?)')
    .run(guildId, watchedSwitcher.id, voiceB.id, Date.now());

  const state = (channelId, changes = {}) => ({
    guild,
    channelId,
    member: { user },
    streaming: false,
    selfVideo: false,
    ...changes
  });
  await onVoiceStateUpdate(state(null), state(voiceA.id));
  assert.equal(logChannel.sent.at(-1).embeds[0].toJSON().title, '🟢 Vào voice');
  assert.equal(dms.length, 1);
  assert.match(dms[0], /voice-a/);

  await onVoiceStateUpdate(state(voiceA.id), state(voiceB.id));
  assert.equal(logChannel.sent.at(-1).embeds[0].toJSON().title, '🔄 Chuyển phòng');
  assert.equal(dms.length, 2);
  assert.match(dms[1], /voice-b/);

  await onVoiceStateUpdate(state(voiceB.id), state(voiceB.id, { selfVideo: true }));
  await onVoiceStateUpdate(state(voiceB.id), state(voiceB.id, { streaming: true }));
  assert.deepEqual(logChannel.sent.slice(-2).map((payload) => payload.embeds[0].toJSON().title), ['📹 Bật camera', '🔴 Bắt đầu livestream']);

  await onVoiceStateUpdate(state(voiceB.id), state(null));
  await onVoiceStateUpdate(state(voiceB.id), state(null));
  assert.equal(logChannel.sent.at(-1).embeds[0].toJSON().title, '🔴 Rời voice');
  assert.equal(logChannel.sent.filter((payload) => payload.embeds[0].toJSON().title === '🔴 Rời voice').length, 1);
  assert.equal(db.prepare('SELECT 1 FROM voice_sessions WHERE guildId = ? AND userId = ?').get(guildId, user.id), undefined);
  assert.ok(db.prepare('SELECT totalMs FROM voice_totals WHERE guildId = ? AND userId = ?').get(guildId, user.id).totalMs >= 0);

  const commandUserId = 'voice-command-user';
  const commandChannel = { id: 'voice-command-channel', toString: () => '<#voice-command-channel>' };
  const runVoiceCommand = async (subcommand) => {
    const response = [];
    await voiceCommand.execute({
      guildId,
      guild: { channels: { cache: new Map([[commandChannel.id, commandChannel]]) } },
      user: { id: commandUserId },
      options: {
        getSubcommand: () => subcommand,
        getChannel: () => commandChannel
      },
      reply: async (payload) => response.push(payload)
    });
    return response[0];
  };
  assert.match((await runVoiceCommand('watch')).content, /Đã theo dõi/);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM voice_channel_watches WHERE guildId = ? AND userId = ?')
    .get(guildId, commandUserId).count, 1);
  assert.match((await runVoiceCommand('list')).content, /voice-command-channel/);
  assert.match((await runVoiceCommand('unwatch')).content, /ngừng theo dõi/);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM voice_channel_watches WHERE guildId = ? AND userId = ?')
    .get(guildId, commandUserId).count, 0);
});

test('mutual Tinder likes create a private thread and notify both members', async () => {
  const guildId = 'dating-match-guild';
  const userA = { id: '20000000000000001', username: 'UserA', send: async (message) => messagesA.push(message) };
  const userB = { id: '20000000000000002', username: 'UserB', send: async (message) => messagesB.push(message) };
  const messagesA = [];
  const messagesB = [];
  db.prepare(`INSERT INTO social_settings (guildId, confessionChannelId, tinderChannelId, updatedAt)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(guildId) DO UPDATE SET confessionChannelId = excluded.confessionChannelId,
      tinderChannelId = excluded.tinderChannelId`)
    .run(guildId, 'confession-match', 'tinder-match', Date.now());
  const insertProfile = db.prepare(`INSERT INTO dating_profiles
    (guildId, userId, age, bio, lookingFor, enabled, consentedAt, updatedAt)
    VALUES (?, ?, 22, 'A complete profile bio', 'dating', 1, ?, ?)`);
  insertProfile.run(guildId, userA.id, Date.now(), Date.now());
  insertProfile.run(guildId, userB.id, Date.now(), Date.now());
  db.prepare(`INSERT INTO dating_swipes (guildId, fromUserId, toUserId, action, createdAt)
    VALUES (?, ?, ?, 'like', ?)`).run(guildId, userB.id, userA.id, Date.now());

  let createdThread;
  const thread = {
    id: 'private-thread-id',
    isThread: () => true,
    members: { add: async () => {} },
    send: async () => {}
  };
  const tinderChannel = {
    threads: { create: async () => { createdThread = thread; return thread; } }
  };
  const guild = {
    channels: { cache: new Map([[tinderChannel.id, tinderChannel]]), fetch: async () => tinderChannel }
  };
  const updates = [];
  const interaction = {
    customId: `dating:like:${userB.id}`,
    guildId,
    user: userA,
    update: async (payload) => updates.push(payload)
  };
  const client = {
    guilds: { fetch: async () => guild },
    channels: { fetch: async () => thread },
    users: { fetch: async (id) => id === userB.id ? userB : userA }
  };
  await socialCommand.handleButton(interaction, client);
  assert.equal(createdThread, thread);
  assert.equal(db.prepare('SELECT status FROM dating_match_chats WHERE guildId = ?').get(guildId).status, 'active');
  assert.equal(messagesA.length, 1);
  assert.equal(messagesB.length, 1);
  assert.match(messagesA[0].components[0].components[0].data.url, /private-thread-id/);
  assert.ok(updates[0].content.includes('Ghép đôi thành công'));
});

test('social discovery filters incompatible intent and confession has reportable moderation records', async () => {
  const guildId = 'social-guild';
  const userId = 'social-user';
  const candidateId = 'social-candidate';
  const tinderChannelId = 'tinder-channel';
  db.prepare(`INSERT INTO social_settings (guildId, confessionChannelId, tinderChannelId, feedbackChannelId, updatedAt)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(guildId) DO UPDATE SET confessionChannelId = excluded.confessionChannelId,
      tinderChannelId = excluded.tinderChannelId, feedbackChannelId = excluded.feedbackChannelId`)
    .run(guildId, 'confession-channel', tinderChannelId, null, Date.now());
  db.prepare(`INSERT INTO dating_profiles (guildId, userId, age, bio, lookingFor, enabled, consentedAt, updatedAt)
    VALUES (?, ?, 22, 'Looking for a meaningful connection', 'dating', 1, ?, ?)`)
    .run(guildId, userId, Date.now(), Date.now());
  db.prepare(`INSERT INTO dating_profiles (guildId, userId, age, bio, lookingFor, enabled, consentedAt, updatedAt)
    VALUES (?, ?, 24, 'A friendly profile for testing', 'friendship', 1, ?, ?)`)
    .run(guildId, candidateId, Date.now(), Date.now());
  const user = { id: userId, username: 'TarotUser', toString: () => `<@${userId}>` };
  const discover = makeInteraction({ guildId, user, subcommand: 'discover' });
  const client = {
    users: {
      fetch: async (id) => ({ id, username: id, displayAvatarURL: () => 'https://example.invalid/avatar.png' })
    }
  };
  await socialCommand.execute(discover.interaction, client);
  assert.match(discover.replies[0].content, /Chưa có hồ sơ mới/);

  db.prepare('INSERT INTO dating_match_queue (guildId, userId, queuedAt) VALUES (?, ?, ?)')
    .run(guildId, candidateId, Date.now());
  const randomMatch = makeInteraction({ guildId, user, subcommand: 'random' });
  await socialCommand.execute(randomMatch.interaction, client);
  assert.match(randomMatch.replies[0].content, /vào hàng chờ/);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM dating_matches WHERE guildId = ?').get(guildId).count, 0);
  db.prepare('DELETE FROM dating_match_queue WHERE guildId = ?').run(guildId);

  db.prepare('UPDATE dating_profiles SET lookingFor = ? WHERE guildId = ? AND userId = ?')
    .run('dating', guildId, candidateId);
  const compatibleDiscover = makeInteraction({ guildId, user, subcommand: 'discover' });
  await socialCommand.execute(compatibleDiscover.interaction, client);
  assert.equal(compatibleDiscover.replies[0].embeds.length, 1);

  const openForm = makeInteraction({ guildId, user, subcommand: 'confession' });
  await socialCommand.execute(openForm.interaction, client);
  assert.equal(openForm.modal.custom_id, `confession:submit:${guildId}`);

  const confessionChannel = fakeChannel('confession-channel', 'confession');
  const feedbackChannel = fakeChannel('feedback-channel', 'feedback');
  db.prepare('UPDATE social_settings SET feedbackChannelId = ? WHERE guildId = ?').run(feedbackChannel.id, guildId);
  const guild = {
    channels: {
      cache: new Map([[confessionChannel.id, confessionChannel], [feedbackChannel.id, feedbackChannel]]),
      fetch: async (id) => id === confessionChannel.id ? confessionChannel : id === feedbackChannel.id ? feedbackChannel : null
    }
  };
  const submit = makeInteraction({ guildId, user, guild, content: 'A complete simulated confession', subcommand: 'submit' });
  submit.interaction.customId = `confession:submit:${guildId}`;
  await socialCommand.handleModalSubmit(submit.interaction);
  const record = db.prepare('SELECT * FROM confession_records WHERE guildId = ?').get(guildId);
  assert.equal(record.authorId, userId);
  assert.equal(confessionChannel.sent.length, 1);
  assert.equal(confessionChannel.sent[0].embeds[0].toJSON().title, '🕊️ Confession');

  const report = makeInteraction({ guildId, user, guild });
  report.interaction.customId = `confession:report:${record.messageId}`;
  await socialCommand.handleReport(report.interaction);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM confession_reports WHERE guildId = ?').get(guildId).count, 1);
  assert.equal(feedbackChannel.sent[0].embeds[0].toJSON().title, '🚩 Confession bị báo cáo');

  db.prepare('UPDATE social_settings SET feedbackChannelId = NULL WHERE guildId = ?').run(guildId);
  const secondReporter = { id: 'social-reporter-two', username: 'second reporter', toString: () => '<@social-reporter-two>' };
  const unconfiguredReport = makeInteraction({ guildId, user: secondReporter, guild });
  unconfiguredReport.interaction.customId = `confession:report:${record.messageId}`;
  await socialCommand.handleReport(unconfiguredReport.interaction);
  assert.match(unconfiguredReport.replies[0].content, /Báo cáo đã được lưu.*chưa cấu hình/);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM confession_reports WHERE guildId = ?').get(guildId).count, 2);
});

test('werewolf action validation rejects attacks against teammates', async () => {
  const gameId = Number(db.prepare(`INSERT INTO werewolf_games
    (guildId, channelId, hostId, phase, status, round, createdAt, startedAt, updatedAt)
    VALUES (?, ?, ?, 'night', 'active', 1, ?, ?, ?)`).run(
    'wolves-guild', 'wolves-channel', 'wolf-one', Date.now(), Date.now(), Date.now()
  ).lastInsertRowid);
  const addPlayer = db.prepare('INSERT INTO werewolf_players (gameId, userId, role, alive, joinedAt) VALUES (?, ?, ?, 1, ?)');
  addPlayer.run(gameId, 'wolf-one', 'wolf', Date.now());
  addPlayer.run(gameId, 'wolf-two', 'wolf', Date.now());
  addPlayer.run(gameId, 'villager-one', 'villager', Date.now());
  const replies = [];
  const interaction = {
    customId: `werewolf:action:${gameId}:1:night:kill`,
    guildId: 'wolves-guild',
    user: { id: 'wolf-one' },
    values: ['wolf-two'],
    isButton: () => false,
    isStringSelectMenu: () => true,
    async reply(payload) { replies.push(payload); }
  };
  await werewolf.handleInteraction(interaction, {});
  assert.match(replies[0].content, /không thể tấn công thành viên cùng phe/);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM werewolf_actions WHERE gameId = ?').get(gameId).count, 0);

  interaction.values = ['villager-one'];
  await werewolf.handleInteraction(interaction, {});
  assert.equal(db.prepare('SELECT targetId FROM werewolf_actions WHERE gameId = ?').get(gameId).targetId, 'villager-one');
});

test('all new slash command builders serialize for deployment', () => {
  for (const command of [birthdayCommand, socialCommand, voiceCommand]) {
    assert.ok(command.data.toJSON().options.length > 0);
  }
});

test.after(() => db.close());
