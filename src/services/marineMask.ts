/**
 * Marine Water Mask Service
 * High-precision piecewise geographic boundaries distinguishing open sea,
 * coastal channels, straits, and estuarine waters from inland terrestrial terrain
 * across Peninsular Malaysia, Sarawak, W.P. Labuan, and Sabah.
 */

function isJohorWestCoastWater(lat: number, lon: number): boolean {
  // Exclude Indonesian Riau Archipelago / Sumatra (Bengkalis, Pulau Padang, Rangsang, Karimun) southwest of Malacca Strait midline
  const minMalaysianFairwayLon =
    lat <= 1.55
      ? 103.25 - ((lat - 1.20) / 0.35) * (103.25 - 102.85)
      : 102.85 - ((lat - 1.55) / 0.55) * (102.85 - 102.00);
  if (lon < minMalaysianFairwayLon) return false;

  // A. South of Tanjung Piai (lat <= 1.26): open water in Singapore Strait / Malaysian approaches
  if (lat <= 1.26) return true;

  // B. Tanjung Pelepas (PTP) harbour, Sungai Pulai estuary, and Second Link approaches (lat <= 1.33 and lon >= 103.54)
  if (lat <= 1.33 && lon >= 103.54) return true;

  // C. Inner Sungai Pulai navigation channel & PTP container port fairway (lat 1.33 to 1.38, lon 103.54 to 103.57)
  if (lat <= 1.38 && lon >= 103.54 && lon <= 103.57) return true;

  // D. Southern peninsula (Pontian to Kukup / Tanjung Piai, lat 1.26 to 1.495):
  // Western coastline runs from Tanjung Piai (1.26 N, 103.51 E) up past Kukup (1.32 N, 103.44 E) to Pontian (1.49 N, 103.385 E)
  if (lat < 1.495) {
    const westCoastLon =
      lat <= 1.32
        ? 103.51 - ((lat - 1.26) / 0.06) * (103.51 - 103.44)
        : 103.44 - ((lat - 1.32) / 0.17) * (103.44 - 103.385);
    return lon <= westCoastLon;
  }

  // E. Central sector (Pontian to Batu Pahat, lat 1.495 to 1.83):
  // Coastline runs from Pontian (1.49 N, 103.385 E) up past Benut/Rengit to Batu Pahat (1.82 N, 102.925 E)
  if (lat < 1.83) {
    const coastLon = 103.385 - ((lat - 1.495) / 0.335) * (103.385 - 102.925);
    return lon <= coastLon + 0.01;
  }

  // F. Northern sector (Batu Pahat to Muar / Tanjung Pasir, lat >= 1.83):
  // Coastline runs from Batu Pahat (1.83 N, 102.925 E) to Muar (2.06 N, 102.56 E)
  const coastLon = 102.925 - ((lat - 1.83) / 0.23) * (102.925 - 102.56);
  return lon <= coastLon + 0.015;
}

function isJohorStraitWater(lat: number, lon: number): boolean {
  // Tebrau Strait marine corridor between Johor and Singapore:
  // A. Western entrance, Sungai Pulai mouth, PTP, and Second Link (Linkedua) approach
  if (lon >= 103.50 && lon < 103.70) {
    return lat >= 1.25 && lat <= 1.46;
  }
  // B. Central Strait (Danga Bay, Causeway, JB Town, Stulang Laut)
  if (lon >= 103.70 && lon < 103.88) {
    return lat >= 1.42 && lat <= 1.495;
  }
  // C. Eastern Strait (Senibong Cove, Pasir Gudang, Pulau Ubin, Sungai Johor estuary, Tanjung Surat)
  if (lon >= 103.88 && lon <= 104.10) {
    return lat >= 1.32 && lat <= 1.54;
  }
  return false;
}

