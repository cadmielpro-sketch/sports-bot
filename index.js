require('dotenv').config();
const { Client, GatewayIntentBits, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.commands = new Collection();

const cmdPath = path.join(__dirname, 'src/commands');
fs.readdirSync(cmdPath).filter(f => f.endsWith('.js')).forEach(file => {
  const cmd = require(path.join(cmdPath, file));
  client.commands.set(cmd.data.name, cmd);
});

const eventPath = path.join(__dirname, 'src/events');
fs.readdirSync(eventPath).filter(f => f.endsWith('.js')).forEach(file => {
  const event = require(path.join(eventPath, file));
  if (event.once) client.once(event.name, (...args) => event.execute(...args, client));
  else client.on(event.name, (...args) => event.execute(...args, client));
});

client.login(process.env.DISCORD_TOKEN);