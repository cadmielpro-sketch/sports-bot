const { SlashCommandBuilder } = require('discord.js');
const { addPro } = require('../services/pro');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setpro')
    .setDescription('Mark this server as Pro (admin only)')
    .setDefaultMemberPermissions(0), // only server admins

  async execute(interaction) {
    addPro(interaction.guildId);
    await interaction.reply({ content: 'This server is now **Pro**.', ephemeral: true });
  }
};