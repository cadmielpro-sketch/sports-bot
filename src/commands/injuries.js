async execute(interaction) {
  await interaction.deferReply();
  const sport = interaction.options.getString('sport');

  try {
    const injuries = await fetchInjuries(sport);
    
    if (!injuries || injuries.length === 0) {
      await interaction.editReply('No injury data returned from ESPN.');
      return;
    }

    let text = `**${sport.toUpperCase()} Injuries (raw)**\n\n`;
    text += `Teams found: ${injuries.length}\n\n`;

    // Show first 3 teams and their injury counts
    injuries.slice(0, 3).forEach(group => {
      text += `• **${group.displayName || 'Unknown'}** — ${group.injuries?.length || 0} players\n`;
    });

    await interaction.editReply(text.slice(0, 1900));
  } catch (err) {
    console.error(err);
    await interaction.editReply('Error fetching injuries.');
  }
}