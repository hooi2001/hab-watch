import { isMarineWaterPixel } from '../src/services/marineMask';
import { DEFAULT_AREAS } from '../src/config/defaults';

interface TestCase {
  name: string;
  areaId: string;
  lat: number;
  lon: number;
  expected: boolean;
  category: 'water' | 'land';
}

const testCases: TestCase[] = [
  // Marine / Water Points (Expected: TRUE)
  {
    name: 'Tanjung Pelepas / Second Link Approach (User Click)',
    areaId: 'johor-west-coast',
    lat: 1.3105,
    lon: 103.5634,
    expected: true,
    category: 'water'
  },
  {
    name: 'Port of Tanjung Pelepas Fairway',
    areaId: 'johor-west-coast',
    lat: 1.3600,
    lon: 103.5480,
    expected: true,
    category: 'water'
  },
  {
    name: 'Kukup Aquaculture Waters',
    areaId: 'johor-west-coast',
    lat: 1.3200,
    lon: 103.4300,
    expected: true,
    category: 'water'
  },
  {
    name: 'Tanjung Piai Offshore (Singapore / Malacca Strait)',
    areaId: 'johor-west-coast',
    lat: 1.2500,
    lon: 103.5000,
    expected: true,
    category: 'water'
  },
  {
    name: 'Pontian Kechil Coastal Waters',
    areaId: 'johor-west-coast',
    lat: 1.4900,
    lon: 103.3600,
    expected: true,
    category: 'water'
  },
  {
    name: 'Batu Pahat Coastal Shelf',
    areaId: 'johor-west-coast',
    lat: 1.8300,
    lon: 102.8500,
    expected: true,
    category: 'water'
  },
  {
    name: 'Muar Coastal / Parit Jawa',
    areaId: 'johor-west-coast',
    lat: 2.0400,
    lon: 102.5000,
    expected: true,
    category: 'water'
  },
  {
    name: 'Johor Strait West (Second Link Marine Corridor)',
    areaId: 'johor-strait',
    lat: 1.3500,
    lon: 103.6200,
    expected: true,
    category: 'water'
  },
  {
    name: 'Johor Strait Central (Stulang Laut)',
    areaId: 'johor-strait',
    lat: 1.4680,
    lon: 103.7850,
    expected: true,
    category: 'water'
  },
  {
    name: 'Johor Strait East (Senibong Cove / Teluk Jawa)',
    areaId: 'johor-strait',
    lat: 1.4780,
    lon: 103.8350,
    expected: true,
    category: 'water'
  },
  {
    name: 'Santubong & Kuching Coastal Waters (Sarawak)',
    areaId: 'sarawak-waters',
    lat: 1.7400,
    lon: 110.3100,
    expected: true,
    category: 'water'
  },
  {
    name: 'Bintulu Offshore Shelf (Sarawak)',
    areaId: 'sarawak-waters',
    lat: 3.2800,
    lon: 113.0400,
    expected: true,
    category: 'water'
  },
  {
    name: 'Miri Coastal Waters (Sarawak)',
    areaId: 'sarawak-waters',
    lat: 4.3800,
    lon: 113.9700,
    expected: true,
    category: 'water'
  },
  {
    name: 'Sepanggar Bay Marine Waters (Sabah West)',
    areaId: 'sabah-west-coast',
    lat: 6.0700,
    lon: 116.1200,
    expected: true,
    category: 'water'
  },
  {
    name: 'Victoria Harbour W.P. Labuan',
    areaId: 'labuan-brunei-bay',
    lat: 5.2800,
    lon: 115.2420,
    expected: true,
    category: 'water'
  },
  {
    name: 'Sandakan Harbour & Sulu Sea (Sabah East)',
    areaId: 'sabah-east-coast',
    lat: 5.8200,
    lon: 118.1500,
    expected: true,
    category: 'water'
  },
  {
    name: 'Semporna Islands Coral Shelf (Sabah East)',
    areaId: 'sabah-east-coast',
    lat: 4.4600,
    lon: 118.6200,
    expected: true,
    category: 'water'
  },

  // Inland / Land Points (Expected: FALSE)
  {
    name: 'Pekan Nanas Inland Town',
    areaId: 'johor-west-coast',
    lat: 1.5100,
    lon: 103.5150,
    expected: false,
    category: 'land'
  },
  {
    name: 'Yong Peng Town',
    areaId: 'johor-west-coast',
    lat: 1.8650,
    lon: 103.0650,
    expected: false,
    category: 'land'
  },
  {
    name: 'Kulai Town / Gunung Pulai Range',
    areaId: 'johor-west-coast',
    lat: 1.6600,
    lon: 103.6000,
    expected: false,
    category: 'land'
  },
  {
    name: 'Skudai / UTM Inland',
    areaId: 'johor-west-coast',
    lat: 1.5350,
    lon: 103.6350,
    expected: false,
    category: 'land'
  },
  {
    name: 'Ayer Hitam Town',
    areaId: 'johor-west-coast',
    lat: 1.9200,
    lon: 103.1800,
    expected: false,
    category: 'land'
  },
  {
    name: 'Johor Bahru Inland City Center (Strait Land Mask)',
    areaId: 'johor-strait',
    lat: 1.5100,
    lon: 103.7500,
    expected: false,
    category: 'land'
  },
  {
    name: 'Kapit Inland Rainforest (Sarawak Interior)',
    areaId: 'sarawak-waters',
    lat: 2.0000,
    lon: 112.9300,
    expected: false,
    category: 'land'
  },
  {
    name: 'Sibu Inland Town (Sarawak)',
    areaId: 'sarawak-waters',
    lat: 2.2900,
    lon: 111.8300,
    expected: false,
    category: 'land'
  },
  {
    name: 'Betong / Sri Aman Inland (Sarawak)',
    areaId: 'sarawak-waters',
    lat: 1.4500,
    lon: 111.5300,
    expected: false,
    category: 'land'
  },
  {
    name: 'Kota Samarahan / Serian Inland (Sarawak)',
    areaId: 'sarawak-waters',
    lat: 1.4500,
    lon: 110.4500,
    expected: false,
    category: 'land'
  },
  {
    name: 'Keningau Inland Highland (Sabah Interior)',
    areaId: 'sabah-west-coast',
    lat: 5.3300,
    lon: 116.1600,
    expected: false,
    category: 'land'
  },
  {
    name: 'Beaufort / Klias Peninsula Interior (Sabah)',
    areaId: 'sabah-west-coast',
    lat: 5.3400,
    lon: 115.7500,
    expected: false,
    category: 'land'
  },
  {
    name: 'Limbang / Lawas Terrestrial Delta (South of Brunei Bay)',
    areaId: 'labuan-brunei-bay',
    lat: 4.9687,
    lon: 115.0687,
    expected: false,
    category: 'land'
  },
  {
    name: 'Kinabatangan / Tabin Inland Reserve (Sabah East)',
    areaId: 'sabah-east-coast',
    lat: 5.3000,
    lon: 118.4000,
    expected: false,
    category: 'land'
  },
  {
    name: 'Tawau Hills / Kunak Interior (Sabah East)',
    areaId: 'sabah-east-coast',
    lat: 4.5000,
    lon: 118.0000,
    expected: false,
    category: 'land'
  }
];

