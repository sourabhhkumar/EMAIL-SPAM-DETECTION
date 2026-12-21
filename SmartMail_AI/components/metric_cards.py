"""Metric card helpers for SmartMail AI dashboard."""

from __future__ import annotations

import streamlit as st


def render_kpi_row(
    total: int,
    spam: int,
    ham: int,
    spam_pct: float,
    accuracy_pct: float | None,
    latest_label: str,
) -> None:
    c1, c2, c3 = st.columns(3)
    c1.metric("Total Emails Analyzed", f"{total:,}")
    c2.metric("Spam Emails Detected", f"{spam:,}")
    c3.metric("Legitimate Emails", f"{ham:,}")

    c4, c5, c6 = st.columns(3)
    c4.metric("Spam Detection Rate", f"{spam_pct:.1f}%")
    c5.metric("Model Accuracy (Test Split)", f"{accuracy_pct:.2f}%" if accuracy_pct is not None else "—")
    c6.metric("Latest Detection Status", latest_label)
