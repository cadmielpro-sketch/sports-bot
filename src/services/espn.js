async function fetchInjuries(sport) {
  const url = sport === 'nfl'
    ? 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries'
    : 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries';
  const res = await fetch(url);
  const data = await res.json();
  return data.injuries || [];
}

async function searchPlayer(query, sport = 'basketball') {
  const league = sport === 'football' ? 'nfl' : 'nba';
  const url = `https://site.web.api.espn.com/apis/search/v2?query=${encodeURIComponent(query)}&limit=25&sport=${sport}&league=${league}`;

  try {
    const res = await fetch(url);
    const data = await res.json();

    const playerGroup = (data.results || []).find(r => r.type === 'player');
    const contents = playerGroup?.contents || [];

    return contents
      .filter(r => r.type === 'player')
      .map(r => {
        const uid = r.uid || '';
        const idMatch = uid.match(/a:(\d+)/);
        const id = idMatch ? idMatch[1] : null;

        return {
          id,
          displayName: r.displayName,
          name: r.displayName
        };
      })
      .filter(r => r.id && r.displayName);
  } catch {
    return [];
  }
}

module.exports = { fetchInjuries, searchPlayer };