function isPeninsularWestCentralWater(lat: number, lon: number): boolean {
  // Latitude 1.95 to 3.85 (Melaka, Port Dickson, Sepang, Port Klang, Kuala Selangor, Sabak Bernam)
  // Exclude Indonesian Sumatra landmass & Rokan River / Bagansiapiapi mud delta (West of Malacca Strait international midline)
  const minMalaysianStraitLon =
    lat < 2.60
      ? 101.85 - ((lat - 1.95) / 0.65) * (101.85 - 101.20)
      : 101.20 - ((lat - 2.60) / 1.25) * (101.20 - 100.65);
  if (lon < minMalaysianStraitLon) return false;

  if (lat < 2.00) return lon <= 102.60;
  // 1. Muar / Melaka to Port Dickson / Lukut (lat 2.00 to 2.52):
  if (lat < 2.52) {
    const coastLon = 102.56 - ((lat - 2.00) / 0.52) * (102.56 - 101.84);
    return lon <= coastLon + 0.015;
  }
  // 2. Port Dickson to Sepang / Morib (lat 2.52 to 2.78):
  // Coastline curves sharply westward from Port Dickson (2.52N, 101.84E) past Tanjung Sepat to Morib (2.78N, 101.39E)
  if (lat < 2.78) {
    const coastLon = 101.84 - ((lat - 2.52) / 0.26) * (101.84 - 101.39);
    return lon <= coastLon;
  }
  // 3. Morib / Banting / Carey Island to Port Klang (lat 2.78 to 3.05):
  // Excludes Banting & Teluk Panglima Garang (lon > 101.36E) while keeping Port Klang channel (3.00N, 101.35E)
  if (lat < 3.05) {
    const coastLon = 101.40 - ((lat - 2.78) / 0.27) * (101.40 - 101.35);
    return lon <= coastLon;
  }
  // 4. Port Klang to Kuala Selangor (lat 3.05 to 3.40):
  if (lat < 3.40) {
    const coastLon = 101.34 - ((lat - 3.05) / 0.35) * (101.34 - 101.21);
    return lon <= coastLon + 0.005;
  }
  // 5. Kuala Selangor to Sabak Bernam (lat 3.40 to 3.85):
  const coastLon = 101.21 - ((lat - 3.40) / 0.45) * (101.21 - 100.85);
  return lon <= coastLon + 0.005;
}

function isPeninsularWestNorthWater(lat: number, lon: number): boolean {
  // Latitude 4.10 to 6.50 (Perak, Penang, Kedah, Perlis, Langkawi)
  // 1. Perak coast (Pangkor / Lumut to Kuala Sepetang, lat 4.10 to 4.90):
  if (lat < 4.90) {
    const coastLon = 100.62 - ((lat - 4.10) / 0.80) * (100.62 - 100.42);
    return lon <= coastLon;
  }
  // 2. Kerian / Seberang Perai / Penang to Sungai Merbok (lat 4.90 to 5.72):
  if (lat < 5.72) {
    const coastLon = 100.42 - ((lat - 4.90) / 0.82) * (100.42 - 100.38);
    return lon <= coastLon;
  }
  // 3. Yan / Kuala Kedah / Kuala Perlis (lat 5.72 to 6.50):
  const coastLon = 100.36 - ((lat - 5.72) / 0.78) * (100.36 - 100.13);
  return lon <= coastLon + 0.005;
}

function isJohorEastCoastWater(lat: number, lon: number): boolean {
  // South of Pengerang (Singapore Strait entrance)
  if (lat <= 1.36 && lon >= 104.05) return true;
  if (lat < 1.55) {
    const coastLon = 104.12 + ((lat - 1.36) / 0.19) * (104.25 - 104.12);
    return lon >= coastLon - 0.01;
  }
  if (lat < 1.95) {
    const coastLon = 104.25 - ((lat - 1.55) / 0.40) * (104.25 - 104.13);
    return lon >= coastLon - 0.01;
  }
  const coastLon = 104.13 - ((lat - 1.95) / 0.48) * (104.13 - 103.85);
  return lon >= coastLon - 0.01;
}

