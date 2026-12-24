const { SlashCommandBuilder } = require('discord.js');
const { fetchInjuries } = require('../services/espn');
const { sendPaginated } = require('../services/pagination');

const nbaTeams = ['Atlanta Hawks', 'Boston Celtics', 'Brooklyn Nets', 'Charlotte Hornets', 'Chicago Bulls', 'Cleveland Cavaliers', 'Dallas Mavericks', 'Denver Nuggets', 'Detroit Pistons', 'Golden State Warriors', 'Houston Rockets', 'Indiana Pacers', 'LA Clippers', 'Los Angeles Lakers', 'Memphis Grizzlies', 'Miami Heat', 'Milwaukee Bucks', 'Minnesota Timberwolves', 'New Orleans Pelicans', 'New York Knicks', 'Oklahoma City Thunder', 'Orlando Magic', 'Philadelphia 76ers', 'Phoenix Suns', 'Portland Trail Blazers', 'Sacramento Kings', 'San Antonio Spurs', 'Toronto Raptors', 'Utah Jazz', 'Washington Wizards'];
const nflTeams = ['Arizona Cardinals', 'Atlanta Falcons', 'Baltimore Ravens', 'Buffalo Bills', 'Carolina Panthers', 'Chicago Bears', 'Cincinnati Bengals', 'Cleveland Browns', 'Dallas Cowboys', 'Denver Broncos', 'Detroit Lions', 'Green Bay Packers', 'Houston Texans', 'Indianapolis Colts', 'Jacksonville Jaguars', 'Kansas City Chiefs', 'Las Vegas Raiders', 'Los Angeles Chargers', 'Los Angeles Rams', 'Miami Dolphins', 'Minnesota Vikings', 'New England Patriots', 'New Orleans Saints', 'New York Giants', 'New York Jets', 'Philadelphia Eagles', 'Pittsburgh Steelers', 'San Francisco 49ers', 'Seattle Seahawks', 'Tampa Bay Buccaneers', 'Tennessee Titans', 'Washington Commanders'];

function normalize(name) {
  return (name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('injuries')
    .setDescription('Current injury report (NBA or NFL)')
    .addStringOption(o => o.setName('sport').setDescription('Sport').setRequired(true).addChoices(
      { name: 'NBA', value: 'nba' },
      { name: 'NFL', value: 'nfl' }
    ))
    .addStringOption(o => o.setName('team').setDescription('Team name').setRequired(true).setAutocomplete(true)),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    const sport = interaction.options.getString('sport') || 'nba';
    const list = sport === 'nfl' ? nflTeams : nbaTeams;
    const filtered = list
      .filter(t => t.toLowerCase().includes(focused.toLowerCase()))
      .slice(0, 25)
      .map(t => ({ name: t, value: t }));
    await interaction.respond(filtered);
  },

  async execute(interaction) {
    await interaction.deferReply();
    const sport = interaction.options.getString('sport');
    const teamInputRaw = interaction.options.getString('team');
    const teamInput = normalize(teamInputRaw);

    try {
      const injuries = await fetchInjuries(sport);
      let fullText = `**${sport.toUpperCase()} Injuries**\n\n`;
      let found = false;

      for (const group of injuries) {
        const groupName = group.displayName || '';
        const normalizedGroup = normalize(groupName);

        if (
          normalizedGroup.includes(teamInput) ||
          teamInput.includes(normalizedGroup) ||
          normalizedGroup === teamInput
        ) {
          found = true;
          fullText += `**${groupName}**\n`;

          const list = (group.injuries || []).filter(inj => {
            const status = (inj.status || '').toLowerCase();
            return status && !['active', 'healthy'].includes(status);
          });

          if (list.length === 0) {
            fullText += '• No injuries currently listed.\n';
          } else {
            list.forEach(inj => {
              const name = inj.athlete?.displayName || 'Unknown';
              const status = inj.status || 'N/A';
              const comment = (inj.shortComment || inj.longComment || '').slice(0, 140);
              fullText += `• **${name}**: ${status}${comment ? ` — ${comment}` : ''}\n`;
            });
          }
          fullText += '\n';
        }
      }

      if (!found) {
        fullText += 'No matching team found. Try using the autocomplete suggestions.';
      }

      await sendPaginated(interaction, fullText);
    } catch (err) {
      console.error(err);
      await interaction.editReply('Error fetching injuries. Try again in a moment.');
    }
  }
};