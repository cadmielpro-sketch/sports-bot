const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder, ComponentType, EmbedBuilder } = require('discord.js');
const { sendPaginated } = require('../services/pagination');

const nbaTeams = {
  'Atlanta Hawks': 'atl', 'Boston Celtics': 'bos', 'Brooklyn Nets': 'bkn', 'Charlotte Hornets': 'cha',
  'Chicago Bulls': 'chi', 'Cleveland Cavaliers': 'cle', 'Dallas Mavericks': 'dal', 'Denver Nuggets': 'den',
  'Detroit Pistons': 'det', 'Golden State Warriors': 'gs', 'Houston Rockets': 'hou', 'Indiana Pacers': 'ind',
  'LA Clippers': 'lac', 'Los Angeles Lakers': 'lal', 'Memphis Grizzlies': 'mem', 'Miami Heat': 'mia',
  'Milwaukee Bucks': 'mil', 'Minnesota Timberwolves': 'min', 'New Orleans Pelicans': 'no', 'New York Knicks': 'ny',
  'Oklahoma City Thunder': 'okc', 'Orlando Magic': 'orl', 'Philadelphia 76ers': 'phi', 'Phoenix Suns': 'phx',
  'Portland Trail Blazers': 'por', 'Sacramento Kings': 'sac', 'San Antonio Spurs': 'sa', 'Toronto Raptors': 'tor',
  'Utah Jazz': 'uta', 'Washington Wizards': 'wsh'
};

const nflTeams = {
  'Arizona Cardinals': 'ari', 'Atlanta Falcons': 'atl', 'Baltimore Ravens': 'bal', 'Buffalo Bills': 'buf',
  'Carolina Panthers': 'car', 'Chicago Bears': 'chi', 'Cincinnati Bengals': 'cin', 'Cleveland Browns': 'cle',
  'Dallas Cowboys': 'dal', 'Denver Broncos': 'den', 'Detroit Lions': 'det', 'Green Bay Packers': 'gb',
  'Houston Texans': 'hou', 'Indianapolis Colts': 'ind', 'Jacksonville Jaguars': 'jax', 'Kansas City Chiefs': 'kc',
  'Las Vegas Raiders': 'lv', 'Los Angeles Chargers': 'lac', 'Los Angeles Rams': 'lar', 'Miami Dolphins': 'mia',
  'Minnesota Vikings': 'min', 'New England Patriots': 'ne', 'New Orleans Saints': 'no', 'New York Giants': 'nyg',
  'New York Jets': 'nyj', 'Philadelphia Eagles': 'phi', 'Pittsburgh Steelers': 'pit', 'San Francisco 49ers': 'sf',
  'Seattle Seahawks': 'sea', 'Tampa Bay Buccaneers': 'tb', 'Tennessee Titans': 'ten', 'Washington Commanders': 'wsh'
};

function getScore(competitor) {
  if (!competitor) return '0';
  if (typeof competitor.score === 'string' || typeof competitor.score === 'number') return String(competitor.score);
  if (competitor.score && competitor.score.value !== undefined) return String(competitor.score.value);
  return '0';
}

async function fetchSchedule(sport, league, abbr, season) {
  const sportPath = sport === 'nfl' ? 'football' : 'basketball';
  let url = `https://site.api.espn.com/apis/site/v2/sports/${sportPath}/${league}/teams/${abbr}/schedule`;
  if (season) url += `?season=${season}`;
  try {
    const res = await fetch(url);
    return await res.json();
  } catch {
    return { events: [] };
  }
}

