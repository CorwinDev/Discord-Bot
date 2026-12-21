const assert = require("node:assert/strict");
const { test } = require("node:test");
const playing = require("../src/commands/music/playing");

async function run({ position = 0, track = {}, paused = false, voice = "voice", playerVoice = "voice", current = true } = {}) {
  const interaction = { guild: { id: "guild" }, member: { voice: { channel: voice && { id: voice } } } };
  const player = {
    voiceId: playerVoice,
    position,
    paused,
    volume: 75,
    queue: { current: current && {
      title: "Example song",
      uri: "https://example.com/song",
      length: 180000,
      requester: "<@123>",
      ...track,
    } },
  };
  const calls = [];
  const client = {
    player: { players: new Map([["guild", player]]) },
    emotes: { normal: { music: "🎵", clock: "🕒", volume: "🔊" } },
    embed: async (payload, target) => { calls.push({ kind: "embed", payload, target }); },
    errNormal: async (payload, target) => { calls.push({ kind: "error", payload, target }); },
  };
  await playing(client, interaction);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].target, interaction);
  assert.equal(calls[0].payload.type, "editreply");
  return calls[0];
}

function field({ payload }, name) {
  return payload.fields.find((entry) => entry.name.endsWith(name))?.value;
}

test("shows track details and elapsed time at the start", async () => {
  const result = await run();
  assert.equal(result.kind, "embed");
  assert.match(result.payload.title, /Example song/);
  assert.match(field(result, "Progress"), /^00:00 ┃ 🔘▬+ ┃ 03:00$/);
  assert.match(field(result, "Ends at"), /^<t:\d+:f>$/);
  assert.equal(field(result, "Requested By"), "<@123>");
  assert.equal(field(result, "Volume"), "75%");
});

test("shows elapsed and total time without wrapping after 24 hours", async () => {
  const result = await run({ position: 25 * 3600000 + 60000, track: { length: 27 * 3600000 } });
  assert.match(field(result, "Progress"), /^25:01:00 ┃ .+ ┃ 27:00:00$/);
});

test("does not predict an end time while paused", async () => {
  const result = await run({ paused: true, position: 45000 });
  assert.equal(field(result, "Ends at"), undefined);
  assert.match(field(result, "Progress"), /^00:45 ┃ .+ ┃ 03:00$/);
});

test("labels live streams without calculating a progress bar", async () => {
  const result = await run({ track: { isStream: true, length: null } });
  assert.equal(field(result, "Progress"), "Live stream");
  assert.equal(field(result, "Ends at"), undefined);
});

test("handles unknown duration and out-of-range position", async () => {
  const unknown = await run({ track: { length: undefined }, position: NaN });
  assert.equal(field(unknown, "Progress"), "Duration unavailable");
  assert.equal(field(unknown, "Ends at"), undefined);
  const over = await run({ position: 200000 });
  assert.match(field(over, "Progress"), /^03:00 ┃ ▬+🔘 ┃ 03:00$/);
  assert.equal(field(over, "Ends at"), undefined);
});

test("keeps the existing voice and playback checks", async () => {
  for (const [options, message] of [
    [{ voice: null }, /not in a voice channel/],
    [{ playerVoice: "other" }, /not in the same voice channel/],
    [{ current: false }, /no songs playing/],
  ]) {
    const result = await run(options);
    assert.equal(result.kind, "error");
    assert.match(result.payload.error, message);
  }
});
