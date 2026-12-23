const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, ComponentType } = require('discord.js');
const { searchPlayer } = require('../services/espn');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nbaprops')
    .setDescription('NBA player props, stats, and hit rates')
    .addStringOption(option =>
      option.setName('player')
        .setDescription('Player name')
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
          { name: 'Last 20', value: 20 }
        )
    )
    .addIntegerOption(option =>
      option.setName('threshold')
        .setDescription('Optional over/under threshold')
        .setRequired(false)
        .addChoices(
          { name: '10', value: 10 },
          { name: '15', value: 15 },
          { name: '20', value: 20 },
          { name: '25', value: 25 },
          { name: '30', value: 30 },
          { name: '35', value: 35 },
          { name: '40', value: 40 }
        )
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    if (!focused || focused.length < 2) {
      await interaction.respond([]);
      return;
    }

    try {
      const results = await searchPlayer(focused, 'basketball');
      const suggestions = results.slice(0, 25).map(r => ({
        name: r.displayName || r.name || 'Unknown',
        value: r.displayName || r.name || 'Unknown'
      }));
      await interaction.respond(suggestions.length ? suggestions : [{ name: 'No matches', value: focused }]);
    } catch {
      await interaction.respond([{ name: 'Search failed', value: focused }]);
    }
  },

  async execute(interaction) {
    await interaction.deferReply();
    const playerNameInput = interaction.options.getString('player');
    const gameCount = interaction.options.getInteger('games') || 5;
    let threshold = interaction.options.getInteger('threshold');

    try {
      const results = await searchPlayer(playerNameInput, 'basketball');
      const player = results.find(r =>
        (r.displayName || r.name || '').toLowerCase().includes(playerNameInput.toLowerCase())
      ) || results[0];

      if (!player || !player.id) {
        await interaction.editReply(`Could not find player **${playerNameInput}**.`);
        return;
      }

      const playerId = player.id;
      const playerName = player.displayName || playerNameInput;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('custom_threshold')
          .setLabel('Custom Threshold')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`pp_${playerName}_nba`)
          .setLabel('PrizePicks')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('📊')
      );

      const logRes = await fetch(`https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/${playerId}/gamelog`);
      const logData = await logRes.json();

      const eventsObj = logData.events || {};
      const games = Object.values(eventsObj)
        .sort((a, b) => new Date(b.gameDate || b.date) - new Date(a.gameDate || a.date))
        .slice(0, gameCount);

      let statsMap = {};
      if (logData.seasonTypes && Array.isArray(logData.seasonTypes)) {
        logData.seasonTypes.forEach(st => {
          if (st.categories && Array.isArray(st.categories)) {
            st.categories.forEach(cat => {
              if (cat.events && Array.isArray(cat.events)) {
                cat.events.forEach(ev => {
                  if (ev.eventId && ev.stats) statsMap[ev.eventId] = ev.stats;
                });
              }
            });
          }
        });
      }

      const labels = logData.labels || [];
      const get = (label) => labels.indexOf(label);

      const ptsIndex = get('PTS');
      const rebIndex = get('REB');
      const astIndex = get('AST');
      const stlIndex = get('STL');
      const blkIndex = get('BLK');
      const pfIndex = get('PF');

      const buildText = (thresh) => {
        let result = `**Last ${gameCount} games for ${playerName}**\n\n`;
        let overPts = 0, overReb = 0, overAst = 0, overPra = 0;

        if (games.length === 0) {
          result += 'No recent games found.';
        } else {
          games.forEach(game => {
            const opp = game.opponent?.abbreviation || 'Opp';
            const resultStr = game.gameResult || '';
            const gameId = game.id;

            let statsLine = '';
            if (statsMap[gameId] && Array.isArray(statsMap[gameId])) {
              const s = statsMap[gameId];
              const pts = ptsIndex >= 0 ? Number(s[ptsIndex]) || 0 : 0;
              const reb = rebIndex >= 0 ? Number(s[rebIndex]) || 0 : 0;
              const ast = astIndex >= 0 ? Number(s[astIndex]) || 0 : 0;
              const stl = stlIndex >= 0 ? s[stlIndex] : '-';
              const blk = blkIndex >= 0 ? s[blkIndex] : '-';
              const pf = pfIndex >= 0 ? s[pfIndex] : '-';
              const pra = pts + reb + ast;

              if (thresh) {
                if (pts > thresh) overPts++;
                if (reb > thresh) overReb++;
                if (ast > thresh) overAst++;
                if (pra > thresh) overPra++;
              }

              statsLine = ` ${pts} pts | ${reb} reb | ${ast} ast | ${stl} stl | ${blk} blk | ${pf} fouls → **${pra} PRA**`;
            }

            result += `• vs ${opp} (${resultStr}):${statsLine}\n`;
          });

          if (thresh) {
            result += `\n**Over ${thresh}:**\n`;
            result += `• Points: ${overPts}/${games.length}\n`;
            result += `• Rebounds: ${overReb}/${games.length}\n`;
            result += `• Assists: ${overAst}/${games.length}\n`;
            result += `• PRA: ${overPra}/${games.length}`;
          }
        }
        return result;
      };

      const text = buildText(threshold);
      const message = await interaction.editReply({ content: text, components: [row] });

      const collector = message.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 120000
      });

      collector.on('collect', async i => {
        if (i.customId.startsWith('pp_')) return;

        if (i.user.id !== interaction.user.id) {
          await i.reply({ content: 'This button is not for you.', ephemeral: true });
          return;
        }

        const modal = new ModalBuilder()
          .setCustomId('custom_threshold_modal')
          .setTitle('Custom Threshold');

        const input = new TextInputBuilder()
          .setCustomId('threshold_value')
          .setLabel('Enter a number (e.g. 22)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(3);

        modal.addComponents(new ActionRowBuilder().addComponents(input));
        await i.showModal(modal);

        const modalSubmit = await i.awaitModalSubmit({ time: 60000 }).catch(() => null);
        if (!modalSubmit) return;

        const value = Number(modalSubmit.fields.getTextInputValue('threshold_value'));
        if (isNaN(value) || value <= 0) {
          await modalSubmit.reply({ content: 'Please enter a valid number.', ephemeral: true });
          return;
        }

        threshold = value;
        const newText = buildText(threshold);
        await modalSubmit.update({ content: newText, components: [row] });
      });

      collector.on('end', () => {
        message.edit({ components: [] }).catch(() => {});
      });

    } catch (err) {
      console.error(err);
      await interaction.editReply(`Error looking up props for **${playerNameInput}**.`);
    }
  }
};