let failed = 0;
console.log('================ MARINE WATER MASK VALIDATION ================');
for (const tc of testCases) {
  const actual = isMarineWaterPixel(tc.areaId, tc.lat, tc.lon);
  const status = actual === tc.expected ? 'PASS' : 'FAIL';
  if (status === 'FAIL') failed++;
  console.log(
    `[${status}] ${tc.category.toUpperCase().padEnd(5)} | ${tc.name.padEnd(48)} (${tc.lat.toFixed(4)}, ${tc.lon.toFixed(4)}) -> Actual: ${actual}, Expected: ${tc.expected}`
  );
}

// Verify all Malaysian station pins in DEFAULT_AREAS resolve as marine water
for (const area of DEFAULT_AREAS) {
  if (
    area.id.startsWith('us-') ||
    area.id.startsWith('japan-') ||
    area.id.startsWith('chile-') ||
    area.id.startsWith('spain-') ||
    area.id.startsWith('baltic-') ||
    area.id.startsWith('aus-')
  ) {
    continue;
  }
  for (const pt of area.gridPoints) {
    const okSector = isMarineWaterPixel(area.id, pt.lat, pt.lon);
    const okNational = isMarineWaterPixel('all-malaysia', pt.lat, pt.lon);
    if (!okSector || !okNational) {
      failed++;
      console.error(
        `[FAIL] PIN   | ${area.id} -> ${pt.name} (${pt.lat}, ${pt.lon}) -> Sector: ${okSector}, National: ${okNational}`
      );
    }
  }
}

console.log('=============================================================');
if (failed === 0) {
  console.log(`ALL ${testCases.length} BENCHMARK TESTS + ALL MALAYSIAN STATION PINS PASSED! 100% Accuracy on Land vs Water.`);
  process.exit(0);
} else {
  console.error(`${failed} TESTS FAILED!`);
  process.exit(1);
}
