const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, MessageFlags } = require('discord.js');
const db = require('../../database/db');
const eco = require('../../database/economy');
const gzw = require('../../config/core');

const GACHA_PRICE = 500;

module.exports = {
  group: 'GZW CORE',
  cooldown: 3,
  data: new SlashCommandBuilder()
    .setName('market')
    .setDescription('Mua role, xem role shop và quay gacha')
    .setDMPermission(false)
    .addSubcommand((sub) => sub.setName('roles').setDescription('Xem role đang bán'))
    .addSubcommand((sub) => sub.setName('buy').setDescription('Mua role bằng tiền ảo')
      .addRoleOption((option) => option.setName('role').setDescription('Role muốn mua').setRequired(true)))
    .addSubcommand((sub) => sub.setName('gacha').setDescription(`Quay banner role/pet với ${GACHA_PRICE} tiền ảo`))
    .addSubcommand((sub) => sub.setName('role-add').setDescription('(Quản trị) Đưa role vào cửa hàng')
      .addRoleOption((option) => option.setName('role').setDescription('Role bán').setRequired(true))
      .addIntegerOption((option) => option.setName('gia').setDescription('Giá tiền ảo').setRequired(true).setMinValue(1).setMaxValue(1000000)))
    .addSubcommand((sub) => sub.setName('role-remove').setDescription('(Quản trị) Gỡ role khỏi cửa hàng')
      .addRoleOption((option) => option.setName('role').setDescription('Role cần gỡ').setRequired(true))),

  async execute(interaction) {
    const guildId = interaction.guildId;
    const sub = interaction.options.getSubcommand();

    if (sub === 'role-add' || sub === 'role-remove') {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: 'Cần quyền Quản lý máy chủ.', flags: MessageFlags.Ephemeral });
      }
      const role = interaction.options.getRole('role');
      if (sub === 'role-add') {
        const price = interaction.options.getInteger('gia');
        db.prepare(`INSERT INTO role_shop_items (guildId, roleId, price, enabled, createdBy, createdAt)
          VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT(guildId, roleId) DO UPDATE SET price=excluded.price, enabled=1, createdAt=excluded.createdAt`)
          .run(guildId, role.id, price, interaction.user.id, Date.now());
        return interaction.reply({ content: `✅ Đã đưa ${role} vào role shop với giá ${price.toLocaleString('vi-VN')} tiền ảo.`, flags: MessageFlags.Ephemeral });
      }
      db.prepare('DELETE FROM role_shop_items WHERE guildId = ? AND roleId = ?').run(guildId, role.id);
      return interaction.reply({ content: `✅ Đã gỡ ${role} khỏi role shop.`, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'roles') {
      const rows = db.prepare('SELECT * FROM role_shop_items WHERE guildId = ? AND enabled = 1 ORDER BY price').all(guildId);
      const embed = new EmbedBuilder().setColor(gzw.brandColor).setTitle('🎭 Role Shop')
        .setDescription(rows.length
          ? rows.map((row) => `<@&${row.roleId}> — **${row.price.toLocaleString('vi-VN')}** tiền ảo`).join('\n')
          : 'Chưa có role nào đang bán.');
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (sub === 'buy') {
      const role = interaction.options.getRole('role');
      if (role.managed || role.permissions.has(PermissionFlagsBits.Administrator) || role.permissions.has(PermissionFlagsBits.ManageGuild)) {
        return interaction.reply({ content: 'Role này không được phép bán trong cửa hàng.', flags: MessageFlags.Ephemeral });
      }
      const item = db.prepare('SELECT * FROM role_shop_items WHERE guildId = ? AND roleId = ? AND enabled = 1').get(guildId, role.id);
      if (!item) return interaction.reply({ content: 'Role này không đang bán.', flags: MessageFlags.Ephemeral });
      if (interaction.member.roles.cache.has(role.id)) return interaction.reply({ content: 'Bạn đã sở hữu role này.', flags: MessageFlags.Ephemeral });
      const spent = eco.spendCoins(guildId, interaction.user.id, item.price, 'role_shop', `Mua role ${role.id}`);
      if (!spent.ok) return interaction.reply({ content: `Không đủ tiền ảo. Cần ${item.price.toLocaleString('vi-VN')}; bạn còn ${spent.balance.toLocaleString('vi-VN')}.`, flags: MessageFlags.Ephemeral });
      await interaction.member.roles.add(role, 'Mua role bằng market').catch(() => null);
      return interaction.reply({ content: `✅ Đã mua ${role}. Số dư còn: **${spent.balance.toLocaleString('vi-VN')}** tiền ảo.`, flags: MessageFlags.Ephemeral });
    }

    const spent = eco.spendCoins(guildId, interaction.user.id, GACHA_PRICE, 'gacha', 'Quay banner role/pet');
    if (!spent.ok) return interaction.reply({ content: `Gacha cần ${GACHA_PRICE} tiền ảo. Bạn còn ${spent.balance.toLocaleString('vi-VN')}.`, flags: MessageFlags.Ephemeral });

    const roles = db.prepare('SELECT * FROM role_shop_items WHERE guildId = ? AND enabled = 1').all(guildId);
    const roll = Math.random();
    let rarity;
    let rewardType;
    let rewardId;

    if (roll < 0.03 && roles.length) {
      rarity = 'SSR'; rewardType = 'role'; rewardId = roles[Math.floor(Math.random() * roles.length)].roleId;
    } else if (roll < 0.18) {
      rarity = 'SR'; rewardType = 'pet_fragment'; rewardId = ['wolf', 'cat', 'dragon', 'tiger'][Math.floor(Math.random() * 4)];
    } else {
      rarity = 'R'; rewardType = 'pet_fragment'; rewardId = ['wolf', 'cat', 'dragon', 'tiger'][Math.floor(Math.random() * 4)];
    }

    db.prepare(`INSERT INTO gacha_pulls (guildId, userId, bannerId, rewardType, rewardId, rarity, createdAt)
      VALUES (?, ?, 'role-pet-banner', ?, ?, ?, ?)`).run(guildId, interaction.user.id, rewardType, rewardId, rarity, Date.now());

    if (rewardType === 'role') {
      const role = interaction.guild.roles.cache.get(rewardId);
      if (role) await interaction.member.roles.add(role, 'Gacha banner').catch(() => null);
      return interaction.reply({ content: `🎉 **${rarity}** — ${role || 'Role'} đã được trao! Số dư còn **${spent.balance.toLocaleString('vi-VN')}** tiền ảo.`, flags: MessageFlags.Ephemeral });
    }
    eco.addCoins(guildId, interaction.user.id, rarity === 'SR' ? 100 : 25, 'gacha', `Thưởng ${rarity} gacha`, `gacha:${Date.now()}:${interaction.user.id}`);
    return interaction.reply({ content: `✨ **${rarity}** — nhận mảnh pet **${rewardId}** và thưởng tiền ảo${rarity === 'SR' ? ' 100' : ' 25'}!`, flags: MessageFlags.Ephemeral });
  }
};
