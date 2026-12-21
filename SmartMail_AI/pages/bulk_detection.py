"""Bulk CSV email classification page (Streamlit)."""

from __future__ import annotations

import pandas as pd
import streamlit as st

from config import SUBJECT_CANDIDATES, TEXT_CANDIDATES
from utils.database import save_record
from utils.prediction import predict_email


def _find_col(cols: list[str], candidates: tuple[str, ...]) -> str | None:
    lower_map = {c.strip().lower(): c for c in cols}
    for cand in candidates:
        if cand in lower_map:
            return lower_map[cand]
    return None


def render() -> None:
    st.header("Bulk Email Detection")
    st.caption("Upload a CSV with a text/message/email column (and optional subject) for batch scoring.")

    uploaded = st.file_uploader("Upload CSV file", type=["csv"])
    save_batch = st.checkbox("Save classified batch to SQLite history", value=True)

    if uploaded is None:
        return

    try:
        df = pd.read_csv(uploaded)
    except Exception as exc:
        st.error(f"Could not read CSV file: {exc}")
        return

    text_col = _find_col(list(df.columns), TEXT_CANDIDATES)
    subject_col = _find_col(list(df.columns), SUBJECT_CANDIDATES)
    if not text_col and not subject_col:
        st.error(
            f"Missing email content column. Found columns: {list(df.columns)}. "
            "Include a column named text, message, email, or body."
        )
        return

    if st.button("Classify Uploaded Emails", type="primary"):
        rows = []
        with st.spinner("Scoring rows..."):
            for _, row in df.iterrows():
                subj = str(row[subject_col]) if subject_col and pd.notna(row[subject_col]) else ""
                body = str(row[text_col]) if text_col and pd.notna(row[text_col]) else ""
                if not subj.strip() and not body.strip():
                    continue
                res = predict_email(subj, body)
                if save_batch:
                    save_record(
                        subject=subj,
                        body=body or subj,
                        cleaned_text=res["preprocessing"]["cleaned_text"],
                        prediction=res["prediction"],
                        confidence=res["confidence"],
                        spam_probability=res["spam_probability"],
                        risk_level=res["risk_level"],
                        model_used=res["model_used"],
                        top_indicators=res["top_indicators"],
                        source="bulk",
                    )
                rows.append(
                    {
                        "subject": subj,
                        "text": body,
                        "prediction": res["prediction"],
                        "confidence_pct": round(res["confidence"] * 100, 2),
                        "spam_prob_pct": round(res["spam_probability"] * 100, 2),
                        "risk_level": res["risk_level"],
                        "indicators": "; ".join(res["suspicious_indicators"]),
                    }
                )

        if not rows:
            st.warning("No non-empty email rows were found in the uploaded CSV.")
            return

        out_df = pd.DataFrame(rows)
        st.session_state["smartmail_bulk_df"] = out_df

    out_df = st.session_state.get("smartmail_bulk_df")
    if out_df is not None:
        spam_count = int((out_df["prediction"] == "SPAM").sum())
        ham_count = int((out_df["prediction"] == "HAM").sum())

        c1, c2, c3 = st.columns(3)
        c1.metric("Total Processed", f"{len(out_df):,}")
        c2.metric("Spam", f"{spam_count:,}")
        c3.metric("Ham", f"{ham_count:,}")

        label_filter = st.radio("Filter results", ["ALL", "SPAM", "HAM"], horizontal=True)
        filtered = out_df if label_filter == "ALL" else out_df[out_df["prediction"] == label_filter]
        st.dataframe(filtered, use_container_width=True, hide_index=True)

        st.download_button(
            label="Download Analyzed Results (CSV)",
            data=out_df.to_csv(index=False).encode("utf-8"),
            file_name="smartmail_bulk_results.csv",
            mime="text/csv",
        )


if __name__ == "__main__":
    render()
