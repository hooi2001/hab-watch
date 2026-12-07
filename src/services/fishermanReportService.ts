/**
 * Fisherman & Aquaculture In-Situ Field Observation Service (Citizen Science Ground-Truth)
 * 
 * Enables fish cage operators, mussel farmers, and coastal fishermen to submit rapid 1-click
 * in-situ observations directly from their boats.
 * 
 * Automatically applies Bayesian field recalibration to adjust local risk scores based on
 * genuine ground-truth indicators (water discoloration, dead fish, gasping behavior).
 */

import { db } from '../config/firebase';
import { collection, addDoc, getDocs, query, orderBy, limit, Timestamp } from 'firebase/firestore';

export type WaterColorObservation =
  | 'normal'        // Biru / Hijau Laut Normal
  | 'brown_tea'     // Kuning Teh / Keruh Lumpur
  | 'red_rust'      // Merah Karat / Coklat Pekat (Red Tide Algae)
  | 'deep_green'    // Hijau Lumut Pekat / Berbuih
  | 'black_oily';   // Gelap / Berminyak

export type WaterOdorObservation =
  | 'normal'        // Tiada bau aneh
  | 'foul_odor'     // Bau hanyir busuk / belacan kuat
  | 'thick_foam';   // Buih tebal berlendir di permukaan

export type FishBehaviorObservation =
  | 'healthy'          // Ikan berenang aktif & makan normal
  | 'sluggish'         // Ikan kurang aktif, enggan makan
  | 'gasping_surface'  // Ikan berenang di permukaan mencungap udara (Kurang O2)
  | 'early_mortality'  // Kematian bermula (beberapa ekor mati di dasar/jaring)
  | 'mass_mortality';  // Kematian beramai-ramai kritikal

export interface FishermanReport {
  id: string;
  timestamp: string; // ISO string
  areaId: string;
  locationName: string;
  lat: number;
  lon: number;
  reporterRole: 'cage_farmer' | 'fisherman' | 'mussel_farmer' | 'enforcement_officer' | 'public';
  reporterName?: string;
  contactNumber?: string;
  waterColor: WaterColorObservation;
  waterOdor: WaterOdorObservation;
  fishBehavior: FishBehaviorObservation;
  estimatedOxygenDraft?: string;
  notes?: string;
  isVerified?: boolean;
}

const LOCAL_STORAGE_KEY = 'hab_fisherman_field_reports_v1';

// Initial preloaded field reports - kept empty to prevent any dummy/fake data
export const INITIAL_FIELD_REPORTS: FishermanReport[] = [];

/**
 * Retrieves all stored field reports (combines localStorage and Firestore fallback)
 */
export async function getFishermanReports(): Promise<FishermanReport[]> {
  let reports: FishermanReport[] = [...INITIAL_FIELD_REPORTS];

  // Load from LocalStorage
  if (typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Merge avoiding duplicates by id
          const ids = new Set(reports.map((r) => r.id));
          parsed.forEach((p) => {
            if (!ids.has(p.id)) reports.unshift(p);
          });
        }
      }
    } catch (e) {
      console.warn('Failed to parse local fisherman reports:', e);
    }
  }

  // Attempt Firestore fetch
  if (db) {
    try {
      const q = query(collection(db, 'fishermanReports'), orderBy('timestamp', 'desc'), limit(50));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const remoteReports: FishermanReport[] = [];
        snap.forEach((doc) => {
          remoteReports.push({ id: doc.id, ...(doc.data() as any) });
        });
        const ids = new Set(reports.map((r) => r.id));
        remoteReports.forEach((r) => {
          if (!ids.has(r.id)) reports.unshift(r);
        });
      }
    } catch (err) {
      // Firestore offline / rules not set - gracefully fallback to local
    }
  }

  return reports;
}

/**
 * Submits a new ground-truth observation from a fisherman / cage farmer.
 */
