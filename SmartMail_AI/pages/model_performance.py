"""Model performance and confusion matrix page (Streamlit)."""

from __future__ import annotations

import json

import pandas as pd
import plotly.express as px
import streamlit as st

from config import METRICS_PATH


def render() -> None:
    st.header("Model Performance")
    st.caption("Held-out stratified test-set metrics across all three trained classifiers.")

    if not METRICS_PATH.exists():
        st.warning("No evaluation metrics found yet. Run `python train_model.py` first.")
        return

    data = json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    ds = data.get("dataset_stats", {})
    models = data.get("models", {})

    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Clean Rows", f"{ds.get('clean_rows', 0):,}")
    c2.metric("Train / Test", f"{ds.get('train_size', 0)} / {ds.get('test_size', 0)}")
    c3.metric("Spam / Ham", f"{ds.get('spam_count', 0)} / {ds.get('ham_count', 0)}")
    c4.metric("TF-IDF Vocab", f"{ds.get('vocab_size', 0):,}")

    st.caption(
        f"Best Model: **{data.get('best_model_name', '—')}** · "
        f"Training Date: **{data.get('trained_at', 'Not recorded')}** · "
        f"Status: **Trained & Ready**"
    )

    summary_rows = [
        {
            "Model": name,
            "Accuracy (%)": round(m["accuracy"] * 100, 2),
            "Precision (%)": round(m["precision"] * 100, 2),
            "Recall (%)": round(m["recall"] * 100, 2),
            "F1 Score (%)": round(m["f1"] * 100, 2),
        }
        for name, m in models.items()
    ]
    st.subheader("Model Comparison")
    st.dataframe(pd.DataFrame(summary_rows), use_container_width=True, hide_index=True)

    selected = st.selectbox("Inspect model", list(models.keys()), index=0)
    cm = models[selected]["confusion_matrix"]
    fig = px.imshow(
        cm,
        text_auto=True,
        x=["Predicted Ham", "Predicted Spam"],
        y=["Actual Ham", "Actual Spam"],
        color_continuous_scale="Blues",
        title=f"Confusion Matrix — {selected}",
    )
    fig.update_layout(paper_bgcolor="rgba(0,0,0,0)", font_color="#e2e8f0")
    st.plotly_chart(fig, use_container_width=True)

    report = models[selected]["classification_report"]
    st.subheader("Classification Report")
    st.dataframe(pd.DataFrame(report).T, use_container_width=True)


if __name__ == "__main__":
    render()
