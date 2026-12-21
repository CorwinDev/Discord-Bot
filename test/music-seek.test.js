const assert = require("node:assert/strict");
const { test } = require("node:test");
const seek = require("../src/commands/music/seek");

function setup({ seconds = 42.5, length = 180000, isSeekable = true, isStream = false, voice = "music", current = true, seekImpl = async () => {} } = {}) {
  const calls = [];
  const player = {
    voiceId: "music",
    position: 12000,
    queue: { current: current && { length, isSeekable, isStream } },
    async seek(position) {
      calls.push({ type: "seek", position });
      return seekImpl(position);
    },
  };
  const interaction = {
    guild: { id: "guild" },
    member: { voice: { channel: voice ? { id: voice } : null } },
    options: { getNumber: () => seconds },
  };
  const client = {
    player: { players: new Map([["guild", player]]) },
    emotes: { normal: { music: "🎵" } },
    succNormal: ({ text, fields }) => calls.push({ type: "success", text, progress: fields[0].value }),
    errNormal: ({ error }) => calls.push({ type: "error", error }),
  };
  return { calls, run: () => seek(client, interaction) };
}

test("waits for the seek and displays the new time, not the stale position", async () => {
  let release;
  const { calls, run } = setup({ seekImpl: () => new Promise((resolve) => { release = resolve; }) });
  const pending = run();
  const beforeCompletion = calls.map((call) => call.type);
  release();
  await pending;
  assert.deepEqual(beforeCompletion, ["seek"]);
  assert.deepEqual(calls[0], { type: "seek", position: 42500 });
  assert.match(calls[1].progress, /^00:42 ┃ .+ ┃ 03:00$/);
});

test("accepts both ends of the track", async () => {
  for (const seconds of [0, 180]) {
    const { calls, run } = setup({ seconds });
    await run();
    assert.deepEqual(calls[0], { type: "seek", position: seconds * 1000 });
    assert.equal(calls[1].type, "success");
  }
});

test("rejects invalid times instead of silently clamping them", async () => {
  for (const seconds of [-1, 180.001, Infinity, NaN, null]) {
    const { calls, run } = setup({ seconds });
    await run();
    assert.deepEqual(calls.map((call) => call.type), ["error"]);
    assert.match(calls[0].error, /between 0 and 180 seconds/);
  }
});

test("does not seek in live streams, unseekable tracks, or tracks without a duration", async () => {
  for (const options of [{ isSeekable: false }, { isStream: true }, { length: 0 }, { length: null }]) {
    const { calls, run } = setup(options);
    await run();
    assert.deepEqual(calls.map((call) => call.type), ["error"]);
  }
});

test("reports a player rejection without claiming the seek succeeded", async () => {
  const { calls, run } = setup({ seekImpl: async () => { throw new Error("Lavalink unavailable"); } });
  await run();
  assert.deepEqual(calls.map((call) => call.type), ["seek", "error"]);
});

test("keeps the existing voice channel and playback checks", async () => {
  for (const options of [{ voice: null }, { voice: "other" }, { current: false }]) {
    const { calls, run } = setup(options);
    await run();
    assert.deepEqual(calls.map((call) => call.type), ["error"]);
  }
});
