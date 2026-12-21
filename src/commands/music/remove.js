const getMusicQueueIndex = require("../../assets/utils/musicQueueIndex");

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

  const number = interaction.options.getNumber("number");
  const index = getMusicQueueIndex(number, player.queue.size);

  if (index === -1)
    return client.errNormal(
      {
        error: player.queue.size
          ? `Choose a whole song number from 1 to ${player.queue.size}.`
          : "There are no upcoming songs in the queue.",
        type: "editreply",
      },
      interaction,
    );

  const targetSong = player.queue[index];
  player.queue.remove(index);

  client.succNormal(
    {
      text: `Removed **${targetSong.title}** from the queue`,
      type: "editreply",
    },
    interaction,
  );
};
