const { SlashCommandBuilder } = require('discord.js');
const { sendPaginated } = require('../services/pagination');

const nbaTeams = ['Atlanta Hawks', 'Boston Celtics', 'Brooklyn Nets', 'Charlotte Hornets', 'Chicago Bulls', 'Cleveland Cavaliers', 'Dallas Mavericks', 'Denver Nuggets', 'Detroit Pistons', 'Golden State Warriors', 'Houston Rockets', 'Indiana Pacers', 'LA Clippers', 'Los Angeles Lakers', 'Memphis Grizzlies', 'Miami Heat', 'Milwaukee Bucks', 'Minnesota Timberwolves', 'New Orleans Pelicans', 'New York Knicks', 'Oklahoma City Thunder', 'Orlando Magic', 'Philadelphia 76ers', 'Phoenix Suns', 'Portland Trail Blazers', 'Sacramento Kings', 'San Antonio Spurs', 'Toronto Raptors', 'Utah Jazz', 'Washington Wizards'];
const nflTeams = ['Arizona Cardinals', 'Atlanta Falcons', 'Baltimore Ravens', 'Buffalo Bills', 'Carolina Panthers', 'Chicago Bears', 'Cincinnati Bengals', 'Cleveland Browns', 'Dallas Cowboys', 'Denver Broncos', 'Detroit Lions', 'Green Bay Packers', 'Houston Texans', 'Indianapolis Colts', 'Jacksonville Jaguars', 'Kansas City Chiefs', 'Las Vegas Raiders', 'Los Angeles Chargers', 'Los Angeles Rams', 'Miami Dolphins', 'Minnesota Vikings', 'New England Patriots', 'New Orleans Saints', 'New York Giants', 'New York Jets', 'Philadelphia Eagles', 'Pittsburgh Steelers', 'San Francisco 49ers', 'Seattle Seahawks', 'Tampa Bay Buccaneers', 'Tennessee Titans', 'Washington Commanders'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('gamelog')
    .setDescription('Show recent team game log')
    .addStringOption(option =>
      option.setName('sport')
        .setDescription('Sport')
        .setRequired(true)
        .addChoices(
          { name: 'NBA', value: 'nba' },
          { name: 'NFL', value: 'nfl' }
        )
    )
    .addStringOption(option =>
      option.setName('team')
        .setDescription('Team name')
        .setRequired(true)
        .setAutocomplete(true)
    )
    .addIntegerOption(option =>
      option.setName('games')
        .setDescription('How many recent games')
        .setRequired(false)
        .addChoices(
          { name: 'Last 5', value: 5 },
          { name: 'Last 10', value: 10 },
          { name: 'Last 15', value: 15 }
        )
    ),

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
    const teamInput = interaction.options.getString('team');
    const gameCount = interaction.options.getInteger('games') || 5;

    try {
      const league = sport === 'nfl' ? 'nfl' : 'nba';
      const sportPath = sport === 'nfl' ? 'football' : 'basketball';
      const url = `https://site.api.espn.com/apis/site/v2/sports/${sportPath}/${league}/scoreboard?limit=50`;
      const res = await fetch(url);
      const data = await res.json();

      let text = `**Recent games for ${teamInput}**\n\n`;
      let found = 0;

      (data.events || []).forEach(event => {
        if (found >= gameCount) return;
        const competition = event.competitions?.[0];
        if (!competition) return;

        const home = competition.competitors?.find(c => c.homeAway === 'home');
        const away = competition.competitors?.find(c => c.homeAway === 'away');
        const homeName = home?.team?.displayName || '';
        const awayName = away?.team?.displayName || '';

        if (homeName.toLowerCase().includes(teamInput.toLowerCase()) || awayName.toLowerCase().includes(teamInput.toLowerCase())) {
          const homeScore = home?.score || '0';
          const awayScore = away?.score || '0';
          const isHome = homeName.toLowerCase().includes(teamInput.toLowerCase());
          const opponent = isHome ? awayName : homeName;
          const teamScore = isHome ? homeScore : awayScore;
          const oppScore = isHome ? awayScore : homeScore;
          const result = Number(teamScore) > Number(oppScore) ? 'W' : 'L';

          text += `• vs ${opponent}: ${teamScore}-${oppScore} (${result})\n`;
          found++;
        }
      });

      if (found === 0) text += 'No recent games found for that team.';
      await sendPaginated(interaction, text);
    } catch (err) {
      console.error(err);
      await interaction.editReply('Error fetching game log. Try again in a moment.');
    }
  }
};