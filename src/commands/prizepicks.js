const { SlashCommandBuilder } = require('discord.js');
const { sendPaginated } = require('../services/pagination');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('prizepicks')
    .setDescription('Show PrizePicks lines')
    .addStringOption(option =>
      option.setName('sport')
        .setDescription('Select sport')
        .setRequired(true)
        .addChoices(
          { name: 'NBA', value: 'NBA' },
          { name: 'NFL', value: 'NFL' },
          { name: 'NHL', value: 'NHL' }
        ))
    .addStringOption(option =>
      option.setName('player')
        .setDescription('Player name (optional)')
        .setRequired(false)),

  async execute(interaction) {
    await interaction.deferReply();
    const sport = interaction.options.getString('sport');
    const player = interaction.options.getString('player');

    try {
      const lines = await fetchPrizePicks(sport, player);
      const text = formatLines(lines, sport, player);
      await sendPaginated(interaction, text);
    } catch (err) {
      console.error(err);
      await interaction.editReply('Error fetching PrizePicks lines.');
    }
  }
};

async function fetchPrizePicks(league, player) {
  const url = new URL('https://prizepicksapi.com/api/v1/projections');
  url.searchParams.set('league', league);
  url.searchParams.set('view', 'compact');
  url.searchParams.set('limit', '30');
  if (player) url.searchParams.set('search', player);

  const res = await fetch(url, {
    headers: {
      'Authorization': `Bearer ${process.env.PRIZEPICKS_API_KEY}`,
      'X-User-Request': 'Discord bot props lookup'
    }
  });

  if (!res.ok) throw new Error(`API error ${res.status}`);
  const data = await res.json();
  return data.data || [];
}

function formatLines(lines, sport, player) {
  if (!lines.length) {
    return `No PrizePicks lines found${player ? ` for ${player}` : ''} in ${sport}.`;
  }

  const grouped = {};
  lines.forEach(l => {
    const name = l.player || 'Player';
    const stat = l.stat || 'Stat';
    const line = l.line ?? '?';
    const tier = l.tier === 'goblin' ? '🟢' : l.tier === 'demon' ? '🔴' : '';

    if (!grouped[name]) grouped[name] = [];
    grouped[name].push(`• ${stat} ${line} ${tier}`.trim());
  });

  let text = `**PrizePicks — ${sport}${player ? ` | ${player}` : ''}**\n\n`;
  for (const [name, props] of Object.entries(grouped)) {
    text += `**${name}**\n${props.join('\n')}\n\n`;
  }
  return text.trim();
}