function isPeninsularEastNorthWater(lat: number, lon: number): boolean {
  // Latitude 3.20 to 6.30 (Pahang, Terengganu, Kelantan)
  if (lat < 4.00) {
    const coastLon = 103.42 - ((lat - 3.20) / 0.80) * (103.42 - 103.32);
    return lon >= coastLon - 0.005;
  }
  if (lat < 4.90) {
    return lon >= 103.41;
  }
  if (lat < 5.55) {
    const coastLon = 103.41 - ((lat - 4.90) / 0.65) * (103.41 - 102.94);
    return lon >= coastLon - 0.01;
  }
  const coastLon = 102.94 - ((lat - 5.55) / 0.75) * (102.94 - 102.12);
  return lon >= coastLon - 0.01;
}

function isSarawakWater(lat: number, lon: number): boolean {
  // Sarawak Coastal Waters (bbox: lat 1.40 to 5.00, lon 109.50 to 114.50)
  // 1. West of Tanjung Datu / Sematan (lon <= 109.85):
  // Coastline drops from Tanjung Datu (2.08N, 109.64E) to Sematan (1.80N, 109.85E).
  // South of 2.04N west of 109.64E is Sambas / West Kalimantan landmass.
  if (lon <= 109.85) {
    const minMarineLat = lon <= 109.64 ? 2.04 : 2.04 - ((lon - 109.64) / 0.21) * (2.04 - 1.80);
    return lat >= minMarineLat;
  }

  // 2. Sematan / Lundu / Santubong (Kuching) / Samarahan / Batang Lupar (lon 109.85 to 111.12):
  // Santubong headland is at 1.74N, 110.31E; Kuching / Samarahan bight coastline is around 1.70N-1.82N.
  if (lon <= 111.12) {
    const minMarineLat = lon <= 110.55 ? 1.70 : 1.70 + ((lon - 110.55) / 0.57) * (1.82 - 1.70);
    return lat >= minMarineLat;
  }

  // 3. Rajang Delta (Belawai 2.25N, 111.18E to Tanjung Sirik 2.78N, 111.32E):
  // South of lat 2.18N and east of lon 111.12E is inland Sarikei / Betong / Sri Aman landmass.
  if (lon <= 111.35) {
    if (lat < 2.18) return false;
    if (lat >= 2.78) return true;
    const maxMarineLon = 111.20 + ((lat - 2.18) / 0.60) * (111.32 - 111.20);
    return lon <= maxMarineLon;
  }

  // 4. Tanjung Sirik (2.78N, 111.35E) through Mukah (2.92N, 112.09E) to Bintulu (3.22N, 113.06E):
  // Sea is strictly NORTH of this coastline; South of this line is Sibu, Mukah inland, Kapit, Tatau dry land!
  if (lon <= 113.06) {
    const coastLat = 2.78 + ((lon - 111.35) / (113.06 - 111.35)) * (3.22 - 2.78);
    return lat >= coastLat;
  }

  // 5. Bintulu (3.22N, 113.06E) through Similajau / Niah to Miri (4.38N, 113.98E) and Tanjung Baram (4.60N, 113.97E):
  // Coastline runs NE; Sea is strictly NORTHWEST of the coastline; Southeast is inland Sarawak / Marudi / Kapit!
  if (lat <= 4.60) {
    if (lat < 3.22) return false;
    const coastLon = 113.06 + ((lat - 3.22) / (4.38 - 3.22)) * (113.99 - 113.06);
    return lon <= Math.min(114.00, coastLon);
  }

  // 6. North of Tanjung Baram (lat 4.60 to 5.00, Kuala Belait / Seria / Tutong offshore):
  const coastLon = 113.97 + ((lat - 4.60) / 0.40) * (114.60 - 113.97);
  return lon <= coastLon;
}

