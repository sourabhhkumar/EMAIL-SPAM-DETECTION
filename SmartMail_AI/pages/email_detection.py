"""Real-time single email spam detection page (Streamlit)."""

from __future__ import annotations

from datetime import datetime

import pandas as pd
import streamlit as st

from utils.database import get_setting, save_record
from utils.prediction import predict_email
from utils.validation import analyze_security_indicators

SAMPLES = [
    (
        "winner-notice@claims-promo.xyz",
        "URGENT: You have won $10,000!",
        "Congratulations! You have won $10,000. Click http://bit.ly/claim-now to claim your free prize before midnight.",
    ),
    (
        "alex.patel@company.org",
        "Tomorrow afternoon review",
        "Hey, are we still meeting at 3pm tomorrow to go over the final slide deck? Let me know if you need printed copies.",
    ),
]


def render() -> None:
    st.header("Real-Time Email Detection")
    st.caption(
        "Analyze sender, subject, and message text using the trained TF-IDF classifier "
        "plus supplementary rule-based security indicators."
    )

    if "det_sender" not in st.session_state:
        st.session_state["det_sender"] = ""
    if "det_subject" not in st.session_state:
        st.session_state["det_subject"] = ""
    if "det_body" not in st.session_state:
        st.session_state["det_body"] = ""
    if "det_sample_idx" not in st.session_state:
        st.session_state["det_sample_idx"] = 0

    sender = st.text_input("Sender Address (optional)", key="det_sender", placeholder="e.g. billing@example.com")
    subject = st.text_input("Email Subject (optional)", key="det_subject", placeholder="e.g. Claim your prize")
    body = st.text_area("Email / Message Content", key="det_body", height=180, placeholder="Paste the email text here...")
    save_to_db = st.checkbox("Save analysis to SQLite history", value=True)

    c_analyze, c_sample, c_clear, _ = st.columns([1.4, 1.4, 1, 3])
    analyze_clicked = c_analyze.button("Analyze Email", type="primary")
    if c_sample.button("Sample Email"):
        idx = st.session_state["det_sample_idx"] % len(SAMPLES)
        st.session_state["det_sender"], st.session_state["det_subject"], st.session_state["det_body"] = SAMPLES[idx]
        st.session_state["det_sample_idx"] = idx + 1
        st.rerun()
    if c_clear.button("Clear"):
        st.session_state["det_sender"] = ""
        st.session_state["det_subject"] = ""
        st.session_state["det_body"] = ""
        st.rerun()

    if analyze_clicked:
        if not subject.strip() and not body.strip():
            st.warning("Please enter an email subject or message content before analyzing.")
            return
        try:
            with st.spinner("Running TF-IDF vectorization and model inference..."):
                result = predict_email(subject, body)
                sec_report = analyze_security_indicators(subject, body, sender)
        except FileNotFoundError as exc:
            st.error(str(exc))
            return

        threshold = float(get_setting("spam_threshold", "0.5"))
        spam_prob = float(result["spam_probability"])
        effective_pred = "SPAM" if spam_prob >= threshold else "HAM"
        effective_conf = spam_prob if effective_pred == "SPAM" else 1.0 - spam_prob
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        if save_to_db:
            save_record(
                sender=sender,
                subject=subject,
                body=body or subject,
                cleaned_text=result["preprocessing"]["cleaned_text"],
                prediction=effective_pred,
                confidence=effective_conf,
                spam_probability=spam_prob,
                risk_level=result["risk_level"],
                model_used=result["model_used"],
                top_indicators=result["top_indicators"],
                security_categories=[i["category"] for i in sec_report["indicators"]],
                source="single",
            )

        st.divider()
        m1, m2, m3, m4 = st.columns(4)
        m1.metric("Classification", "SPAM" if effective_pred == "SPAM" else "SAFE (HAM)")
        m2.metric("Model Confidence", f"{effective_conf * 100:.1f}%")
        m3.metric("Risk Level", result["risk_level"])
        m4.metric("Threshold Applied", f"{threshold * 100:.0f}%")

        st.caption(f"Detection timestamp: {ts} · Model: {result['model_used']}")
        st.write(result["explanation"])

        if effective_pred == "HAM":
            st.info(
                "A SAFE (HAM) prediction is probabilistic and does not guarantee a message is free of threats. "
                "Verify sender authenticity and links independently."
            )

        if result["suspicious_indicators"]:
            st.write("Top spam-weighted indicators:", ", ".join(result["suspicious_indicators"]))

        if result["top_indicators"]:
            st.subheader("Feature Contributions")
            st.dataframe(pd.DataFrame(result["top_indicators"]), use_container_width=True, hide_index=True)

        st.subheader("Supplementary Rule-Based Security Indicators")
        if sec_report["sender_warning"]:
            st.warning(sec_report["sender_warning"])
        if not sec_report["indicators"]:
            st.success("No rule-based phishing or suspicious URL patterns matched.")
        else:
            for item in sec_report["indicators"]:
                with st.expander(f"{item['category']} ({item['severity']} severity)", expanded=True):
                    st.write("Matched:", ", ".join(item["matched_phrases"]))
                    st.caption(item["guidance"])


if __name__ == "__main__":
    render()
