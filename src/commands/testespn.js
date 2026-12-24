const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('testespn')
    .setDescription('Test ESPN connection'),

  async execute(interaction) {
    await interaction.deferReply();

    try {
      const res = await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries', {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'application/json,text/plain,*/*',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      });

      const text = await res.text();
      const preview = text.slice(0, 400);

      await interaction.editReply(`Status: ${res.status}\n\nResponse start:\n\`\`\`\n${preview}\n\`\`\``);
    } catch (err) {
      await interaction.editReply(`Error: ${err.message}`);
    }
  }
};