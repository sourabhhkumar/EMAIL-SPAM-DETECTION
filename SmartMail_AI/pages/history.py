"""Detection history management page backed by SQLite (Streamlit)."""

from __future__ import annotations

import pandas as pd
import streamlit as st

from utils.database import clear_history, delete_record, export_history_csv, fetch_history


def render() -> None:
    st.header("Detection History")
    st.caption("Search, filter by classification or date, inspect details, export CSV, and manage SQLite records.")

    c_search, c_pred, c_sort = st.columns([3, 1, 1])
    search = c_search.text_input("Search sender, subject, body, or model")
    pred_filter = c_pred.selectbox("Result", ["ALL", "SPAM", "HAM"])
    sort_label = c_sort.selectbox("Sort", ["Newest first", "Oldest first"])
    sort_order = "oldest" if sort_label == "Oldest first" else "newest"

    c_from, c_to, c_export = st.columns([1.5, 1.5, 2])
    from_date = c_from.text_input("From date (YYYY-MM-DD)", placeholder="2026-01-01")
    to_date = c_to.text_input("To date (YYYY-MM-DD)", placeholder="2026-12-31")
    csv_data = export_history_csv()
    c_export.write("")
    c_export.download_button(
        "Export History CSV",
        data=csv_data,
        file_name="smartmail_history.csv",
        mime="text/csv",
        use_container_width=True,
    )

    records = fetch_history(
        search=search,
        prediction_filter=pred_filter,
        from_date=from_date,
        to_date=to_date,
        sort_order=sort_order,
        limit=300,
    )
    if not records:
        st.info("No history records match your filters yet.")
        return

    df = pd.DataFrame(records)
    cols = ["id", "created_at", "sender", "subject", "prediction", "confidence", "risk_level", "model_used", "source"]
    st.dataframe(df[cols], use_container_width=True, hide_index=True)

    st.subheader("Inspect Individual Record")
    id_options = [int(r["id"]) for r in records]
    selected_id = st.selectbox("Select record ID to view details", id_options)
    selected_rec = next((r for r in records if int(r["id"]) == selected_id), None)
    if selected_rec:
        with st.expander(f"Record #{selected_rec['id']} — {selected_rec['prediction']}", expanded=True):
            st.write("**Sender:**", selected_rec.get("sender") or "—")
            st.write("**Subject:**", selected_rec.get("subject") or "—")
            st.write("**Message:**", selected_rec.get("body") or "—")
            cats = selected_rec.get("security_categories") or []
            if cats:
                st.write("**Rule-Based Indicators:**", ", ".join(cats))

    st.divider()
    col_del_id, col_del_btn, col_clear = st.columns([2, 1, 2])
    record_to_delete = col_del_id.number_input("Record ID to delete", min_value=1, step=1)
    if col_del_btn.button("Delete Record"):
        if delete_record(int(record_to_delete)):
            st.success(f"Deleted record #{int(record_to_delete)}.")
            st.rerun()
        else:
            st.warning(f"Record #{int(record_to_delete)} was not found.")

    confirm_clear = col_clear.checkbox("Confirm clear all history")
    if col_clear.button("Clear All History", disabled=not confirm_clear):
        count = clear_history()
        st.success(f"Removed {count} record(s) from SQLite history.")
        st.rerun()


if __name__ == "__main__":
    render()
