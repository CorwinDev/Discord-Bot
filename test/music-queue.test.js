const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { test } = require("node:test");
const { KazagumoQueue } = require("kazagumo");
const remove = require("../src/commands/music/remove");
const skipto = require("../src/commands/music/skipto");

function setup(position, titles = ["First", "Second", "Third"]) {
  const errors = [];
  const replies = [];
  let skips = 0;
  const player = {
    voiceId: "voice",
    shoukaku: new EventEmitter(),
    skip() { skips++; },
  };
  player.queue = new KazagumoQueue(player);
  const current = { title: "Now playing" };
  player.queue.current = current;
  player.queue.push(...titles.map((title) => ({ title })));
  const interaction = {
    guild: { id: "guild" },
    member: { voice: { channel: { id: "voice" } } },
    options: { getNumber: () => position },
  };
  const client = {
    player: { players: new Map([["guild", player]]) },
    errNormal: (result) => errors.push(result.error),
    succNormal: (result) => replies.push(result.text),
  };
  return { player, current, client, interaction, errors, replies, skips: () => skips };
}

function titlesOf(queue) {
  return Array.from(queue, (track) => track.title);
}

for (const [name, command] of [["remove", remove], ["skipto", skipto]]) {
  test(`${name} rejects invalid positions without touching playback or the queue`, async () => {
    for (const position of [0, -1, 1.5, 4]) {
      const ctx = setup(position);
      await command(ctx.client, ctx.interaction);
      assert.deepEqual(ctx.errors, ["Choose a whole song number from 1 to 3."]);
      assert.deepEqual(ctx.replies, []);
      assert.deepEqual(titlesOf(ctx.player.queue), ["First", "Second", "Third"]);
      assert.equal(ctx.player.queue.current, ctx.current);
      assert.equal(ctx.skips(), 0);
    }
  });

  test(`${name} reports an empty upcoming queue without skipping`, async () => {
    const ctx = setup(1, []);
    await command(ctx.client, ctx.interaction);
    assert.deepEqual(ctx.errors, ["There are no upcoming songs in the queue."]);
    assert.deepEqual(ctx.replies, []);
    assert.equal(ctx.player.queue.current, ctx.current);
    assert.equal(ctx.skips(), 0);
  });
}

test("remove removes only the requested upcoming track, including the last one", async () => {
  const ctx = setup(3);
  await remove(ctx.client, ctx.interaction);
  assert.deepEqual(titlesOf(ctx.player.queue), ["First", "Second"]);
  assert.equal(ctx.player.queue.current, ctx.current);
  assert.deepEqual(ctx.errors, []);
  assert.match(ctx.replies[0], /Removed \*\*Third\*\*/);
  assert.equal(ctx.skips(), 0);
});

test("skipto preserves the requested track and stops the current track once", async () => {
  for (const [position, remaining] of [
    [1, ["First", "Second", "Third"]],
    [3, ["Third"]],
  ]) {
    const ctx = setup(position);
    await skipto(ctx.client, ctx.interaction);
    assert.deepEqual(titlesOf(ctx.player.queue), remaining);
    assert.deepEqual(ctx.errors, []);
    assert.match(ctx.replies[0], new RegExp(`to \\*\\*${position}\\*\\*`));
    assert.equal(ctx.skips(), 1);
  }
});
