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

  const duration = track.length;
  if (track.isStream || !track.isSeekable || !Number.isFinite(duration) || duration <= 0) {
    return client.errNormal(
      {
        error: "You can't seek in the current track.",
        type: "editreply",
      },
      interaction,
    );
  }

  const seconds = interaction.options.getNumber("time");
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > duration / 1000) {
    return client.errNormal(
      {
        error: `Enter a time between 0 and ${duration / 1000} seconds.`,
        type: "editreply",
      },
      interaction,
    );
  }

  const position = Math.round(seconds * 1000);
  try {
    await player.seek(position);
  } catch {
    return client.errNormal(
      {
        error: "Couldn't seek in the current track. Try again.",
        type: "editreply",
      },
      interaction,
    );
  }

  const index = Math.round((position / duration) * 9);
  const bar = "▬".repeat(index) + "🔘" + "▬".repeat(9 - index);
  return client.succNormal(
    {
      text: `Jumped to ${formatTime(position)}`,
      fields: [
        {
          name: `${client.emotes.normal.music}┆Progress`,
          value: `${formatTime(position)} ┃ ${bar} ┃ ${formatTime(duration)}`,
          inline: false,
        },
      ],
      type: "editreply",
    },
    interaction,
  );
};

function formatTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const parts = hours > 0 ? [hours, minutes, seconds % 60] : [minutes, seconds % 60];
  return parts.map((part) => String(part).padStart(2, "0")).join(":");
}
