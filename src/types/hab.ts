export type RiskLevel = 'normal' | 'watch' | 'warning' | 'high_risk' | 'insufficient_data';

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export interface GridPoint {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export interface AreaConfig {
  id: string;
  name: string;
  nameBM: string;
  description: string;
  descriptionBM: string;
  bbox: BoundingBox;
  center: [number, number];
  zoom: number;
  gridPoints: GridPoint[];
}

export interface LowReliabilityZone {
  id: string;
  name: string;
  nameBM: string;
  reason: string;
  reasonBM: string;
  polygon: [number, number][]; // Lat, Lon pairs
  isRiverMouth: boolean;
}

export interface RiskWeights {
  chlaAnomaly: number; // default: 40
  windStagnation: number; // default: 20
  sstAnomaly: number; // default: 15
  rainfallRunoff: number; // default: 15
  chla3DayGrowth: number; // default: 10
}

export interface RiskThresholds {
  windStagnationThreshold: number; // m/s, default: 4.0
  heavyRainThreshold: number; // mm/day, default: 20.0
  validPixelMinPercent: number; // %, default: 30.0
  chlaZScoreWatch: number; // SD, default: 1.0
  chlaZScoreWarning: number; // SD, default: 1.8
  chlaZScoreHighRisk: number; // SD, default: 2.5
  scoreWatch: number; // default: 35
  scoreWarning: number; // default: 60
  scoreHighRisk: number; // default: 80
}

export interface OfficialConfirmation {
  id: string;
  areaId: string;
  sourceName: string;
  link: string;
  date: string;
  notes: string;
  speciesMentioned?: string;
  lat?: number;
  lon?: number;
}

export interface DailyIndicator {
  date: string; // YYYY-MM-DD
  areaId: string;

  // Chlorophyll-a
  chlaMedian: number | null; // mg/m³
  chlaMean: number | null;
  chlaZScore: number | null; // anomaly against 60-day baseline
  chlaLogZScore?: number | null; // NASA/NOAA Ocean Color Log-Normal Z-Score (ln-transformed)
  cusumChlaAnomaly?: number | null; // CUSUM cumulative sum tracking sustained positive biomass drift
  chla3DayGrowthRate: number | null; // % change over past 3 days
  validPixelPct: number; // 0 - 100%
  chlaBaselineMean: number | null;
  chlaBaselineStd: number | null;

  // Multi-Sensor & Bloom-Specific Optical Indices (Sentinel-3 OLCI 300m + VIIRS 750m)
  satelliteSensor?: 'Sentinel-3 OLCI (300m)' | 'VIIRS SNPP/NOAA-20 (750m)' | 'Multi-Sensor Composite' | string;
  sensorResolutionMeters?: number; // 300 or 750
  fliIndex?: number | null; // Fluorescence Line Height / Red-Tide Index (mW/cm²·µm·sr)
  turbidityIndex?: number | null; // Normalized Suspended Particulate Matter / Turbidity proxy (NTU / relative 0-1)
  isGapFilled?: boolean; // Whether missing/cloud-masked pixels were gap-filled using spatio-temporal interpolation
  opticalPassAgeDays?: number | null; // Days elapsed since the last cloud-free optical satellite pass
  lastValidOpticalDate?: string | null; // ISO date of the most recent valid optical pass
  opticalConfidenceWeightPct?: number; // 10 - 100% effective weight assigned to optical Chl-a after Cloud-Gap Decay
  cloudGapReallocatedPct?: number; // 0 - 90% weight shifted to live Runoff Lag + Neap Tide + SST + SAR Drift
  cloudGapDecayMode?: 'fresh_pass' | 'rolling_composite' | 'cloud_gap_decay';

  // Sea Surface Temperature & Thermal Anomalies
  sstMedian: number | null; // °C
  sstMean: number | null;
  sstAnomaly: number | null; // °C above 60-day rolling mean
  sstBaselineMean: number | null;
  sstZScore?: number | null; // Standardized thermal heat anomaly (SD above baseline)
  isMarineHeatwave?: boolean; // SST anomaly >= +1.0°C sustained

  // Copernicus Marine CMEMS 40-Year Multi-Decadal Regional Climatology Calibration
  cmemsBaselineChla?: number | null; // 40-year monthly multi-sensor climatological mean (mg/m³)
  cmemsBaselineSst?: number | null; // 40-year monthly multi-decadal SST mean (°C)
  cmemsP90Chla?: number | null; // Copernicus 90th percentile anomalous bloom threshold (mg/m³)
  cmemsProfileName?: string | null; // e.g. "Johor Strait & Tebrau Narrows"
  monsoonSeason?: string | null; // e.g. "Southwest Monsoon", "Northeast Monsoon (Tengkujuh)"

  // Meteorology & Physical Oceanography (Open-Meteo & Copernicus GloFAS)
  rainDaily: number | null; // mm
  rain7DaySum: number | null; // mm
  daysSinceHeavyRain: number | null;
  windSpeedMean: number | null; // m/s
  windSpeedMax: number | null; // m/s
  windStagnationDays: number; // consecutive days < threshold
  waveHeightMax: number | null; // meters
  shortwaveRadiationDaily?: number | null; // Solar Irradiance / PAR (MJ/m²/day)
  cloudCoverMean?: number | null; // % (0-100)
  riverDischargeDaily?: number | null; // Copernicus GloFAS River Discharge (m³/s)
  riverDischargeMeanDaily?: number | null; // Copernicus GloFAS Long-Term Climatological Mean Discharge (m³/s)
  riverDischargeAnomaly?: number | null; // Ratio vs normal baseline (>1.5 = river flood pulse)
  soilMoistureDaily?: number | null; // Volumetric Soil Moisture 0-7cm (m³/m³)
  oceanCurrentVelocityMax?: number | null; // Marine current speed (m/s) from Open-Meteo Marine
  kd490Daily?: number | null; // NOAA VIIRS/MODIS Diffuse Attenuation Coefficient at 490nm (m⁻¹)
  kd490Median?: number | null; // Median Kd(490) turbidity over spatial bbox (m⁻¹)
  isSedimentInterference?: boolean; // Flagged when Chl-a spike coincides with extreme Kd490 during river discharge
  isIncubationAmplified?: boolean; // True when discharge + solar PAR + SST + neap tide trigger 24-72h amplification
  isPreBloomNutrientFlush?: boolean; // True when river discharge > 1.3x mean + high soil moisture

  // Phase 1 Enhanced Multi-Sensor & Radar Telemetry (Sentinel-2 10m & Sentinel-1 SAR)
  sentinel2Ndci?: number | null; // NDCI: (B5 - B4) / (B5 + B4) red-edge algal index
  turbiditySeparationRatio?: number | null; // > 1.2 true bloom, < 0.8 mud/sediment
  sarCloudPenetrated?: boolean; // True if Sentinel-1 SAR radar penetrated overcast cloud cover
  sarRoughnessDampingDb?: number | null; // Surface capillary wave damping (-dB)
  sarBiogenicSlickProb?: number | null; // 0 - 100% biogenic slick probability
  sarBackscatterSigma0Db?: number | null; // Calibrated radar backscatter σ⁰ in dB (e.g. -14.2 dB)
  sarGranuleId?: string | null; // NASA/ASF DAAC Sentinel-1 GRD Granule ID
  sarAcquisitionTime?: string | null; // ISO timestamp of SAR observation
  sarPolarization?: string | null; // e.g. "VV+VH (Dual-Pol GRD)"
  sarDataSource?: 'asf_daac_direct' | 'copernicus_open_access' | string | null;

  // Phase 1 Hydrodynamic Ocean Current & Drift Telemetry
  oceanCurrentSpeedKnots?: number | null; // Knots
  oceanCurrentBearingDeg?: number | null; // Degrees (0-360)
  oceanCurrentCompass?: string | null; // e.g. "TL (Timur Laut)"

  // Hydrodynamic Stratification & Biological Incubation Indices
  incubatedNutrientPulse?: number | null; // Lag-convoluted runoff pulse (mm effective over 48h-72h)
  hydrologicalTransitLagHours?: number | null; // Convoluted river-to-estuary travel time (24h - 36h)
  tidalPhase?: 'neap' | 'spring' | 'moderate'; // Astronomical tidal phase
  tidalStratificationFactor?: number | null; // 0 (extreme mixing) to 1.0 (calm neap stagnation)
  samplingAdvisory?: string | null; // Actionable field guidance (English)
  samplingAdvisoryBM?: string | null; // Actionable field guidance (Bahasa Malaysia)

  // 48-Hour Nowcast Multiplier & Lag-Aware Projection
  isNowcastProjected?: boolean;
  nowcastProjectionMultiplier?: number | null;
  nowcastExplanation?: string | null;
  nowcastExplanationBM?: string | null;
  isPending48hConfirmation?: boolean; // True on Day 1 of elevated anomaly awaiting 48h persistence confirmation
  consecutiveElevatedDays?: number; // Count of consecutive days where score >= Watch threshold (35)

  // Surface Current Advection & Pre-Dawn Hypoxia Telemetry
  oceanCurrentDirectionMean?: number | null; // degrees (0-360)
  seaLevelHeightMslMean?: number | null; // meters MSL
  windDirectionDominant?: number | null; // degrees (0-360)
  windSpeedNightMin?: number | null; // m/s during 00:00 - 06:00
  isOnshoreAdvectionRisk?: boolean; // True if current/wind pushes biomass into coastal cage zones
  isPreDawnHypoxiaRisk?: boolean; // True if Chl-a + SST > 30°C + Neap + night calm (< 8 km/h) threaten fish kills
  hypoxiaRiskLevel?: 'low' | 'moderate' | 'critical' | null;

  // Independent Source Pixel Quality Metrics
  chlaValidPixelPct?: number | null;
  kd490ValidPixelPct?: number | null;
  sarCoveragePct?: number | null;

  // Tri-Zone Sub-Strait Breakdown
  straitSubZones?: StraitSubZone[];

  // Atmospheric Haze & Aerosol Optical Telemetry (Open-Meteo CAMS Air Quality)
  pm25Mean?: number | null; // Daily mean PM2.5 particulate concentration (µg/m³)
  aerosolOpticalDepth?: number | null; // Daily mean Aerosol Optical Depth at 550nm (dimensionless)
  hazeStatus?: 'clear' | 'moderate_haze' | 'dense_haze'; // Transboundary haze state
  hazeAshNutrientPulse?: number | null; // Atmospheric ash Fe/P wet-deposition index

  // Phytoplankton Taxonomic & Spectral Discrimination (Kahru et al. 2021, Shen et al. 2012)
  dominantAlgalGroup?: 'dinoflagellate' | 'diatom' | 'mixed_assemblage' | 'benign_oligotrophic';
  spectralDiscriminationRatio?: number | null; // UV/Blue MAA absorption proxy or Green/Blue diatom reflectance ratio
  taxonomicRiskSummary?: string | null;
  taxonomicRiskSummaryBM?: string | null;

  // Offshore Bloom Extension (Nezlin, Sutula, Stumpf et al.)
  offshoreBloomExtensionKm?: number | null; // Distance (km) high biomass extends offshore beyond 2km sediment zone
  isOffshoreExtendingBloom?: boolean;

  // Quantitative Uncertainty Bounds & Water-Column Stratification (Scientist Suite)
  riskScoreCi95Lower?: number | null; // 95% Confidence Interval Lower Bound (0-100)
  riskScoreCi95Upper?: number | null; // 95% Confidence Interval Upper Bound (0-100)
  uncertaintyMargin95?: number | null; // ±CI95 half-width based on optical coverage & pass age
  simpsonStratificationPhi?: number | null; // Simpson's Potential Energy Anomaly φ (J/m³)
  waterColumnStratificationState?: 'well_mixed' | 'moderately_stratified' | 'strongly_stratified_pycnocline';
  wetLabAssimilated?: boolean; // True if calibrated by an active 72h wet-lab sample
  wetLabSampleSummary?: string | null;

  // Risk Engine Output
  riskScore: number | null; // 0 - 100
  riskLevel: RiskLevel;
  globalPriorScore?: number | null; // Calibrated Bayesian prior from UNESCO-IOC / Global Corpus
  fieldObservationPriorDelta?: number | null; // Bayesian delta from in-situ fisherman reports
  reasons: string[];
  reasonsBM: string[];
  isTurbidAffected: boolean;
  isInsufficientData: boolean;

  // Real Satellite Grid Cells returned from NOAA ERDDAP
  gridCells?: {
    lat: number;
    lon: number;
    chla: number | null;
    sst: number | null;
    masked?: boolean;
    gapFilled?: boolean;
  }[];
}

export interface AreaDataState {
  areaId: string;
  indicators: DailyIndicator[];
  status: 'idle' | 'loading' | 'success' | 'error';
  errorMessage?: string;
  lastFetchedAt?: string;
  corsBlockedSatellite: boolean;
  usedProxy: boolean;
}

export interface StraitSubZone {
  id: 'west' | 'central' | 'east';
  name: string;
  nameBM: string;
  description: string;
  descriptionBM: string;
  riskScore: number;
  riskLevel: RiskLevel;
  chlaMedian: number | null;
  sstMedian: number | null;
  kd490Median?: number | null;
  isHotspot: boolean;
  primaryDriver: string;
  primaryDriverBM: string;
  samplingPriority: 'high' | 'medium' | 'routine';
  salinityEstimatePsu?: number | null; // Modeled estuarine salinity (PSU) per Leong et al. (2011)
  cdomProxyIndex?: number | null; // CDOM(250) terrestrial organic absorption proxy (m⁻¹)
  tidalBiomassModulationFactor?: number | null; // Semi-diurnal ebb/flood modulation factor (1.0 - 2.0x)
}

export type Language = 'en' | 'bm';

export interface FetchAttemptLog {
  id: string;
  timestamp: string; // ISO string
  source: 'chlorophyll' | 'sst' | 'weather' | 'marine' | 'air_quality' | 'tides' | 'radar_sar' | 'glofas_discharge' | 'turbidity_kd490' | 'nea_singapore';
  endpoint: string;
  status: 'OK' | 'Stale' | 'Failed' | 'Auto-Healed';
  statusCode?: number;
  durationMs: number;
  dataDate?: string;
  validPixelPct?: number | null;
  error?: string;
  usedProxy?: boolean;
}

export interface SourceHealthInfo {
  id: 'chlorophyll' | 'sst' | 'weather' | 'marine' | 'air_quality' | 'tides' | 'radar_sar' | 'glofas_discharge' | 'turbidity_kd490' | 'nea_singapore';
  name: string;
  datasetId: string;
  lastSuccessfulFetchTime: string | null;
  latestDataDate: string | null;
  dataAgeDays: number | null;
  validPixelPct: number | null;
  status: 'OK' | 'Stale' | 'Failed' | 'Auto-Healed';
  statusReason: string;
}

export type ValidationEventType =
  | 'fish_kill'
  | 'discoloured_water'
  | 'red_tide'
  | 'shellfish_warning'
  | 'other';

export type AquacultureSector =
  | 'fish_cage'
  | 'kupang_mussel'
  | 'kerang_cockle'
  | 'shrimp_pond'
  | 'wild_marine';

export interface ValidationEvent {
  id: string;
  date: string; // YYYY-MM-DD (In-Situ Field Incident Date from Journal Content, NOT publication year)
  publicationYear?: number; // Year the journal was published (e.g. 2015, 2020)
  targetSector?: AquacultureSector; // Impacted sector: fish_cage, kupang_mussel, kerang_cockle, etc.
  biotoxinType?: string; // e.g. Saxitoxin (PSP), Okadaic Acid (DSP), Karlotoxin
  biotoxinLevel?: string; // e.g. >80 µg/100g tissue (Exceeds NSSSP safety limit)
  lat: number;
  lon: number;
  area: string; // area ID
  type: ValidationEventType;
  species?: string;
  cellDensity?: number; // In-situ cell density (cells/L or cells/mL)
  cellDensityUnit?: 'cells/L' | 'cells/mL'; // default 'cells/L'
  samplingDepth?: number; // meters below surface
  source_name: string;
  source_link?: string;
  notes?: string;
  countryCode?: 'MYS' | 'GLOBAL' | 'SGP' | 'IDN' | 'THA' | 'PHL' | 'JPN' | 'USA' | 'ESP' | 'NZL' | 'FRA' | 'CHL' | 'SWE' | 'BRN' | 'VNM' | 'KOR' | 'AUS' | 'SAU' | 'MEX' | 'CAN' | 'NOR' | 'ITA' | 'CHN' | string;
  region?: 'malaysia' | 'global_training';
  createdAt: string;
}

export interface ThreePhaseOceanicProfile {
  hasSatelliteData?: boolean;
  beforePhase: {
    // -14 to -1 days prior
    avgChlaZScore: number | null;
    peakChlaZScore: number | null;
    avgSstAnomaly: number | null;
    peakSstAnomaly: number | null;
    consecutiveWindStagnationDays: number | null;
    cumulativeRainfallMm: number | null;
    dominantSignature: string | null; // e.g. "Nutrient runoff pulse + Calm stagnation"
  };
  duringPhase: {
    // Day 0 to +3 days
    chlaPeak: number | null;
    chlaZScore: number | null;
    sstAnomaly: number | null;
    windSpeedAvg: number | null;
    impactType: string | null; // e.g. "Acute gill clogging / Bivalve PSP toxicity peak"
  };
  afterPhase: {
    // +4 to +14 days post incident
    chlaDeclinePct: number | null;
    benthicHypoxiaRisk: 'low' | 'moderate' | 'severe' | null;
    bivalveDepurationWeeksNeeded: number | null; // Detoxification latency
    ecosystemRecoveryState: string | null;
  };
}

export interface EventBacktestMatch {
  event: ValidationEvent;
  highestAlertPrior14Days: RiskLevel | null;
  highestScorePrior14Days: number | null;
  leadTimeDays: number | null;
  isHit: boolean;
  triggeringIndicators: string[];
  threePhaseProfile?: ThreePhaseOceanicProfile;
}

export interface BacktestSummary {
  totalEvents: number;
  hitCount: number;
  hitRatePct: number;
  falseAlarmCount: number;
  falseAlarmRatePct: number;
  averageLeadTimeDays: number | null;
  matches: EventBacktestMatch[];
  timelineScores: {
    date: string;
    riskScore: number | null;
    riskLevel: RiskLevel;
    hasEvent: boolean;
    eventType?: string;
    eventCount?: number;
  }[];
}

export interface AlertTransitionLog {
  id: string;
  timestamp: string;
  date: string; // YYYY-MM-DD
  areaId: string;
  areaName: string;
  oldLevel: RiskLevel;
  newLevel: RiskLevel;
  riskScore: number | null;
  reasons: string[];
  reasonsBM: string[];
  isFalseAlert?: boolean;
}

export interface ScoringTestScenario {
  id: string;
  name: string;
  nameBM: string;
  description: string;
  inputs: {
    chlaMedian: number | null;
    chlaBaselineMean: number | null;
    chlaBaselineStd: number | null;
    chlaZScore: number | null;
    chla3DayGrowthRate: number | null;
    validPixelPct: number;
    sstMedian: number | null;
    sstBaselineMean: number | null;
    sstAnomaly: number | null;
    rainDaily: number | null;
    rain7DaySum: number | null;
    daysSinceHeavyRain: number | null;
    windSpeedMean: number | null;
    windStagnationDays: number;
    waveHeightMax: number | null;
    isTurbidAffected: boolean;
  };
  expectedLevel: RiskLevel;
  ruleExplanation: string;
}

export interface ScoringTestRunResult {
  scenario: ScoringTestScenario;
  computedScore: number | null;
  computedLevel: RiskLevel;
  passed: boolean;
  computedReasons: string[];
}

export type JournalTier = 'Q1_Peer_Reviewed' | 'Q2_Peer_Reviewed' | 'Gov_Official' | 'Regional_SEAFDEC' | 'Academic_Thesis';

export interface LearnedJournalSource {
  id: string;
  title: string;
  journal: string;
  authors: string;
  year: number;
  doi?: string;
  url?: string;
  tier: JournalTier;
  credibilityScore: number; // 0-100
  speciesCovered: string[];
  locationCovered: string;
  inSituCellDensity?: string;
  environmentalTriggers: string[];
  keyFindings: string;
  extractedEvents: Omit<ValidationEvent, 'id' | 'createdAt'>[];
  learnedDate: string;
}

export interface AccuracyDelta {
  hitRateBefore: number;
  hitRateAfter: number;
  falseAlarmBefore: number;
  falseAlarmAfter: number;
  f1ScoreBefore: number;
  f1ScoreAfter: number;
}

export interface EnvironmentalPrecursorDiscovery {
  catalystCategory: 'river_runoff' | 'atmospheric_haze' | 'tidal_stagnation' | 'benthic_dredging' | 'climate_cycle';
  name: string;
  nameBM: string;
  observedCorrelation: string;
  observedCorrelationBM: string;
  impactWeightModifierPct: number;
  triggerCondition: string;
  recommendedAction: string;
  recommendedActionBM: string;
}

export interface SelfLearningCycleLog {
  id: string;
  timestamp: string;
  triggerType: 'auto_cron' | 'manual_user' | 'external_webhook';
  sourcesScanned: number;
  newEventsAdded: number;
  accuracyDelta: AccuracyDelta;
  previousWeights: RiskWeights;
  calibratedWeights: RiskWeights;
  previousThresholds: RiskThresholds;
  calibratedThresholds: RiskThresholds;
  status: 'applied' | 'pending_approval' | 'retained';
  scientificRationale: string;
  scientificRationaleBM: string;
  sources: LearnedJournalSource[];
  precursorDiscoveries?: EnvironmentalPrecursorDiscovery[];
}

export interface SelfLearningConfig {
  cronEnabled: boolean;
  intervalHours: number; // e.g. 12, 24, 168
  lastRunTimestamp: string | null;
  nextRunTimestamp: string | null;
  autoApplyCalibration: boolean; // if false, requires scientist approval
  minCredibilityScore: number; // e.g. 80
  selectedJournals: string[];
}

export interface WetLabFieldSample {
  id: string;
  areaId: string;
  timestamp: string;
  expiresAt: string;
  samplerName: string;
  lat: number;
  lon: number;
  samplingDepthM: number;
  dominantSpecies: string;
  cellDensityCellsL: number;
  pspToxinUg100g: number | null;
  dissolvedOxygenMgL: number | null;
  salinityPsu: number | null;
  waterTempC: number | null;
  assayMethod: 'lugol_microscopy' | 'qpcr_molecular' | 'elisa_psp_kit' | 'spr_rna_biosensor' | 'ysi_multiprobe';
  bayesianRiskOverride: number;
  notes?: string;
}
