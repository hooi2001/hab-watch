import { GoogleGenAI } from '@google/genai';

let ai: GoogleGenAI | null = null;
const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
if (apiKey) {
  try {
    ai = new GoogleGenAI({ apiKey });
  } catch (err) {
    console.warn('Failed to initialize GoogleGenAI in serverless function:', err);
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const { areaName, date, riskScore, riskLevel, indicators, reasons, lang } = req.body || {};

  const isMalay = lang === 'bm' || lang === 'ms';
  const languagePrompt = isMalay ? 'Bahasa Malaysia' : 'English';

  if (!ai && !apiKey) {
    // Graceful rule-based explanation if Gemini key is not configured
    const fallback = isMalay
      ? `Skor risiko HAB untuk ${areaName} pada ${date} ialah ${riskScore}/100 (${riskLevel}). Ini dipacu oleh anomali klorofil-a sebanyak ${indicators?.chlaZScore ?? 'N/A'} sisihan piawai serta ${indicators?.windStagnationDays ?? 0} hari angin tenang. Sila rujuk pengumuman rasmi Jabatan Perikanan Malaysia untuk status ketoksikan.`
      : `The bloom RISK score for ${areaName} on ${date} is ${riskScore}/100 (${riskLevel}). This advisory is primarily driven by chlorophyll-a anomaly (${indicators?.chlaZScore ?? 'N/A'} SD) and ${indicators?.windStagnationDays ?? 0} consecutive days of calm winds. Please monitor official Department of Fisheries Malaysia notices for toxicity confirmation.`;

    res.json({ explanation: fallback, source: 'rule-based-fallback' });
    return;
  }

  try {
    const prompt = `
You are a marine biogeochemist advising coastal aquaculture operators and fisheries officials in Johor, Malaysia.
Analyze the following satellite and meteorological HAB RISK indicators for ${areaName} on ${date}:
- Bloom Risk Score: ${riskScore} / 100
- Risk Level: ${riskLevel}
- Chlorophyll-a median: ${indicators?.chlaMedian ?? 'N/A'} mg/m³ (Baseline anomaly: ${indicators?.chlaZScore ?? 'N/A'} standard deviations above 60-day rolling baseline)
- 3-Day Chlorophyll Growth: ${indicators?.chla3DayGrowthRate != null ? (indicators.chla3DayGrowthRate * 100).toFixed(1) + '%' : 'N/A'}
- Sea Surface Temperature (SST): ${indicators?.sstMedian ?? 'N/A'} °C (Anomaly: ${indicators?.sstAnomaly != null ? indicators.sstAnomaly.toFixed(2) + '°C' : 'N/A'})
- 7-Day Cumulative Rainfall: ${indicators?.rain7DaySum ?? 'N/A'} mm (Days since heavy rain > 20mm: ${indicators?.daysSinceHeavyRain ?? 'N/A'})
- Wind Stagnation: ${indicators?.windStagnationDays ?? 0} consecutive days below 4 m/s threshold
- Cloud-free Valid Pixels: ${indicators?.validPixelPct ?? 'N/A'}%
- Primary Risk Factors: ${reasons?.join('; ') || 'Standard background conditions'}

CRITICAL INSTRUCTIONS:
1. Write EXACTLY THREE (3) concise sentences in ${languagePrompt}.
2. MUST use the phrasing "bloom RISK", NEVER state "confirmed toxic bloom" (satellite chlorophyll cannot confirm toxicity).
3. Do NOT invent any facts, organisms (like Karenia or Alexandrium), or events not provided in the input numbers.
4. Conclude with a reminder that this is an advisory estimate and to heed Department of Fisheries Malaysia (Jabatan Perikanan Malaysia) guidance.
`;

    const client = ai || new GoogleGenAI({ apiKey: apiKey! });
    const response = await client.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        temperature: 0.2,
      },
    });

    const text = response.text || '';
    res.json({ explanation: text.trim(), source: 'gemini-3.8-flash' });
  } catch (err: any) {
    console.error('Gemini explanation error:', err);
    const fallback = isMalay
      ? `Skor risiko HAB untuk ${areaName} ialah ${riskScore}/100 (${riskLevel}) berasaskan pemerhatian klorofil satelit dan meteorologi. Keadaan air tenang dan nutrien boleh menggalakkan pertumbuhan alga. Pantau nasihat rasmi Jabatan Perikanan Malaysia.`
      : `The bloom RISK advisory score for ${areaName} is ${riskScore}/100 (${riskLevel}) based on satellite chlorophyll and weather patterns. Calm sea conditions and runoff may favor algal accumulation. Follow official Department of Fisheries Malaysia announcements.`;

    res.json({ explanation: fallback, source: 'rule-based-fallback-error' });
  }
}
