const { SlashCommandBuilder } = require('discord.js');
const { sendPaginated } = require('../services/pagination');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('insights')
    .setDescription('Find value spots from rest, injuries, ATS, streaks, and playoff race')
    .addStringOption(option =>
      option.setName('sport')
        .setDescription('Select sport')
        .setRequired(true)
        .addChoices(
          { name: 'NBA', value: 'nba' },
          { name: 'NFL', value: 'nfl' },
          { name: 'NHL', value: 'nhl' }
        )),

  async execute(interaction) {
    await interaction.deferReply();
    const sport = interaction.options.getString('sport');

    try {
      const [scoreboard, injuries, standings] = await Promise.all([
        fetchScoreboard(sport),
        fetchInjuries(sport),
        sport === 'nfl' ? fetchStandings(sport) : Promise.resolve({})
      ]);

      const text = await buildValueSpots(scoreboard, injuries, standings, sport);
      await sendPaginated(interaction, text);
    } catch (err) {
      console.error(err);
      await interaction.editReply('Error fetching insights. Try again in a moment.');
    }
  }
};

async function fetchScoreboard(sport) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/scoreboard`);
  return res.json();
}

async function fetchInjuries(sport) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/injuries`);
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

async function fetchTeamSchedule(sport, teamId) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  try {
    const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/teams/${teamId}/schedule`);
    return res.json();
  } catch {
    return {};
  }
}

async function fetchATS(sport, teamId) {
  const year = new Date().getFullYear();
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  try {
    const res = await fetch(`https://sports.core.api.espn.com/v2/sports/${league}/seasons/${year}/types/2/teams/${teamId}/ats`);
    const data = await res.json();
    return data.items?.[0]?.summary || null;
  } catch {
    return null;
  }
}

function getPlayoffNote(standings, teamId) {
  if (!standings.children) return null;
  for (const conf of standings.children) {
    for (const div of conf.standings?.entries || []) {
      if (div.team?.id === teamId) {
        const seed = div.stats?.find(s => s.name === 'playoffSeed')?.displayValue;
        const gb = div.stats?.find(s => s.name === 'gamesBehind')?.displayValue;
        if (seed && parseInt(seed) <= 7) return `Seed ${seed}`;
        if (gb && gb !== '0') return `${gb} GB of playoff spot`;
        return 'In playoff position';
      }
    }
  }
  return null;
}

