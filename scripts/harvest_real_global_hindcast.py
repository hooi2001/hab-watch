import urllib.request
import json
import time
import math
from datetime import datetime, timedelta
from concurrent.futures import ThreadPoolExecutor, as_completed

def fetch_json(url, timeout=25, retries=2):
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'HABWatch-Research/2.0 (Global-Retrospective-Hindcast)'})
            with urllib.request.urlopen(req, timeout=timeout) as res:
                return json.loads(res.read().decode('utf-8'))
        except Exception as e:
            if attempt < retries:
                time.sleep(1.2 * (attempt + 1))
            else:
                raise e

def process_event(idx, ev):
    ev_id = ev['id']
    ev_date = ev['date']
    lat = float(ev['lat'])
    lon = float(ev['lon'])
    species = ev.get('species', 'Unknown')
    area = ev.get('area', 'global')

    event_dt = datetime.strptime(ev_date, "%Y-%m-%d")
    start_dt = event_dt - timedelta(days=14)
    end_dt = event_dt + timedelta(days=14)

    # Also query 45 days prior for local baseline calculation
    base_start_dt = event_dt - timedelta(days=45)
    base_start_str = base_start_dt.strftime("%Y-%m-%d")
    start_str = start_dt.strftime("%Y-%m-%d")
    end_str = end_dt.strftime("%Y-%m-%d")

    # 1. Fetch ERA5 Weather from Open-Meteo
    era5_url = (
        f"https://archive-api.open-meteo.com/v1/archive?"
        f"latitude={lat}&longitude={lon}&"
        f"start_date={start_str}&end_date={end_str}&"
        f"daily=precipitation_sum,wind_speed_10m_mean,temperature_2m_mean&"
        f"wind_speed_unit=ms&timezone=GMT"
    )
    weather_daily = {}
    try:
        w_json = fetch_json(era5_url, timeout=20)
        times = w_json['daily']['time']
        rains = w_json['daily']['precipitation_sum']
        winds = w_json['daily']['wind_speed_10m_mean']
        temps = w_json['daily']['temperature_2m_mean']
        for i, t in enumerate(times):
            weather_daily[t] = {
                "rain_mm": rains[i] if rains[i] is not None else 0.0,
                "wind_ms": winds[i] if winds[i] is not None else 3.5,
                "temp_c": temps[i] if temps[i] is not None else 20.0
            }
    except Exception as e:
        print(f"  [{idx}] ERA5 Error ({ev_id}): {e}")

    # Bounding box: 0.20 deg around coordinate to capture coastal water pixels
    bbox = {
        "minLat": round(max(-89.9, lat - 0.20), 3),
        "maxLat": round(min(89.9, lat + 0.20), 3),
        "minLon": round(max(-179.9, lon - 0.20), 3),
        "maxLon": round(min(179.9, lon + 0.20), 3),
    }

    # 2. Fetch SST from NOAA Coral Reef Watch 5km (OceanWatch ERDDAP)
    sst_url = (
        f"https://oceanwatch.pifsc.noaa.gov/erddap/griddap/CRW_sst_v3_1.json?"
        f"analysed_sst[({base_start_str}T12:00:00Z):1:({end_str}T12:00:00Z)]"
        f"[({bbox['minLat']}):2:({bbox['maxLat']})][({bbox['minLon']}):2:({bbox['maxLon']})]"
    )
    sst_daily = {}
    try:
        sst_json = fetch_json(sst_url, timeout=25)
        rows = sst_json.get('table', {}).get('rows', [])
        for r in rows:
            if r[3] is not None:
                d_key = r[0].split('T')[0]
                sst_daily.setdefault(d_key, []).append(float(r[3]))
    except Exception as e:
        print(f"  [{idx}] SST Error ({ev_id}): {e}")

    # 3. Fetch Ocean Colour Chl-a (ESA CCI v6.0 4km on NOAA OceanWatch)
    # Note: ESA CCI latitude axis runs from +89.979 down to -89.979 OR ERDDAP accepts min:max
    chla_url = (
        f"https://oceanwatch.pifsc.noaa.gov/erddap/griddap/esa-cci-chla-8d-v6-0.json?"
        f"chlor_a[({base_start_str}T00:00:00Z):1:({end_str}T00:00:00Z)]"
        f"[({bbox['maxLat']}):2:({bbox['minLat']})][({bbox['minLon']}):2:({bbox['maxLon']})]"
    )
    chla_daily = {}
    try:
        chla_json = fetch_json(chla_url, timeout=25)
        rows = chla_json.get('table', {}).get('rows', [])
        for r in rows:
            if r[3] is not None and float(r[3]) > 0:
                d_key = r[0].split('T')[0]
                chla_daily.setdefault(d_key, []).append(float(r[3]))
    except Exception as e:
        # Try minLat:maxLat order if maxLat:minLat failed
        try:
            chla_url_alt = (
                f"https://oceanwatch.pifsc.noaa.gov/erddap/griddap/esa-cci-chla-8d-v6-0.json?"
                f"chlor_a[({base_start_str}T00:00:00Z):1:({end_str}T00:00:00Z)]"
                f"[({bbox['minLat']}):2:({bbox['maxLat']})][({bbox['minLon']}):2:({bbox['maxLon']})]"
            )
            chla_json = fetch_json(chla_url_alt, timeout=25)
            rows = chla_json.get('table', {}).get('rows', [])
            for r in rows:
                if r[3] is not None and float(r[3]) > 0:
                    d_key = r[0].split('T')[0]
                    chla_daily.setdefault(d_key, []).append(float(r[3]))
        except Exception as e2:
            print(f"  [{idx}] Chl-a Error ({ev_id}): {e2}")

    # Compute local baseline SST & Chl-a from days -45 to -15 (or all available prior observations)
    baseline_sst_vals = []
    for d_key, vals in sst_daily.items():
        d_dt = datetime.strptime(d_key, "%Y-%m-%d")
        if (d_dt - event_dt).days < -7:
            baseline_sst_vals.extend(vals)
    if not baseline_sst_vals:
        baseline_sst_vals = [v for vals in sst_daily.values() for v in vals]
    sst_baseline = sum(baseline_sst_vals) / len(baseline_sst_vals) if baseline_sst_vals else 20.0

    baseline_chla_vals = []
    for d_key, vals in chla_daily.items():
        d_dt = datetime.strptime(d_key, "%Y-%m-%d")
        if (d_dt - event_dt).days < -7:
            baseline_chla_vals.extend(vals)
    if not baseline_chla_vals:
        baseline_chla_vals = [v for vals in chla_daily.values() for v in vals]
    chla_baseline = sum(baseline_chla_vals) / len(baseline_chla_vals) if baseline_chla_vals else 1.8
    if len(baseline_chla_vals) > 2:
        mean_c = chla_baseline
        var_c = sum((x - mean_c) ** 2 for x in baseline_chla_vals) / len(baseline_chla_vals)
        chla_std = max(0.35, math.sqrt(var_c))
    else:
        chla_std = max(0.4, chla_baseline * 0.35)

    # Assemble 29-day series (-14d to +14d)
    daily_series = []
    cur_dt = start_dt
    consecutive_calm = 0
    rain_history = []

    while cur_dt <= end_dt:
        d_str = cur_dt.strftime("%Y-%m-%d")
        offset = (cur_dt - event_dt).days

        w = weather_daily.get(d_str, {"rain_mm": 0.0, "wind_ms": 3.5, "temp_c": 20.0})
        rain_val = float(w.get("rain_mm", 0.0) or 0.0)
        wind_val = float(w.get("wind_ms", 3.5) or 3.5)

        rain_history.append(rain_val)
        rain_7d = sum(rain_history[-7:])

        # Wind stagnation (< 3.5 m/s daily mean)
        if wind_val < 3.5:
            consecutive_calm += 1
        else:
            consecutive_calm = 0

        sst_obs = sst_daily.get(d_str)
        sst_mean = sum(sst_obs) / len(sst_obs) if sst_obs else None
        sst_anom = round(sst_mean - sst_baseline, 2) if sst_mean is not None else None

        # Find nearest 8-day composite Chl-a within +/- 4 days (use 75th percentile / max of local coastal box to capture bloom patch)
        chla_obs = None
        best_diff = 999
        for chla_d, chla_list in chla_daily.items():
            diff = abs((datetime.strptime(chla_d, "%Y-%m-%d") - cur_dt).days)
            if diff <= 5 and diff < best_diff and chla_list:
                best_diff = diff
                sorted_c = sorted(chla_list)
                # Use 80th percentile of coastal box so bloom core is not diluted by offshore pixels
                p80_idx = min(len(sorted_c) - 1, int(len(sorted_c) * 0.8))
                chla_obs = sorted_c[p80_idx]

        daily_series.append({
            "date": d_str,
            "offsetDays": offset,
            "rainDailyMm": round(rain_val, 1),
            "rain7DaySumMm": round(rain_7d, 1),
            "windSpeedMs": round(wind_val, 2),
            "windStagnationDays": consecutive_calm,
            "sstObservedC": round(sst_mean, 2) if sst_mean is not None else None,
            "sstAnomalyC": sst_anom,
            "chlaObservedMgM3": round(chla_obs, 2) if chla_obs is not None else None,
            "cloudCoverOrLandMasked": chla_obs is None
        })
        cur_dt += timedelta(days=1)

    prior = [d for d in daily_series if -14 <= d['offsetDays'] <= -1]
    valid_chla_prior = [d['chlaObservedMgM3'] for d in prior if d['chlaObservedMgM3'] is not None]
    peak_chla = max(valid_chla_prior) if valid_chla_prior else None
    max_rain7d = max((d['rain7DaySumMm'] for d in prior), default=0.0)
    max_calm = max((d['windStagnationDays'] for d in prior), default=0)
    valid_sst_anoms = [d['sstAnomalyC'] for d in prior if d['sstAnomalyC'] is not None]
    peak_sst_anom = max(valid_sst_anoms) if valid_sst_anoms else None

    print(f"[{idx+1}/40] {ev_id} ({ev_date}): peakChla={peak_chla}, baseChla={round(chla_baseline,2)}, rain7d={max_rain7d}mm, calm={max_calm}d, sstAnom={peak_sst_anom}C")

    return {
        "event": ev,
        "harvestedAt": datetime.utcnow().isoformat() + "Z",
        "baselineChla": round(chla_baseline, 2),
        "stdChla": round(chla_std, 2),
        "baselineSst": round(sst_baseline, 2),
        "dailySeries": daily_series
    }

def main():
    with open('scripts/global_events_list.json', 'r', encoding='utf-8') as f:
        events = json.load(f)

    print(f"Starting Retrospective Hindcast Harvest for {len(events)} Global Events...")
    results_map = {}

    with ThreadPoolExecutor(max_workers=3) as executor:
        futures = {executor.submit(process_event, i, ev): i for i, ev in enumerate(events)}
        for future in as_completed(futures):
            idx = futures[future]
            try:
                res = future.result()
                results_map[idx] = res
            except Exception as e:
                print(f"Event {idx} failed: {e}")

    ordered_results = [results_map[i] for i in sorted(results_map.keys())]
    out_path = 'public/data/verified-global-hindcast.json'
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(ordered_results, f, indent=2)

    print(f"\nCompleted! Saved {len(ordered_results)} global event hindcasts to {out_path}")

if __name__ == '__main__':
    main()
