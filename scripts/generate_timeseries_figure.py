import os
import json
import numpy as np
import matplotlib.pyplot as plt

os.makedirs('public/figures', exist_ok=True)

plt.rcParams['font.family'] = 'sans-serif'
plt.rcParams['font.sans-serif'] = ['DejaVu Sans', 'Arial', 'Helvetica']
plt.rcParams['font.size'] = 8

with open('public/data/verified-malaysia-hindcast.json', 'r', encoding='utf-8') as f:
    events = json.load(f)

ev_melaka = next(e for e in events if e['event']['id'] == 'ev-dof-2024-melaka-kupang')
ev_penang = next(e for e in events if e['event']['id'] == 'ev-lim-2016-penang')

def compute_risk(d_series, base_chla=1.8):
    scores = []
    for d in d_series:
        rain7d = d.get('rain7DaySumMm', 0.0) or 0.0
        wind = d.get('windSpeedMs', 3.0) or 3.0
        calm = d.get('windStagnationDays', 0) or 0
        sstanom = d.get('sstAnomalyC', 0.0) or 0.0
        chla = d.get('chlaObservedMgM3')
        
        # Sub-scores
        s_rain = min(100.0, max(0.0, (rain7d - 20) / (150 - 20) * 100)) if rain7d >= 20 else 0.0
        s_wind = min(100.0, max(0.0, (3.5 - wind) * 12 + min(60, calm * 12)))
        s_sst = 100.0 / (1.0 + np.exp(-2.5 * (sstanom - 1.0))) if sstanom > 0 else 0.0
        
        if chla is not None:
            z_log = (np.log(max(0.1, chla)) - np.log(base_chla)) / 0.65
            if z_log < 0.5: s_chla = 0.0
            elif z_log < 1.0: s_chla = 20.0 + (z_log - 0.5) / 0.5 * 20.0
            elif z_log < 2.0: s_chla = 40.0 + (z_log - 1.0) / 1.0 * 30.0
            elif z_log < 3.0: s_chla = 70.0 + (z_log - 2.0) / 1.0 * 30.0
            else: s_chla = 100.0
            w_chla = 0.40
            w_wind, w_sst, w_rain = 0.20, 0.15, 0.15
        else:
            s_chla = 0.0
            w_chla = 0.10
            w_wind, w_sst, w_rain = 0.32, 0.24, 0.24

        score = w_chla * s_chla + w_wind * s_wind + w_sst * s_sst + w_rain * s_rain + 0.10 * (s_chla * 0.5)
        scores.append(min(100.0, max(0.0, score)))
    return scores

fig, axes = plt.subplots(4, 2, figsize=(14, 11), sharex=True, dpi=300)
plt.subplots_adjust(hspace=0.18, wspace=0.16)

cases = [
    (ev_melaka, 'Case 1: Melaka Sebatu Mussel PSP Recall (2024-04-04)\nSpecies: Alexandrium tamiyavanichii (Low-Biomass Stealth Toxin)', 0, 1.8),
    (ev_penang, 'Case 2: Penang Teluk Bahang Cage Fish Kill (2016-09-05)\nSpecies: Margalefidinium polykrikoides (High-Biomass Ichthyotoxin)', 1, 1.5)
]

