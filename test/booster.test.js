const test = require('node:test');
const assert = require('node:assert/strict');
const { PermissionFlagsBits } = require('discord.js');

process.env.GZW_DB_PATH = ':memory:';

const db = require('../src/database/db');
const boosterStatus = require('../src/events/boosterStatus');
const setupCommand = require('../src/commands/community/setup');

function fakeChannel(id) {
  const sent = [];
  return {
    id,
    sent,
    isTextBased: () => true,
    permissionsFor: () => ({ has: () => true }),
    async send(payload) {
      sent.push(payload);
      return { url: `https://discord.com/channels/boost-test/${id}/message-${sent.length}` };
    }
  };
}

test('setup boost requires bot channel permissions and saves the announcement channel', async () => {
  const guildId = 'boost-setup-test';
  const channel = fakeChannel('boost-setup-channel');
  const interaction = {
    guildId,
    guild: { members: { me: {} } },
    memberPermissions: { has: () => true },
    options: {
      getSubcommand: () => 'boost',
      getChannel: () => channel
    },
    async reply(payload) { this.replyPayload = payload; }
  };

  channel.permissionsFor = () => ({ has: () => false });
  await setupCommand.execute(interaction);
  assert.match(interaction.replyPayload.content, /Bot cần View Channel/);
  assert.equal(db.prepare('SELECT boostChannelId FROM guild_settings WHERE guildId = ?').get(guildId), undefined);

  let requiredPermissions;
  channel.permissionsFor = () => ({ has: (permissions) => {
    requiredPermissions = permissions;
    return true;
  } });
  await setupCommand.execute(interaction);
  assert.ok(requiredPermissions.includes(PermissionFlagsBits.AttachFiles));
  assert.equal(db.prepare('SELECT boostChannelId FROM guild_settings WHERE guildId = ?').get(guildId).boostChannelId, channel.id);
});

test('boost and unboost send configured image announcements, DMs and staff logs', async () => {
  const guildId = 'boost-test';
  const userId = 'boost-user';
  const announceChannel = fakeChannel('boost-announcements');
  const logChannel = fakeChannel('boost-logs');
  db.prepare(`INSERT INTO guild_settings (guildId, boostChannelId, logChannelId)
    VALUES (?, ?, ?)
    ON CONFLICT(guildId) DO UPDATE SET boostChannelId = excluded.boostChannelId,
      logChannelId = excluded.logChannelId`)
    .run(guildId, announceChannel.id, logChannel.id);

  const dms = [];
  const guild = {
    id: guildId,
    name: 'Boost Test Server',
    premiumTier: 2,
    premiumSubscriptionCount: 4,
    channels: {
      cache: new Map([[announceChannel.id, announceChannel], [logChannel.id, logChannel]]),
      fetch: async (id) => id === announceChannel.id ? announceChannel : id === logChannel.id ? logChannel : null
    },
    members: { cache: new Map(), fetch: async () => member },
    roles: { cache: { find: () => null } },
    systemChannel: null
  };
  const member = {
    id: userId,
    guild,
    displayName: 'Booster',
    user: { id: userId, username: 'Booster', bot: false },
    displayAvatarURL: () => null,
    async send(payload) { dms.push(payload); }
  };
  guild.members.cache.set(userId, member);
  const boostTimestamp = Date.now();

  const { handleBoost } = require('../src/services/boosterFlow');
  const boostResult = await handleBoost(guild, userId, `start:${userId}:${boostTimestamp}`, 'start', null, member);
  assert.equal(boostResult.ok, true);
  assert.equal(boostResult.status, 'REWARDED');
  assert.equal(announceChannel.sent.length, 1);
  assert.equal(announceChannel.sent[0].files[0].name, 'boost-card.png');
  const image = announceChannel.sent[0].files[0].attachment;
  assert.ok(Buffer.isBuffer(image));
  assert.equal(image.subarray(1, 4).toString(), 'PNG');
  assert.equal(announceChannel.sent[0].embeds[0].toJSON().title, '💜 Cảm ơn Booster!');
  assert.equal(dms.length, 1);
  assert.equal(dms[0].components[0].components[0].toJSON().url, `https://discord.com/channels/${guildId}/${announceChannel.id}/message-1`);

  await handleBoost(guild, userId, `message:${userId}:${boostTimestamp}`, 'message', null, member);
  assert.equal(announceChannel.sent.length, 1);
  assert.equal(dms.length, 1);

  const oldMember = { ...member, premiumSince: new Date(boostTimestamp), premiumSinceTimestamp: boostTimestamp };
  const newMember = { ...member, premiumSince: null, premiumSinceTimestamp: null };
  guild.premiumSubscriptionCount = 3;
  await boosterStatus.execute(oldMember, newMember);

  assert.equal(announceChannel.sent.length, 2);
  assert.equal(announceChannel.sent[1].embeds[0].toJSON().title, '💜 Một lượt Boost đã kết thúc');
  assert.equal(dms.length, 2);
  assert.equal(db.prepare('SELECT active FROM booster_status WHERE guildId = ? AND userId = ?').get(guildId, userId).active, 0);
  assert.match(logChannel.sent[0].content, /Boost mới/);
  assert.match(logChannel.sent[1].content, /Boost kết thúc/);
});
