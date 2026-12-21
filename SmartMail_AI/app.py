"""SmartMail AI — Streamlit main application entrypoint."""

from __future__ import annotations

from datetime import datetime

import streamlit as st

from config import CSS_PATH, MODEL_PATH
from pages import (
    about,
    bulk_detection,
    dashboard,
    email_detection,
    history,
    model_performance,
    security_insights,
    settings,
)
from utils.database import init_db

st.set_page_config(
    page_title="SmartMail AI — Intelligent Email Security",
    page_icon="🛡️",
    layout="wide",
    initial_sidebar_state="expanded",
)


def inject_css(is_light: bool) -> None:
    if CSS_PATH.exists():
        css = CSS_PATH.read_text(encoding="utf-8")
        st.markdown(f"<style>{css}</style>", unsafe_allow_html=True)
    if is_light:
        st.markdown(
            "<style>.stApp{background:#f4f7fc!important;color:#0f172a!important;}"
            ".sm-hero{background:linear-gradient(135deg,#ffffff,#eff6ff,#eef2ff)!important;border-color:#cbd5e1!important;}"
            ".sm-hero h1{color:#0f172a!important;}.sm-hero p{color:#475569!important;}"
            ".sm-topbar,div[data-testid='stMetric']{background:#ffffff!important;border-color:#e2e8f0!important;color:#0f172a!important;}"
            "</style>",
            unsafe_allow_html=True,
        )


def main() -> None:
    init_db()
    if "smartmail_theme" not in st.session_state:
        st.session_state["smartmail_theme"] = "Dark"

    is_light = st.session_state["smartmail_theme"] == "Light"
    inject_css(is_light)

    with st.sidebar:
        st.title("SmartMail AI")
        st.caption("Intelligent Email Security. Smarter Decisions.")
        st.divider()
        page = st.radio(
            "Navigation",
            options=[
                "Dashboard",
                "Email Detection",
                "Bulk Detection",
                "Detection History",
                "Model Performance",
                "Security Insights",
                "Settings",
                "About Project",
            ],
            label_visibility="collapsed",
        )
        st.divider()
        theme_choice = st.toggle("Light mode", value=is_light)
        desired_theme = "Light" if theme_choice else "Dark"
        if desired_theme != st.session_state["smartmail_theme"]:
            st.session_state["smartmail_theme"] = desired_theme
            st.rerun()
        st.caption("SQLite storage · Real TF-IDF + ML pipeline")

    today = datetime.now().strftime("%a, %b %d, %Y")
    model_status = "Model ready" if MODEL_PATH.exists() else "Run train_model.py"
    st.markdown(
        f"""
        <div class="sm-topbar">
          <div><strong>SmartMail AI</strong> &nbsp;/&nbsp; {page}</div>
          <div>{today} &nbsp;·&nbsp; {model_status}</div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    if page == "Dashboard":
        dashboard.render()
    elif page == "Email Detection":
        email_detection.render()
    elif page == "Bulk Detection":
        bulk_detection.render()
    elif page == "Detection History":
        history.render()
    elif page == "Model Performance":
        model_performance.render()
    elif page == "Security Insights":
        security_insights.render()
    elif page == "Settings":
        settings.render()
    elif page == "About Project":
        about.render()


if __name__ == "__main__":
    main()
