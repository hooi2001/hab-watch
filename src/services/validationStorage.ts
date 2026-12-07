import { ValidationEvent, ValidationEventType } from '../types/hab';

const STORAGE_KEY_VALIDATION_EVENTS = 'hab_validation_events_v4';

export const CURATED_MALAYSIAN_GROUND_TRUTH_EVENTS: ValidationEvent[] = [
  // 1. West Johor Strait - Karlodinium australe mass cage-fish mortality (Lim et al., 2014)
  {
    id: 'ev-lim-2014-west-johor-strait',
    date: '2014-02-11', // First fish mortality observed ~11 Feb 2014, escalating mid-Feb 2014 (Lim et al., 2014)
    publicationYear: 2014,
    targetSector: 'fish_cage',
    biotoxinType: 'Karlotoxins (Ichthyotoxin)',
    biotoxinLevel: 'Mass mortality (~50,000 cage-cultured & wild fishes)',
    lat: 1.3750,
    lon: 103.6150, // Representative coastal aquaculture zone centroid: West Johor Strait
    area: 'johor-strait',
    type: 'fish_kill',
    species: 'Karlodinium australe',
    samplingDepth: 0.5,
    source_name: 'Lim et al. (2014), Harmful Algae 40: 51–62',
    source_link: 'https://doi.org/10.1016/j.hal.2014.10.005',
    notes: 'Representative coastal centroid: 1.3750°N, 103.6150°E (West Johor Strait, Malaysia). First documented mass mortality (~50,000 cage-cultured & wild fishes) caused by Karlodinium australe in February 2014.',
    createdAt: '2026-11-20T00:00:00.000Z',
  },
  // 2. Sabah West Coast - Sepanggar Bay / Kota Kinabalu Pyrodinium Red Tide Warning (DOF Sabah, Feb 2023)
  {
    id: 'ev-dof-sabah-2023-sepanggar',
    date: '2023-02-17', // Official Department of Fisheries Sabah Red Tide Warning: 17 Feb 2023
    publicationYear: 2023,
    targetSector: 'kupang_mussel',
    biotoxinType: 'Saxitoxins (Paralytic Shellfish Poisoning - PSP)',
    biotoxinLevel: 'Exceeded 800 cells/L Pyrodinium regulatory threshold (Shellfish harvesting & sale ban)',
    lat: 6.0685,
    lon: 116.1182, // Representative coastal zone centroid: Sepanggar Bay, Kota Kinabalu, Sabah
    area: 'sabah-west-coast',
    type: 'shellfish_warning',
    species: 'Pyrodinium bahamense',
    samplingDepth: 1.0,
    source_name: 'Department of Fisheries Sabah Official Red Tide Warning (17 Feb 2023) / Yussof et al. (2021) IJERPH baseline',
    source_link: 'https://doi.org/10.3390/ijerph18147650',
    notes: 'Representative coastal centroid: 6.0685°N, 116.1182°E (Sepanggar Bay & Kota Kinabalu waters, Sabah). DOF Sabah Biosecurity detected Pyrodinium bahamense (>800 cells/L) alongside Margalefidinium polykrikoides and issued urgent shellfish ban.',
    createdAt: '2026-11-20T00:00:00.000Z',
  },
  // 3. Penang - Teluk Bahang Noctiluca scintillans Fish Kill (DOF Malaysia / FRI Batu Maung / USM CEMACS, Aug 2023)
  {
    id: 'ev-dof-penang-2023-teluk-bahang',
    date: '2023-08-26', // Fish mortalities first noticed 26 Aug 2023; pink water documented 27 Aug; FRI confirmed 29–30 Aug 2023
    publicationYear: 2023,
    targetSector: 'fish_cage',
    biotoxinType: 'Severe Hypoxia (Oxygen Depletion) & Ammonia Accumulation',
    biotoxinLevel: '1–5 million cells/L confirmed by FRI Batu Maung (mass cage-fish mortality)',
    lat: 5.4648,
    lon: 100.2085, // Representative coastal aquaculture zone centroid: Teluk Bahang / NW Penang Island
    area: 'peninsular-west-north',
    type: 'fish_kill',
    species: 'Noctiluca scintillans',
    cellDensity: 1000000,
    cellDensityUnit: 'cells/L',
    samplingDepth: 0.5,
    source_name: 'Department of Fisheries Malaysia / FRI Batu Maung & USM CEMACS (Aug 2023)',
    source_link: 'https://www.dof.gov.my',
    notes: 'Representative coastal centroid: 5.4648°N, 100.2085°E (Teluk Bahang / NW Penang). Pink-red discoloration from Muka Head to Teluk Bahang; FRI Batu Maung confirmed 1–5 million cells/L Noctiluca scintillans causing severe hypoxia and cage-fish mortality.',
    createdAt: '2026-11-20T00:00:00.000Z',
  },
  // 4. Negeri Sembilan - Port Dickson Mussel PSP Outbreak (DOF Malaysia, 4 Apr 2024)
  {
    id: 'ev-dof-pd-2024-port-dickson',
    date: '2024-04-04', // DOF Malaysia & KL Fisheries Biosecurity Centre official confirmation: 4 Apr 2024 (cases began ~31 Mar–2 Apr)
    publicationYear: 2024,
    targetSector: 'kupang_mussel',
    biotoxinType: 'Saxitoxins (Paralytic Shellfish Poisoning - PSP)',
    biotoxinLevel: 'Exceeded 80 µg STX eq/100g NSSSP safety limit (Human PSP ICU cases & harvesting ban)',
    lat: 2.4950,
    lon: 101.8350, // Representative coastal zone centroid: Port Dickson, Negeri Sembilan
    area: 'peninsular-west-central',
    type: 'shellfish_warning',
    species: 'Alexandrium spp.',
    samplingDepth: 1.0,
    source_name: 'Department of Fisheries Malaysia / KL Fisheries Biosecurity Centre (4 Apr 2024)',
    source_link: 'https://www.dof.gov.my',
    notes: 'Representative coastal centroid: 2.4950°N, 101.8350°E (Port Dickson, Negeri Sembilan). DOF Malaysia confirmed Alexandrium (alongside Prorocentrum & Pseudo-nitzschia) and PSP biotoxins in mussels and water samples on 4 Apr 2024.',
    createdAt: '2026-11-20T00:00:00.000Z',
  },
  // 5. Melaka - Sebatu Mussel Culture Zone NSSSP Prohibition (DOF Malaysia, 5 Apr 2024)
  {
    id: 'ev-dof-melaka-2024-sebatu',
    date: '2024-04-05', // Official DOF Malaysia extension of bivalve consumption & harvesting ban to Sebatu, Melaka: 5 Apr 2024
    publicationYear: 2024,
    targetSector: 'kupang_mussel',
    biotoxinType: 'Saxitoxins (Paralytic Shellfish Poisoning - PSP)',
    biotoxinLevel: 'Positive Alexandrium & biotoxin exceedance (>80 µg STX eq/100g mandatory NSSSP ban)',
    lat: 2.1158,
    lon: 102.3482, // Representative coastal aquaculture zone centroid: Sebatu, Melaka
    area: 'peninsular-west-central',
    type: 'shellfish_warning',
    species: 'Alexandrium spp.',
    samplingDepth: 1.0,
    source_name: 'Department of Fisheries Malaysia Official NSSSP Prohibition Notice (5 Apr 2024)',
    source_link: 'https://www.dof.gov.my',
    notes: 'Representative coastal centroid: 2.1158°N, 102.3482°E (Sebatu mussel culture zone, Melaka). DOF Malaysia prohibited harvesting and consumption of mussels, lala, and lokan on 5 Apr 2024 after Sebatu samples tested positive for Alexandrium.',
    createdAt: '2026-11-20T00:00:00.000Z',
  },
];

