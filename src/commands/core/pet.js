const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const db = require('../../database/db');
const eco = require('../../database/economy');
const gzw = require('../../config/core');

const speciesChoices = [
  { name: 'Sói', value: 'wolf', emoji: '🐺' },
  { name: 'Mèo', value: 'cat', emoji: '🐱' },
  { name: 'Rồng', value: 'dragon', emoji: '🐉' },
  { name: 'Hổ', value: 'tiger', emoji: '🐯' }
];

function getPet(guildId, userId) {
  return db.prepare('SELECT * FROM pets WHERE guildId = ? AND userId = ?').get(guildId, userId);
}

module.exports = {
  group: 'GZW CORE',
  cooldown: 3,
  data: new SlashCommandBuilder()
    .setName('pet')
    .setDescription('Nuôi và tương tác với pet')
    .addSubcommand((sub) => sub.setName('adopt').setDescription('Nhận một pet mới')
      .addStringOption((option) => option.setName('loai').setDescription('Loại pet').setRequired(true).addChoices(...speciesChoices))
      .addStringOption((option) => option.setName('ten').setDescription('Tên pet').setRequired(true).setMinLength(1).setMaxLength(30)))
    .addSubcommand((sub) => sub.setName('status').setDescription('Xem trạng thái pet'))
    .addSubcommand((sub) => sub.setName('feed').setDescription('Cho pet ăn'))
    .addSubcommand((sub) => sub.setName('play').setDescription('Chơi cùng pet để thêm kinh nghiệm')),

  async execute(interaction) {
    const guildId = interaction.guildId;
    const userId = interaction.user.id;
    const sub = interaction.options.getSubcommand();

    if (sub === 'adopt') {
      const existing = getPet(guildId, userId);
      if (existing) return interaction.reply({ content: 'Bạn đã có một pet. Dùng `/pet status` để xem.', flags: MessageFlags.Ephemeral });
      const species = interaction.options.getString('loai');
      const name = interaction.options.getString('ten').trim();
      const now = Date.now();
      db.prepare(`INSERT INTO pets (guildId, userId, species, name, level, xp, hunger, happiness, lastTickAt, createdAt)
        VALUES (?, ?, ?, ?, 1, 0, 100, 100, ?, ?)`).run(guildId, userId, species, name, now, now);
      const choice = speciesChoices.find((item) => item.value === species);
      return interaction.reply({ content: `${choice?.emoji || '🐾'} Bạn đã nhận pet **${name}** (${choice?.name || species}).`, flags: MessageFlags.Ephemeral });
    }

    let pet = getPet(guildId, userId);
    if (!pet) return interaction.reply({ content: 'Bạn chưa có pet. Dùng `/pet adopt` để nhận.', flags: MessageFlags.Ephemeral });

    if (sub === 'feed') {
      db.prepare('UPDATE pets SET hunger = MIN(100, hunger + 25), happiness = MIN(100, happiness + 5), lastTickAt = ? WHERE guildId = ? AND userId = ?')
        .run(Date.now(), guildId, userId);
      pet = getPet(guildId, userId);
    } else if (sub === 'play') {
      const spent = eco.spendCoins(guildId, userId, 20, 'pet_play', 'Chơi cùng pet');
      if (!spent.ok) return interaction.reply({ content: 'Chơi cùng pet cần 20 tiền ảo.', flags: MessageFlags.Ephemeral });
      const xpGain = 25;
      let xp = pet.xp + xpGain;
      let level = pet.level;
      while (xp >= level * 100) {
        xp -= level * 100;
        level += 1;
      }
      db.prepare('UPDATE pets SET level = ?, xp = ?, happiness = MIN(100, happiness + 15), hunger = MAX(0, hunger - 10), lastTickAt = ? WHERE guildId = ? AND userId = ?')
        .run(level, xp, Date.now(), guildId, userId);
      pet = getPet(guildId, userId);
    }

    const choice = speciesChoices.find((item) => item.value === pet.species);
    const embed = new EmbedBuilder().setColor(gzw.brandColor).setTitle(`${choice?.emoji || '🐾'} ${pet.name}`)
      .addFields(
        { name: 'Loài', value: choice?.name || pet.species, inline: true },
        { name: 'Cấp', value: String(pet.level), inline: true },
        { name: 'Kinh nghiệm', value: `${pet.xp}/${pet.level * 100}`, inline: true },
        { name: 'No bụng', value: `${pet.hunger}/100`, inline: true },
        { name: 'Hạnh phúc', value: `${pet.happiness}/100`, inline: true }
      );
    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }
};
