import { GridPoint } from '../types/hab';
import { recordFetchAttempt } from './healthTracker';
import { fetchJpsRiverTelemetry } from './jpsRiverService';
import { fetchNeaJohorStraitGroundTruth, isJohorStraitCoordinate } from './neaSingaporeWeather';

export interface DayWeatherAgg {
  date: string; // YYYY-MM-DD
  precipitation: number; // mm
  windSpeedMean: number; // m/s
  windSpeedMax: number; // m/s
  windDirectionDominant?: number | null; // degrees (0-360)
  windSpeedNightMin?: number | null; // m/s (00:00 - 06:00 pre-dawn wind)
  waveHeightMax: number | null; // meters
  shortwaveRadiationDaily?: number | null; // MJ/m²/day (Solar Irradiance / PAR)
  cloudCoverMean?: number | null; // % (0-100)
  riverDischargeDaily?: number | null; // m³/s (Copernicus GloFAS River Flow)
  riverDischargeMeanDaily?: number | null; // m³/s (GloFAS Climatological Mean River Flow)
  soilMoistureDaily?: number | null; // m³/m³ (0-7cm volumetric soil water saturation)
  oceanCurrentVelocityMax?: number | null; // m/s (Marine Hydrodynamic Current Speed)
  oceanCurrentDirectionMean?: number | null; // degrees (0-360)
  seaLevelHeightMslMean?: number | null; // meters MSL
  pm25Mean?: number | null; // µg/m³
  aerosolOpticalDepthMean?: number | null; // dimensionless AOD at 550nm
  neaGroundTruthSource?: string | null; // Physical NEA Singapore anemometer/gauge attribution (Johor Strait)
}

const weatherMemoryCache = new Map<string, { data: any; timestamp: number }>();
const WEATHER_CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes
const WEATHER_STALE_TTL_MS = 1000 * 60 * 60 * 24 * 3; // 3 days offline resilience

function computeCircularMeanDeg(anglesDeg: number[]): number | null {
  if (!anglesDeg.length) return null;
  let sinSum = 0;
  let cosSum = 0;
  for (const deg of anglesDeg) {
    const rad = (deg * Math.PI) / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
  }
  const meanRad = Math.atan2(sinSum / anglesDeg.length, cosSum / anglesDeg.length);
  const meanDeg = ((meanRad * 180) / Math.PI + 360) % 360;
  return Math.round(meanDeg);
}

async function fetchJsonWithCache(url: string, timeoutMs: number = 10000): Promise<any | null> {
  const now = Date.now();
  const cached = weatherMemoryCache.get(url);
  if (cached && now - cached.timestamp < WEATHER_CACHE_TTL_MS) {
    return cached.data;
  }
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (res.ok) {
      const data = await res.json();
      weatherMemoryCache.set(url, { data, timestamp: now });
      return data;
    }
  } catch {
    // Fallback to last known in-memory response if upstream temporarily times out
    if (cached && now - cached.timestamp < WEATHER_STALE_TTL_MS) {
      return cached.data;
    }
  }
  return null;
}

export function buildOpenMeteoUrl(lat: number, lon: number, pastDays: number = 60): string {
  // Queries past days + 7 forward forecast days with high-resolution ECMWF NWP, Shortwave Solar Radiation (PAR), Soil Moisture 0-7cm, Wind Direction & Speed
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&past_days=${pastDays}&forecast_days=7&daily=precipitation_sum,wind_speed_10m_mean,wind_speed_10m_max,wind_direction_10m_dominant,shortwave_radiation_sum,cloud_cover_mean&hourly=soil_moisture_0_to_7cm,shortwave_radiation,wind_direction_10m,wind_speed_10m&wind_speed_unit=ms&timezone=Asia%2FSingapore`;
}

export function buildGlofasFloodUrl(lat?: number, lon?: number, pastDays: number = 60): string {
  // Queries Copernicus Global Flood Awareness System (GloFAS v4) for river discharge & climatological mean into estuarine basin
  const coords = lat != null && lon != null
    ? `latitude=${lat}&longitude=${lon}`
    : `latitude=1.48,1.55&longitude=103.78,103.95`;
  return `https://flood-api.open-meteo.com/v1/flood?${coords}&past_days=${pastDays}&forecast_days=7&daily=river_discharge,river_discharge_mean&timezone=Asia%2FKuala_Lumpur`;
}