export function getStoredValidationEvents(): ValidationEvent[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VALIDATION_EVENTS);
    if (!raw) {
      // Seed with curated Malaysian ground-truth historical events
      localStorage.setItem(STORAGE_KEY_VALIDATION_EVENTS, JSON.stringify(CURATED_MALAYSIAN_GROUND_TRUTH_EVENTS));
      return CURATED_MALAYSIAN_GROUND_TRUTH_EVENTS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === 0) {
      localStorage.setItem(STORAGE_KEY_VALIDATION_EVENTS, JSON.stringify(CURATED_MALAYSIAN_GROUND_TRUTH_EVENTS));
      return CURATED_MALAYSIAN_GROUND_TRUTH_EVENTS;
    }
    return parsed;
  } catch (e) {
    console.warn('Failed to load validation events from localStorage:', e);
    return CURATED_MALAYSIAN_GROUND_TRUTH_EVENTS;
  }
}

export function saveValidationEvents(events: ValidationEvent[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_VALIDATION_EVENTS, JSON.stringify(events));
  } catch (e) {
    console.warn('Failed to save validation events to localStorage:', e);
  }
}

export function addValidationEvent(
  event: Omit<ValidationEvent, 'id' | 'createdAt'>
): ValidationEvent {
  const current = getStoredValidationEvents();
  const newEvent: ValidationEvent = {
    ...event,
    id: `ev-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [newEvent, ...current];
  saveValidationEvents(updated);
  return newEvent;
}

export function batchAddValidationEvents(
  newEvents: Omit<ValidationEvent, 'id' | 'createdAt'>[]
): { addedCount: number; allEvents: ValidationEvent[] } {
  const current = getStoredValidationEvents();
  const existingKeys = new Set(
    current.map(
      (e) =>
        `${e.date}_${(e.lat ?? 0).toFixed(3)}_${(e.lon ?? 0).toFixed(3)}_${(e.species || '').toLowerCase()}`
    )
  );

  const newlyAdded: ValidationEvent[] = [];
  newEvents.forEach((ev) => {
    const key = `${ev.date}_${(ev.lat ?? 0).toFixed(3)}_${(ev.lon ?? 0).toFixed(3)}_${(ev.species || '').toLowerCase()}`;
    if (!existingKeys.has(key)) {
      const fullEvent: ValidationEvent = {
        ...ev,
        id: `ev-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        createdAt: new Date().toISOString(),
      };
      newlyAdded.push(fullEvent);
      existingKeys.add(key);
    }
  });

  const updated = [...newlyAdded, ...current];
  if (newlyAdded.length > 0) {
    saveValidationEvents(updated);
  }
  return { addedCount: newlyAdded.length, allEvents: updated };
}

