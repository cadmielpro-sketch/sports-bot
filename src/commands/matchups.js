const { SlashCommandBuilder } = require('discord.js');
const { sendPaginated } = require('../services/pagination');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('matchup')
    .setDescription('Get key numbers for a matchup')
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
      const scoreboard = await fetchScoreboard(sport);
      const event = findEvent(scoreboard, teamName);
      if (!event) {
        return interaction.editReply(`No upcoming or recent game found for **${teamName}**.`);
      }

      const summary = await fetchSummary(sport, event.id);
      const text = buildMatchupText(event, summary, sport);
      await sendPaginated(interaction, text);
    } catch (err) {
      console.error(err);
      await interaction.editReply('Error fetching matchup data. Try again in a moment.');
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

async function fetchScoreboard(sport) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/scoreboard`);
  return res.json();
}

async function fetchSummary(sport, eventId) {
  const league = sport === 'nba' ? 'basketball/nba' : sport === 'nfl' ? 'football/nfl' : 'hockey/nhl';
  const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${league}/summary?event=${eventId}`);
  return res.json();
}

function findEvent(scoreboard, teamName) {
  const lower = teamName.toLowerCase();
  return (scoreboard.events || []).find(ev => {
    const comps = ev.competitions?.[0]?.competitors || [];
    return comps.some(c =>
      c.team?.displayName?.toLowerCase().includes(lower) ||
      c.team?.abbreviation?.toLowerCase() === lower
    );
  });
}

function buildMatchupText(event, summary, sport) {
  const comp = event.competitions?.[0] || {};
  const home = comp.competitors?.find(c => c.homeAway === 'home');
  const away = comp.competitors?.find(c => c.homeAway === 'away');
  const homeName = home?.team?.displayName || 'Home';
  const awayName = away?.team?.displayName || 'Away';
  const status = comp.status?.type?.description || event.status?.type?.description || 'Scheduled';
  const venue = comp.venue?.fullName || 'TBD';
  const date = event.date ? new Date(event.date).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'TBD';

  let text = `**${awayName} @ ${homeName}**\n`;
  text += `📅 ${date} | ${status}\n`;
  text += `🏟️ ${venue}\n\n`;

  // Betting lines
  const odds = comp.odds?.[0];
  if (odds) {
    text += `**Betting Lines**\n`;
    if (odds.details) text += `Spread: ${odds.details}\n`;
    if (odds.overUnder) text += `Total: ${odds.overUnder}\n`;

    const awayML = odds.awayTeamOdds?.moneyLine;
    const homeML = odds.homeTeamOdds?.moneyLine;
    if (awayML || homeML) {
      text += `Moneyline: ${away?.team?.abbreviation || 'Away'} ${awayML > 0 ? '+' : ''}${awayML || '-'} | ${home?.team?.abbreviation || 'Home'} ${homeML > 0 ? '+' : ''}${homeML || '-'}\n`;
    }
    if (odds.provider?.displayName) text += `Source: ${odds.provider.displayName}\n`;
    text += '\n';
  }

  // Records
  text += `**Records**\n`;
  text += `${away?.team?.abbreviation || 'Away'}: ${away?.records?.[0]?.summary || '-'}\n`;
  text += `${home?.team?.abbreviation || 'Home'}: ${home?.records?.[0]?.summary || '-'}\n\n`;

  // ATS records
  const ats = summary?.againstTheSpread || [];
  if (ats.length >= 2) {
    let atsText = '';
    ats.forEach(team => {
      const name = team.team?.abbreviation || team.team?.displayName || 'Team';
      const record = team.records?.[0]?.summary || team.stats?.find(s => s.name === 'ats')?.displayValue;
      if (record) atsText += `${name}: ${record}\n`;
    });
    if (atsText) text += `**ATS Records**\n${atsText}\n`;
  }

  // Rest
  const restInfo = getRestInfo(summary);
  if (restInfo) text += `**Rest**\n${restInfo}\n\n`;

  // Recent form
  const form = getRecentForm(summary);
  if (form) text += `**Recent Form**\n${form}\n\n`;

  // Season series
  const series = getSeasonSeries(summary);
  if (series) text += `**Season Series**\n${series}\n\n`;

  // Injuries
  const injuries = getInjuries(summary);
  if (injuries) text += `**Injuries**\n${injuries}\n\n`;

  // Broadcast
  const broadcast = getBroadcast(comp, summary);
  if (broadcast) text += `**Broadcast**\n${broadcast}\n\n`;

  // Officials
  const officials = getOfficials(summary);
  if (officials) text += `**Officials**\n${officials}\n\n`;

  // Weather (NFL)
  if (sport === 'nfl' && comp.weather) {
    const w = comp.weather;
    let wText = '';
    if (w.temperature) wText += `Temp: ${w.temperature}°F `;
    if (w.displayValue) wText += w.displayValue;
    if (w.windSpeed) wText += ` | Wind: ${w.windSpeed} mph`;
    if (wText) text += `**Weather**\n${wText}\n\n`;
  }

  return text.trim();
}

function getRestInfo(summary) {
  const notes = summary?.header?.competitions?.[0]?.notes || [];
  const restNotes = notes.filter(n =>
    n.headline?.toLowerCase().includes('rest') ||
    n.headline?.toLowerCase().includes('back-to-back')
  );
  return restNotes.length ? restNotes.map(n => n.headline).join('\n') : null;
}

function getRecentForm(summary) {
  const standings = summary?.standings || [];
  if (standings.length >= 2) {
    return standings.slice(0, 2).map(s => {
      const name = s.team?.abbreviation || s.team?.displayName || 'Team';
      const rec = s.stats?.find(st => st.name === 'record')?.displayValue || '-';
      return `${name}: ${rec}`;
    }).join('\n');
  }
  return null;
}

function getSeasonSeries(summary) {
  const series = summary?.seasonseries;
  if (!series) return null;
  const events = series.events || [];
  if (!events.length) return null;
  const homeWins = events.filter(e => e.competitors?.find(c => c.homeAway === 'home')?.winner).length;
  const awayWins = events.length - homeWins;
  return `Series: ${awayWins}-${homeWins} (${events.length} games)`;
}

function getInjuries(summary) {
  const injuries = summary?.injuries || [];
  if (!injuries.length) return null;
  let text = '';
  injuries.forEach(teamInj => {
    const teamName = teamInj.team?.displayName || 'Team';
    const players = (teamInj.injuries || []).filter(p => !p.status?.toLowerCase().includes('active'));
    if (players.length) {
      text += `**${teamName}**\n`;
      players.slice(0, 8).forEach(p => {
        const status = p.status || 'Unknown';
        const comment = p.comment || p.details?.detail || '';
        text += `• ${p.athlete?.displayName || 'Player'}: ${status}${comment ? ` — ${comment.slice(0, 60)}` : ''}\n`;
      });
      text += '\n';
    }
  });
  return text.trim() || null;
}

function getBroadcast(comp, summary) {
  const broadcasts = comp.broadcasts || summary?.broadcasts || [];
  if (!broadcasts.length) return null;
  return broadcasts.map(b => b.names?.join(', ') || b.shortName || 'TBD').join(', ');
}

function getOfficials(summary) {
  const officials = summary?.gameInfo?.officials || [];
  if (!officials.length) return null;
  return officials.map(o => o.displayName).join(', ');
}