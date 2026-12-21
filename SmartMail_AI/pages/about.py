"""About Project page for SmartMail AI (Streamlit)."""

from __future__ import annotations

import json

import streamlit as st

from config import METRICS_PATH


def render() -> None:
    st.markdown(
        """
        <div class="sm-hero">
          <h1>SmartMail AI</h1>
          <p>Intelligent Email Security. Smarter Digital Protection.</p>
        </div>
        """,
        unsafe_allow_html=True,
    )

    st.write(
        "SmartMail AI combines Natural Language Processing, TF-IDF vectorization, and three "
        "supervised machine learning classifiers to detect spam and legitimate emails with "
        "transparent feature-level explanations."
    )

    c1, c2, c3 = st.columns(3)
    with c1:
        st.subheader("Leak-Free ML Pipeline")
        st.write(
            "Deduplication and stratified 80/20 splitting happen strictly before TF-IDF fitting. "
            "Multinomial Naive Bayes, Logistic Regression, and Linear SVM are evaluated honestly "
            "on the untouched test set."
        )
    with c2:
        st.subheader("SQLite Persistence")
        st.write(
            "All single scans and saved bulk CSV classifications are stored locally in "
            "`database/history.db` using parameterized SQL queries."
        )
    with c3:
        st.subheader("Explainable Output")
        st.write(
            "Predictions surface exact TF-IDF × coefficient (or Naive Bayes log-odds) feature "
            "contributions rather than static hardcoded keyword rules."
        )

    if METRICS_PATH.exists():
        data = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
        best = data.get("best_model_name", "—")
        ds = data.get("dataset_stats", {})
        st.divider()
        st.subheader("Current Training Summary")
        st.write(f"**Best Model:** {best}")
        st.write(f"**Unique Clean Rows:** {ds.get('clean_rows', 0):,}")
        st.write(f"**Train / Test Split:** {ds.get('train_size', 0):,} / {ds.get('test_size', 0):,}")
        st.write(f"**Vocabulary Size:** {ds.get('vocab_size', 0):,}")


if __name__ == "__main__":
    render()