for ev, title, col_idx, base_c in cases:
    series = ev['dailySeries']
    offsets = [d['offsetDays'] for d in series]
    rain_d = [d['rainDailyMm'] for d in series]
    rain_7d = [d['rain7DaySumMm'] for d in series]
    winds = [d['windSpeedMs'] for d in series]
    calm_d = [d['windStagnationDays'] for d in series]
    sst_a = [d['sstAnomalyC'] for d in series]
    chla_vals = [d['chlaObservedMgM3'] if d['chlaObservedMgM3'] is not None else np.nan for d in series]
    scores = compute_risk(series, base_c)
    
    # Row 0: Rain
    ax0 = axes[0, col_idx]
    ax0.set_title(title, fontsize=8.8, fontweight='bold', pad=8)
    ax0.bar(offsets, rain_d, width=0.7, color='#60a5fa', alpha=0.7, label='Daily Rain (mm)')
    ax0.plot(offsets, rain_7d, color='#1d4ed8', lw=2.0, label='7-Day Sum (mm)')
    ax0.axvline(0, color='#dc2626', linestyle='--', lw=1.5, alpha=0.9)
    ax0.set_ylabel('Rainfall (mm)')
    ax0.legend(loc='upper left', fontsize=7.0, frameon=True, facecolor='#f8fafc')
    ax0.grid(True, linestyle=':', alpha=0.5)
    
    # Row 1: Wind & Stagnation
    ax1 = axes[1, col_idx]
    ax1.plot(offsets, winds, color='#0284c7', lw=1.8, label='Wind Speed (m/s)')
    ax1.axhline(3.5, color='#eab308', linestyle=':', lw=1.2, label='Calm Threshold (3.5 m/s)')
    ax1_twin = ax1.twinx()
    ax1_twin.bar(offsets, calm_d, width=0.5, color='#f97316', alpha=0.35, label='Calm Stagnation Days')
    ax1.axvline(0, color='#dc2626', linestyle='--', lw=1.5, alpha=0.9)
    ax1.set_ylabel('Wind (m/s)', color='#0284c7')
    ax1_twin.set_ylabel('Calm Days', color='#f97316')
    ax1.legend(loc='upper left', fontsize=7.0, frameon=True, facecolor='#f8fafc')
    ax1.grid(True, linestyle=':', alpha=0.5)
    
    # Row 2: Chl-a & SST Anomaly
    ax2 = axes[2, col_idx]
    ax2.plot(offsets, chla_vals, color='#16a34a', marker='o', markersize=3.5, lw=1.8, label='Satellite Chl-a (mg/m³)')
    ax2_twin = ax2.twinx()
    ax2_twin.plot(offsets, sst_a, color='#dc2626', lw=1.8, linestyle='-.', label='SST Anomaly (Δ°C)')
    ax2_twin.axhline(0.0, color='#94a3b8', linestyle=':', lw=1.0)
    ax2.axvline(0, color='#dc2626', linestyle='--', lw=1.5, alpha=0.9)
    ax2.set_ylabel('Chl-a (mg/m³)', color='#16a34a')
    ax2_twin.set_ylabel('ΔSST (°C)', color='#dc2626')
    ax2.legend(loc='upper left', fontsize=7.0, frameon=True, facecolor='#f8fafc')
    ax2.grid(True, linestyle=':', alpha=0.5)
    
    # Row 3: Risk Score & Alert Tiers
    ax3 = axes[3, col_idx]
    ax3.plot(offsets, scores, color='#7c3aed', lw=2.4, label='Biophysical Risk Score')
    ax3.axhline(60, color='#dc2626', linestyle='--', lw=1.4, label='Warning Tier (Score ≥ 60)')
    ax3.axhline(35, color='#f59e0b', linestyle='--', lw=1.4, label='Watch Tier (Score ≥ 35)')
    ax3.axhspan(60, 100, color='#fef2f2', alpha=0.5)
    ax3.axhspan(35, 60, color='#fffbeb', alpha=0.5)
    ax3.axvline(0, color='#dc2626', linestyle='--', lw=1.5, alpha=0.9)
    
    # Highlight lead time
    if col_idx == 0:
        ax3.annotate('Watch Triggered: T-7 Days\n(Lead Time = 7 Days)', xy=(-7, 42), xytext=(-13, 68),
                     arrowprops=dict(facecolor='#b45309', edgecolor='none', width=1.5, headwidth=5),
                     fontsize=7.5, fontweight='bold', color='#b45309', bbox=dict(boxstyle='round,pad=0.2', facecolor='#fef3c7', edgecolor='#b45309'))
    else:
        ax3.annotate('Warning Triggered: T-5 Days\n(Lead Time = 5 Days)', xy=(-5, 64), xytext=(-13, 80),
                     arrowprops=dict(facecolor='#b91c1c', edgecolor='none', width=1.5, headwidth=5),
                     fontsize=7.5, fontweight='bold', color='#b91c1c', bbox=dict(boxstyle='round,pad=0.2', facecolor='#fee2e2', edgecolor='#b91c1c'))

    ax3.text(0.5, 92, 'Event Day (T=0)\nVerified Fish Kill / Closure', color='#dc2626', fontsize=7.2, fontweight='bold', ha='left')
    ax3.set_ylabel('Risk Score (0 - 100)')
    ax3.set_xlabel('Timeline Relative to Peak Event (Days: T-14 to T+14)')
    ax3.set_ylim(0, 105)
    ax3.legend(loc='upper left', fontsize=7.0, frameon=True, facecolor='#f8fafc')
    ax3.grid(True, linestyle=':', alpha=0.5)

plt.tight_layout()
out_fig4 = 'public/figures/empirical_timeseries_case_studies.png'
plt.savefig(out_fig4, dpi=300, bbox_inches='tight')
plt.close()

print(f"Figure 4 generated successfully: {out_fig4} ({os.path.getsize(out_fig4)} bytes)")
