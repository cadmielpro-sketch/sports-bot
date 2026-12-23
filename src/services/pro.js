const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../../pro-servers.json');

function load() {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
}

function save(list) {
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
}

function isPro(guildId) {
  return load().includes(guildId);
}

function addPro(guildId) {
  const list = load();
  if (!list.includes(guildId)) {
    list.push(guildId);
    save(list);
  }
}

function removePro(guildId) {
  const list = load().filter(id => id !== guildId);
  save(list);
}

module.exports = { isPro, addPro, removePro };