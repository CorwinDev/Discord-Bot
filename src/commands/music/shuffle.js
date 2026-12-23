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

  if (!player || !player.queue.current)
    return client.errNormal(
      {
        error: "There are no songs playing in this server",
        type: "editreply",
      },
      interaction,
    );

  if (player.queue.size < 2)
    return client.errNormal(
      {
        error: "At least two upcoming songs are needed to shuffle the queue.",
        type: "editreply",
      },
      interaction,
    );

  player.queue.shuffle();

  client.succNormal(
    {
      text: `Shuffled the queue!`,
      type: "editreply",
    },
    interaction,
  );
};
