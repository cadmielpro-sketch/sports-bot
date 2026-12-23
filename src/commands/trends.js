const { SlashCommandBuilder } = require('discord.js');
const { sendPaginated } = require('../services/pagination');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('trends')
    .setDescription('Get team trends and recent form')
    .addStringOption(option =>
      option.setName('sport')
        .setDescription('Select sport')
        .setRequired(true)
        .addChoices(
          { name: 'NBA', value: 'nba' },
          { name: 'NFL', value: 'nfl' },
          { name: 'NHL', value: 'nhl' }
        ))
    .addStringOption(option =>
      option.setName('team')
        .setDescription('Team name')
        .setRequired(true)
        .setAutocomplete(true)),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    const sport = interaction.options.getString('sport') || 'nba';
    const teams = await getTeams(sport);
    const filtered = teams.filter(t => t.toLowerCase().includes(focused.toLowerCase())).slice(0, 25);
    await interaction.respond(filtered.map(t => ({ name: t, value: t })));
  },

  async execute(interaction) {
    await interaction.deferReply();
    const sport = interaction.options.getString('sport');
    const teamName = interaction.options.getString('team');

    try {
      const teams = await getTeams(sport);
      const matched = teams.find(t => t.toLowerCase() === teamName.toLowerCase());
      if (!matched) {
        return interaction.editReply(`Team **${teamName}** not found. Use the autocomplete suggestions.`);
      }

      const teamId = await getTeamId(sport, matched);
      if (!teamId) {
        return interaction.editReply(`Could not find team ID for **${matched}**.`);
      }

      const [schedule, stats, standings] = await Promise.all([
        fetchSchedule(sport, teamId),
        fetchStats(sport, teamId),
        fetchStandings(sport)
      ]);

      const text = buildTrendsText(matched, schedule, stats, standings, sport);
      await sendPaginated(interaction, text);
    } catch (err) {
      console.error(err);
      await interaction.editReply('Error fetching trends. Try again in a moment.');
    }
  }
};

async function getTeams(sport) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/teams`);
    const data = await res.json();
    return (data.sports?.[0]?.leagues?.[0]?.teams || []).map(t => t.team.displayName);
  } catch {
    return [];
  }
}

async function getTeamId(sport, teamName) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/teams`);
    const data = await res.json();
    const team = (data.sports?.[0]?.leagues?.[0]?.teams || []).find(t => t.team.displayName === teamName);
    return team?.team?.id;
  } catch {
    return null;
  }
}

async function fetchSchedule(sport, teamId) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/teams/${teamId}/schedule`);
    return res.json();
  } catch {
    return {};
  }
}

async function fetchStats(sport, teamId) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/teams/${teamId}/statistics`);
    return res.json();
  } catch {
    return {};
  }
}

async function fetchStandings(sport) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  try {
    const res = await fetch(`https://site.api.espn.com/apis/v2/sports/${league}/standings`);
    return res.json();
  } catch {
    return {};
  }
}

function getScore(scoreObj) {
  if (!scoreObj) return '0';
  if (typeof scoreObj === 'string' || typeof scoreObj === 'number') return String(scoreObj);
  return scoreObj.displayValue || String(scoreObj.value || '0');
}

function buildTrendsText(teamName, schedule, stats, standings, sport) {
  const events = (schedule.events || []).filter(e => e.competitions?.[0]?.status?.type?.completed);
  const recent = events.slice(-10).reverse();

  let text = `**${teamName} Trends**\n\n`;

  // Records
  const last5 = getRecord(events.slice(-5), teamName);
  const last10 = getRecord(events.slice(-10), teamName);
  const home = getRecord(events.filter(e => {
    const comp = e.competitions?.[0];
    return comp?.competitors?.find(c => c.team?.displayName === teamName)?.homeAway === 'home';
  }), teamName);
  const away = getRecord(events.filter(e => {
    const comp = e.competitions?.[0];
    return comp?.competitors?.find(c => c.team?.displayName === teamName)?.homeAway === 'away';
  }), teamName);
  const streak = getStreak(events, teamName);

  text += `**Records**\n`;
  text += `Last 5: ${last5}\n`;
  text += `Last 10: ${last10}\n`;
  text += `Home: ${home}\n`;
  text += `Away: ${away}\n`;
  text += `Streak: ${streak}\n\n`;

  // Standings
  const standing = findStanding(standings, teamName);
  if (standing) {
    text += `**Standings**\n`;
    text += `Record: ${standing.record || '-'}\n`;
    if (standing.conference) text += `Conference: ${standing.conference}\n`;
    if (standing.division) text += `Division: ${standing.division}\n`;
    text += '\n';
  }

  // Stats
  if (sport === 'nfl') {
    text += buildNFLStats(stats);
  } else if (sport === 'nba') {
    text += buildNBAStats(stats);
  }

  // Recent games
  if (recent.length) {
    text += `**Recent Games**\n`;
    recent.slice(0, 5).forEach(e => {
      const result = getGameResult(e, teamName);
      text += `• ${result}\n`;
    });
  }

  return text.trim();
}

function getRecord(events, teamName) {
  let wins = 0, losses = 0;
  events.forEach(e => {
    const comp = e.competitions?.[0];
    const team = comp?.competitors?.find(c => c.team?.displayName === teamName);
    if (team?.winner) wins++;
    else losses++;
  });
  return `${wins}-${losses}`;
}

