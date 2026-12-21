"""Security Insights page — rule-based indicators & SQLite threat trends (Streamlit)."""

from __future__ import annotations

import pandas as pd
import plotly.express as px
import streamlit as st

from utils.database import fetch_history, get_top_spam_indicators
from utils.validation import analyze_security_indicators


def render() -> None:
    st.header("Security Insights")
    st.caption(
        "Supplementary rule-based indicators and SQLite spam token trends — "
        "strictly separated from ML predictions. URLs are inspected passively and never opened."
    )
    st.info(
        "Keyword matching alone never proves an email is malicious, and a HAM result "
        "or zero rule flags does not guarantee safety. Always verify unexpected requests independently."
    )

    top_words = get_top_spam_indicators(limit=12)
    st.subheader("Most Common Suspicious Tokens (SQLite SPAM History)")
    if not top_words:
        st.caption("No spam-weighted token trends yet. Analyze emails to populate real token counts.")
    else:
        fig = px.bar(
            pd.DataFrame(top_words),
            x="count",
            y="word",
            orientation="h",
            text_auto=True,
            color_discrete_sequence=["#EF4444"],
            labels={"count": "Occurrences", "word": "Token"},
        )
        fig.update_layout(paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)", yaxis={"categoryorder": "total ascending"})
        st.plotly_chart(fig, use_container_width=True)

    st.divider()
    st.subheader("Interactive Passive Rule-Based Inspector")
    sender = st.text_input("Sender Address (optional)", placeholder="e.g. security-support@gmail.com")
    subject = st.text_input("Subject (optional)", placeholder="e.g. Urgent payment overdue")
    body = st.text_area("Message Content", height=160, placeholder="Paste text or links to inspect...")

    if st.button("Run Passive Inspection", type="primary"):
        if not sender.strip() and not subject.strip() and not body.strip():
            st.warning("Provide a sender address, subject, or message content.")
        else:
            report = analyze_security_indicators(subject, body, sender)
            st.metric("Rule Categories Matched", report["indicator_count"])
            if report["sender_warning"]:
                st.warning(report["sender_warning"])
            if not report["indicators"]:
                st.success("No rule-based phishing or fraud indicators matched.")
            else:
                for item in report["indicators"]:
                    with st.expander(f"{item['category']} ({item['severity']} severity)", expanded=True):
                        st.write("Matched:", ", ".join(item["matched_phrases"]))
                        st.caption(item["guidance"])

    st.divider()
    c_act, c_rec = st.columns([3, 2])
    with c_act:
        st.subheader("Recent Flagged Activity")
        recent_spam = fetch_history(prediction_filter="SPAM", limit=8)
        if not recent_spam:
            st.caption("No SPAM detections logged yet.")
        else:
            df = pd.DataFrame(recent_spam)
            st.dataframe(df[["created_at", "sender", "subject", "confidence", "risk_level"]], use_container_width=True, hide_index=True)

    with c_rec:
        st.subheader("Security Recommendations")
        st.markdown(
            "- Treat keyword and rule hits as risk signals, not proof of malice.\n"
            "- Verify urgent payment, gift card, or password requests independently.\n"
            "- Never click shortened, IP-based, or unencrypted HTTP links.\n"
            "- Cross-check free webmail addresses claiming official support roles.\n"
            "- Retrain on full email corpora before enterprise deployment."
        )


if __name__ == "__main__":
    render()
