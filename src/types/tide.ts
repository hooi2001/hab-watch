export interface TidePoint {
  time: string; // ISO string or YYYY-MM-DDTHH:mm
  height: number; // meters MSL
  type?: 'high' | 'low' | 'normal';
  label?: string;
  isCurrent?: boolean;
}

export interface TideExtreme {
  time: string;
  height: number; // meters MSL
  type: 'high' | 'low';
  formattedTime: string;
  formattedDate: string;
}

export interface TideStation {
  id: string;
  name: string;
  nameBM: string;
  state: string;
  lat: number;
  lon: number;
  sectorId?: string;
  isPrimary?: boolean;
}

export interface TideSummary {
  currentHeight: number;
  trend: 'rising' | 'falling';
  nextHighTide: TideExtreme | null;
  nextLowTide: TideExtreme | null;
  tidalRange24h: number; // difference between high and low in meters
  tidalPhase: 'spring' | 'neap' | 'moderate';
  habFlushingStatus: 'high_flushing' | 'moderate_flushing' | 'stagnant_bloom_risk';
  habRiskImplication: string;
  habRiskImplicationBM: string;
  hourlyPoints: TidePoint[];
  extremes: TideExtreme[];
  stationName: string;
  stationNameBM: string;
  source: 'open-meteo-marine' | 'astronomical-harmonic';
}
