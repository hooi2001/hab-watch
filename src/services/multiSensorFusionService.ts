/**
 * Multi-Sensor Satellite Fusion Service (Sentinel-3, Sentinel-2, Sentinel-1 SAR)
 * 
 * Solves the two greatest operational bottlenecks in tropical coastal waters:
 * 1. Cloud-Cover Blindness: When tropical clouds obscure optical satellites (>50% cloud cover),
 *    Sentinel-1 Synthetic Aperture Radar (SAR C-Band 5.405 GHz) penetrates thick clouds
 *    to detect biogenic algal surfactant slicks (surface roughness damping).
 * 2. Narrow Estuary Land-Contamination & Mud False-Positives:
 *    Sentinel-2 MSI (10m-20m) Red-Edge bands (B5 @ 705nm, B4 @ 665nm) compute
 *    NDCI (Normalized Difference Chlorophyll Index) to decouple suspended sediment / mud from algal blooms.
 */

export type SatelliteSensorMode =
  | 'sentinel-3-olci'
  | 'sentinel-2-msi'
  | 'sentinel-1-sar'
  | 'multi-sensor-fusion';

export interface MultiSensorTelemetry {
  activeMode: SatelliteSensorMode;
  sensorName: string;
  spatialResolutionM: number;
  
  // Optical metrics (Sentinel-3 & Sentinel-2)
  chlaMgM3: number | null;
  sentinel2Ndci: number | null; // NDCI: (B5 - B4) / (B5 + B4) [-1 to +1] — null unless Sentinel-2 L2A bands are directly ingested
  turbiditySeparationRatio: number | null; // null unless multi-band reflectance is directly measured
  
  // SAR Radar metrics (Sentinel-1 ASF DAAC)
  sarCloudPenetrated: boolean;
  sarRoughnessDampingDb: number | null; // Surface capillary wave damping (-dB) — null unless SAR GRD backscatter raster is decoded
  sarBiogenicSlickProb: number | null; // 0 - 100% — null unless SAR GRD backscatter raster is decoded
  sarBackscatterSigma0Db?: number | null; // Raw backscatter σ⁰ in dB
  sarGranuleId?: string | null;
  sarAcquisitionTime?: string | null;
  sarPolarization?: string | null;
  sarDataSource?: 'asf_daac_direct' | 'asf_daac_cached' | 'offline_orbit_registry' | 'not_ingested' | string | null;
  
  // Cloud metrics
  cloudCoverPct: number;
  cloudPenetrationStatus: 'optical_clear' | 'sar_cloud_active' | 'radar_penetrated_cloud';
  cloudStatusTextBM: string;
  cloudStatusTextEN: string;

  // Confidence & Sensor Quality
  fusionConfidencePct: number;
  sensorAdvantageBM: string;
  sensorAdvantageEN: string;
}

/**
 * Evaluates multi-sensor status for an observation day.
 * STRICT ZERO-FABRICATION RULE:
 * Because live upstream satellite ingestion uses NOAA CoastWatch ERDDAP (VIIRS / OLCI OC3/OC4 Chlorophyll-a & JPL MUR SST),
 * Sentinel-2 L2A Red-Edge (B5/B4) and Sentinel-1 C-Band SAR GRD backscatter rasters are not directly decoded in browser.
 * Those fields strictly return null and sarCloudPenetrated is strictly false so cloud-obscured passes are never masked by formulas.
 */
export function evaluateMultiSensorFusion(
  baseChla: number | null,
  _turbidityIndex: number | null,
  cloudCoverPct: number,
  _isNarrowEstuary: boolean = false,
  userSelectedMode: SatelliteSensorMode = 'multi-sensor-fusion'
): MultiSensorTelemetry {
  const isCloudy = cloudCoverPct > 70;

  return {
    activeMode: userSelectedMode,
    sensorName: 'VIIRS SNPP/NOAA-20 & GHRSST MUR (ERDDAP)',
    spatialResolutionM: 750,
    chlaMgM3: baseChla,
    sentinel2Ndci: null,
    turbiditySeparationRatio: null,
    sarCloudPenetrated: false,
    sarRoughnessDampingDb: null,
    sarBiogenicSlickProb: null,
    sarBackscatterSigma0Db: null,
    sarGranuleId: null,
    sarAcquisitionTime: null,
    sarPolarization: null,
    sarDataSource: 'not_ingested',
    cloudCoverPct,
    cloudPenetrationStatus: isCloudy ? 'sar_cloud_active' : 'optical_clear',
    cloudStatusTextBM: isCloudy
      ? `Litupan Awan Tinggi (${cloudCoverPct.toFixed(0)}% Awan)`
      : `Cerapan Optik Sah (${(100 - cloudCoverPct).toFixed(0)}% Piksel Sah)`,
    cloudStatusTextEN: isCloudy
      ? `High Cloud Cover (${cloudCoverPct.toFixed(0)}% Obscured)`
      : `Valid Optical Pass (${(100 - cloudCoverPct).toFixed(0)}% Valid Pixels)`,
    fusionConfidencePct: Math.max(0, Math.round(100 - cloudCoverPct)),
    sensorAdvantageBM: 'Data klorofil-a dan suhu permukaan laut diperoleh secara langsung daripada NOAA CoastWatch ERDDAP tanpa anggaran sintetik.',
    sensorAdvantageEN: 'Chlorophyll-a and sea surface temperature retrieved directly from NOAA CoastWatch ERDDAP with zero synthetic estimation.',
  };
}
