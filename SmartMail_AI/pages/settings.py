"""Settings page for SmartMail AI (Streamlit)."""

from __future__ import annotations

import streamlit as st

from config import DATASET_PATH, DB_PATH, METRICS_PATH, MODEL_PATH
from utils.database import (
    clear_history,
    export_history_csv,
    get_setting,
    get_summary_stats,
    reset_settings,
    set_setting,
)


def render() -> None:
    st.header("Settings")
    st.caption("Persistent SQLite preferences, model threshold control, database export, and reset tools.")

    st.subheader("Appearance")
    current_theme = st.session_state.get("smartmail_theme", get_setting("theme", "Dark"))
    selected_theme = st.radio(
        "Interface Theme",
        options=["Dark", "Light"],
        index=0 if current_theme == "Dark" else 1,
        horizontal=True,
    )
    if selected_theme != current_theme:
        st.session_state["smartmail_theme"] = selected_theme
        set_setting("theme", selected_theme)
        st.rerun()

    st.divider()
    st.subheader("Prediction Decision Threshold")
    saved_thresh = float(get_setting("spam_threshold", "0.5"))
    new_thresh = st.slider(
        "Minimum spam probability to classify a message as SPAM",
        min_value=0.20,
        max_value=0.90,
        value=min(0.90, max(0.20, saved_thresh)),
        step=0.05,
    )
    if st.button("Save Threshold"):
        set_setting("spam_threshold", f"{new_thresh:.2f}")
        st.success(f"Threshold saved persistently to {new_thresh * 100:.0f}%.")

    st.divider()
    st.subheader("Storage, Artifacts & Application Info")
    st.code(
        f"Application: SmartMail AI v2.0.0\n"
        f"Dataset:     {DATASET_PATH} ({'Found' if DATASET_PATH.exists() else 'Missing'})\n"
        f"Model:       {MODEL_PATH} ({'Ready' if MODEL_PATH.exists() else 'Missing'})\n"
        f"Metrics:     {METRICS_PATH} ({'Found' if METRICS_PATH.exists() else 'Missing'})\n"
        f"Database:    {DB_PATH}",
        language="text",
    )

    stats = get_summary_stats()
    st.write(f"Records currently stored in SQLite: **{stats['total']:,}**")

    st.download_button(
        "Export Database Records (CSV)",
        data=export_history_csv(),
        file_name="smartmail_database.csv",
        mime="text/csv",
    )

    st.divider()
    c_hist, c_set = st.columns(2)
    with c_hist:
        confirm = st.checkbox("Confirm permanent deletion of all history records")
        if st.button("Reset Detection History", disabled=not confirm):
            removed = clear_history()
            st.success(f"Removed {removed} record(s) from SQLite history.")
            st.rerun()
    with c_set:
        confirm_set = st.checkbox("Confirm resetting settings to defaults")
        if st.button("Reset Settings", disabled=not confirm_set):
            reset_settings()
            st.session_state["smartmail_theme"] = "Dark"
            st.success("Settings restored to defaults (Dark theme, 50% threshold).")
            st.rerun()


if __name__ == "__main__":
    render()
