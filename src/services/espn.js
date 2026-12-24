async function fetchInjuries(sport) {
  const url = sport === 'nfl'
    ? 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/injuries'
    : 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries';

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SportsBot/1.0)',
        'Accept': 'application/json'
      }
    });

    console.log('Injuries status:', res.status);
    const text = await res.text();
    console.log('Injuries response start:', text.slice(0, 300));

    if (!res.ok || text.trim().startsWith('<')) {
      console.error('Bad injuries response');
      return [];
    }

    const data = JSON.parse(text);

    // Handle different possible response shapes
    if (Array.isArray(data)) return data;
    if (data.injuries && Array.isArray(data.injuries)) return data.injuries;
    if (data.sports?.[0]?.leagues?.[0]?.teams) return data.sports[0].leagues[0].teams;

    console.log('Unknown injuries shape, keys:', Object.keys(data));
    return [];
  } catch (err) {
    console.error('fetchInjuries error:', err);
    return [];
  }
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