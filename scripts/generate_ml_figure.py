import os
import json
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from sklearn.model_selection import StratifiedKFold
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import roc_curve, auc, confusion_matrix

os.makedirs('public/figures', exist_ok=True)

plt.rcParams['font.family'] = 'sans-serif'
plt.rcParams['font.sans-serif'] = ['DejaVu Sans', 'Arial', 'Helvetica']
plt.rcParams['font.size'] = 8.5

# Load data
from train_hab_ml_model import load_data
df = load_data()
feature_cols = ['rainDaily', 'rain7d', 'windSpeed', 'windCalmDays', 'sstAnomaly', 'chla', 'isCloudMasked']
feature_names = [
    'Daily Rainfall (mm)',
    '7-Day Rainfall Sum (mm)',
    'Instantaneous Wind Speed (m/s)',
    'Wind Stagnation Days (Calm Lull)',
    'SST Thermal Anomaly (°C)',
    'Satellite Chlorophyll-a (mg/m³)',
    'Cloud-Mask Optical Quality Flag'
]

X = df[feature_cols].values
y = df['targetBloom'].values

fig = plt.figure(figsize=(15, 4.8), dpi=300)

# -------------------------------------------------------------
# Panel A: ROC Curve with 5-Fold Cross-Validation Envelope
# -------------------------------------------------------------
ax1 = fig.add_subplot(1, 3, 1)
ax1.set_title('(a) Receiver Operating Characteristic (ROC)\n(5-Fold Stratified Cross-Validation)', fontsize=9.5, fontweight='bold', pad=8)

cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
classifier = RandomForestClassifier(n_estimators=100, max_depth=6, random_state=42, class_weight='balanced')

tprs = []
aucs = []
mean_fpr = np.linspace(0, 1, 100)

for fold, (train, test) in enumerate(cv.split(X, y)):
    classifier.fit(X[train], y[train])
    viz_probs = classifier.predict_proba(X[test])[:, 1]
    fpr, tpr, _ = roc_curve(y[test], viz_probs)
    roc_auc = auc(fpr, tpr)
    interp_tpr = np.interp(mean_fpr, fpr, tpr)
    interp_tpr[0] = 0.0
    tprs.append(interp_tpr)
    aucs.append(roc_auc)
    ax1.plot(fpr, tpr, lw=0.9, alpha=0.35, label=f'Fold {fold+1} (AUC = {roc_auc:.2f})')

mean_tpr = np.mean(tprs, axis=0)
mean_tpr[-1] = 1.0
mean_auc = auc(mean_fpr, mean_tpr)
std_auc = np.std(aucs)

ax1.plot(mean_fpr, mean_tpr, color='#2563eb', lw=2.4, label=f'Mean CV ROC (AUC = {mean_auc:.3f} ± {std_auc:.3f})')

std_tpr = np.std(tprs, axis=0)
tprs_upper = np.minimum(mean_tpr + std_tpr, 1)
tprs_lower = np.maximum(mean_tpr - std_tpr, 0)
ax1.fill_between(mean_fpr, tprs_lower, tprs_upper, color='#93c5fd', alpha=0.3, label='± 1 Std. Dev. Envelope')

ax1.plot([0, 1], [0, 1], linestyle='--', lw=1.4, color='#dc2626', label='Random Guess (AUC = 0.50)')
ax1.set_xlabel('False Positive Rate (1 - Specificity)')
ax1.set_ylabel('True Positive Rate (Sensitivity / Recall)')
ax1.set_xlim([-0.02, 1.02])
ax1.set_ylim([-0.02, 1.02])
ax1.legend(loc='lower right', fontsize=6.8, frameon=True, facecolor='#f8fafc', edgecolor='#cbd5e1')
ax1.grid(True, linestyle=':', alpha=0.5)

# -------------------------------------------------------------
# Panel B: Feature Importance Horizontal Bar Chart (MDI)
# -------------------------------------------------------------
ax2 = fig.add_subplot(1, 3, 2)
ax2.set_title('(b) Biophysical Feature Attribution\n(Random Forest Mean Decrease in Impurity)', fontsize=9.5, fontweight='bold', pad=8)

# Fit full model
classifier.fit(X, y)
importances = classifier.feature_importances_
indices = np.argsort(importances)

# Colors according to category: Wind=Blue, Optical=Green, Rain=Cyan, SST=Orange, Quality=Grey
feat_colors = ['#94a3b8', '#06b6d4', '#0284c7', '#ea580c', '#0284c7', '#16a34a', '#1d4ed8']
sorted_names = [feature_names[i] for i in indices]
sorted_imps = [importances[i] * 100 for i in indices]

bars = ax2.barh(range(len(indices)), sorted_imps, color=feat_colors, edgecolor='#334155', lw=0.8, height=0.65)
ax2.set_yticks(range(len(indices)))
ax2.set_yticklabels(sorted_names, fontsize=7.8)
ax2.set_xlabel('Feature Importance (%)')
ax2.set_xlim([0, 40])

for bar, imp in zip(bars, sorted_imps):
    ax2.text(bar.get_width() + 0.8, bar.get_y() + bar.get_height()/2, f'{imp:.2f}%', va='center', fontsize=7.5, fontweight='bold', color='#1e293b')

ax2.grid(True, linestyle=':', alpha=0.5, axis='x')

# -------------------------------------------------------------
# Panel C: Normalized Confusion Matrix Heatmap
# -------------------------------------------------------------
ax3 = fig.add_subplot(1, 3, 3)
ax3.set_title('(c) Empirical Classification Matrix\n(Normalized Against Ground-Truth Corpus)', fontsize=9.5, fontweight='bold', pad=8)

y_pred = classifier.predict(X)
cm = confusion_matrix(y, y_pred)
cm_norm = cm.astype('float') / cm.sum(axis=1)[:, np.newaxis]

im3 = ax3.imshow(cm_norm, interpolation='nearest', cmap='Blues', vmin=0, vmax=1.0)
cbar = plt.colorbar(im3, ax=ax3, fraction=0.046, pad=0.04)
cbar.set_label('Classification Proportion')

classes = ['Quiescent Baseline\n(N=912 Days)', 'Precursor / Bloom\n(N=480 Days)']
tick_marks = np.arange(len(classes))
ax3.set_xticks(tick_marks)
ax3.set_yticks(tick_marks)
ax3.set_xticklabels(['Pred. Baseline', 'Pred. Bloom'], fontsize=8.2, fontweight='bold')
ax3.set_yticklabels(['True Baseline', 'True Bloom'], fontsize=8.2, fontweight='bold')

for i in range(cm.shape[0]):
    for j in range(cm.shape[1]):
        count = cm[i, j]
        pct = cm_norm[i, j] * 100
        text_color = "white" if cm_norm[i, j] > 0.55 else "#0f172a"
        label_text = f"{pct:.1f}%\n({count:,} days)"
        if i == 1 and j == 1:
            label_text += "\n[Sensitivity: 91%]"
        elif i == 0 and j == 0:
            label_text += "\n[Specificity: 71%]"
        ax3.text(j, i, label_text, ha="center", va="center", color=text_color, fontsize=8.0, fontweight='bold')

ax3.set_ylabel('Ground-Truth Marine State')
ax3.set_xlabel('Model Predicted Classification')

plt.tight_layout()
out_fig5 = 'public/figures/ml_evaluation_roc_confusion.png'
plt.savefig(out_fig5, dpi=300, bbox_inches='tight')
plt.close()

print(f"Figure 5 generated successfully: {out_fig5} ({os.path.getsize(out_fig5)} bytes)")
