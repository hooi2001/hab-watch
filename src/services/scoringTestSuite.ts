import {
  RiskLevel,
  RiskThresholds,
  RiskWeights,
  ScoringTestRunResult,
  ScoringTestScenario,
} from '../types/hab';
import { DEFAULT_RISK_THRESHOLDS, DEFAULT_RISK_WEIGHTS } from '../config/defaults';

export const BUILT_IN_SCENARIOS: ScoringTestScenario[] = [
  {
    id: 'test-all-normal',
    name: 'Scenario 1: All Indicators Normal',
    nameBM: 'Senario 1: Semua Petunjuk Normal',
    description: 'All bio-optical and meteorological indicators remain within seasonal background limits.',
    inputs: {
      chlaMedian: 1.4,
      chlaBaselineMean: 1.4,
      chlaBaselineStd: 0.5,
      chlaZScore: 0.0,
      chla3DayGrowthRate: 0.0,
      validPixelPct: 85.0,
      sstMedian: 29.5,
      sstBaselineMean: 29.5,
      sstAnomaly: 0.0,
      rainDaily: 2.0,
      rain7DaySum: 8.0,
      daysSinceHeavyRain: null,
      windSpeedMean: 5.5,
      windStagnationDays: 0,
      waveHeightMax: 0.6,
      isTurbidAffected: false,
    },
    expectedLevel: 'normal',
    ruleExplanation: 'No anomalous bloom drivers present; score must fall in 0-34 range giving "normal".',
  },
  {
    id: 'test-high-risk-multi-driver',
    name: 'Scenario 2: High Chlorophyll Anomaly + Warm SST + Calm Wind + Heavy Rain',
    nameBM: 'Senario 2: Anomali Klorofil Tinggi + SST Panas + Angin Tenang + Hujan Lebat',
    description: 'Simultaneous compounding drivers: strong chlorophyll surge, elevated SST, stagnant winds for 5 days, and recent estuarine runoff.',
    inputs: {
      chlaMedian: 6.8,
      chlaBaselineMean: 1.5,
      chlaBaselineStd: 1.8,
      chlaZScore: 2.9,
      chla3DayGrowthRate: 0.85,
      validPixelPct: 75.0,
      sstMedian: 31.3,
      sstBaselineMean: 29.8,
      sstAnomaly: 1.5,
      rainDaily: 35.0,
      rain7DaySum: 92.0,
      daysSinceHeavyRain: 1,
      windSpeedMean: 1.8,
      windStagnationDays: 5,
      waveHeightMax: 0.3,
      isTurbidAffected: false,
    },
    expectedLevel: 'high_risk',
    ruleExplanation: 'Severe multi-driver bloom conditions must result in a score >= 80, triggering "high_risk".',
  },
  {
    id: 'test-single-indicator-high',
    name: 'Scenario 3: Single Elevated Indicator Only (Wind Stagnation Only)',
    nameBM: 'Senario 3: Satu Petunjuk Sahaja Tinggi (Genangan Angin Sahaja)',
    description: 'Wind is stagnant below 4 m/s for 5 days, but chlorophyll anomaly, SST, and rainfall remain completely baseline.',
    inputs: {
      chlaMedian: 1.45,
      chlaBaselineMean: 1.4,
      chlaBaselineStd: 0.5,
      chlaZScore: 0.1,
      chla3DayGrowthRate: 0.05,
      validPixelPct: 80.0,
      sstMedian: 29.5,
      sstBaselineMean: 29.5,
      sstAnomaly: 0.0,
      rainDaily: 0.0,
      rain7DaySum: 4.0,
      daysSinceHeavyRain: null,
      windSpeedMean: 2.1,
      windStagnationDays: 5,
      waveHeightMax: 0.4,
      isTurbidAffected: false,
    },
    expectedLevel: 'watch',
    ruleExplanation: 'A single high indicator (wind weight 20) alone must never trigger Warning (>=60); it must yield at most "watch" or "normal".',
  },
  {
    id: 'test-cloud-cover-insufficient',
    name: 'Scenario 4: Missing or Under 30% Valid Satellite Pixels',
    nameBM: 'Senario 4: Data Hilang atau Kurang 30% Piksel Sah (Awan)',
    description: 'Equatorial cloud cover obscures satellite observation (only 22% valid cloud-free pixels).',
    inputs: {
      chlaMedian: 4.5,
      chlaBaselineMean: 1.5,
      chlaBaselineStd: 1.0,
      chlaZScore: 3.0, // High raw reading under cloud edge
      chla3DayGrowthRate: 0.5,
      validPixelPct: 22.0, // Below 30% cutoff!
      sstMedian: 30.5,
      sstBaselineMean: 29.5,
      sstAnomaly: 1.0,
      rainDaily: 15.0,
      rain7DaySum: 55.0,
      daysSinceHeavyRain: 2,
      windSpeedMean: 2.2,
      windStagnationDays: 4,
      waveHeightMax: 0.35,
      isTurbidAffected: false,
    },
    expectedLevel: 'insufficient_data',
    ruleExplanation: 'When valid pixel coverage falls below 30%, risk scoring must be withheld as "insufficient_data".',
  },
  {
    id: 'test-turbid-high-abs-normal-anomaly',
    name: 'Scenario 5: Turbid-Zone with High Absolute Chlorophyll but Normal Anomaly',
    nameBM: 'Senario 5: Zon Keruh dengan Klorofil Mutlak Tinggi tetapi Anomali Normal',
    description: 'In an estuarine turbid zone (e.g. Johor Strait / Sungai Johor), suspended sediment inflates raw chlorophyll to 4.2 mg/m³, but the relative anomaly is normal (+0.25 SD).',
    inputs: {
      chlaMedian: 4.2, // High absolute value due to sediment
      chlaBaselineMean: 4.0, // Estuarine baseline is also high
      chlaBaselineStd: 0.8,
      chlaZScore: 0.25, // Normal anomaly relative to baseline!
      chla3DayGrowthRate: 0.05,
      validPixelPct: 70.0,
      sstMedian: 29.8,
      sstBaselineMean: 29.6,
      sstAnomaly: 0.2,
      rainDaily: 5.0,
      rain7DaySum: 22.0,
      daysSinceHeavyRain: null,
      windSpeedMean: 4.5,
      windStagnationDays: 0,
      waveHeightMax: 0.4,
      isTurbidAffected: true,
    },
    expectedLevel: 'normal',
    ruleExplanation: 'In turbid zones, risk is grounded in the relative z-score anomaly, not raw chlorophyll. It must NOT trigger Warning.',
  },
];

