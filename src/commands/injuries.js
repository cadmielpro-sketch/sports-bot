async execute(interaction) {
  await interaction.deferReply();
  const sport = interaction.options.getString('sport');
  const teamInput = interaction.options.getString('team');

  try {
    const injuries = await fetchInjuries(sport);
    
    // Debug: show what teams ESPN actually returned
    const teamNames = injuries.map(g => g.displayName || g.team?.displayName || 'unknown').slice(0, 10);
    let debug = `**Debug (first 10 teams from ESPN):**\n${teamNames.join('\n') || 'No teams found'}\n\n`;
    debug += `You searched for: **${teamInput}**\n`;
    debug += `Total groups: ${injuries.length}`;

    await interaction.editReply(debug);
  } catch (err) {
    console.error(err);
    await interaction.editReply('Error fetching injuries.');
  }
}