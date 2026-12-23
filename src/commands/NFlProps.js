const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, ComponentType } = require('discord.js');
const { searchPlayer } = require('../services/espn');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nflprops')
    .setDescription('NFL player props and stats')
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
          { name: 'Last 16', value: 16 }
        )
    )
    .addIntegerOption(option =>
      option.setName('threshold')
        .setDescription('Optional threshold for hit rate')
        .setRequired(false)
        .addChoices(
          { name: '150 pass yds', value: 150 },
          { name: '200 pass yds', value: 200 },
          { name: '225 pass yds', value: 225 },
          { name: '250 pass yds', value: 250 },
          { name: '275 pass yds', value: 275 },
          { name: '300 pass yds', value: 300 },
          { name: '30 rush yds', value: 30 },
          { name: '40 rush yds', value: 40 },
          { name: '50 rush yds', value: 50 },
          { name: '60 rush yds', value: 60 },
          { name: '70 rush yds', value: 70 },
          { name: '80 rush yds', value: 80 },
          { name: '100 rush yds', value: 100 },
          { name: '1+ pass TD', value: 1 },
          { name: '2+ pass TD', value: 2 }
        )
    ),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    if (!focused || focused.length < 2) {
      await interaction.respond([]);
      return;
    }

    try {
      const results = await searchPlayer(focused, 'football');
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
      const results = await searchPlayer(playerNameInput, 'football');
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
          .setCustomId('custom_threshold_nfl')
          .setLabel('Custom Threshold')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`pp_${playerName}_nfl`)
          .setLabel('PrizePicks')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('📊')
      );

      const logRes = await fetch(`https://site.web.api.espn.com/apis/common/v3/sports/football/nfl/athletes/${playerId}/gamelog`);
      if (!logRes.ok) {
        await interaction.editReply(`Could not fetch game log for **${playerName}**.`);
        return;
      }
      const logData = await logRes.json();

      const eventsObj = logData.events || {};
      const games = Object.values(eventsObj)
        .sort((a, b) => new Date(b.gameDate || b.date) - new Date(a.gameDate || a.date))
        .slice(0, gameCount);

      const labels = logData.labels || [];
      const idx = (label) => labels.indexOf(label);

      const statsByGame = {};
      (logData.seasonTypes || []).forEach(st => {
        (st.categories || []).forEach(cat => {
          (cat.events || []).forEach(ev => {
            if (ev.eventId && Array.isArray(ev.stats)) {
              statsByGame[ev.eventId] = ev.stats;
            }
          });
        });
      });

      const buildText = (thresh) => {
        let text = `**Last ${gameCount} games for ${playerName}**\n\n`;
        let overPass = 0;
        let overRush = 0;

        if (games.length === 0) {
          text += 'No recent games found.';
        } else {
          games.forEach(game => {
            const opp = game.opponent?.abbreviation || 'Opp';
            const result = game.gameResult || '';
            const gameId = game.id;
            const s = statsByGame[gameId];

            if (!s || !Array.isArray(s)) {
              text += `• vs ${opp} (${result}): No stats available\n`;
              return;
            }

            const get = (label) => {
              const i = idx(label);
              return i >= 0 && s[i] !== undefined ? s[i] : '-';
            };

            const cmp = get('CMP');
            const att = get('ATT');
            const passYds = Number(get('YDS')) || 0;
            const passTD = get('TD');
            const int = get('INT');
            const cmpPct = get('CMP%');

            const carIdx = labels.lastIndexOf('CAR');
            const rushYdsIdx = labels.indexOf('YDS', labels.indexOf('YDS') + 1);
            const rushTDIdx = labels.indexOf('TD', labels.indexOf('TD') + 1);

            const car = carIdx >= 0 && s[carIdx] !== undefined ? s[carIdx] : '-';
            const rushYds = rushYdsIdx >= 0 && s[rushYdsIdx] !== undefined ? Number(s[rushYdsIdx]) || 0 : 0;
            const rushTD = rushTDIdx >= 0 && s[rushTDIdx] !== undefined ? s[rushTDIdx] : '-';

            const rec = get('REC');
            const recYds = get('YDS');
            const recTD = get('TD');

            if (thresh) {
              if (thresh > 10) {
                if (passYds > thresh) overPass++;
                if (rushYds > thresh) overRush++;
              } else {
                if (Number(passTD) >= thresh) overPass++;
              }
            }

            const parts = [];
            if (att && att !== '-') {
              parts.push(`Pass: ${cmp}/${att}, ${passYds} yds, ${passTD} TD, ${int} INT${cmpPct !== '-' ? ` (${cmpPct}%)` : ''}`);
            }
            if (car && car !== '-' && Number(car) > 0) {
              parts.push(`Rush: ${car} car, ${rushYds} yds${rushTD !== '-' && Number(rushTD) > 0 ? `, ${rushTD} TD` : ''}`);
            }
            if (rec && rec !== '-' && Number(rec) > 0) {
              parts.push(`Rec: ${rec} rec, ${recYds} yds${recTD !== '-' && Number(recTD) > 0 ? `, ${recTD} TD` : ''}`);
            }

            const statsLine = parts.length ? parts.join(' | ') : 'No stats available';
            text += `• vs ${opp} (${result}): ${statsLine}\n`;
          });

          if (thresh) {
            text += `\n**Over ${thresh}:**\n`;
            if (thresh > 10) {
              text += `• Passing yards: ${overPass}/${games.length}\n`;
              text += `• Rushing yards: ${overRush}/${games.length}`;
            } else {
              text += `• Passing TDs: ${overPass}/${games.length}`;
            }
          }
        }
        return text;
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
          .setCustomId('custom_threshold_modal_nfl')
          .setTitle('Custom Threshold');

        const input = new TextInputBuilder()
          .setCustomId('threshold_value')
          .setLabel('Enter a number (e.g. 225)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(4);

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
      console.error('NFL props error:', err);
      await interaction.editReply(`Error looking up NFL props for **${playerNameInput}**. Try again in a moment.`);
    }
  }
};