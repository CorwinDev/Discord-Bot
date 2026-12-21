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

  const amount = interaction.options.getInteger("amount");

  if (amount === null)
    return client.simpleEmbed(
      {
        desc: `${client.emotes.normal.volume}┆Current volume is **${player.volume}%**`,
        type: "editreply",
      },
      interaction,
    );

  if (!Number.isInteger(amount) || amount < 0 || amount > 1000)
    return client.errNormal(
      { error: "Enter a whole-number volume from 0% to 1000%.", type: "editreply" },
      interaction,
    );

  try {
    await player.setVolume(amount);
  } catch {
    return client.errNormal(
      { error: "Couldn't change the volume. Try again.", type: "editreply" },
      interaction,
    );
  }

  return client.succNormal(
    {
      text: `Volume set to **${amount}%**`,
      type: "editreply",
    },
    interaction,
  );
};
