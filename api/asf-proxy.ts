const asfCache = new Map<string, { body: any; expires: number }>();

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const lat = parseFloat(req.query.lat as string);
  const lon = parseFloat(req.query.lon as string);
  const daysBack = parseInt(req.query.daysBack as string) || 14;

  if (isNaN(lat) || isNaN(lon)) {
    res.status(400).json({ error: 'Missing or invalid lat/lon parameters' });
    return;
  }

  const cacheKey = `${lat.toFixed(2)}_${lon.toFixed(2)}_${daysBack}`;
  const cached = asfCache.get(cacheKey);
  if (cached && Date.now() < cached.expires) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Cache', 'HIT');
    res.json(cached.body);
    return;
  }

  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - daysBack);
  const startIso = startDate.toISOString().split('T')[0];
  const endIso = endDate.toISOString().split('T')[0];

  const asfUrl = `https://api.daac.asf.alaska.edu/services/search/param?platform=SENTINEL-1&processingLevel=GRD_HD,GRD_MD,GRD_HS,GRD_MS&intersectsWith=point(${lon.toFixed(4)}%20${lat.toFixed(4)})&start=${startIso}&end=${endIso}&maxResults=4&output=json`;

  try {
    const response = await fetch(asfUrl, {
      headers: {
        'User-Agent': 'HABWatch/1.0 (Marine Biosecurity Surveillance)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: `ASF DAAC returned status ${response.status}`,
        statusText: response.statusText,
      });
      return;
    }

    const data = await response.json();
    asfCache.set(cacheKey, { body: data, expires: Date.now() + 1000 * 60 * 30 });
    res.setHeader('Content-Type', 'application/json');
    res.json(data);
  } catch (error: any) {
    res.status(502).json({
      error: 'Failed to fetch from ASF DAAC',
      details: error?.message || 'Unknown network error',
    });
  }
}