async function buildValueSpots(scoreboard, injuries, standings, sport) {
  const events = scoreboard.events || [];
  if (!events.length) return `No games found for ${sport.toUpperCase()} today.`;

  const date = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  let text = `**${sport.toUpperCase()} Value Spots — ${date}**\n\n`;

  const spots = [];

  for (const event of events) {
    const comp = event.competitions?.[0];
    if (!comp) continue;

    const home = comp.competitors?.find(c => c.homeAway === 'home');
    const away = comp.competitors?.find(c => c.homeAway === 'away');
    if (!home || !away) continue;

    const homeName = home.team?.displayName || 'Home';
    const awayName = away.team?.displayName || 'Away';
    const homeAbbr = home.team?.abbreviation || 'H';
    const awayAbbr = away.team?.abbreviation || 'A';
    const homeId = home.team?.id;
    const awayId = away.team?.id;

    const odds = comp.odds?.[0];
    const spread = odds?.details || '';
    const total = odds?.overUnder ? `O/U: ${odds.overUnder}` : '';

    const notes = [];

    // Injuries
    const homeInjuries = getTeamInjuries(injuries, homeId);
    const awayInjuries = getTeamInjuries(injuries, awayId);
    if (awayInjuries.length) notes.push(`${awayAbbr} key injury: ${awayInjuries[0]}`);
    if (homeInjuries.length) notes.push(`${homeAbbr} key injury: ${homeInjuries[0]}`);

    // Playoff notes (NFL only)
    if (sport === 'nfl' && standings.children) {
      const homePlayoff = getPlayoffNote(standings, homeId);
      const awayPlayoff = getPlayoffNote(standings, awayId);
      if (homePlayoff) notes.push(`${homeAbbr} ${homePlayoff}`);
      if (awayPlayoff) notes.push(`${awayAbbr} ${awayPlayoff}`);
    }

    // ATS + form + rest
    if (homeId && awayId) {
      const [homeSched, awaySched, homeATS, awayATS] = await Promise.all([
        fetchTeamSchedule(sport, homeId),
        fetchTeamSchedule(sport, awayId),
        fetchATS(sport, homeId),
        fetchATS(sport, awayId)
      ]);

      const homeRest = getRestDays(homeSched);
      const awayRest = getRestDays(awaySched);
      const homeStreak = getStreak(homeSched, homeName);
      const awayStreak = getStreak(awaySched, awayName);
      const homeForm = getLast5(homeSched, homeName);
      const awayForm = getLast5(awaySched, awayName);

      if (homeATS) notes.push(`${homeAbbr} ${homeATS} ATS`);
      if (awayATS) notes.push(`${awayAbbr} ${awayATS} ATS`);
      if (homeStreak) notes.push(`${homeAbbr} on ${homeStreak}`);
      if (awayStreak) notes.push(`${awayAbbr} on ${awayStreak}`);

      if (sport === 'nba') {
        if (homeRest === 0) notes.push(`${homeAbbr} on B2B`);
        if (awayRest === 0) notes.push(`${awayAbbr} on B2B`);
        if (homeRest >= 2 && awayRest < 2) notes.push(`${homeAbbr} rest edge (${homeRest} days)`);
        if (awayRest >= 2 && homeRest < 2) notes.push(`${awayAbbr} rest edge (${awayRest} days)`);
      } else {
        if (homeRest !== null && homeRest <= 4) notes.push(`${homeAbbr} short week`);
        if (awayRest !== null && awayRest <= 4) notes.push(`${awayAbbr} short week`);
        if (homeRest >= 10) notes.push(`${homeAbbr} coming off bye`);
        if (awayRest >= 10) notes.push(`${awayAbbr} coming off bye`);
      }

      if (homeForm || awayForm) {
        notes.push(`Last 5: ${awayAbbr} ${awayForm || 'N/A'}, ${homeAbbr} ${homeForm || 'N/A'}`);
      }
    }

    // Weather (NFL)
    if (sport === 'nfl' && comp.weather) {
      const w = comp.weather;
      if (w.temperature && w.temperature < 40) notes.push(`Cold (${w.temperature}°)`);
      if (w.windSpeed && w.windSpeed > 15) notes.push(`Wind ${w.windSpeed} mph`);
    }

    if (notes.length) {
      spots.push({
        matchup: `${awayName} @ ${homeName}`,
        spread,
        total,
        notes
      });
    }
  }

  if (!spots.length) {
    return `No clear value spots found for ${sport.toUpperCase()} today.\n\nAll games look relatively even.`;
  }

  spots.forEach(spot => {
    text += `**${spot.matchup}**\n`;
    if (spot.spread || spot.total) text += `${spot.spread}${spot.spread && spot.total ? ' | ' : ''}${spot.total}\n`;
    text += `🔥 ${spot.notes.join(' | ')}\n\n`;
  });

  return text.trim();
}

function getTeamInjuries(injuries, teamId) {
  if (!injuries.injuries || !teamId) return [];
  const team = injuries.injuries.find(i => i.team?.id === teamId);
  if (!team) return [];
  return (team.injuries || [])
    .filter(i => i.status === 'Out' || i.status === 'Doubtful')
    .map(i => `${i.athlete?.shortName || i.athlete?.displayName || 'Player'} (${i.status})`)
    .slice(0, 1);
}

function getRestDays(schedule) {
  const events = (schedule.events || []).filter(e => e.competitions?.[0]?.status?.type?.completed);
  if (!events.length) return null;
  const lastGame = events[events.length - 1];
  const lastDate = new Date(lastGame.date);
  const today = new Date();
  return Math.floor((today - lastDate) / (1000 * 60 * 60 * 24));
}

function getStreak(schedule, teamName) {
  const events = (schedule.events || [])
    .filter(e => e.competitions?.[0]?.status?.type?.completed)
    .slice(-10)
    .reverse();

  if (!events.length) return null;

  let streak = 0;
  let type = null;

  for (const e of events) {
    const comp = e.competitions?.[0];
    const team = comp?.competitors?.find(c => c.team?.displayName === teamName);
    const won = team?.winner === true;
    if (type === null) type = won;
    if (won === type) streak++;
    else break;
  }

  if (streak < 2) return null;
  return `${streak}-game ${type ? 'win' : 'loss'} streak`;
}

function getLast5(schedule, teamName) {
  const events = (schedule.events || [])
    .filter(e => e.competitions?.[0]?.status?.type?.completed)
    .slice(-5);

  if (!events.length) return null;

  let wins = 0;
  events.forEach(e => {
    const comp = e.competitions?.[0];
    const team = comp?.competitors?.find(c => c.team?.displayName === teamName);
    if (team?.winner === true) wins++;
  });

  return `${wins}-${events.length - wins}`;
}