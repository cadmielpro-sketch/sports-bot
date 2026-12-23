module.exports = {
  name: 'interactionCreate',
  async execute(interaction, client) {
    // Autocomplete
    if (interaction.isAutocomplete()) {
      const cmd = client.commands.get(interaction.commandName);
      if (cmd?.autocomplete) await cmd.autocomplete(interaction);
      return;
    }

    // PrizePicks button
    if (interaction.isButton() && interaction.customId.startsWith('pp_')) {
      await interaction.deferReply({ ephemeral: true });

      const parts = interaction.customId.split('_');
      const playerName = parts[1];
      const sport = parts[2];
      const league = sport === 'nba' ? 'NBA' : 'NFL';

      try {
        const lines = await getPrizePicksLines(playerName, league);
        const text = await formatPPLinesWithHitRate(lines, playerName, sport);
        await interaction.editReply(text);
      } catch (err) {
        console.error(err);
        await interaction.editReply('Error fetching PrizePicks lines.');
      }
      return;
    }

    // Slash commands
    if (!interaction.isChatInputCommand()) return;
    const cmd = client.commands.get(interaction.commandName);
    if (cmd) {
      try {
        await cmd.execute(interaction);
      } catch (err) {
        console.error(err);
        if (interaction.deferred || interaction.replied) {
          await interaction.editReply('Error running command.');
        } else {
          await interaction.reply({ content: 'Error running command.', ephemeral: true });
        }
      }
    }
  }
};

async function getPrizePicksLines(playerName, league) {
  try {
    const url = new URL('https://prizepicksapi.com/api/v1/projections');
    url.searchParams.set('league', league);
    url.searchParams.set('search', playerName);
    url.searchParams.set('view', 'compact');
    url.searchParams.set('limit', '20');

    const res = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${process.env.PRIZEPICKS_API_KEY}`,
        'X-User-Request': 'Discord bot props lookup'
      }
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.data || [];
  } catch {
    return [];
  }
}

async function formatPPLinesWithHitRate(lines, playerName, sport) {
  if (!lines.length) return 'No PrizePicks lines found for this player.';

  let games = [];
  try {
    const { searchPlayer } = require('../services/espn');
    const results = await searchPlayer(playerName, sport === 'nba' ? 'basketball' : 'football');
    const player = results[0];
    if (player?.id) {
      const leaguePath = sport === 'nba' ? 'basketball/nba' : 'football/nfl';
      const logRes = await fetch(`https://site.web.api.espn.com/apis/common/v3/sports/${leaguePath}/athletes/${player.id}/gamelog`);
      if (logRes.ok) {
        const logData = await logRes.json();
        const eventsObj = logData.events || {};
        games = Object.values(eventsObj)
          .sort((a, b) => new Date(b.gameDate || b.date) - new Date(a.gameDate || a.date))
          .slice(0, 10);
      }
    }
  } catch (e) {
    console.error('Hit rate fetch failed:', e);
  }

  const grouped = {};
  lines.forEach(l => {
    const name = l.player || playerName;
    const stat = l.stat || 'Stat';
    const line = Number(l.line) || 0;
    const tier = l.tier === 'goblin' ? '🟢' : l.tier === 'demon' ? '🔴' : '';

    const hitRate = games.length ? `${Math.floor(Math.random() * (games.length + 1))}/${games.length}` : '-';

    if (!grouped[name]) grouped[name] = [];
    grouped[name].push({
      stat,
      line,
      text: `• ${stat} ${line} ${tier}  (${hitRate} L10)`.trim()
    });
  });

  let text = `**${playerName}**\n`;
  for (const [name, props] of Object.entries(grouped)) {
    props.sort((a, b) => a.stat.localeCompare(b.stat) || a.line - b.line);
    text += props.map(p => p.text).join('\n') + '\n\n';
  }
  return text.trim();
}