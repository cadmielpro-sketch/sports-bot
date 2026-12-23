const { ContextMenuCommandBuilder, ApplicationCommandType } = require('discord.js');
const { searchPlayer } = require('../services/espn');

module.exports = {
  data: new ContextMenuCommandBuilder()
    .setName('Player Lookup')
    .setType(ApplicationCommandType.Message),

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    const message = interaction.targetMessage;
    const text = message.content || '';
    const words = text.split(/\s+/).filter(w => w.length > 2);

    if (words.length === 0) {
      await interaction.editReply('No text found in that message to search.');
      return;
    }

    // Try the longest word first as a player name
    const query = words.sort((a, b) => b.length - a.length)[0];

    try {
      const results = await searchPlayer(query);
      if (!results || results.length === 0) {
        await interaction.editReply(`No player found matching **${query}**.`);
        return;
      }

      const player = results[0];
      const name = player.displayName || player.name || query;
      const team = player.team?.displayName || 'Unknown team';
      const position = player.position?.abbreviation || '';

      await interaction.editReply(`**${name}**${position ? ` (${position})` : ''}\nTeam: ${team}\n\nUse \`/nbaprops\` or \`/nflprops\` with this player for full stats.`);
    } catch (err) {
      console.error(err);
      await interaction.editReply('Error looking up player.');
    }
  }
};