export function buildOpenMeteoAirQualityUrl(lat: number, lon: number, pastDays: number = 60): string {
  return `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&past_days=${pastDays}&forecast_days=1&hourly=pm2_5,aerosol_optical_depth&timezone=Asia%2FSingapore`;
}

export async function fetchOpenMeteoForArea(
  gridPoints: GridPoint[]
): Promise<Map<string, DayWeatherAgg>> {
  const t0 = Date.now();
  const resultsByDate = new Map<
    string,
    {
      precipSums: number[];
      windMeans: number[];
      windMaxes: number[];
      windDirections: number[];
      nightWindSpeeds: number[];
      waveMaxes: number[];
      solarRadiationSums: number[];
      cloudCovers: number[];
      riverDischarges: number[];
      riverDischargeMeans: number[];
      soilMoistures: number[];
      currentVelocities: number[];
      currentDirections: number[];
      seaLevelHeights: number[];
      pm25Vals: number[];
      aodVals: number[];
    }
  >();

  let hasError = false;
  let lastErrMessage = '';

  // For efficiency, query air quality & Copernicus GloFAS flood discharge at primary station
  const primaryPt = gridPoints[0];

  const aqPromise = (async () => {
    if (!primaryPt) return null;
    const aqUrl = buildOpenMeteoAirQualityUrl(primaryPt.lat, primaryPt.lon, 60);
    return fetchJsonWithCache(aqUrl, 10000);
  })();

  // Transboundary Johor Strait ground-truth weather assimilation (NEA Singapore 5-min physical stations)
  const neaPromise = (async () => {
    if (!primaryPt || !isJohorStraitCoordinate(primaryPt.lat, primaryPt.lon)) return null;
    return fetchNeaJohorStraitGroundTruth(primaryPt.lat, primaryPt.lon);
  })();

  const glofasPromise = (async () => {
    if (!primaryPt) return null;
    const floodUrl = buildGlofasFloodUrl(primaryPt.lat, primaryPt.lon, 60);
    return fetchJsonWithCache(floodUrl, 10000);
  })();

  await Promise.all(
    gridPoints.map(async (pt) => {
      try {
        const weatherUrl = buildOpenMeteoUrl(pt.lat, pt.lon, 60);
        const wData: any = await fetchJsonWithCache(weatherUrl, 10000);

        if (wData) {
          const dates: string[] = wData.daily?.time || [];
          const precips: (number | null)[] = wData.daily?.precipitation_sum || [];
          const windMeans: (number | null)[] = wData.daily?.wind_speed_10m_mean || [];
          const windMaxes: (number | null)[] = wData.daily?.wind_speed_10m_max || [];
          const solars: (number | null)[] = wData.daily?.shortwave_radiation_sum || [];
          const clouds: (number | null)[] = wData.daily?.cloud_cover_mean || [];

          const windDirections: (number | null)[] = wData.daily?.wind_direction_10m_dominant || [];

          dates.forEach((dateStr, idx) => {
            if (!resultsByDate.has(dateStr)) {
              resultsByDate.set(dateStr, {
                precipSums: [],
                windMeans: [],
                windMaxes: [],
                windDirections: [],
                nightWindSpeeds: [],
                waveMaxes: [],
                solarRadiationSums: [],
                cloudCovers: [],
                riverDischarges: [],
                riverDischargeMeans: [],
                soilMoistures: [],
                currentVelocities: [],
                currentDirections: [],
                seaLevelHeights: [],
                pm25Vals: [],
                aodVals: [],
              });
            }
            const record = resultsByDate.get(dateStr)!;
            const p = precips[idx];
            if (p != null && !isNaN(p)) record.precipSums.push(p);
            const wm = windMeans[idx];
            if (wm != null && !isNaN(wm)) record.windMeans.push(wm);
            const wx = windMaxes[idx];
            if (wx != null && !isNaN(wx)) record.windMaxes.push(wx);
            const wd = windDirections[idx];
            if (wd != null && !isNaN(wd)) record.windDirections.push(wd);
            const sol = solars[idx];
            if (sol != null && !isNaN(sol)) record.solarRadiationSums.push(sol);
            const cld = clouds[idx];
            if (cld != null && !isNaN(cld)) record.cloudCovers.push(cld);
          });

          // Ingest hourly soil moisture (0-7cm), shortwave radiation, wind direction, and pre-dawn night winds
          const hourlyTimes: string[] = wData.hourly?.time || [];
          const hourlySoil: (number | null)[] = wData.hourly?.soil_moisture_0_to_7cm || [];
          const hourlySw: (number | null)[] = wData.hourly?.shortwave_radiation || [];
          const hourlyWindDir: (number | null)[] = wData.hourly?.wind_direction_10m || [];
          const hourlyWindSpeed: (number | null)[] = wData.hourly?.wind_speed_10m || [];

          hourlyTimes.forEach((isoTime, hIdx) => {
            const dateStr = isoTime.slice(0, 10);
            const hour = parseInt(isoTime.slice(11, 13), 10);
            if (!resultsByDate.has(dateStr)) {
              resultsByDate.set(dateStr, {
                precipSums: [],
                windMeans: [],
                windMaxes: [],
                windDirections: [],
                nightWindSpeeds: [],
                waveMaxes: [],
                solarRadiationSums: [],
                cloudCovers: [],
                riverDischarges: [],
                riverDischargeMeans: [],
                soilMoistures: [],
                currentVelocities: [],
                currentDirections: [],
                seaLevelHeights: [],
                pm25Vals: [],
                aodVals: [],
              });
            }
            const record = resultsByDate.get(dateStr)!;
            const sm = hourlySoil[hIdx];
            if (sm != null && !isNaN(sm)) record.soilMoistures.push(sm);

            const wDir = hourlyWindDir[hIdx];
            if (wDir != null && !isNaN(wDir)) record.windDirections.push(wDir);

            // Pre-dawn night winds (00:00 to 06:00) to track nocturnal thermal stagnation & hypoxia risk
            const ws = hourlyWindSpeed[hIdx];
            if (hour >= 0 && hour <= 6 && ws != null && !isNaN(ws)) {
              record.nightWindSpeeds.push(ws);
            }

            // If daily solar sum was missing, accumulate hourly shortwave radiation (W/m² to MJ/m²)
            const sw = hourlySw[hIdx];
            if (sw != null && !isNaN(sw) && record.solarRadiationSums.length === 0) {
              const currentSum = record.solarRadiationSums[0] || 0;
              record.solarRadiationSums = [currentSum + (sw * 3600) / 1000000];
            }
          });
        } else {
          hasError = true;
          lastErrMessage = `Failed fetching weather for ${pt.name}`;
        }

        // Marine API: wave height & hourly current velocity, direction, sea level height
        try {
          const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${pt.lat}&longitude=${pt.lon}&past_days=60&forecast_days=7&daily=wave_height_max&hourly=ocean_current_velocity,ocean_current_direction,sea_level_height_msl&timezone=Asia%2FSingapore`;
          const mData = await fetchJsonWithCache(marineUrl, 10000);
          if (mData) {
            const dates: string[] = mData.daily?.time || [];
            const waves: (number | null)[] = mData.daily?.wave_height_max || [];
            dates.forEach((dateStr, idx) => {
              const record = resultsByDate.get(dateStr);
              if (record) {
                const wh = waves[idx];
                if (wh != null && !isNaN(wh)) record.waveMaxes.push(wh);
              }
            });

            // Parse hourly ocean current velocities, directions, and sea level heights
            const hourlyTimes: string[] = mData.hourly?.time || [];
            const hourlyVelocities: (number | null)[] = mData.hourly?.ocean_current_velocity || [];
            const hourlyDirections: (number | null)[] = mData.hourly?.ocean_current_direction || [];
            const hourlySeaLevels: (number | null)[] = mData.hourly?.sea_level_height_msl || [];

            hourlyTimes.forEach((isoTime, hIdx) => {
              const dateStr = isoTime.slice(0, 10);
              const record = resultsByDate.get(dateStr);
              if (record) {
                const vel = hourlyVelocities[hIdx];
                if (vel != null && !isNaN(vel)) record.currentVelocities.push(vel);

                const dir = hourlyDirections[hIdx];
                if (dir != null && !isNaN(dir)) record.currentDirections.push(dir);

                const sl = hourlySeaLevels[hIdx];
                if (sl != null && !isNaN(sl)) record.seaLevelHeights.push(sl);
              }
            });
          }
        } catch {
          // ignore inland marine 404
        }
      } catch (err: any) {
        hasError = true;
        lastErrMessage = err?.message || 'Network fetch failure';
      }
    })
  );

  // Ingest Copernicus GloFAS River Discharge & Climatological Mean
  const glofasData = await glofasPromise;
  const glofasStations = Array.isArray(glofasData) ? glofasData : (glofasData ? [glofasData] : []);
  glofasStations.forEach((station) => {
    if (station?.daily?.time) {
      const fDates: string[] = station.daily.time;
      const discharges: (number | null)[] = station.daily.river_discharge || [];
      const dischargeMeans: (number | null)[] = station.daily.river_discharge_mean || [];
      fDates.forEach((dateStr, idx) => {
        if (!resultsByDate.has(dateStr)) {
          resultsByDate.set(dateStr, {
            precipSums: [],
            windMeans: [],
            windMaxes: [],
            windDirections: [],
            nightWindSpeeds: [],
            waveMaxes: [],
            solarRadiationSums: [],
            cloudCovers: [],
            riverDischarges: [],
            riverDischargeMeans: [],
            soilMoistures: [],
            currentVelocities: [],
            currentDirections: [],
            seaLevelHeights: [],
            pm25Vals: [],
            aodVals: [],
          });
        }
        const record = resultsByDate.get(dateStr)!;
        const dis = discharges[idx];
        if (dis != null && !isNaN(dis)) {
          record.riverDischarges.push(dis);
        }
        const disMean = dischargeMeans[idx];
        if (disMean != null && !isNaN(disMean)) {
          record.riverDischargeMeans.push(disMean);
        }
      });
    }
  });

  // Merge hourly Air Quality (PM2.5 and Aerosol Optical Depth) into daily buckets
  const aqData = await aqPromise;
  if (aqData?.hourly?.time) {
    const times: string[] = aqData.hourly.time;
    const pm25s: (number | null)[] = aqData.hourly.pm2_5 || [];
    const aods: (number | null)[] = aqData.hourly.aerosol_optical_depth || [];

    times.forEach((isoTime, idx) => {
      const dateStr = isoTime.slice(0, 10);
      const record = resultsByDate.get(dateStr);
      if (record) {
        const pm = pm25s[idx];
        if (pm != null && !isNaN(pm)) record.pm25Vals.push(pm);
        const aod = aods[idx];
        if (aod != null && !isNaN(aod)) record.aodVals.push(aod);
      }
    });
  }

  const todayIso = new Date().toISOString().split('T')[0];
  const observationDate = todayIso;

  recordFetchAttempt({
    source: 'weather',
    endpoint: `https://api.open-meteo.com/v1/forecast (7-day NWP, PAR Solar, Soil Moisture 0-7cm across ${gridPoints.length} stations)`,
    status: hasError && resultsByDate.size === 0 ? 'Failed' : 'OK',
    statusCode: hasError && resultsByDate.size === 0 ? 500 : 200,
    durationMs: Date.now() - t0,
    dataDate: observationDate,
    error: hasError && resultsByDate.size === 0 ? lastErrMessage : undefined,
    usedProxy: false,
  });

  const hasMarineData = Array.from(resultsByDate.values()).some((v) => v.waveMaxes.length > 0 || v.currentVelocities.length > 0);
  recordFetchAttempt({
    source: 'marine',
    endpoint: `https://marine-api.open-meteo.com/v1/marine (Hydrodynamic Currents & Waves across ${gridPoints.length} stations)`,
    status: hasMarineData ? 'OK' : 'Stale',
    statusCode: hasMarineData ? 200 : 404,
    durationMs: Date.now() - t0,
    dataDate: observationDate,
    error: hasMarineData ? undefined : 'Inland or sheltered strait without open marine wave stations',
    usedProxy: false,
  });

  // Feed #8: Copernicus GloFAS River Discharge + JPS Malaysia PublicInfobanjir Live River Level Gauges
  const jpsSummary = await fetchJpsRiverTelemetry(primaryPt?.lat ?? 1.45, primaryPt?.lon ?? 103.8).catch(() => null);
  const hasGlofasData =
    (glofasStations.length > 0 && Array.from(resultsByDate.values()).some((v) => v.riverDischarges.length > 0)) ||
    (jpsSummary != null && jpsSummary.stationCount > 0);
  const glofasEndpoint = primaryPt ? buildGlofasFloodUrl(primaryPt.lat, primaryPt.lon, 60) : buildGlofasFloodUrl();
  const combinedRiverEndpoint = jpsSummary
    ? `${glofasEndpoint} + JPS Malaysia PublicInfobanjir (${jpsSummary.stateCode}: ${jpsSummary.stationCount} river gauges)`
    : glofasEndpoint;
  recordFetchAttempt({
    source: 'glofas_discharge',
    endpoint: combinedRiverEndpoint,
    status: hasGlofasData ? 'OK' : 'Stale',
    statusCode: hasGlofasData ? 200 : 404,
    durationMs: Date.now() - t0,
    dataDate:
      jpsSummary?.provenance === 'jps_publicinfobanjir_live' && jpsSummary.latestObservationIso
        ? jpsSummary.latestObservationIso
        : observationDate,
    error: hasGlofasData ? undefined : 'GloFAS and JPS river discharge endpoints unreachable; using rainfall-runoff proxy',
    usedProxy: false,
  });

  const hasAirQualityData = aqData != null;
  recordFetchAttempt({
    source: 'air_quality',
    endpoint: primaryPt ? buildOpenMeteoAirQualityUrl(primaryPt.lat, primaryPt.lon, 60) : 'Open-Meteo CAMS Air Quality',
    status: hasAirQualityData ? 'OK' : 'Failed',
    statusCode: hasAirQualityData ? 200 : 503,
    durationMs: Date.now() - t0,
    dataDate: observationDate,
    error: hasAirQualityData ? undefined : 'CAMS atmospheric aerosol / PM2.5 API timeout or unreachable',
    usedProxy: false,
  });

  const aggregated = new Map<string, DayWeatherAgg>();

  resultsByDate.forEach((val, dateStr) => {
    const avgPrecip = val.precipSums.length
      ? val.precipSums.reduce((a, b) => a + b, 0) / val.precipSums.length
      : 0;
    const avgWindMean = val.windMeans.length
      ? val.windMeans.reduce((a, b) => a + b, 0) / val.windMeans.length
      : 3.5;
    const avgWindMax = val.windMaxes.length
      ? val.windMaxes.reduce((a, b) => a + b, 0) / val.windMaxes.length
      : 5.0;
    const avgWave = val.waveMaxes.length
      ? val.waveMaxes.reduce((a, b) => a + b, 0) / val.waveMaxes.length
      : null;
    const avgSolar = val.solarRadiationSums.length
      ? val.solarRadiationSums.reduce((a, b) => a + b, 0) / val.solarRadiationSums.length
      : null;
    const avgCloud = val.cloudCovers.length
      ? val.cloudCovers.reduce((a, b) => a + b, 0) / val.cloudCovers.length
      : null;
    const avgRiver = val.riverDischarges.length
      ? val.riverDischarges.reduce((a, b) => a + b, 0) / val.riverDischarges.length
      : null;
    const avgRiverMean = val.riverDischargeMeans.length
      ? val.riverDischargeMeans.reduce((a, b) => a + b, 0) / val.riverDischargeMeans.length
      : null;
    const avgSoilMoisture = val.soilMoistures.length
      ? val.soilMoistures.reduce((a, b) => a + b, 0) / val.soilMoistures.length
      : null;
    const maxCurrent = val.currentVelocities.length
      ? Math.max(...val.currentVelocities)
      : null;
    const avgPm25 = val.pm25Vals.length
      ? val.pm25Vals.reduce((a, b) => a + b, 0) / val.pm25Vals.length
      : null;
    const avgAod = val.aodVals.length
      ? val.aodVals.reduce((a, b) => a + b, 0) / val.aodVals.length
      : null;

    const avgWindDir = computeCircularMeanDeg(val.windDirections);
    const minNightWind = val.nightWindSpeeds.length
      ? Number(Math.min(...val.nightWindSpeeds).toFixed(1))
      : null;
    const avgCurrentDir = computeCircularMeanDeg(val.currentDirections);
    const avgSeaLevel = val.seaLevelHeights.length
      ? Number((val.seaLevelHeights.reduce((a, b) => a + b, 0) / val.seaLevelHeights.length).toFixed(2))
      : null;

    aggregated.set(dateStr, {
      date: dateStr,
      precipitation: Number(avgPrecip.toFixed(1)),
      windSpeedMean: Number(avgWindMean.toFixed(1)),
      windSpeedMax: Number(avgWindMax.toFixed(1)),
      windDirectionDominant: avgWindDir,
      windSpeedNightMin: minNightWind,
      waveHeightMax: avgWave != null ? Number(avgWave.toFixed(2)) : null,
      shortwaveRadiationDaily: avgSolar != null ? Number(avgSolar.toFixed(2)) : null,
      cloudCoverMean: avgCloud != null ? Math.round(avgCloud) : null,
      riverDischargeDaily: avgRiver != null ? Number(avgRiver.toFixed(2)) : null,
      riverDischargeMeanDaily: avgRiverMean != null ? Number(avgRiverMean.toFixed(2)) : null,
      soilMoistureDaily: avgSoilMoisture != null ? Number(avgSoilMoisture.toFixed(3)) : null,
      oceanCurrentVelocityMax: maxCurrent != null ? Number(maxCurrent.toFixed(2)) : null,
      oceanCurrentDirectionMean: avgCurrentDir,
      seaLevelHeightMslMean: avgSeaLevel,
      pm25Mean: avgPm25 != null ? Number(avgPm25.toFixed(1)) : null,
      aerosolOpticalDepthMean: avgAod != null ? Number(avgAod.toFixed(2)) : null,
      neaGroundTruthSource: null,
    });
  });

  // Assimilate live physical NEA Singapore anemometer & rain gauge telemetry for Johor Strait today
  const neaGroundTruth = await neaPromise;
  if (neaGroundTruth) {
    const todayRec = aggregated.get(neaGroundTruth.date);
    if (todayRec) {
      if (neaGroundTruth.windSpeedMs != null) {
        // 65% physical coastal anemometer + 35% Open-Meteo 24h mean for smooth sub-basin wind anchoring
        todayRec.windSpeedMean = Number(
          (0.65 * neaGroundTruth.windSpeedMs + 0.35 * todayRec.windSpeedMean).toFixed(1)
        );
      }
      if (neaGroundTruth.rainfall5MinMm != null && neaGroundTruth.rainfall5MinMm > 0) {
        todayRec.precipitation = Number(
          Math.max(todayRec.precipitation, neaGroundTruth.rainfall5MinMm * 2).toFixed(1)
        );
      }
      todayRec.neaGroundTruthSource = `NEA SG (${neaGroundTruth.windStationsUsed.join(', ') || 'Coastal Gauges'})`;
    }
  }

  return aggregated;
}