async function getGameLeadersEmbed(sport, eventId) {
  try {
    const sportPath = sport === 'nfl' ? 'football' : 'basketball';
    const league = sport === 'nfl' ? 'nfl' : 'nba';
    const url = `https://site.api.espn.com/apis/site/v2/sports/${sportPath}/${league}/summary?event=${eventId}`;
    const res = await fetch(url);
    const data = await res.json();

    const embed = new EmbedBuilder()
      .setTitle('Game Leaders')
      .setColor(0x1D428A)
      .setTimestamp();

    if (data.seasonseries?.summary) {
      embed.addFields({ name: 'Season Series', value: data.seasonseries.summary, inline: false });
    }

    if (data.injuries && Array.isArray(data.injuries)) {
      let injuryText = '';
      data.injuries.forEach(teamInj => {
        const teamName = teamInj.team?.displayName || 'Team';
        const injured = (teamInj.injuries || []).filter(i => {
          const status = (i.status || '').toLowerCase();
          return status && !status.includes('active');
        });
        if (injured.length > 0) {
          injuryText += `**${teamName}**\n`;
          injured.slice(0, 4).forEach(i => {
            injuryText += `• ${i.athlete?.displayName || 'Unknown'}: ${i.status}\n`;
          });
        }
      });
      if (injuryText) {
        embed.addFields({ name: 'Injuries', value: injuryText.slice(0, 1024), inline: false });
      }
    }

    const boxscore = data.boxscore;
    if (boxscore?.players) {
      boxscore.players.forEach(team => {
        const teamName = team.team?.displayName || 'Team';
        let fieldValue = '';

        if (sport === 'nba') {
          const stats = team.statistics?.[0]?.athletes || [];
          const sortedPts = [...stats].sort((a, b) => (Number(b.stats?.[1]) || 0) - (Number(a.stats?.[1]) || 0)).slice(0, 3);
          const sortedReb = [...stats].sort((a, b) => (Number(b.stats?.[5]) || 0) - (Number(a.stats?.[5]) || 0)).slice(0, 3);
          const sortedAst = [...stats].sort((a, b) => (Number(b.stats?.[6]) || 0) - (Number(a.stats?.[6]) || 0)).slice(0, 3);

          fieldValue += '**Points**\n';
          sortedPts.forEach(p => {
            const pts = p.stats?.[1] || '0';
            fieldValue += `• ${p.athlete?.displayName || 'Unknown'}: ${pts}\n`;
          });
          fieldValue += '\n**Rebounds**\n';
          sortedReb.forEach(p => {
            const reb = p.stats?.[5] || '0';
            fieldValue += `• ${p.athlete?.displayName || 'Unknown'}: ${reb}\n`;
          });
          fieldValue += '\n**Assists**\n';
          sortedAst.forEach(p => {
            const ast = p.stats?.[6] || '0';
            fieldValue += `• ${p.athlete?.displayName || 'Unknown'}: ${ast}\n`;
          });
        } else {
          const passing = team.statistics?.find(s => s.name === 'passing')?.athletes || [];
          const rushing = team.statistics?.find(s => s.name === 'rushing')?.athletes || [];
          const receiving = team.statistics?.find(s => s.name === 'receiving')?.athletes || [];

          const sortedPass = [...passing].sort((a, b) => (Number(b.stats?.[1]) || 0) - (Number(a.stats?.[1]) || 0)).slice(0, 1);
          const sortedRush = [...rushing].sort((a, b) => (Number(b.stats?.[1]) || 0) - (Number(a.stats?.[1]) || 0)).slice(0, 3);
          const sortedRec = [...receiving].sort((a, b) => (Number(b.stats?.[1]) || 0) - (Number(a.stats?.[1]) || 0)).slice(0, 3);

          fieldValue += '**Passing**\n';
          sortedPass.forEach(p => {
            const yds = p.stats?.[1] || '0';
            fieldValue += `• ${p.athlete?.displayName || 'Unknown'}: ${yds} yds\n`;
          });
          fieldValue += '\n**Rushing**\n';
          sortedRush.forEach(p => {
            const yds = p.stats?.[1] || '0';
            fieldValue += `• ${p.athlete?.displayName || 'Unknown'}: ${yds} yds\n`;
          });
          fieldValue += '\n**Receiving**\n';
          sortedRec.forEach(p => {
            const yds = p.stats?.[1] || '0';
            fieldValue += `• ${p.athlete?.displayName || 'Unknown'}: ${yds} yds\n`;
          });
        }

        if (fieldValue) {
          embed.addFields({ name: teamName, value: fieldValue.slice(0, 1024), inline: false });
        }
      });
    }

    const firstPlayer = boxscore?.players?.[0]?.statistics?.[0]?.athletes?.[0];
    if (firstPlayer?.athlete?.headshot?.href) {
      embed.setThumbnail(firstPlayer.athlete.headshot.href);
    }

    return embed;
  } catch (err) {
    console.error('Leaders error:', err);
    return new EmbedBuilder().setDescription('Could not load game data.');
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('h2h')
    .setDescription('Head-to-head between two teams')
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
      option.setName('team1')
        .setDescription('First team')
        .setRequired(true)
        .setAutocomplete(true)
    )
    .addStringOption(option =>
      option.setName('team2')
        .setDescription('Second team')
        .setRequired(true)
        .setAutocomplete(true)
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    const sport = interaction.options.getString('sport') || 'nba';
    const list = Object.keys(sport === 'nfl' ? nflTeams : nbaTeams);
    const filtered = list
      .filter(t => t.toLowerCase().includes(focused.toLowerCase()))
      .slice(0, 25)
      .map(t => ({ name: t, value: t }));
    await interaction.respond(filtered);
  },

  async execute(interaction) {
    await interaction.deferReply();
    const sport = interaction.options.getString('sport');
    const team1 = interaction.options.getString('team1');
    const team2 = interaction.options.getString('team2');

    try {
      const teamMap = sport === 'nfl' ? nflTeams : nbaTeams;
      const league = sport === 'nfl' ? 'nfl' : 'nba';

      const abbr1 = teamMap[team1];
      const abbr2 = teamMap[team2];

      if (!abbr1 || !abbr2) {
        await interaction.editReply('One or both teams not recognized. Use the autocomplete suggestions.');
        return;
      }

      const currentYear = new Date().getFullYear();
      const previousYear = currentYear - 1;

      const [currentData, previousData] = await Promise.all([
        fetchSchedule(sport, league, abbr1, currentYear),
        fetchSchedule(sport, league, abbr1, previousYear)
      ]);

      const allEvents = [
        ...(currentData.events || []).map(e => ({ ...e, season: currentYear })),
        ...(previousData.events || []).map(e => ({ ...e, season: previousYear }))
      ];

      let text = `**Head-to-head: ${team1} vs ${team2}**\n\n`;
      const gameOptions = [];
      let found = 0;

      allEvents.forEach(event => {
        const competition = event.competitions?.[0];
        if (!competition) return;

        const home = competition.competitors?.find(c => c.homeAway === 'home');
        const away = competition.competitors?.find(c => c.homeAway === 'away');
        const homeName = home?.team?.displayName || '';
        const awayName = away?.team?.displayName || '';

        if (homeName.toLowerCase().includes(team2.toLowerCase()) || awayName.toLowerCase().includes(team2.toLowerCase())) {
          const homeScore = getScore(home);
          const awayScore = getScore(away);
          const date = event.date ? new Date(event.date).toLocaleDateString() : '';
          const status = competition.status?.type?.shortDetail || 'Final';
          const seasonLabel = event.season === currentYear ? '' : ` (${event.season})`;
          text += `• ${date}${seasonLabel}: ${awayName} ${awayScore} @ ${homeName} ${homeScore} — ${status}\n`;
          found++;

          if (event.id && gameOptions.length < 25) {
            gameOptions.push({
              label: `${date}${seasonLabel}: ${awayName} @ ${homeName}`.slice(0, 100),
              value: String(event.id)
            });
          }
        }
      });

      if (found === 0) {
        text += 'No head-to-head games found in the current or previous season.';
        await interaction.editReply(text);
        return;
      }

      text += `\n*(Select a game below to view leaders)*`;

      const row = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('h2h_leaders')
          .setPlaceholder('View game leaders')
          .addOptions(gameOptions.slice(0, 25))
      );

      const message = await interaction.editReply({ content: text, components: [row] });

      const collector = message.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: 120000
      });

      collector.on('collect', async i => {
        if (i.user.id !== interaction.user.id) {
          await i.reply({ content: 'This menu is not for you.', ephemeral: true });
          return;
        }
        const eventId = i.values[0];
        await i.deferUpdate();
        const leadersEmbed = await getGameLeadersEmbed(sport, eventId);
        await i.followUp({ embeds: [leadersEmbed], ephemeral: true });
      });

      collector.on('end', () => {
        message.edit({ components: [] }).catch(() => {});
      });

    } catch (err) {
      console.error(err);
      await interaction.editReply('Error fetching head-to-head data. Try again in a moment.');
    }
  }
};