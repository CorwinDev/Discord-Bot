/**
 * @type {import("../../typings.d").Command}
 */
module.exports = async (client, interaction, args) => {
  const player = client.player.players.get(interaction.guild.id);

  const channel = interaction.member.voice.channel;
  if (!channel)
    return client.errNormal(
      {
        error: `You're not in a voice channel!`,
        type: "editreply",
      },
      interaction,
    );

  if (player && channel.id !== player?.voiceId)
    return client.errNormal(
      {
        error: `You're not in the same voice channel!`,
        type: "editreply",
      },
      interaction,
    );

  const track = player?.queue.current;
  if (!track)
    return client.errNormal(
      {
        error: "There are no songs playing in this server",
        type: "editreply",
      },
      interaction,
    );

  const duration = Number.isFinite(track.length) && track.length > 0 ? track.length : null;
  const position = Number.isFinite(player.position) ? Math.max(0, player.position) : 0;
  const elapsed = duration === null ? position : Math.min(position, duration);
  const fields = [
    {
      name: "👤┆Requested By",
      value: track.requester ? String(track.requester) : "Unknown",
      inline: true,
    },
  ];

  if (!track.isStream && duration !== null && !player.paused && elapsed < duration) {
    const end = Math.floor((Date.now() + duration - elapsed) / 1000);
    fields.push({
      name: `${client.emotes.normal.clock}┆Ends at`,
      value: `<t:${end}:f>`,
      inline: true,
    });
  }

  fields.push(
    {
      name: `${client.emotes.normal.volume}┆Volume`,
      value: `${player.volume}%`,
      inline: true,
    },
    {
      name: `${client.emotes.normal.music}┆Progress`,
      value: track.isStream
        ? "Live stream"
        : duration === null
          ? "Duration unavailable"
          : `${formatTime(elapsed)} ┃ ${progressBar(elapsed, duration)} ┃ ${formatTime(duration)}`,
      inline: false,
    },
  );

  return client.embed(
    {
      title: `${client.emotes.normal.music}・${track.title}`,
      url: track.uri,
      thumbnail: track.thumbnail,
      fields,
      type: "editreply",
    },
    interaction,
  );
};

function progressBar(elapsed, duration) {
  const index = Math.round((elapsed / duration) * 9);
  return "▬".repeat(index) + "🔘" + "▬".repeat(9 - index);
}

function formatTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const parts = hours > 0 ? [hours, minutes, seconds % 60] : [minutes, seconds % 60];
  return parts.map((part) => String(part).padStart(2, "0")).join(":");
}