function getStreak(events, teamName) {
  if (!events.length) return '-';
  const last = events[events.length - 1];
  const team = last.competitions?.[0]?.competitors?.find(c => c.team?.displayName === teamName);
  const won = team?.winner;
  const type = won ? 'W' : 'L';
  let count = 1;
  for (let i = events.length - 2; i >= 0; i--) {
    const t = events[i].competitions?.[0]?.competitors?.find(c => c.team?.displayName === teamName);
    if ((t?.winner && type === 'W') || (!t?.winner && type === 'L')) count++;
    else break;
  }
  return `${type}${count}`;
}

function getGameResult(event, teamName) {
  const comp = event.competitions?.[0];
  const team = comp?.competitors?.find(c => c.team?.displayName === teamName);
  const opp = comp?.competitors?.find(c => c.team?.displayName !== teamName);
  const score = getScore(team?.score);
  const oppScore = getScore(opp?.score);
  const won = team?.winner;
  const result = won ? 'W' : 'L';
  const oppName = opp?.team?.abbreviation || opp?.team?.displayName || 'Opp';
  return `${result} ${oppName} ${score}-${oppScore}`;
}

function findStanding(standings, teamName) {
  const children = standings.children || [];
  for (const conf of children) {
    for (const div of conf.standings?.entries || []) {
      if (div.team?.displayName === teamName) {
        return {
          record: div.stats?.find(s => s.name === 'overall')?.displayValue,
          conference: conf.name,
          division: div.group?.name
        };
      }
    }
  }
  return null;
}

function buildNFLStats(stats) {
  const categories = stats.results?.stats?.categories || [];
  const games = parseFloat(findStat(categories, 'defensive', 'teamGamesPlayed')?.displayValue || findStat(categories, 'general', 'gamesPlayed')?.displayValue || 1);

  let text = `**Defense (Per Game)**\n`;

  const sacks = parseFloat(findStat(categories, 'defensive', 'sacks')?.displayValue || 0);
  const ints = parseFloat(findStat(categories, 'defensiveInterceptions', 'interceptions')?.displayValue || 0);
  const tfl = parseFloat(findStat(categories, 'defensive', 'tacklesForLoss')?.displayValue || 0);
  const pd = parseFloat(findStat(categories, 'defensive', 'passesDefended')?.displayValue || 0);
  const ff = parseFloat(findStat(categories, 'general', 'fumblesForced')?.displayValue || 0);

  if (games > 0) {
    text += `Sacks/G: ${(sacks / games).toFixed(1)}\n`;
    text += `INT/G: ${(ints / games).toFixed(1)}\n`;
    text += `TFL/G: ${(tfl / games).toFixed(1)}\n`;
    text += `PD/G: ${(pd / games).toFixed(1)}\n`;
    text += `FF/G: ${(ff / games).toFixed(1)}\n`;
  }
  text += '\n';

  const passYds = findStat(categories, 'passing', 'netPassingYardsPerGame');
  const rushYds = findStat(categories, 'rushing', 'rushingYardsPerGame');
  const ppg = findStat(categories, 'scoring', 'totalPointsPerGame');

  text += `**Offense (Per Game)**\n`;
  if (ppg) text += `PPG: ${ppg.displayValue || '-'}\n`;
  if (passYds) text += `Pass Yds/G: ${passYds.displayValue || '-'}\n`;
  if (rushYds) text += `Rush Yds/G: ${rushYds.displayValue || '-'}\n`;
  text += '\n';

  return text;
}

function buildNBAStats(stats) {
  const categories = stats.results?.stats?.categories || [];
  let text = `**Offense**\n`;

  const ppg = findStat(categories, 'offensive', 'avgPoints');
  const fg = findStat(categories, 'offensive', 'fieldGoalPct');
  const three = findStat(categories, 'offensive', 'threePointPct');
  const ast = findStat(categories, 'offensive', 'avgAssists');
  const to = findStat(categories, 'offensive', 'avgTurnovers');

  if (ppg) text += `PPG: ${ppg.displayValue || '-'} (avg ~114)\n`;
  if (fg) text += `FG%: ${fg.displayValue || '-'} (avg ~46%)\n`;
  if (three) text += `3PT%: ${three.displayValue || '-'} (avg ~36%)\n`;
  if (ast) text += `AST/G: ${ast.displayValue || '-'} (avg ~26)\n`;
  if (to) text += `TO/G: ${to.displayValue || '-'} (avg ~14)\n`;
  text += '\n';

  text += `**Defense**\n`;
  const blk = findStat(categories, 'defensive', 'avgBlocks');
  const stl = findStat(categories, 'defensive', 'avgSteals');
  const dreb = findStat(categories, 'defensive', 'avgDefensiveRebounds');

  if (blk) text += `BLK/G: ${blk.displayValue || '-'} (avg ~4.5)\n`;
  if (stl) text += `STL/G: ${stl.displayValue || '-'} (avg ~7.5)\n`;
  if (dreb) text += `DREB/G: ${dreb.displayValue || '-'} (avg ~33)\n`;
  text += '\n';

  return text;
}

function findStat(categories, categoryName, statName) {
  const cat = categories.find(c => c.name?.toLowerCase() === categoryName.toLowerCase());
  if (!cat) return null;
  return (cat.stats || []).find(s => s.name?.toLowerCase() === statName.toLowerCase());
}