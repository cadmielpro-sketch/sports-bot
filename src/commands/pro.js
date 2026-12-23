const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { isPro } = require('../services/pro');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('pro')
    .setDescription('Check Pro status or upgrade this server'),

  async execute(interaction) {
    const guildId = interaction.guildId;
    const pro = isPro(guildId);

    if (pro) {
      await interaction.reply({ content: 'This server has **Pro** access.', ephemeral: true });
      return;
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('Upgrade Server — $25/month')
        .setStyle(ButtonStyle.Link)
        .setURL('https://buy.stripe.com/test_dRmdR8coi6xRcnzdujcV200')
    );

    await interaction.reply({
      content: '**Sports Bot Pro**\n\nUpgrade this server for $25/month to unlock Pro features.',
      components: [row],
      ephemeral: true
    });
  }
};