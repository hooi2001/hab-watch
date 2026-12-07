# HAB Watch Malaysia

> **An Open-Source, Zero-Fabrication Multi-Sensor Harmful Algal Bloom (HAB) Early-Warning Radar for Tropical Coastal Aquaculture**

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Verification](https://img.shields.io/badge/Automated_Audit-5%2C494%20Checks%20PASS-emerald.svg)](#verification--reproducibility)
[![Hindcast](https://img.shields.io/badge/Verified_MY_Hindcast-5%2F5%20(11.2d%20Lead)-0284c7.svg)](#independently-verified-malaysian-hindcast-20142024)
[![Data Cost](https://img.shields.io/badge/Data_Licensing-RM_0_(100%25_Open)-10b981.svg)](#10-live-open-access-data-feeds)

![HAB Watch Operational Concept](./public/HAB_Watch_Visual_Concept_Illustration.jpg)

> **Important Governance & Safety Disclaimer:**
> **HAB Watch** is an **independent open-source research and decision-support prototype** conceived and shared by **@kon** (`yeuhooi@gmail.com`) under the **Apache License 2.0**. It is **NOT** an official Department of Fisheries Malaysia (DOF) or Government of Malaysia regulatory system. Satellites cannot detect chemical biotoxins (such as saxitoxin or karlotoxin) or identify microscopic species taxonomy. **Wet-lab microscopy and biotoxin assays by certified authorities (e.g., DOF Malaysia / FRI Batu Maung) remain 100% mandatory for all seafood safety and harvest decisions.**

---

## Why This Exists

Harmful Algal Blooms (HABs) repeatedly devastate coastal finfish cages and shellfish farms across Malaysia — from the February 2014 *Karlodinium australe* mass fish kill in the West Johor Strait (~50,000 fishes killed) and the August 2023 *Noctiluca scintillans* kill in Teluk Bahang, Penang, to Paralytic Shellfish Poisoning (PSP) mussel closures in Sepanggar Bay, Sabah (Feb 2023) and Port Dickson / Sebatu, Melaka (Apr 2024).

Because Malaysia's 4,675 km coastline cannot practically be sampled by boat every single day, **HAB Watch** fuses **10 freely available open-access satellite, radar, river, and weather feeds** into a transparent, deterministic **24–72 hour early screening radar** — openly shared so Malaysian universities, marine researchers, fish farmers, and ASEAN agencies can inspect, test, improve, and adapt it at **RM 0 data licensing cost**.

---

## Live Demo & Open Knowledge Pack

- **Live Reference Deployment:** https://johor-hab-watch.vercel.app
- **Print-Ready A1 Visual Poster (PDF):** [HAB_Watch_Scientific_Poster.pdf](./public/HAB_Watch_Scientific_Poster.pdf) · [High-Res PNG](./public/HAB_Watch_Scientific_Poster.png)
- **4-Page Executive Concept Note (PDF):** [HAB_Watch_Executive_Concept_Note.pdf](./public/HAB_Watch_Executive_Concept_Note.pdf)
- **10-Slide Executive Briefing Deck (PDF):** [HAB_Watch_DG_Executive_Briefing.pdf](./public/HAB_Watch_DG_Executive_Briefing.pdf)
- **Peer-Review Scientific Manuscript (PDF):** [Johor_HAB_Watch_Peer_Review_Manuscript.pdf](./public/Johor_HAB_Watch_Peer_Review_Manuscript.pdf)
- **System Architecture Diagram:** [HAB_Watch_System_Concept_Diagram.png](./public/HAB_Watch_System_Concept_Diagram.png)

---

## 10 Live Open-Access Data Feeds

| # | Feed / Layer | Source / Dataset | Role |
| :-: | :--- | :--- | :--- |
| 1 | **VIIRS Ocean Colour** | NOAA CoastWatch (`nesdisVHNnoaa20chlaDaily`) | Daily 750 m Chlorophyll-*a* |
| 2 | **Sentinel-3A OLCI & 681 nm FLH** | EUMETSAT / NOAA (`noaacwS3AOLCIchlaDaily`, `erdMH1cflh8day_R2022NRT`) | Red-band chlorophyll fluorescence (`nflh`) — living algae glow; river mud does not |
| 3 | **Turbidity Filter** | VIIRS / MODIS (`nesdisVHNkd490Daily`) | Diffuse attenuation `Kd(490)` to suppress river-silt false alarms |
| 4 | **Sea Surface Temperature** | NASA JPL MUR (`jplMURSST41`, 1 km) & NOAA CRW | Marine heatwave & thermal incubation anomaly |
| 5 | **Meteorology & Solar PAR** | ECMWF ERA5 / Open-Meteo (`forecast`) | Wind stagnation days, rainfall runoff pulses & solar irradiance |
| 6 | **Transboundary Physical Weather** | NEA Singapore (`api-open.data.gov.sg/v2`) | 5-min physical anemometers & rain gauges 1–3 km across Johor Strait (Pulau Ubin, Woodlands, Tengah, Sembawang) |
| 7 | **River Hydrology** | JPS Malaysia (PublicInfoBanjir, 14 states) & Copernicus GloFAS | Real-time catchment river stage & freshwater nutrient flush |
| 8 | **All-Weather Radar & 10 m Optical** | Copernicus Sentinel-1 C-Band SAR (NASA ASF) & Sentinel-2 L2A | Cloud-penetrating surface damping & narrow-strait tracking |
| 9 | **Waves, Haze & Tides** | Open-Meteo Marine, CAMS PM2.5/AOD & Synodic Lunar Tides | Mixing energy, light attenuation & neap-tide trapping |
| 10 | **40-Year Seasonal Baselines** | Copernicus Marine Service (CMEMS 1982–2022) | Log-normal regional Z-score anchoring so normal turbid coastal waters score Safe |

---

## Core Engineering & Scientific Safeguards

1. **Zero-Fabrication Cloud Policy:** Overcast optical pixels (>5 days) are recorded honestly as `null` — never hallucinated — and scoring weight shifts smoothly to live cloud-penetrating wind, rainfall, river, SST, and SAR drivers.
2. **Strict Marine-Only Mask (`32 / 32` + All Station Pins Verified):** Piecewise coastal boundaries across Peninsular Malaysia, Sarawak, W.P. Labuan, and Sabah — plus an international Malacca Strait midline excluding Indonesian Sumatra mud deltas.
3. **Causeway-Split Johor Strait Hydrodynamics:** Independently models **West Johor Strait** (Tg. Pelepas / Sg. Pulai), **Central Tebrau Strait** (Stulang / Causeway), and **East Johor Strait** (Teluk Jawa / Pasir Gudang / Sg. Johor).
4. **Deterministic Physics (`0.000` Drift):** Rule-based 5-pillar Verhulst logistic curve (`Normal <35%`, `Watch 35–49%`, `Warning 50–69%`, `High Risk >=70%`) + modelled Benson & Krause (1984) pre-dawn Dissolved Oxygen hypoxia proxy.

---

## Independently Verified Malaysian Hindcast (2014–2024)

Blind chronological replay of real archived NOAA/ESA satellite and ERA5 reanalysis telemetry (`T-14` to `T+14`) at representative coastal aquaculture zone centroids using fixed default weights (counted as *Captured* strictly if `Watch >= 35%` triggered prior to incident day):

| Verified Date | Location (Coastal Centroid) | Confirmed Taxon | Verified Source | Lead | Peak Pre-Event |
| :---: | :--- | :--- | :--- | :---: | :---: |
| **11 Feb 2014** | West Johor Strait (`1.375°N, 103.615°E`) | *Karlodinium australe* | Lim et al. (2014), *Harmful Algae* 40:51–62 (`10.1016/j.hal.2014.10.005`) | **9 days** | **74 (Warning)** |
| **17 Feb 2023** | Sabah — Sepanggar Bay (`6.069°N, 116.118°E`) | *Pyrodinium bahamense* | DOF Sabah Red Tide Warning (17 Feb 2023) | **14 days** | **98 (High Risk)** |
| **26 Aug 2023** | Penang — Teluk Bahang (`5.465°N, 100.209°E`) | *Noctiluca scintillans* | DOF Malaysia / FRI Batu Maung & USM CEMACS (1–5M cells/L) | **12 days** | **47 (Watch)** |
| **4 Apr 2024** | N. Sembilan — Port Dickson (`2.495°N, 101.835°E`) | *Alexandrium* spp. (PSP) | DOF Malaysia / KL Fisheries Biosecurity Centre (4 Apr 2024) | **13 days** | **83 (High Risk)** |
| **5 Apr 2024** | Melaka — Sebatu Mussel Zone (`2.116°N, 102.348°E`) | *Alexandrium* spp. (PSP) | DOF Malaysia NSSSP Prohibition Notice (5 Apr 2024) | **8 days** | **91 (High Risk)** |

- **Retrospective Summary:** **5 / 5 Captured (100%)**, **Mean Pre-Event Lead = 11.2 days** (range 8–14 days), plus cross-basin stability stress-testing across **40 global coastal events (23 regions)** with **`0.000` deterministic drift**.
- **Honest Expected Live Operational Screening Accuracy:** **75%–85%** (24–72 h lead, consistent with NOAA's Gulf of Mexico HAB Forecast System, *Stumpf et al., 2012*): ~80–85% for high-biomass/hypoxia blooms, ~65–75% for low-biomass PSP toxin producers, and **0%** for direct biotoxin / food-safety clearance (mandatory wet-lab only).

---

## Quick Start (Local Development & Verification)

```bash
git clone https://github.com/hooi2001/hab-watch.git
cd hab-watch
npm install

# Run full automated scientific & marine-mask audit (5,494 checks)
npm test

# Start local development server
npm run dev

# Build for production
npm run build
```

Optional environment variables (for Gemini AI explanations or custom Firebase/Admin deployments) are documented in [`.env.example`](./.env.example).

---

## License, Ownership & Citation

- **Author & Originator:** **@kon** (`yeuhooi@gmail.com`)
- **License:** [Apache License 2.0](./LICENSE) — free for anyone (researchers, universities, farmers, agencies) to use, study, fork, and deploy, provided you retain the copyright and [`NOTICE`](./NOTICE) attribution.
- **How to Cite:** Use GitHub's **"Cite this repository"** button (powered by [`CITATION.cff`](./CITATION.cff)) or cite:
  > `@kon (2026). HAB Watch: Deterministic Multi-Sensor Early Warning Framework for Tropical Malaysian Coastal Aquaculture (v1.0.0). GitHub. https://github.com/hooi2001/hab-watch`