export function deleteValidationEvent(id: string): void {
  const current = getStoredValidationEvents();
  const updated = current.filter((e) => e.id !== id);
  saveValidationEvents(updated);
}

export function clearValidationEvents(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_VALIDATION_EVENTS);
  } catch (e) {
    console.warn('Failed to clear validation events:', e);
  }
}

export function generateCsvTemplate(): string {
  const headers = 'date,lat,lon,area,type,species,cell_density,cell_density_unit,sampling_depth_m,target_sector,publication_year,biotoxin_type,biotoxin_level,source_name,source_link,notes';
  const exampleRow1 = '# Format: in_situ_date(YYYY-MM-DD),lat,lon,area,type,species,cell_density,unit,depth,target_sector(fish_cage|kupang_mussel|kerang_cockle|shrimp_pond|wild_marine),pub_year,biotoxin_type,biotoxin_level,source_name,source_link,notes';
  const exampleRow2 = '2014-02-10,1.4625,103.8150,johor-strait,fish_kill,Karlodinium veneficum,250000,cells/L,0.5,fish_cage,2015,Karlotoxin,"Lethal to finfish",Leong et al. 2015 (Harmful Algae),"https://doi.org/10.1016/j.hal.2015.01.009","Mass fish mortality in East Johor Strait floating cages"';
  const exampleRow3 = '2024-04-03,2.1220,102.3250,melaka-straits,shellfish_warning,Alexandrium tamiyavanichii,1200,cells/L,0.5,kupang_mussel,2024,Saxitoxin (PSP),">80 µg/100g tissue",DOF Malaysia / Melaka Biosecurity,"https://dof.gov.my","Red tide warning; bans on Sebatu kupang harvesting"';
  return `${headers}\n${exampleRow1}\n${exampleRow2}\n${exampleRow3}\n`;
}

