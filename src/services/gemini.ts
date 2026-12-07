import { DailyIndicator, Language } from '../types/hab';

export interface AlertExplanationResult {
  explanation: string;
  source: string;
}

export async function explainAlertWithGemini(
  areaName: string,
  indicator: DailyIndicator,
  lang: Language
): Promise<AlertExplanationResult> {
  const isMalay = lang === 'bm';
  try {
    const res = await fetch('/api/explain-alert', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        areaName,
        date: indicator.date,
        riskScore: indicator.riskScore,
        riskLevel: indicator.riskLevel,
        indicators: {
          chlaMedian: indicator.chlaMedian,
          chlaZScore: indicator.chlaZScore,
          chla3DayGrowthRate: indicator.chla3DayGrowthRate,
          sstMedian: indicator.sstMedian,
          sstAnomaly: indicator.sstAnomaly,
          rain7DaySum: indicator.rain7DaySum,
          daysSinceHeavyRain: indicator.daysSinceHeavyRain,
          windStagnationDays: indicator.windStagnationDays,
          validPixelPct: indicator.validPixelPct,
        },
        reasons: isMalay ? indicator.reasonsBM : indicator.reasons,
        lang,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      return {
        explanation: data.explanation,
        source: data.source || 'gemini',
      };
    }
  } catch (err) {
    console.warn('API explain-alert failed, falling back to local synthesis:', err);
  }

  // Graceful client synthesis if network / server endpoint is unreachable
  const zStr = indicator.chlaZScore != null ? `${indicator.chlaZScore} SD` : 'N/A';
  const windDays = indicator.windStagnationDays;
  const score = indicator.riskScore ?? 'N/A';

  if (isMalay) {
    return {
      explanation: `Skor risiko ledakan untuk ${areaName} pada ${indicator.date} dianggar pada ${score}/100 berasaskan anomali klorofil-a (${zStr}) dan tempoh genangan angin (${windDays} hari). Keadaan laut yang tenang dan nutrien berpotensi menyokong pengumpulan fitoplankton. Ini adalah nasihat satelit sahaja; sila rujuk pengumuman rasmi Jabatan Perikanan Malaysia untuk kepastian ketoksikan.`,
      source: 'client-rule-synthesis',
    };
  }

  return {
    explanation: `The bloom RISK advisory score for ${areaName} on ${indicator.date} is ${score}/100, driven by a chlorophyll-a anomaly of ${zStr} and ${windDays} consecutive days of calm winds. Favorable hydrodynamic stagnation and thermal conditions can accelerate algal concentration. This is a satellite-based advisory only; follow official Department of Fisheries Malaysia announcements for toxic bloom confirmation.`,
    source: 'client-rule-synthesis',
  };
}
