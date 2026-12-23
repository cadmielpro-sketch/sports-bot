const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } = require('discord.js');

function splitIntoPages(text, maxLength = 1800) {
  const pages = [];
  const lines = text.split('\n');
  let current = '';
  for (const line of lines) {
    if ((current + line + '\n').length > maxLength) {
      if (current) pages.push(current.trim());
      current = line + '\n';
    } else {
      current += line + '\n';
    }
  }
  if (current) pages.push(current.trim());
  return pages.length ? pages : [text];
}

async function sendPaginated(interaction, fullText) {
  const pages = splitIntoPages(fullText);
  let page = 0;

  const getRow = () => new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('prev').setLabel('◀ Previous').setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
    new ButtonBuilder().setCustomId('next').setLabel('Next ▶').setStyle(ButtonStyle.Secondary).setDisabled(page === pages.length - 1)
  );

  const message = await interaction.editReply({
    content: pages[page] + (pages.length > 1 ? `\n\n*Page ${page + 1}/${pages.length}*` : ''),
    components: pages.length > 1 ? [getRow()] : []
  });

  if (pages.length <= 1) return;

  const collector = message.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: 120000
  });

  collector.on('collect', async i => {
    if (i.user.id !== interaction.user.id) {
      await i.reply({ content: 'These buttons are not for you.', ephemeral: true });
      return;
    }
    if (i.customId === 'prev' && page > 0) page--;
    if (i.customId === 'next' && page < pages.length - 1) page++;
    await i.update({
      content: pages[page] + `\n\n*Page ${page + 1}/${pages.length}*`,
      components: [getRow()]
    });
  });

  collector.on('end', () => {
    message.edit({ components: [] }).catch(() => {});
  });
}

module.exports = { sendPaginated };