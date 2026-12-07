import {
  BacktestSummary,
  DailyIndicator,
  EventBacktestMatch,
  RiskLevel,
  RiskThresholds,
  RiskWeights,
  ValidationEvent,
} from '../types/hab';
import { DEFAULT_RISK_THRESHOLDS, DEFAULT_RISK_WEIGHTS } from '../config/defaults';

// Helper to calculate difference in days between two YYYY-MM-DD strings
export function diffDays(dateA: string, dateB: string): number {
  const tA = new Date(dateA + 'T00:00:00').getTime();
  const tB = new Date(dateB + 'T00:00:00').getTime();
  return Math.round((tA - tB) / (1000 * 60 * 60 * 24));
}

export function normalizeAreaId(area: string | undefined): string {
  if (!area) return '';
  if (area === 'sedili') return 'johor-east-coast';
  if (area === 'kukup') return 'johor-west-coast';
  return area;
}

export function runBacktest(
  events: ValidationEvent[],
  indicators: DailyIndicator[],
  weights: RiskWeights = DEFAULT_RISK_WEIGHTS,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS
): BacktestSummary {
  const safeWeights: RiskWeights = {
    ...DEFAULT_RISK_WEIGHTS,
    ...(weights || {}),
  };
  const safeThresholds: RiskThresholds = {
    ...DEFAULT_RISK_THRESHOLDS,
    ...(thresholds || {}),
  };
  // Sort indicators chronologically
  const sortedIndicators = [...indicators].sort((a, b) => a.date.localeCompare(b.date));

  const levelRank: Record<RiskLevel, number> = {
    high_risk: 4,
    warning: 3,
    watch: 2,
    normal: 1,
    insufficient_data: 0,
  };

  const isIndicatorLinkedToEvent = (ind: DailyIndicator, ev: ValidationEvent): boolean => {
    const areaMatch = !ev.area || indMatchesArea(ind.areaId, ev.area);
    if (!areaMatch) return false;
    const indEvId = (ind as any).eventId;
    const indEvDate = (ind as any).eventDate;
    if (!indEvId) return true;
    return indEvId === ev.id || (indEvDate === ev.date && areaMatch);
  };

  const matches: EventBacktestMatch[] = events.map((ev) => {
    // 1 to 14 days prior to event date
    const priorDays = sortedIndicators.filter((ind) => {
      if (!isIndicatorLinkedToEvent(ind, ev)) return false;
      const daysDiff = diffDays(ev.date, ind.date);
      return daysDiff >= 1 && daysDiff <= 14;
    });

    let highestLevel: RiskLevel | null = null;
    let highestScore: number | null = null;
    let leadTimeDays: number | null = null;
    let triggeringIndicators: string[] = [];

    // Find highest alert level in prior 14 days
    priorDays.forEach((ind) => {
      const rank = levelRank[ind.riskLevel];
      const curHighestRank = highestLevel ? levelRank[highestLevel] : -1;

      if (rank > curHighestRank) {
        highestLevel = ind.riskLevel;
      }

      if (ind.riskScore !== null && (highestScore === null || ind.riskScore > highestScore)) {
        highestScore = ind.riskScore;
      }
    });

    // Check if hit (Watch or higher)
    const isHit =
      highestLevel !== null &&
      (highestLevel === 'watch' || highestLevel === 'warning' || highestLevel === 'high_risk');

    // Calculate lead time: earliest day prior that reached Watch or higher
    if (isHit) {
      const elevatedDays = priorDays.filter(
        (ind) =>
          ind.riskLevel === 'watch' ||
          ind.riskLevel === 'warning' ||
          ind.riskLevel === 'high_risk'
      );
      if (elevatedDays.length > 0) {
        // Earliest elevated alert day gives maximum early warning lead time
        const earliest = elevatedDays[0];
        leadTimeDays = diffDays(ev.date, earliest.date);

        // Extract key indicators that triggered it
        const triggerSet = new Set<string>();
        elevatedDays.forEach((d) => {
          if (d.chlaZScore !== null && d.chlaZScore >= safeThresholds.chlaZScoreWatch) {
            triggerSet.add(`Chlorophyll anomaly (+${d.chlaZScore} SD)`);
          }
          if (d.isGapFilled) {
            triggerSet.add('Cloud-gap physical surrogate (SAR/Met-Ocean)');
          }
          if (d.windStagnationDays >= 2) {
            triggerSet.add(`Wind stagnation (${d.windStagnationDays} days)`);
          }
          if (d.sstAnomaly !== null && d.sstAnomaly >= 0.5) {
            triggerSet.add(`SST warming (+${d.sstAnomaly}°C)`);
          }
          if (d.rain7DaySum !== null && d.rain7DaySum >= 35) {
            triggerSet.add(`Rainfall runoff (${d.rain7DaySum} mm)`);
          }
        });
        triggeringIndicators = Array.from(triggerSet);
      }
    }

    // Build 3-Phase Oceanic Profile (Before -14d..-1d, During 0d..+3d, After +4d..+14d)
    const duringDays = sortedIndicators.filter((ind) => {
      if (!isIndicatorLinkedToEvent(ind, ev)) return false;
      const daysDiff = diffDays(ind.date, ev.date); // ind.date - ev.date
      return daysDiff >= 0 && daysDiff <= 3;
    });

    const afterDays = sortedIndicators.filter((ind) => {
      if (!isIndicatorLinkedToEvent(ind, ev)) return false;
      const daysDiff = diffDays(ind.date, ev.date);
      return daysDiff >= 4 && daysDiff <= 14;
    });

    const hasAnySatelliteData = priorDays.length > 0 || duringDays.length > 0 || afterDays.length > 0;

    // Before Phase Metrics (strictly real observations, NO fake numbers)
    const validChlaBefore = priorDays.map((d) => d.chlaZScore).filter((v): v is number => v !== null);
    const avgChlaZScore = validChlaBefore.length > 0 ? Number((validChlaBefore.reduce((a, b) => a + b, 0) / validChlaBefore.length).toFixed(2)) : null;
    const peakChlaZScore = validChlaBefore.length > 0 ? Math.max(...validChlaBefore) : null;

    const validSstBefore = priorDays.map((d) => d.sstAnomaly).filter((v): v is number => v !== null);
    const avgSstAnomaly = validSstBefore.length > 0 ? Number((validSstBefore.reduce((a, b) => a + b, 0) / validSstBefore.length).toFixed(2)) : null;
    const peakSstAnomaly = validSstBefore.length > 0 ? Math.max(...validSstBefore) : null;

    const maxWindStag = priorDays.length > 0 ? Math.max(...priorDays.map((d) => d.windStagnationDays), 0) : null;
    const totalRainMm = priorDays.length > 0 ? Number(priorDays.reduce((acc, curr) => acc + (curr.rainDaily ?? (curr as any).rainDailyMm ?? 0), 0).toFixed(1)) : null;

    const dominantSig = priorDays.length === 0
      ? null
      : [
          (totalRainMm ?? 0) >= 35 ? 'Hujan Lebat & Efluen Nutrien (Rainfall Runoff)' : null,
          (maxWindStag ?? 0) >= 3 ? 'Genangan Angin Tenang (Wind Stagnation)' : null,
          (peakSstAnomaly ?? 0) >= 0.6 ? 'Pemanasan Suhu Laut (Thermal Surge)' : null,
          (peakChlaZScore ?? 0) >= 1.5 ? 'Pertumbuhan Klorofil Pesat (Algal Surge)' : null,
        ].filter(Boolean).join(' + ') || 'Keadaan Oseanografi Lazim';

    // During Phase Metrics (strictly real observations, NO fake fallbacks)
    const duringChla = duringDays.map((d) => d.chlaMedian).filter((v): v is number => v !== null);
    const chlaPeak = duringChla.length > 0 ? Math.max(...duringChla) : null;
    const duringZ = duringDays.map((d) => d.chlaZScore).filter((v): v is number => v !== null);
    const chlaZScoreDuring = duringZ.length > 0 ? Math.max(...duringZ) : null;
    const duringSst = duringDays.map((d) => d.sstAnomaly).filter((v): v is number => v !== null);
    const sstAnomalyDuring = duringSst.length > 0 ? duringSst[0] : null;
    const duringWind = duringDays.map((d) => d.windSpeedMean ?? d.windSpeedMax ?? (d as any).windSpeedMs).filter((v): v is number => v !== null && v !== undefined);
    const windSpeedAvg = duringWind.length > 0 ? Number((duringWind.reduce((a, b) => a + b, 0) / duringWind.length).toFixed(1)) : null;

    // In-situ impact description from field observation record or verified target sector
    const impactDesc = ev.biotoxinLevel
      ? `${ev.biotoxinType ? ev.biotoxinType + ': ' : ''}${ev.biotoxinLevel}`
      : ev.notes
      ? ev.notes
      : ev.targetSector === 'kupang_mussel'
      ? 'Bio-akumulasi Toksin Saxitoxin (PSP) dalam isi kupang'
      : ev.targetSector === 'kerang_cockle'
      ? 'Ancaman hipoksia dasar & penurunan saliniti bentik di tapak kerang'
      : ev.targetSector === 'fish_cage'
      ? 'Kerosakan epitelium insang & kejatuhan DO malam (Kematian ikan sangkar)'
      : null;

    // After Phase Metrics (strictly real observations, NO fake percentages)
    const afterChla = afterDays.map((d) => d.chlaMedian).filter((v): v is number => v !== null);
    const chlaAfterAvg = afterChla.length > 0 ? afterChla.reduce((a, b) => a + b, 0) / afterChla.length : null;
    const chlaDeclinePct = chlaPeak && chlaAfterAvg && chlaPeak > 0
      ? Number((((chlaPeak - chlaAfterAvg) / chlaPeak) * 100).toFixed(1))
      : null;

    const depurationWeeks = ev.targetSector === 'kupang_mussel' ? 4 : ev.targetSector === 'kerang_cockle' ? 3 : null;
    const hypoxiaRisk: 'low' | 'moderate' | 'severe' | null = (ev.cellDensity || 0) > 500000 || (totalRainMm && totalRainMm > 60)
      ? 'severe'
      : (ev.cellDensity || (totalRainMm && totalRainMm > 20))
      ? 'moderate'
      : (afterDays.length > 0 || priorDays.length > 0)
      ? 'low'
      : null;

    const recoveryState = afterDays.length > 0
      ? 'Penyuraian mekanikal & pemendapan alga mati ke dasar laut (Benthic remineralization)'
      : null;

    return {
      event: ev,
      highestAlertPrior14Days: highestLevel,
      highestScorePrior14Days: highestScore,
      leadTimeDays,
      isHit,
      triggeringIndicators,
      threePhaseProfile: {
        hasSatelliteData: hasAnySatelliteData,
        beforePhase: {
          avgChlaZScore,
          peakChlaZScore,
          avgSstAnomaly,
          peakSstAnomaly,
          consecutiveWindStagnationDays: maxWindStag,
          cumulativeRainfallMm: totalRainMm,
          dominantSignature: dominantSig,
        },
        duringPhase: {
          chlaPeak,
          chlaZScore: chlaZScoreDuring,
          sstAnomaly: sstAnomalyDuring,
          windSpeedAvg,
          impactType: impactDesc,
        },
        afterPhase: {
          chlaDeclinePct,
          benthicHypoxiaRisk: hypoxiaRisk,
          bivalveDepurationWeeksNeeded: depurationWeeks,
          ecosystemRecoveryState: recoveryState,
        },
      },
    };
  });

  const totalEvents = events.length;
  const hitCount = matches.filter((m) => m.isHit).length;
  const hitRatePct = totalEvents > 0 ? Number(((hitCount / totalEvents) * 100).toFixed(1)) : 0;

  // Average lead time among hits
  const validLeadTimes = matches
    .map((m) => m.leadTimeDays)
    .filter((lt): lt is number => lt !== null && lt > 0);

  const averageLeadTimeDays =
    validLeadTimes.length > 0
      ? Number(
          (
            validLeadTimes.reduce((acc, curr) => acc + curr, 0) /
            validLeadTimes.length
          ).toFixed(1)
        )
      : null;

  // False alarm rate calculation:
  // Days where alert was Warning or High Risk, but NO associated bloom existed within the
  // [-14d pre-event lead, +3d active peak] verification window
  const highAlertDays = sortedIndicators.filter(
    (ind) => ind.riskLevel === 'warning' || ind.riskLevel === 'high_risk'
  );

  let falseAlarmCount = 0;
  highAlertDays.forEach((alertDay) => {
    const alertEvId = (alertDay as any).eventId;
    const alertEvDate = (alertDay as any).eventDate;

    const hasAssociatedBloom = events.some((ev) => {
      const areaMatch = !ev.area || indMatchesArea(alertDay.areaId, ev.area);
      if (!areaMatch) return false;
      const eventLinkMatch =
        !alertEvId || alertEvId === ev.id || (alertEvDate === ev.date && areaMatch);
      if (!eventLinkMatch) return false;
      const daysDiff = diffDays(ev.date, alertDay.date);
      // True Positive if within 14d lead prior OR within 3d active peak persistence
      return daysDiff >= -3 && daysDiff <= 14;
    });

    if (!hasAssociatedBloom) {
      falseAlarmCount += 1;
    }
  });

  const falseAlarmRatePct =
    highAlertDays.length > 0
      ? Number(((falseAlarmCount / highAlertDays.length) * 100).toFixed(1))
      : 0;

  // Timeline scores with events overlay
  const timelineScores = sortedIndicators.map((ind) => {
    const matchingEvs = events.filter((ev) => ev.date === ind.date);
    return {
      date: ind.date,
      riskScore: ind.riskScore,
      riskLevel: ind.riskLevel,
      hasEvent: matchingEvs.length > 0,
      eventType: matchingEvs[0]?.type,
      eventCount: matchingEvs.length,
    };
  });

  return {
    totalEvents,
    hitCount,
    hitRatePct,
    falseAlarmCount,
    falseAlarmRatePct,
    averageLeadTimeDays,
    matches,
    timelineScores,
  };
}

function indMatchesArea(indicatorAreaId: string, eventAreaId: string): boolean {
  if (
    !eventAreaId ||
    eventAreaId === 'all' ||
    eventAreaId === 'all-malaysia' ||
    indicatorAreaId === 'all-malaysia'
  ) {
    return true;
  }
  return normalizeAreaId(indicatorAreaId) === normalizeAreaId(eventAreaId);
}
