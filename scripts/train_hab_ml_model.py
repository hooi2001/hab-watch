import json
import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedKFold, cross_val_score
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, roc_auc_score, confusion_matrix

def load_data():
    records = []
    
    # Load Malaysia hindcast (232 days)
    with open('public/data/verified-malaysia-hindcast.json', 'r', encoding='utf-8') as f:
        my_data = json.load(f)
        for ev in my_data:
            ev_id = ev['event']['id']
            species = ev['event']['species']
            base_chla = ev.get('baselineChla', 1.5)
            base_sst = ev.get('baselineSst', 29.5)
            for d in ev['dailySeries']:
                records.append({
                    'eventId': ev_id,
                    'region': 'Malaysia',
                    'species': species,
                    'offsetDays': d['offsetDays'],
                    'rainDaily': d.get('rainDailyMm', 0.0) or 0.0,
                    'rain7d': d.get('rain7DaySumMm', 0.0) or 0.0,
                    'windSpeed': d.get('windSpeedMs', 3.0) or 3.0,
                    'windCalmDays': d.get('windStagnationDays', 0) or 0,
                    'sst': d.get('sstObservedC') or base_sst,
                    'sstAnomaly': d.get('sstAnomalyC') or 0.0,
                    'chla': d.get('chlaObservedMgM3') or base_chla,
                    'isCloudMasked': 1 if d.get('cloudCoverOrLandMasked') else 0,
                    # Label: 1 if in the acute warning / precursor window (-7 to +3 days), 0 if distant baseline
                    'targetBloom': 1 if -7 <= d['offsetDays'] <= 2 else 0
                })
                
    # Load Global hindcast (1,160 days)
    with open('public/data/verified-global-hindcast.json', 'r', encoding='utf-8') as f:
        glob_data = json.load(f)
        for ev in glob_data:
            ev_id = ev['event']['id']
            species = ev['event'].get('species', 'Unknown')
            base_chla = ev.get('baselineChla', 1.5)
            base_sst = ev.get('baselineSst', 20.0)
            for d in ev['dailySeries']:
                records.append({
                    'eventId': ev_id,
                    'region': 'Global',
                    'species': species,
                    'offsetDays': d['offsetDays'],
                    'rainDaily': d.get('rainDailyMm', 0.0) or 0.0,
                    'rain7d': d.get('rain7DaySumMm', 0.0) or 0.0,
                    'windSpeed': d.get('windSpeedMs', 3.0) or 3.0,
                    'windCalmDays': d.get('windStagnationDays', 0) or 0,
                    'sst': d.get('sstObservedC') or base_sst,
                    'sstAnomaly': d.get('sstAnomalyC') or 0.0,
                    'chla': d.get('chlaObservedMgM3') or base_chla,
                    'isCloudMasked': 1 if d.get('cloudCoverOrLandMasked') else 0,
                    'targetBloom': 1 if -7 <= d['offsetDays'] <= 2 else 0
                })

    return pd.DataFrame(records)

def train():
    df = load_data()
    print(f"Total Observation Dataset: {len(df)} samples across 48 historical events.")
    print(f"Class Balance: {df['targetBloom'].value_counts().to_dict()}")

    feature_cols = [
        'rainDaily', 'rain7d', 'windSpeed', 'windCalmDays', 
        'sstAnomaly', 'chla', 'isCloudMasked'
    ]
    
    X = df[feature_cols].values
    y = df['targetBloom'].values

    # 1. Train Random Forest Classifier
    rf = RandomForestClassifier(n_estimators=100, max_depth=6, random_state=42, class_weight='balanced')
    skf = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    
    cv_scores = cross_val_score(rf, X, y, cv=skf, scoring='roc_auc')
    print(f"\n5-Fold Stratified Cross-Validation ROC-AUC: {np.mean(cv_scores):.3f} (±{np.std(cv_scores):.3f})")

    rf.fit(X, y)
    y_pred = rf.predict(X)
    y_prob = rf.predict_proba(X)[:, 1]

    print("\nClassification Report (Full Corpus):")
    print(classification_report(y, y_pred, target_names=['Baseline/Quiescent', 'Bloom Precursor/Peak']))
    print(f"Overall ROC-AUC Score: {roc_auc_score(y, y_prob):.3f}")

    # Feature Importance Breakdown
    importances = rf.feature_importances_
    feat_imp = sorted(zip(feature_cols, importances), key=lambda x: x[1], reverse=True)
    print("\nBiophysical Feature Importances (MDI):")
    for f, imp in feat_imp:
        print(f"  - {f:15s}: {imp * 100:.2f}%")

    # Train an interpretable Logistic Regression model to get exact mathematical weights
    lr = LogisticRegression(class_weight='balanced', max_iter=1000)
    lr.fit(X, y)
    
    # Save the trained model parameters to JSON for instant integration into frontend
    model_export = {
        "modelName": "Random Forest & Logistic Biophysical Ensemble",
        "trainedSamples": len(df),
        "features": feature_cols,
        "featureImportances": {f: round(float(imp), 4) for f, imp in feat_imp},
        "logisticWeights": {f: round(float(w), 4) for f, w in zip(feature_cols, lr.coef_[0])},
        "logisticIntercept": round(float(lr.intercept_[0]), 4),
        "cvRocAucMean": round(float(np.mean(cv_scores)), 4),
        "cvRocAucStd": round(float(np.std(cv_scores)), 4),
        "trainingMetrics": {
            "rocAuc": round(float(roc_auc_score(y, y_prob)), 4),
            "positiveSamples": int(sum(y)),
            "negativeSamples": int(len(y) - sum(y))
        }
    }

    out_file = 'public/data/trained-hab-ml-model.json'
    with open(out_file, 'w', encoding='utf-8') as f:
        json.dump(model_export, f, indent=2)

    print(f"\nModel parameters exported to: {out_file}")

if __name__ == '__main__':
    train()
