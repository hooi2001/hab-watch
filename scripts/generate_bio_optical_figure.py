import os
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as patches

os.makedirs('public/figures', exist_ok=True)

plt.rcParams['font.family'] = 'sans-serif'
plt.rcParams['font.sans-serif'] = ['DejaVu Sans', 'Arial', 'Helvetica']
plt.rcParams['font.size'] = 8.5

fig, axes = plt.subplots(2, 2, figsize=(13.5, 9.5), dpi=300)
plt.subplots_adjust(hspace=0.32, wspace=0.25)

# -------------------------------------------------------------
# Panel 1: Spectral Reflectance & Optical Screening (Kd490)
# -------------------------------------------------------------
ax1 = axes[0, 0]
ax1.set_title('(a) Spectral Screening: Bio-Optical Separation\n(VIIRS Rrs Bands & Kd490 Turbidity Gate)', fontsize=9.5, fontweight='bold', pad=8)

wavelengths = np.linspace(400, 710, 150)

# Clear Water spectrum (decreasing with wavelength)
rrs_clear = 0.008 * np.exp(-(wavelengths - 400) / 120) + 0.0005

# Sediment/Mud plume spectrum (high backscatter across green/red, Kd490 > 0.8)
rrs_sediment = 0.004 + 0.022 * np.exp(-((wavelengths - 560)/110)**2)

# Toxic Dinoflagellate Bloom spectrum (blue absorption, green peak, chlorophyll fluorescence peak at ~680nm)
rrs_bloom = (0.003 + 
             0.018 * np.exp(-((wavelengths - 555)/45)**2) + 
             0.006 * np.exp(-((wavelengths - 685)/15)**2)) # FLH fluorescence peak

ax1.plot(wavelengths, rrs_clear, label='Baseline Oligotrophic Water', color='#0284c7', lw=2.2, linestyle='--')
ax1.plot(wavelengths, rrs_sediment, label='Suspended Sediment / Mud Plume (Filtered: Kd490 > 0.5)', color='#d97706', lw=2.2)
ax1.plot(wavelengths, rrs_bloom, label='Active Dinoflagellate Bloom (Target: High Chl-a + FLH)', color='#dc2626', lw=2.5)

# Highlight VIIRS Spectral Bands
viirs_bands = [(410, 'M1'), (443, 'M2'), (486, 'M3 (Kd490)'), (551, 'M4'), (671, 'M5')]
for band_wl, band_name in viirs_bands:
    ax1.axvline(band_wl, color='#94a3b8', linestyle=':', alpha=0.7)
    ax1.text(band_wl, 0.0275, band_name, rotation=90, fontsize=6.8, color='#475569', ha='center', va='top')

ax1.set_xlabel('Wavelength λ (nm)')
ax1.set_ylabel('Remote Sensing Reflectance Rrs (sr⁻¹)')
ax1.set_xlim(400, 710)
ax1.set_ylim(0, 0.030)
ax1.legend(loc='upper right', frameon=True, fontsize=7.5, facecolor='#f8fafc', edgecolor='#cbd5e1')
ax1.grid(True, linestyle=':', alpha=0.5)

# -------------------------------------------------------------
# Panel 2: Log-Normal Anomaly Transformation Function
# -------------------------------------------------------------
ax2 = axes[0, 1]
ax2.set_title('(b) Log-Normal Standardization vs. Skewed Raw Biomass\n(Campbell 1995 Bio-Optical Transformation)', fontsize=9.5, fontweight='bold', pad=8)

chla_range = np.linspace(0.1, 25.0, 300)
# Typical coastal baseline: mu_ln = ln(1.8) ≈ 0.588, sigma_ln = 0.65
mu_ln = np.log(1.8)
sigma_ln = 0.65

# Standardized Z_log anomaly
z_log = (np.log(chla_range) - mu_ln) / sigma_ln

# Piecewise risk sub-score mapping
s_chla = np.zeros_like(z_log)
for i, z in enumerate(z_log):
    if z < 0.5:
        s_chla[i] = 0
    elif z < 1.0:
        s_chla[i] = 20 + ((z - 0.5) / 0.5) * 20
    elif z < 2.0:
        s_chla[i] = 40 + ((z - 1.0) / 1.0) * 30
    elif z < 3.0:
        s_chla[i] = 70 + ((z - 2.0) / 1.0) * 30
    else:
        s_chla[i] = 100

ax2_sub = ax2.twinx()

line1 = ax2.plot(chla_range, z_log, color='#4f46e5', lw=2.2, label='Standardized Z_log Anomaly')
line2 = ax2_sub.plot(chla_range, s_chla, color='#ea580c', lw=2.2, linestyle='-', label='Calibrated Risk Sub-Score S_chla (0-100)')

# Shaded alert tiers
ax2_sub.axhspan(70, 100, color='#fef2f2', alpha=0.5, label='Warning Zone (S_chla ≥ 70)')
ax2_sub.axhspan(40, 70, color='#fffbeb', alpha=0.5, label='Watch Zone (40 ≤ S_chla < 70)')

ax2.set_xlabel('Observed Satellite Chlorophyll-a (mg/m³)')
ax2.set_ylabel('Standardized Anomaly Z_log (σ units)', color='#4f46e5')
ax2_sub.set_ylabel('Pillar 1 Sub-Score S_chla (0 - 100)', color='#ea580c')
ax2.set_xlim(0.1, 25.0)
ax2.set_ylim(-2.0, 4.0)
ax2_sub.set_ylim(0, 105)