function isSabahWestAndLabuanWater(lat: number, lon: number): boolean {
  // Covers 'sabah-west-coast' (lat 4.80 to 7.20, lon 115.00 to 117.20)
  // and 'labuan-brunei-bay' (lat 5.00 to 5.50, lon 115.00 to 115.60)

  // 1. Exclude southern Brunei Bay / Lawas / Limbang / Temburong terrestrial delta (lat < 5.06):
  if (lat < 5.06) return false;

  // 2. Exclude central terrestrial interior of Labuan Island (Airport / Bukit Kuda, lat 5.26-5.36, lon 115.20-115.235)
  // while keeping Victoria Harbour (5.280, 115.242), Pulau Papan (5.255, 115.265), and Kuraman (5.220, 115.215) in water:
  if (lat >= 5.26 && lat <= 5.36 && lon >= 115.20 && lon <= 115.235) {
    return false;
  }

  // 3. Inner Brunei Bay & Sipitang approach (lat 5.06 to 5.16):
  // Sipitang coastal station is at (5.120N, 115.520E); east of 115.525E is Sipitang / Tenom / Crocker Range dry land.
  // Exclude Pulau Muara Besar / eastern wetland mud edge (lon > 115.48 except exact Sipitang coastal channel 5.11-5.14N)
  if (lat < 5.16) {
    if (lat >= 5.11 && lat <= 5.14 && lon <= 115.525) return true;
    return lon <= 115.48;
  }

  // 4. Labuan Channel, Menumbok & Klias Peninsula (lat 5.16 to 5.54):
  // Klias Peninsula (Weston / Menumbok / Kuala Penyu / Beaufort) extends west to lon 115.345E.
  // East of 115.345E (including Beaufort and Keningau) is terrestrial Borneo!
  if (lat < 5.54) {
    return lon <= 115.345;
  }

  // 5. Kimanis Bay & Papar Coast (lat 5.54 to 5.75):
  // Coastline curves eastward into Kimanis Bay (5.62N, 115.88E) up to Papar (5.75N, 115.92E).
  if (lat < 5.75) {
    const coastLon = 115.86 + ((lat - 5.54) / 0.21) * (115.92 - 115.86);
    return lon <= coastLon;
  }

  // 6. Kota Kinabalu, Sepanggar Bay, Tuaran, and Kota Belud (lat 5.75 to 6.45):
  if (lat < 6.45) {
    const coastLon = 115.92 + ((lat - 5.75) / 0.70) * (116.36 - 115.92);
    return lon <= coastLon + 0.015;
  }

  // 7. Kota Belud to Kudat Peninsula neck (lat 6.45 to 6.75):
  if (lat < 6.75) {
    const coastLon = 116.36 + ((lat - 6.45) / 0.30) * (116.62 - 116.36);
    return lon <= coastLon;
  }

  // 8. Kudat & Tip of Borneo / Marudu Bay northern approaches (lat 6.75 to 7.20):
  if (lat < 6.95) {
    return lon <= 116.72;
  }
  return lon <= 117.05;
}

function isSabahEastCoastWater(lat: number, lon: number): boolean {
  // Sabah East Coast (Sandakan, Kinabatangan, Dent Peninsula, Darvel Bay, Semporna, Tawau)
  // bbox: lat 4.10 to 6.20, lon 117.50 to 119.50

  // 1. Northern Labuk Bay & Sandakan Harbour (lat 5.80 to 6.20):
  // Sandakan station is at (5.82N, 118.15E); Labuk Bay opens east of 117.75E for lat >= 5.90N.
  if (lat >= 5.80) {
    const coastLon = lat >= 5.92 ? 117.75 : 118.08 - ((lat - 5.80) / 0.12) * (118.08 - 117.75);
    return lon >= coastLon;
  }

  // 2. Kinabatangan & Northern Dent Peninsula Coast (lat 5.45 to 5.80):
  // Coastline runs SE from Sandakan (5.80N, 118.08E) to Tambisan (5.45N, 119.12E).
  if (lat >= 5.45) {
    const coastLon = 118.08 + ((5.80 - lat) / 0.35) * (119.12 - 118.08);
    return lon >= coastLon;
  }

  // 3. Eastern Tip of Dent Peninsula / Tabin (lat 5.05 to 5.45):
  // Dent Peninsula extends east to Tanjung Labian (~119.22E). West of 119.20E is inland Tabin / Lahad Datu!
  if (lat >= 5.05) {
    return lon >= 119.20;
  }

  // 4. Inner & Outer Darvel Bay / Lahad Datu (lat 4.65 to 5.05):
  // Darvel Bay (Lahad Datu station at 4.95N, 118.40E) opens east of Kunak/Lahad Datu (lon >= 118.22E).
  // West of 118.22E is Danum Valley / Ulu Segama inland forest.
  if (lat >= 4.65) {
    return lon >= 118.22;
  }

  // 5. Semporna Peninsula & Coral Shelf Islands (lat 4.38 to 4.65):
  // Semporna station is at (4.46N, 118.62E). West of 118.55E is Semporna mainland peninsula & Tawau Hills.
  if (lat >= 4.38) {
    return lon >= 118.55;
  }

  // 6. Tawau Coastal Channel & Celebes Sea (lat 4.10 to 4.38):
  // Tawau station is at (4.22N, 117.88E).
  // Between lat 4.26N and 4.38N, coastline runs from Tawau (4.26N, 117.88E) to Inderasabah/Semporna (4.38N, 118.48E).
  if (lat >= 4.26) {
    const coastLon = 117.88 + ((lat - 4.26) / 0.12) * (118.48 - 117.88);
    return lon >= coastLon;
  }

  // South of lat 4.26N: Tawau Channel & open Celebes Sea (east of Sebatik Island at lon >= 117.85E)
  return lon >= 117.85;
}

