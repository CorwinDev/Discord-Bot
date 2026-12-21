const PAGE_SIZE = 15;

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

  const queue = player.queue;
  const page = interaction.options.getInteger("page") ?? 1;
  const pageCount = Math.max(1, Math.ceil(queue.length / PAGE_SIZE));

  if (!Number.isInteger(page) || page < 1 || page > pageCount)
    return client.errNormal(
      { error: `Choose a queue page from 1 to ${pageCount}.`, type: "editreply" },
      interaction,
    );

  const start = (page - 1) * PAGE_SIZE;
  const rows = [];
  for (let index = start; index < Math.min(start + PAGE_SIZE, queue.length); index += 1) {
    const track = queue[index];
    rows.push(`**[#${index + 1}]**┆${shortTitle(track.title, 45)} (${requestedBy(track)})`);
  }

  const status = rows.length
    ? [`Page **${page}/${pageCount}** · ${queue.length} upcoming`, ...rows].join("\n")
    : "No more music in the queue";
  const thumbnail = queue.current.thumbnail || interaction.guild.iconURL({ size: 1024 });

  return client.embed(
    {
      title: `${client.emotes.normal.music}・Songs queue - ${interaction.guild.name}`,
      desc: status,
      thumbnail,
      fields: [
        {
          name: `${client.emotes.normal.music} Current song:`,
          value: `${shortTitle(queue.current.title, 200)} (${requestedBy(queue.current)})`,
        },
      ],
      type: "editreply",
    },
    interaction,
  );
};

function shortTitle(title, maxLength) {
  return title.length > maxLength ? `${title.slice(0, maxLength)}…` : title;
}

function requestedBy(track) {
  return track.requester?.id ? `Requested by <@!${track.requester.id}>` : "Unknown requester";
}
