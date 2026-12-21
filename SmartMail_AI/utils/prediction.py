"""Real-time prediction and exact model feature-attribution helper."""

from __future__ import annotations

import json
from typing import Any, Dict, List, Tuple

import joblib
import numpy as np

from config import METRICS_PATH, MODEL_PATH, VECTORIZER_PATH
from utils.preprocessing import preprocess_stages


def load_artifacts() -> Tuple[Any, Any, Dict[str, Any]]:
    if not MODEL_PATH.exists() or not VECTORIZER_PATH.exists():
        raise FileNotFoundError(
            "Model artifacts not found. Run `python train_model.py` first to train and save the model."
        )
    model = joblib.load(MODEL_PATH)
    vectorizer = joblib.load(VECTORIZER_PATH)
    metrics: Dict[str, Any] = {}
    if METRICS_PATH.exists():
        metrics = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    return model, vectorizer, metrics


def _compute_attributions(model: Any, vectorizer: Any, vector: Any) -> List[Dict[str, Any]]:
    feature_names = vectorizer.get_feature_names_out()
    nonzero_idx = vector.nonzero()[1]
    if len(nonzero_idx) == 0:
        return []

    values = vector[0, nonzero_idx].toarray().ravel()
    attributions: List[Dict[str, Any]] = []

    if hasattr(model, "coef_"):
        weights = model.coef_[0]
        for idx, val in zip(nonzero_idx, values):
            contrib = float(val * weights[idx])
            attributions.append(
                {
                    "token": str(feature_names[idx]),
                    "contribution": round(contrib, 4),
                    "direction": "spam" if contrib >= 0 else "ham",
                }
            )
    elif hasattr(model, "feature_log_prob_"):
        log_odds = model.feature_log_prob_[1] - model.feature_log_prob_[0]
        for idx, val in zip(nonzero_idx, values):
            contrib = float(val * log_odds[idx])
            attributions.append(
                {
                    "token": str(feature_names[idx]),
                    "contribution": round(contrib, 4),
                    "direction": "spam" if contrib >= 0 else "ham",
                }
            )

    attributions.sort(key=lambda item: abs(item["contribution"]), reverse=True)
    return attributions[:12]


def predict_email(subject: str, body: str) -> Dict[str, Any]:
    model, vectorizer, metrics = load_artifacts()
    combined = f"{subject.strip()} {body.strip()}".strip()
    stages = preprocess_stages(combined)
    vector = vectorizer.transform([stages["cleaned_text"]])

    pred_label = int(model.predict(vector)[0])
    prediction = "SPAM" if pred_label == 1 else "HAM"

    if hasattr(model, "predict_proba"):
        proba = model.predict_proba(vector)[0]
        spam_prob = float(proba[1])
    elif hasattr(model, "decision_function"):
        margin = float(model.decision_function(vector)[0])
        spam_prob = float(1.0 / (1.0 + np.exp(-margin)))
    else:
        spam_prob = 1.0 if pred_label == 1 else 0.0

    confidence = spam_prob if pred_label == 1 else 1.0 - spam_prob
    if spam_prob >= 0.72:
        risk_level = "High"
    elif spam_prob >= 0.35:
        risk_level = "Medium"
    else:
        risk_level = "Low"

    attributions = _compute_attributions(model, vectorizer, vector)
    spam_terms = [a["token"] for a in attributions if a["contribution"] > 0.01][:6]
    ham_terms = [a["token"] for a in attributions if a["contribution"] < -0.01][:3]
    model_name = metrics.get("best_model_name", type(model).__name__)

    if not attributions:
        explanation = "No message tokens matched the trained vocabulary; prediction relies on the learned class prior."
    elif prediction == "SPAM" and spam_terms:
        joined = ", ".join(f'"{t}"' for t in spam_terms[:3])
        explanation = (
            f"{model_name} flagged this message as SPAM ({spam_prob * 100:.1f}% probability) "
            f"driven by positive spam weights on {joined}."
        )
    elif prediction == "HAM" and ham_terms:
        joined = ", ".join(f'"{t}"' for t in ham_terms)
        explanation = (
            f"{model_name} classified this message as HAM ({(1 - spam_prob) * 100:.1f}% legitimate probability) "
            f"supported by legitimate-weighted terms {joined}."
        )
    else:
        explanation = f"{model_name} classified this message as {prediction} based on the combined TF-IDF feature vector."

    return {
        "prediction": prediction,
        "confidence": round(confidence, 4),
        "spam_probability": round(spam_prob, 4),
        "risk_level": risk_level,
        "model_used": model_name,
        "explanation": explanation,
        "top_indicators": attributions,
        "suspicious_indicators": spam_terms,
        "preprocessing": stages,
    }