export const isMarineWaterPixel = (areaId: string, lat: number, lon: number): boolean => {
  switch (areaId) {
    case 'johor-west-coast':
      return isJohorWestCoastWater(lat, lon);

    case 'johor-strait':
      return isJohorStraitWater(lat, lon);

    case 'peninsular-west-central':
      return isPeninsularWestCentralWater(lat, lon);

    case 'peninsular-west-north':
      return isPeninsularWestNorthWater(lat, lon);

    case 'johor-east-coast':
      return isJohorEastCoastWater(lat, lon);

    case 'peninsular-east-north':
      return isPeninsularEastNorthWater(lat, lon);

    case 'sarawak-waters':
    case 'sarawak-coastal':
      return isSarawakWater(lat, lon);

    case 'labuan-brunei-bay':
    case 'sabah-west-coast':
    case 'sabah-west-labuan':
      return isSabahWestAndLabuanWater(lat, lon);

    case 'sabah-east-coast':
    case 'sabah-east-sulu-celebes':
      return isSabahEastCoastWater(lat, lon);

    case 'us-gulf-florida': {
      const coastLon = -82.60 - (lat - 26.5) * 0.35;
      return lon <= coastLon + 0.10;
    }

    case 'all-malaysia': {
      // Route any coordinate in Malaysia to its regional high-precision coastal mask
      if (lon >= 109.0) {
        if (lon >= 117.3) return isSabahEastCoastWater(lat, lon);
        if (lon >= 114.8 && lat >= 4.8) return isSabahWestAndLabuanWater(lat, lon);
        return isSarawakWater(lat, lon);
      }
      // Peninsular Malaysia (lon < 109.0):
      if (lat >= 1.25 && lat <= 1.54 && lon >= 103.50 && lon <= 104.10) {
        return isJohorStraitWater(lat, lon);
      }
      // Split Peninsular West Coast vs East Coast along the Main Range (Banjaran Titiwangsa spine)
      const spineLon = 103.75 - Math.max(0, lat - 1.5) * 0.45;
      if (lon <= spineLon) {
        if (lat < 2.05) return isJohorWestCoastWater(lat, lon);
        if (lat < 3.95) return isPeninsularWestCentralWater(lat, lon);
        return isPeninsularWestNorthWater(lat, lon);
      } else {
        if (lat < 2.80) return isJohorEastCoastWater(lat, lon);
        return isPeninsularEastNorthWater(lat, lon);
      }
    }

    case 'baltic-sea-nordic':
    case 'spain-galicia-rias':
    case 'japan-seto-inland':
    case 'chile-patagonia-fjords':
    case 'aus-tasman-shelf':
    default:
      return true;
  }
};
