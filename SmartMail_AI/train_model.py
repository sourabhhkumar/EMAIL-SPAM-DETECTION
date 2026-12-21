"""Train and compare Multinomial Naive Bayes, Logistic Regression, and Linear SVM.

Prevents data leakage by fitting TfidfVectorizer exclusively on the training split.
Saves the best-performing model, vectorizer, and honest test-set metrics to models/.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Dict, Tuple

import joblib
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.svm import LinearSVC

from config import (
    DATASET_PATH,
    LABEL_CANDIDATES,
    METRICS_PATH,
    MODEL_PATH,
    RANDOM_STATE,
    TEST_SIZE,
    TEXT_CANDIDATES,
    VECTORIZER_PATH,
)
from utils.preprocessing import clean_text


def detect_column(columns: list[str], candidates: Tuple[str, ...]) -> str | None:
    lower_map = {col.strip().lower(): col for col in columns}
    for cand in candidates:
        if cand in lower_map:
            return lower_map[cand]
    return None


def load_and_clean_dataset(csv_path: Path) -> tuple[pd.DataFrame, Dict[str, int]]:
    if not csv_path.exists():
        raise FileNotFoundError(
            f"Dataset not found at {csv_path}. Place a labeled CSV (columns: label, text) there."
        )

    df = pd.read_csv(csv_path, encoding="utf-8")
    raw_rows = len(df)
    label_col = detect_column(list(df.columns), LABEL_CANDIDATES)
    text_col = detect_column(list(df.columns), TEXT_CANDIDATES)
    if not label_col or not text_col:
        raise ValueError(
            f"Required columns missing. Found {list(df.columns)}; expected label/category and text/message/email."
        )

    df = df[[label_col, text_col]].rename(columns={label_col: "label", text_col: "text"})
    df = df.dropna(subset=["label", "text"])
    df["label_norm"] = df["label"].astype(str).str.strip().str.lower()
    mapping = {
        "spam": 1,
        "1": 1,
        "junk": 1,
        "ham": 0,
        "0": 0,
        "legitimate": 0,
        "not spam": 0,
    }
    df["target"] = df["label_norm"].map(mapping)
    df = df.dropna(subset=["target"])
    df["target"] = df["target"].astype(int)
    df["text"] = df["text"].astype(str).str.strip()
    df = df[df["text"].str.len() > 0]

    before_dedup = len(df)
    df = df.drop_duplicates(subset=["target", "text"])
    duplicates_removed = before_dedup - len(df)
    df["cleaned"] = df["text"].apply(clean_text)

    stats = {
        "raw_rows": raw_rows,
        "duplicates_removed": int(duplicates_removed),
        "clean_rows": int(len(df)),
        "ham_count": int((df["target"] == 0).sum()),
        "spam_count": int((df["target"] == 1).sum()),
    }
    return df, stats


def main() -> int:
    try:
        df, data_stats = load_and_clean_dataset(DATASET_PATH)
    except Exception as exc:
        print(f"Error loading dataset: {exc}", file=sys.stderr)
        return 1

    X_train_raw, X_test_raw, y_train, y_test = train_test_split(
        df["cleaned"],
        df["target"],
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=df["target"],
    )

    # Fit TF-IDF ONLY on training data to prevent data leakage
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=2, max_features=5000, sublinear_tf=True)
    X_train = vectorizer.fit_transform(X_train_raw)
    X_test = vectorizer.transform(X_test_raw)

    candidates = {
        "Multinomial Naive Bayes": MultinomialNB(alpha=0.35),
        "Logistic Regression": LogisticRegression(max_iter=1000, class_weight="balanced", random_state=RANDOM_STATE),
        "Support Vector Machine": CalibratedClassifierCV(
            LinearSVC(random_state=RANDOM_STATE, class_weight="balanced"),
            cv=3,
        ),
    }

    results: Dict[str, Dict] = {}
    trained_models: Dict[str, object] = {}

    for name, clf in candidates.items():
        clf.fit(X_train, y_train)
        preds = clf.predict(X_test)
        cm = confusion_matrix(y_test, preds).tolist()
        report = classification_report(y_test, preds, target_names=["ham", "spam"], output_dict=True)
        results[name] = {
            "accuracy": round(float(accuracy_score(y_test, preds)), 4),
            "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
            "f1": round(float(f1_score(y_test, preds, zero_division=0)), 4),
            "confusion_matrix": cm,
            "classification_report": report,
        }
        trained_models[name] = clf
        print(
            f"{name:25s} | Acc: {results[name]['accuracy']*100:.2f}% | "
            f"P: {results[name]['precision']*100:.2f}% | "
            f"R: {results[name]['recall']*100:.2f}% | "
            f"F1: {results[name]['f1']*100:.2f}%"
        )

    best_name = max(results, key=lambda k: (results[k]["f1"], results[k]["accuracy"]))
    joblib.dump(trained_models[best_name], MODEL_PATH)
    joblib.dump(vectorizer, VECTORIZER_PATH)

    from datetime import datetime, timezone

    payload = {
        "best_model_name": best_name,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "dataset_stats": {
            **data_stats,
            "train_size": int(len(y_train)),
            "test_size": int(len(y_test)),
            "vocab_size": int(len(vectorizer.vocabulary_)),
        },
        "models": results,
    }
    METRICS_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"\nSaved best model ({best_name}) to {MODEL_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
