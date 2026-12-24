const { SlashCommandBuilder } = require('discord.js');
const { fetchInjuries } = require('../services/espn');
const { sendPaginated } = require('../services/pagination');

const nbaTeams = ['Atlanta Hawks', 'Boston Celtics', 'Brooklyn Nets', 'Charlotte Hornets', 'Chicago Bulls', 'Cleveland Cavaliers', 'Dallas Mavericks', 'Denver Nuggets', 'Detroit Pistons', 'Golden State Warriors', 'Houston Rockets', 'Indiana Pacers', 'LA Clippers', 'Los Angeles Lakers', 'Memphis Grizzlies', 'Miami Heat', 'Milwaukee Bucks', 'Minnesota Timberwolves', 'New Orleans Pelicans', 'New York Knicks', 'Oklahoma City Thunder', 'Orlando Magic', 'Philadelphia 76ers', 'Phoenix Suns', 'Portland Trail Blazers', 'Sacramento Kings', 'San Antonio Spurs', 'Toronto Raptors', 'Utah Jazz', 'Washington Wizards'];
const nflTeams = ['Arizona Cardinals', 'Atlanta Falcons', 'Baltimore Ravens', 'Buffalo Bills', 'Carolina Panthers', 'Chicago Bears', 'Cincinnati Bengals', 'Cleveland Browns', 'Dallas Cowboys', 'Denver Broncos', 'Detroit Lions', 'Green Bay Packers', 'Houston Texans', 'Indianapolis Colts', 'Jacksonville Jaguars', 'Kansas City Chiefs', 'Las Vegas Raiders', 'Los Angeles Chargers', 'Los Angeles Rams', 'Miami Dolphins', 'Minnesota Vikings', 'New England Patriots', 'New Orleans Saints', 'New York Giants', 'New York Jets', 'Philadelphia Eagles', 'Pittsburgh Steelers', 'San Francisco 49ers', 'Seattle Seahawks', 'Tampa Bay Buccaneers', 'Tennessee Titans', 'Washington Commanders'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('injuries')
    .setDescription('Current injury report (NBA or NFL)')
    .addStringOption(o => o.setName('sport').setDescription('Sport').setRequired(true).addChoices({ name: 'NBA', value: 'nba' }, { name: 'NFL', value: 'nfl' }))
    .addStringOption(o => o.setName('team').setDescription('Team name').setRequired(true).setAutocomplete(true)),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    const sport = interaction.options.getString('sport') || 'nba';
    const list = sport === 'nfl' ? nflTeams : nbaTeams;
    const filtered = list.filter(t => t.toLowerCase().includes(focused.toLowerCase())).slice(0, 25).map(t => ({ name: t, value: t }));
    await interaction.respond(filtered);
  },

  async execute(interaction) {
    await interaction.deferReply();
    const sport = interaction.options.getString('sport');

    try {
      const injuries = await fetchInjuries(sport);
      await interaction.editReply(`Injuries data length: ${injuries?.length || 0}\nFirst team: ${injuries?.[0]?.displayName || 'none'}`);
    } catch (err) {
      console.error(err);
      await interaction.editReply('Fetch failed: ' + err.message);
    }
  }
};