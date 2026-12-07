import https from 'node:https';

const cache = new Map<string, { body: any; isJson: boolean; expires: number }>();

function isAllowedNoaaUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('noaa.gov');
  } catch {
    return false;
  }
}

function fetchOverIpv4(
  targetUrl: string,
  timeoutMs = 9500,
  redirectsRemaining = 5,
  deadline = Date.now() + timeoutMs
): Promise<{ statusCode: number; contentType: string; body: string }> {
  return new Promise((resolve, reject) => {
    if (!isAllowedNoaaUrl(targetUrl)) {
      reject(new Error('Redirect or target URL blocked: must use HTTPS on a *.noaa.gov domain'));
      return;
    }

    const remainingMs = Math.max(1500, deadline - Date.now());
    const req = https.get(
      targetUrl,
      {
        family: 4, // Force IPv4 to avoid AWS Lambda IPv6 hang against NOAA CoastWatch servers
        timeout: remainingMs,
        headers: {
          'User-Agent': 'HABPrediction/2.0 (Marine Advisory Environmental Platform)',
          Accept: 'application/json, text/csv, */*',
        },
      },
      (res) => {
        const status = res.statusCode || 502;
        const location = res.headers.location;

        // Follow NOAA CoastWatch ERDDAP server migrations (e.g., pfeg.noaa.gov -> coastwatch.noaa.gov)
        if ([301, 302, 303, 307, 308].includes(status) && location && redirectsRemaining > 0) {
          res.resume();
          try {
            const nextUrl = new URL(location, targetUrl).toString();
            fetchOverIpv4(nextUrl, timeoutMs, redirectsRemaining - 1, deadline)
              .then(resolve)
              .catch(reject);
          } catch (err) {
            reject(err);
          }
          return;
        }

        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          resolve({
            statusCode: status,
            contentType: String(res.headers['content-type'] || 'application/json'),
            body,
          });
        });
      }
    );

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`NOAA ERDDAP IPv4 request timed out after ${timeoutMs}ms`));
    });
  });
}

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

  const targetUrl = req.query.url as string;
  if (!targetUrl) {
    res.status(400).json({ error: 'Missing target URL parameter' });
    return;
  }

  // Check in-memory warm cache
  const cached = cache.get(targetUrl);
  if (cached && Date.now() < cached.expires) {
    res.setHeader('Content-Type', cached.isJson ? 'application/json' : 'text/plain');
    res.setHeader('X-Cache', 'HIT');
    res.setHeader('Cache-Control', 'public, s-maxage=14400, stale-while-revalidate=86400');
    if (cached.isJson) {
      res.json(cached.body);
    } else {
      res.send(cached.body);
    }
    return;
  }

  // Safety check: only allow HTTPS noaa.gov domains
  try {
    if (!isAllowedNoaaUrl(targetUrl)) {
      res.status(403).json({ error: 'Forbidden: Proxy restricted to HTTPS NOAA domains' });
      return;
    }

    const result = await fetchOverIpv4(targetUrl, 9500);

    if (result.statusCode < 200 || result.statusCode >= 300) {
      res.status(result.statusCode).json({
        error: `NOAA ERDDAP returned status ${result.statusCode}`,
        sourceUrl: targetUrl,
      });
      return;
    }

    const isJson = result.contentType.includes('json');
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Cache-Control', 'public, s-maxage=14400, stale-while-revalidate=86400');

    if (isJson) {
      const data = JSON.parse(result.body);
      cache.set(targetUrl, { body: data, isJson: true, expires: Date.now() + 1000 * 60 * 120 });
      res.json(data);
    } else {
      cache.set(targetUrl, { body: result.body, isJson: false, expires: Date.now() + 1000 * 60 * 120 });
      res.send(result.body);
    }
  } catch (error: any) {
    res.status(502).json({
      error: 'Failed to fetch from NOAA ERDDAP',
      details: error?.message || 'Unknown network error',
    });
  }
}
