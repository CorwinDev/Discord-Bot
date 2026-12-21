const assert = require("node:assert/strict");
const { test } = require("node:test");
const showQueue = require("../src/commands/music/queue");
const volume = require("../src/commands/music/volume");

function setup({ value = null, size = 0, setVolume = async () => {} } = {}) {
  const calls = [];
  const requester = { id: "123456789012345678" };
  const queue = Array.from({ length: size }, (_, i) => ({
    title: `Track ${i + 1} ${"x".repeat(60)}`,
    requester,
  }));
  queue.current = { title: "Current", requester };
  const player = {
    queue,
    voiceId: "music",
    volume: 70,
    async setVolume(amount) {
      calls.push(["setVolume", amount]);
      await setVolume(amount);
    },
  };
  const interaction = {
    guild: { id: "guild", name: "Test", iconURL: () => null },
    member: { voice: { channel: { id: "music" } } },
    options: { getInteger: () => value, getNumber: () => value },
  };
  const client = {
    player: { players: new Map([["guild", player]]) },
    emotes: { normal: { music: "🎵", volume: "🔊" } },
    embed: (payload) => calls.push(["queue", payload]),
    simpleEmbed: ({ desc }) => calls.push(["current", desc]),
    succNormal: ({ text }) => calls.push(["success", text]),
    errNormal: ({ error }) => calls.push(["error", error]),
  };
  return { calls, player, run: (command) => command(client, interaction) };
}

test("long queues stay below the embed cutoff and keep their original positions", async () => {
  const first = setup({ size: 50 });
  const second = setup({ size: 50, value: 2 });
  await first.run(showQueue);
  await second.run(showQueue);
  const firstPage = first.calls[0][1].desc;
  const secondPage = second.calls[0][1].desc;
  assert.ok(firstPage.length < 2048 && secondPage.length < 2048);
  assert.match(firstPage, /Page \*\*1\/4\*\*/);
  assert.match(secondPage, /Page \*\*2\/4\*\*/);
  assert.match(secondPage, /\[#16\]/);
  assert.match(secondPage, /\[#30\]/);
  assert.doesNotMatch(secondPage, /\[#31\]/);
  assert.equal(second.player.queue.length, 50);
});

test("empty queues and unavailable pages get distinct replies", async () => {
  const empty = setup();
  await empty.run(showQueue);
  assert.equal(empty.calls[0][1].desc, "No more music in the queue");
  const invalid = setup({ size: 2, value: 2 });
  await invalid.run(showQueue);
  assert.deepEqual(invalid.calls, [["error", "Choose a queue page from 1 to 1."]]);
});

test("a missing requester doesn't break the queue display", async () => {
  const state = setup({ size: 1 });
  delete state.player.queue[0].requester;
  delete state.player.queue.current.requester;
  await state.run(showQueue);
  assert.match(state.calls[0][1].desc, /Unknown requester/);
  assert.match(state.calls[0][1].fields[0].value, /Unknown requester/);
});

test("omitting volume shows the current value, but zero mutes", async () => {
  const current = setup();
  await current.run(volume);
  assert.deepEqual(current.calls.map(([type]) => type), ["current"]);
  const mute = setup({ value: 0 });
  await mute.run(volume);
  assert.deepEqual(mute.calls, [["setVolume", 0], ["success", "Volume set to **0%**"]]);
});

test("volume rejects invalid values and accepts the upper bound", async () => {
  for (const value of [-1, 1.5, 1001, NaN]) {
    const state = setup({ value });
    await state.run(volume);
    assert.deepEqual(state.calls.map(([type]) => type), ["error"]);
  }
  const max = setup({ value: 1000 });
  await max.run(volume);
  assert.deepEqual(max.calls[0], ["setVolume", 1000]);
});

test("volume does not report success before the player responds", async () => {
  let release;
  const state = setup({
    value: 80,
    setVolume: () => new Promise((_, reject) => { release = reject; }),
  });
  const pending = state.run(volume);
  const before = state.calls.map(([type]) => type);
  release(new Error("Player unavailable"));
  await pending;
  assert.deepEqual(before, ["setVolume"]);
  assert.deepEqual(state.calls.map(([type]) => type), ["setVolume", "error"]);
});