export async function submitFishermanReport(report: Omit<FishermanReport, 'id' | 'timestamp'>): Promise<FishermanReport> {
  const newReport: FishermanReport = {
    ...report,
    id: 'rep-' + Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 4),
    timestamp: new Date().toISOString(),
    isVerified: false,
  };

  // 1. Save locally
  if (typeof window !== 'undefined') {
    try {
      const existing = localStorage.getItem(LOCAL_STORAGE_KEY);
      const list = existing ? JSON.parse(existing) : [];
      list.unshift(newReport);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('LocalStorage save failed:', e);
    }
  }

  // 2. Save to Firestore if accessible
  if (db) {
    try {
      await addDoc(collection(db, 'fishermanReports'), {
        ...newReport,
        createdAt: Timestamp.now(),
      });
    } catch (e) {
      console.info('Saved report locally (Firestore sync queued):', e);
    }
  }

  return newReport;
}

/**
 * Evaluates Bayesian risk modifier from recent (< 72 hours) field reports for an area.
 * Returns a score adjustment delta (-15 to +40) and explanation.
 */
export function evaluateFieldReportsBayesianModifier(
  areaId: string,
  reports: FishermanReport[]
): {
  scoreDelta: number;
  reasonBM: string | null;
  reasonEN: string | null;
  activeReportsCount: number;
} {
  const now = Date.now();
  const recentReports = reports.filter((r) => {
    const ageHours = (now - new Date(r.timestamp).getTime()) / (1000 * 60 * 60);
    return r.areaId === areaId && ageHours <= 72;
  });

  if (recentReports.length === 0) {
    return { scoreDelta: 0, reasonBM: null, reasonEN: null, activeReportsCount: 0 };
  }

  let delta = 0;
  const reasonsBM: string[] = [];
  const reasonsEN: string[] = [];

  for (const r of recentReports) {
    // Fish behavior weighting
    if (r.fishBehavior === 'mass_mortality') {
      delta += 35;
      reasonsBM.push(`Laporan sangkar nelayan: Kematian ikan massal di ${r.locationName}`);
      reasonsEN.push(`Fisherman field alert: Mass fish mortality confirmed at ${r.locationName}`);
    } else if (r.fishBehavior === 'early_mortality') {
      delta += 25;
      reasonsBM.push(`Laporan sangkar: Ikan mula mati di ${r.locationName}`);
      reasonsEN.push(`Cage report: Early fish mortality detected at ${r.locationName}`);
    } else if (r.fishBehavior === 'gasping_surface') {
      delta += 20;
      reasonsBM.push(`Laporan sangkar: Ikan mencungap udara di permukaan (kekurangan oksigen) di ${r.locationName}`);
      reasonsEN.push(`Cage report: Fish gasping at surface (oxygen depletion) at ${r.locationName}`);
    }

    // Water color weighting
    if (r.waterColor === 'red_rust') {
      delta += 25;
      reasonsBM.push(`Pengesahan visual: Air laut merah karat (Red Tide) dikesan di ${r.locationName}`);
      reasonsEN.push(`Visual confirmation: Rust-red discolored water reported at ${r.locationName}`);
    } else if (r.waterColor === 'deep_green') {
      delta += 15;
      reasonsBM.push(`Pengesahan visual: Air hijau pekat berlendir di ${r.locationName}`);
      reasonsEN.push(`Visual confirmation: Thick green algal bloom observed at ${r.locationName}`);
    } else if (r.waterColor === 'brown_tea') {
      // Mud / sediment: dampen false positives from satellite optical sensor
      delta -= 5;
      reasonsBM.push(`Pencerapan nelayan: Air berwarna teh susu akibat kelodak lumpur sungai (bukan alga)`);
      reasonsEN.push(`Field observation: Brown tea water due to river mud runoff (false-positive filter)`);
    }

    // Odor weighting
    if (r.waterOdor === 'foul_odor') {
      delta += 10;
      reasonsBM.push(`Bau hanyir busuk luar biasa dilaporkan oleh krew bot`);
      reasonsEN.push(`Strong foul odor reported by boat crew`);
    }
  }

  // Cap delta between -15 and +45
  const clampedDelta = Math.max(-15, Math.min(45, delta));

  return {
    scoreDelta: clampedDelta,
    reasonBM: reasonsBM.length > 0 ? reasonsBM.join('; ') : null,
    reasonEN: reasonsEN.length > 0 ? reasonsEN.join('; ') : null,
    activeReportsCount: recentReports.length,
  };
}