// Export events to CSV string
export function exportEventsToCsv(events: ValidationEvent[]): string {
  const headers = ['date', 'lat', 'lon', 'area', 'type', 'species', 'cell_density', 'cell_density_unit', 'sampling_depth_m', 'target_sector', 'publication_year', 'biotoxin_type', 'biotoxin_level', 'source_name', 'source_link', 'notes'];
  const rows = events.map((e) => {
    return [
      e.date,
      e.lat,
      e.lon,
      `"${(e.area || '').replace(/"/g, '""')}"`,
      e.type,
      `"${(e.species || '').replace(/"/g, '""')}"`,
      e.cellDensity != null ? e.cellDensity : '',
      `"${(e.cellDensityUnit || 'cells/L').replace(/"/g, '""')}"`,
      e.samplingDepth != null ? e.samplingDepth : '',
      `"${(e.targetSector || '').replace(/"/g, '""')}"`,
      e.publicationYear != null ? e.publicationYear : '',
      `"${(e.biotoxinType || '').replace(/"/g, '""')}"`,
      `"${(e.biotoxinLevel || '').replace(/"/g, '""')}"`,
      `"${(e.source_name || '').replace(/"/g, '""')}"`,
      `"${(e.source_link || '').replace(/"/g, '""')}"`,
      `"${(e.notes || '').replace(/"/g, '""')}"`,
    ].join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}

// Parse uploaded CSV string into ValidationEvent objects
export function parseEventsFromCsv(csvText: string): { events: ValidationEvent[]; errors: string[] } {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 0 && !l.startsWith('#'));
  const errors: string[] = [];
  const events: ValidationEvent[] = [];

  if (lines.length < 2) {
    return { events: [], errors: ['CSV file is empty or missing data rows.'] };
  }

  // Parse header
  const headerLine = lines[0];
  const headers = headerLine.split(',').map((h) => h.trim().toLowerCase().replace(/^["']|["']$/g, ''));
  const requiredHeaders = ['date', 'lat', 'lon', 'area', 'type', 'source_name'];
  for (const req of requiredHeaders) {
    if (!headers.includes(req)) {
      errors.push(`Missing required column: "${req}"`);
    }
  }

  if (errors.length > 0) {
    return { events: [], errors };
  }

  // Helper to parse CSV row supporting quotes
  const parseRow = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"' && (i === 0 || line[i - 1] !== '\\')) {
        inQuotes = !inQuotes;
      } else if (c === ',' && !inQuotes) {
        result.push(current.trim().replace(/^["']|["']$/g, ''));
        current = '';
      } else {
        current += c;
      }
    }
    result.push(current.trim().replace(/^["']|["']$/g, ''));
    return result;
  };

  const allowedTypes: ValidationEventType[] = [
    'fish_kill',
    'discoloured_water',
    'red_tide',
    'shellfish_warning',
    'other',
  ];

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i];
    const cells = parseRow(rawLine);
    if (cells.length < headers.length) {
      errors.push(`Row ${i + 1}: Expected ${headers.length} columns, found ${cells.length}`);
      continue;
    }

    const rowObj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rowObj[h] = cells[idx] || '';
    });

    const lat = Number(rowObj['lat']);
    const lon = Number(rowObj['lon']);

    if (isNaN(lat) || isNaN(lon)) {
      errors.push(`Row ${i + 1}: Invalid lat/lon coordinates (${rowObj['lat']}, ${rowObj['lon']})`);
      continue;
    }

    if (!rowObj['date'] || !/^\d{4}-\d{2}-\d{2}$/.test(rowObj['date'])) {
      errors.push(`Row ${i + 1}: Date must be in YYYY-MM-DD format (got "${rowObj['date']}")`);
      continue;
    }

    let parsedType = rowObj['type'].toLowerCase().replace(/\s+/g, '_') as ValidationEventType;
    if (!allowedTypes.includes(parsedType)) {
      parsedType = 'other';
    }

    const rawCellDensity = rowObj['cell_density'] || rowObj['celldensity'] || '';
    const numCellDensity = rawCellDensity ? parseFloat(rawCellDensity) : undefined;
    const cellDensity = !isNaN(numCellDensity as number) ? (numCellDensity as number) : undefined;

    const rawUnit = (rowObj['cell_density_unit'] || rowObj['unit'] || 'cells/L').trim();
    const cellDensityUnit: 'cells/L' | 'cells/mL' = rawUnit.toLowerCase().includes('ml') ? 'cells/mL' : 'cells/L';

    const rawDepth = rowObj['sampling_depth_m'] || rowObj['depth'] || '';
    const numDepth = rawDepth ? parseFloat(rawDepth) : undefined;
    const samplingDepth = !isNaN(numDepth as number) ? (numDepth as number) : undefined;

    const rawPubYear = rowObj['publication_year'] || rowObj['pub_year'] || '';
    const numPubYear = rawPubYear ? parseInt(rawPubYear, 10) : undefined;
    const publicationYear = !isNaN(numPubYear as number) ? (numPubYear as number) : undefined;

    const rawSector = (rowObj['target_sector'] || rowObj['sector'] || '').toLowerCase();
    const targetSector = (['fish_cage', 'kupang_mussel', 'kerang_cockle', 'shrimp_pond', 'wild_marine'].includes(rawSector)
      ? rawSector
      : undefined) as any;

    const biotoxinType = rowObj['biotoxin_type'] || undefined;
    const biotoxinLevel = rowObj['biotoxin_level'] || undefined;

    events.push({
      id: `ev-csv-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`,
      date: rowObj['date'],
      publicationYear,
      targetSector,
      biotoxinType,
      biotoxinLevel,
      lat,
      lon,
      area: rowObj['area'] || 'johor-strait',
      type: parsedType,
      species: rowObj['species'] || undefined,
      cellDensity,
      cellDensityUnit,
      samplingDepth,
      source_name: rowObj['source_name'] || 'In-situ report',
      source_link: rowObj['source_link'] || undefined,
      notes: rowObj['notes'] || undefined,
      createdAt: new Date().toISOString(),
    });
  }

  return { events, errors };
}

// Download helper
export function triggerFileDownload(content: string, filename: string, mimeType: string = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