export function executeScoringScenario(
  scenario: ScoringTestScenario,
  weights: RiskWeights = DEFAULT_RISK_WEIGHTS,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS
): ScoringTestRunResult {
  const safeWeights: RiskWeights = {
    ...DEFAULT_RISK_WEIGHTS,
    ...(weights || {}),
  };
  const safeThresholds: RiskThresholds = {
    ...DEFAULT_RISK_THRESHOLDS,
    ...(thresholds || {}),
  };

  const inp = scenario.inputs;
  const reasons: string[] = [];

  // Check 30% valid pixel rule
  if (inp.validPixelPct < safeThresholds.validPixelMinPercent) {
    const passed = scenario.expectedLevel === 'insufficient_data';
    return {
      scenario,
      computedScore: null,
      computedLevel: 'insufficient_data',
      passed,
      computedReasons: [
        `Valid pixels (${inp.validPixelPct}%) are below minimum threshold (${safeThresholds.validPixelMinPercent}%). Risk calculation withheld.`,
      ],
    };
  }

  // Calculate weighted score
  let scoreAcc = 0;

  // 1. Chlorophyll anomaly (weight 40)
  if (inp.chlaZScore !== null) {
    let chlaFraction = 0;
    if (inp.chlaZScore >= safeThresholds.chlaZScoreHighRisk) {
      chlaFraction = 1.0;
    } else if (inp.chlaZScore >= safeThresholds.chlaZScoreWarning) {
      chlaFraction =
        0.75 +
        0.25 *
          ((inp.chlaZScore - safeThresholds.chlaZScoreWarning) /
            (safeThresholds.chlaZScoreHighRisk - safeThresholds.chlaZScoreWarning));
    } else if (inp.chlaZScore >= safeThresholds.chlaZScoreWatch) {
      chlaFraction =
        0.4 +
        0.35 *
          ((inp.chlaZScore - safeThresholds.chlaZScoreWatch) /
            (safeThresholds.chlaZScoreWarning - safeThresholds.chlaZScoreWatch));
    } else if (inp.chlaZScore > 0) {
      chlaFraction = 0.4 * (inp.chlaZScore / safeThresholds.chlaZScoreWatch);
    }
    scoreAcc += chlaFraction * safeWeights.chlaAnomaly;

    if (inp.chlaZScore >= 1.0) {
      reasons.push(`Chlorophyll-a is ${inp.chlaZScore} SD above baseline.`);
    }
  }

  // 2. Wind stagnation (weight 20)
  let windFraction = 0;
  if (inp.windStagnationDays >= 5) {
    windFraction = 1.0;
  } else if (inp.windStagnationDays >= 3) {
    windFraction = 0.7;
  } else if (inp.windStagnationDays >= 1) {
    windFraction = 0.35;
  }
  scoreAcc += windFraction * safeWeights.windStagnation;
  if (inp.windStagnationDays >= 2) {
    reasons.push(`Wind stagnation for ${inp.windStagnationDays} consecutive days.`);
  }

  // 3. SST Anomaly (weight 15)
  if (inp.sstAnomaly !== null) {
    let sstFraction = 0;
    if (inp.sstAnomaly >= 1.2) {
      sstFraction = 1.0;
    } else if (inp.sstAnomaly >= 0.5) {
      sstFraction = 0.6 + 0.4 * ((inp.sstAnomaly - 0.5) / 0.7);
    } else if (inp.sstAnomaly > 0) {
      sstFraction = 0.6 * (inp.sstAnomaly / 0.5);
    }
    scoreAcc += sstFraction * safeWeights.sstAnomaly;
    if (inp.sstAnomaly >= 0.5) {
      reasons.push(`SST anomaly +${inp.sstAnomaly}°C above rolling mean.`);
    }
  }

  // 4. Rainfall Runoff (weight 15)
  let rainFraction = 0;
  if (
    (inp.rain7DaySum !== null && inp.rain7DaySum >= 80) ||
    (inp.daysSinceHeavyRain !== null && inp.daysSinceHeavyRain <= 2)
  ) {
    rainFraction = 1.0;
  } else if (
    (inp.rain7DaySum !== null && inp.rain7DaySum >= 40) ||
    (inp.daysSinceHeavyRain !== null && inp.daysSinceHeavyRain <= 4)
  ) {
    rainFraction = 0.65;
  } else if (inp.rain7DaySum !== null && inp.rain7DaySum >= 15) {
    rainFraction = 0.3;
  }
  scoreAcc += rainFraction * safeWeights.rainfallRunoff;
  if (inp.rain7DaySum !== null && inp.rain7DaySum >= 40) {
    reasons.push(`Cumulative 7-day rainfall reached ${inp.rain7DaySum} mm.`);
  }

  // 5. Chlorophyll 3-day growth rate (weight 10)
  if (inp.chla3DayGrowthRate !== null && inp.chla3DayGrowthRate > 0) {
    let growthFraction = 0;
    if (inp.chla3DayGrowthRate >= 0.6) {
      growthFraction = 1.0;
    } else if (inp.chla3DayGrowthRate >= 0.25) {
      growthFraction = 0.6;
    } else {
      growthFraction = 0.3;
    }
    scoreAcc += growthFraction * safeWeights.chla3DayGrowth;
    if (inp.chla3DayGrowthRate >= 0.25) {
      reasons.push(`Biomass growth accelerated +${(inp.chla3DayGrowthRate * 100).toFixed(0)}% in 3 days.`);
    }
  }

  const computedScore = Math.min(100, Math.max(0, Math.round(scoreAcc)));
  let computedLevel: RiskLevel = 'normal';

  if (computedScore >= safeThresholds.scoreHighRisk) {
    computedLevel = 'high_risk';
  } else if (computedScore >= safeThresholds.scoreWarning) {
    computedLevel = 'warning';
  } else if (computedScore >= safeThresholds.scoreWatch) {
    computedLevel = 'watch';
  } else {
    computedLevel = 'normal';
  }

  // Pass criteria
  let passed = false;
  if (scenario.id === 'test-single-indicator-high') {
    // Must be at most watch
    passed = computedLevel === 'watch' || computedLevel === 'normal';
  } else if (scenario.id === 'test-turbid-high-abs-normal-anomaly') {
    // Must not be warning or high risk
    passed = computedLevel !== 'warning' && computedLevel !== 'high_risk';
  } else {
    passed = computedLevel === scenario.expectedLevel;
  }

  return {
    scenario,
    computedScore,
    computedLevel,
    passed,
    computedReasons: reasons.length ? reasons : ['Indicators within normal baseline limits.'],
  };
}

export function runAllScoringTests(
  weights: RiskWeights = DEFAULT_RISK_WEIGHTS,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS
): ScoringTestRunResult[] {
  return BUILT_IN_SCENARIOS.map((s) => executeScoringScenario(s, weights, thresholds));
}