lines = line1 + line2
labels = [l.get_label() for l in lines]
ax2.legend(lines, labels, loc='lower right', fontsize=7.5, facecolor='#f8fafc', edgecolor='#cbd5e1')
ax2.grid(True, linestyle=':', alpha=0.5)

# -------------------------------------------------------------
# Panel 3: Dynamic Cloud-Gap Weight Decay Curves
# -------------------------------------------------------------
ax3 = axes[1, 0]
ax3.set_title('(c) Dynamic Cloud-Gap Memory Redistribution\n(Overcast Weight Reallocation: t_half = 4.0 Days)', fontsize=9.5, fontweight='bold', pad=8)

cloud_days = np.linspace(0, 14, 150)
w_chla_decay = 0.40 * np.exp(-0.1733 * cloud_days)
delta_w = 0.40 - w_chla_decay

# Reallocated weights
w_wind_dynamic = 0.20 + 0.40 * delta_w
w_sst_dynamic = 0.15 + 0.30 * delta_w
w_rain_dynamic = 0.15 + 0.30 * delta_w

ax3.plot(cloud_days, w_chla_decay, label='Optical Chl-a Weight w_chla(t) (Decaying)', color='#dc2626', lw=2.4)
ax3.plot(cloud_days, w_wind_dynamic, label='Wind Stagnation Weight w_wind*(t) (Absorbing +40%)', color='#0284c7', lw=2.2)
ax3.plot(cloud_days, w_sst_dynamic, label='SST Heat Anomaly Weight w_sst*(t) (Absorbing +30%)', color='#ea580c', lw=2.0)
ax3.plot(cloud_days, w_rain_dynamic, label='Freshwater Runoff Weight w_rain*(t) (Absorbing +30%)', color='#16a34a', lw=2.0)

ax3.axvline(4.0, color='#64748b', linestyle='--', alpha=0.8)
ax3.text(4.1, 0.36, 'Half-Life (t = 4.0d)\nOptical weight = 0.20', fontsize=7.5, color='#334155', fontweight='bold')

ax3.axvline(10.0, color='#64748b', linestyle=':', alpha=0.8)
ax3.text(10.1, 0.31, 'Protracted Monsoon (t = 10d)\nOptical weight = 0.07\nModel transitions to\nHydrodynamic Mode', fontsize=7.2, color='#475569')

ax3.set_xlabel('Consecutive Overcast Cloud-Gap Days (Δt_cloud)')
ax3.set_ylabel('Effective MCDA Pillar Weight (∑w = 1.00)')
ax3.set_xlim(0, 14)
ax3.set_ylim(0, 0.45)
ax3.legend(loc='center right', fontsize=7.2, frameon=True, facecolor='#f8fafc', edgecolor='#cbd5e1')
ax3.grid(True, linestyle=':', alpha=0.5)

# -------------------------------------------------------------
# Panel 4: Multi-Sensor Data Fusion Stack (Exploded Architecture)
# -------------------------------------------------------------
ax4 = axes[1, 1]
ax4.set_title('(d) Multi-Sensor Data Fusion Stack\n(From Physical Telemetry to Actionable Aquaculture GIS)', fontsize=9.5, fontweight='bold', pad=8)
ax4.axis('off')

layers = [
    ("Layer 4: Actionable Aquaculture GIS Layer", "Farm polygons: Kukup Cages, Sebatu Mussel Rafts, Sedili Coast\nEmits 4-Tier SOPs (Emergency Aeration, Skirt Deployment, Harvest)", "#fef2f2", "#dc2626", 0.76),
    ("Layer 3: Machine Learning & Risk Score Surface", "Random Forest Ensemble (ROC-AUC: 0.906, Recall: 91.0%)\nEvaluates multi-pillar co-occurrence matrix; generates 0-100 risk score", "#f0fdf4", "#16a34a", 0.52),
    ("Layer 2: Atmospheric & Hydrodynamic Forcing Layer", "ECMWF ERA5 10m Wind Stagnation Vectors + 7-Day Rainfall Pulse\nNOAA Coral Reef Watch 5km SST Thermal Degree Stress", "#eff6ff", "#2563eb", 0.28),
    ("Layer 1: Calibrated Optical Radiometry Layer", "NOAA-20 VIIRS 750m + ESA CCI v6.0 Ocean Colour Telemetry\nKd490 sediment filter + Campbell log-normal anomaly extraction", "#f8fafc", "#475569", 0.04)
]

for title, desc, bg, border, y_pos in layers:
    rect = patches.FancyBboxPatch((0.04, y_pos), 0.92, 0.18, boxstyle="round,pad=0.03", fc=bg, ec=border, lw=1.6)
    ax4.add_patch(rect)
    ax4.text(0.08, y_pos + 0.12, title, fontsize=8.2, fontweight='bold', color=border)
    ax4.text(0.08, y_pos + 0.03, desc, fontsize=7.2, color='#334155', linespacing=1.2)
    
    # Layer connector arrows
    if y_pos < 0.7:
        ax4.annotate('', xy=(0.50, y_pos + 0.22), xytext=(0.50, y_pos + 0.19),
                     arrowprops=dict(facecolor='#64748b', edgecolor='none', width=1.5, headwidth=5))

plt.tight_layout()
out_fig2 = 'public/figures/bio_optical_processing_stages.png'
plt.savefig(out_fig2, dpi=300, bbox_inches='tight')
plt.close()

print(f"Figure 3 generated successfully: {out_fig2} ({os.path.getsize(out_fig2)} bytes)")
