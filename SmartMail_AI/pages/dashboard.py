"""Premium cybersecurity SaaS dashboard page for SmartMail AI (Streamlit)."""

from __future__ import annotations

import json
from datetime import datetime

import pandas as pd
import plotly.express as px
import streamlit as st

from config import METRICS_PATH
from utils.database import (
    fetch_history,
    get_spam_distribution,
    get_summary_stats,
    get_time_trends,
    get_today_count,
)

CHART_CONFIG = {
    "displaylogo": False,
    "toImageButtonOptions": {"format": "png", "scale": 2},
}


def _apply_chart_theme(fig: object, is_light: bool) -> None:
    font_color = "#0f172a" if is_light else "#e2e8f0"
    grid_color = "#e2e8f0" if is_light else "#1b2a4a"
    fig.update_layout(
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        font_color=font_color,
        xaxis=dict(gridcolor=grid_color),
        yaxis=dict(gridcolor=grid_color),
        margin=dict(l=12, r=12, t=36, b=16),
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
    )


def render() -> None:
    is_light = st.session_state.get("smartmail_theme", "Dark") == "Light"
    stats = get_summary_stats()
    today_info = get_today_count()
    trends = get_time_trends()
    distribution = get_spam_distribution()

    metrics_data = {}
    if METRICS_PATH.exists():
        metrics_data = json.loads(METRICS_PATH.read_text(encoding="utf-8"))

    best_name = metrics_data.get("best_model_name", "Not trained")
    best_acc = metrics_data.get("models", {}).get(best_name, {}).get("accuracy", 0.0)
    status_label = (
        f"{best_name} · {best_acc * 100:.2f}% held-out test accuracy"
        if best_acc
        else "Run train_model.py to initialize model"
    )
    now_text = datetime.now().strftime("%a, %b %d, %Y · %I:%M %p")

    header_col, btn_col = st.columns([5, 1])
    with header_col:
        st.markdown(
            f"""
            <div class="sm-hero">
              <h1>AI Email Security Dashboard</h1>
              <p>Monitor, Detect and Protect Your Inbox.</p>
              <p style="margin-top:10px;color:#34d399;font-size:0.82rem;font-weight:600;">
                System status: {status_label} &nbsp;·&nbsp; {now_text}
              </p>
            </div>
            """,
            unsafe_allow_html=True,
        )
    with btn_col:
        if st.button("Refresh", use_container_width=True):
            st.rerun()

    # Six KPI Cards backed by actual SQLite / held-out metrics
    c1, c2, c3 = st.columns(3)
    c1.metric("Total Emails Scanned", f"{stats['total']:,}", help="Records stored in SQLite")
    c2.metric("Spam Emails Detected", f"{stats['spam']:,}", help="Flagged as SPAM")
    c3.metric("Safe Emails (Ham)", f"{stats['ham']:,}", help="Classified as HAM")

    c4, c5, c6 = st.columns(3)
    c4.metric(
        "Spam Detection Rate",
        f"{stats['spam_pct']:.1f}%",
        help=f"Avg confidence: {stats['avg_confidence']:.1f}%" if stats["total"] else "No records yet",
    )
    c5.metric(
        "Model Accuracy",
        f"{best_acc * 100:.2f}%" if best_acc else "—",
        help="Held-out stratified test split metric",
    )
    delta_label = f"{today_info['trend_pct']:+.1f}% vs yesterday" if today_info["trend_pct"] is not None else None
    c6.metric("Emails Scanned Today", f"{today_info['today']:,}", delta=delta_label)

    st.divider()

    # A. Daily Email Activity & B. Spam vs Safe Comparison
    r1_left, r1_right = st.columns(2)
    with r1_left:
        st.subheader("Daily Email Activity")
        if not trends["daily"]:
            st.info("No daily scans yet. Analyze an email or upload a CSV batch to populate this bar chart.")
        else:
            daily_df = pd.DataFrame(trends["daily"]).melt(
                id_vars="period",
                value_vars=["total", "spam", "ham"],
                var_name="Category",
                value_name="Count",
            )
            daily_df["Category"] = daily_df["Category"].map(
                {"total": "Scanned", "spam": "Spam", "ham": "Safe (Ham)"}
            )
            fig_daily = px.bar(
                daily_df,
                x="period",
                y="Count",
                color="Category",
                barmode="group",
                text_auto=True,
                color_discrete_map={"Scanned": "#6366F1", "Spam": "#EF4444", "Safe (Ham)": "#10B981"},
                labels={"period": "Date", "Count": "Emails"},
            )
            _apply_chart_theme(fig_daily, is_light)
            st.plotly_chart(fig_daily, use_container_width=True, config=CHART_CONFIG)

    with r1_right:
        st.subheader("Spam vs Safe Comparison")
        if stats["total"] == 0:
            st.info("No detections recorded yet. Scan an email to compare Spam, Safe, and Total counts.")
        else:
            comp_df = pd.DataFrame(
                [
                    {"Category": "Spam Emails", "Count": stats["spam"]},
                    {"Category": "Safe Emails (Ham)", "Count": stats["ham"]},
                    {"Category": "Total Scanned", "Count": stats["total"]},
                ]
            )
            fig_comp = px.bar(
                comp_df,
                x="Category",
                y="Count",
                color="Category",
                text_auto=True,
                color_discrete_map={
                    "Spam Emails": "#EF4444",
                    "Safe Emails (Ham)": "#10B981",
                    "Total Scanned": "#6366F1",
                },
            )
            fig_comp.update_layout(showlegend=False)
            _apply_chart_theme(fig_comp, is_light)
            st.plotly_chart(fig_comp, use_container_width=True, config=CHART_CONFIG)

    # C. Weekly Performance & D. Monthly Analytics
    r2_left, r2_right = st.columns(2)
    with r2_left:
        st.subheader("Weekly Performance")
        if not trends["weekly"]:
            st.info("Weekly grouped bar charts populate as detection history accumulates.")
        else:
            weekly_df = pd.DataFrame(trends["weekly"]).melt(
                id_vars="period",
                value_vars=["total", "spam", "ham"],
                var_name="Category",
                value_name="Count",
            )
            weekly_df["Category"] = weekly_df["Category"].map(
                {"total": "Total", "spam": "Spam", "ham": "Safe (Ham)"}
            )
            fig_weekly = px.bar(
                weekly_df,
                x="period",
                y="Count",
                color="Category",
                barmode="group",
                text_auto=True,
                color_discrete_map={"Total": "#8B5CF6", "Spam": "#EF4444", "Safe (Ham)": "#3B82F6"},
                labels={"period": "Week", "Count": "Emails"},
            )
            _apply_chart_theme(fig_weekly, is_light)
            st.plotly_chart(fig_weekly, use_container_width=True, config=CHART_CONFIG)

    with r2_right:
        st.subheader("Monthly Analytics")
        if not trends["monthly"]:
            st.info("Monthly analytics bars appear once records are stored in SQLite.")
        else:
            monthly_df = pd.DataFrame(trends["monthly"]).melt(
                id_vars="period",
                value_vars=["total", "spam", "ham"],
                var_name="Category",
                value_name="Count",
            )
            monthly_df["Category"] = monthly_df["Category"].map(
                {"total": "Total", "spam": "Spam", "ham": "Safe (Ham)"}
            )
            fig_monthly = px.bar(
                monthly_df,
                x="period",
                y="Count",
                color="Category",
                barmode="group",
                text_auto=True,
                color_discrete_map={"Total": "#6366F1", "Spam": "#EF4444", "Safe (Ham)": "#10B981"},
                labels={"period": "Month", "Count": "Emails"},
            )
            _apply_chart_theme(fig_monthly, is_light)
            st.plotly_chart(fig_monthly, use_container_width=True, config=CHART_CONFIG)

    # Model Comparison + Spam Probability Distribution
    r3_left, r3_right = st.columns(2)
    with r3_left:
        st.subheader("Model Performance Comparison (Held-Out Test)")
        if not metrics_data.get("models"):
            st.info("Run `python train_model.py` to generate held-out test metrics.")
        else:
            rows = []
            for model_name, vals in metrics_data["models"].items():
                for metric in ("accuracy", "precision", "recall", "f1"):
                    rows.append(
                        {
                            "Model": model_name,
                            "Metric": metric.capitalize(),
                            "Score (%)": round(vals[metric] * 100, 2),
                        }
                    )
            fig_bar = px.bar(
                pd.DataFrame(rows),
                x="Model",
                y="Score (%)",
                color="Metric",
                barmode="group",
                text_auto=True,
                color_discrete_sequence=["#3B82F6", "#10B981", "#F59E0B", "#8B5CF6"],
            )
            fig_bar.update_layout(yaxis_range=[75, 100])
            _apply_chart_theme(fig_bar, is_light)
            st.plotly_chart(fig_bar, use_container_width=True, config=CHART_CONFIG)

    with r3_right:
        st.subheader("Spam Probability Distribution")
        if stats["total"] == 0:
            st.info("Probability buckets populate automatically once emails are analyzed.")
        else:
            dist_df = pd.DataFrame(distribution)
            fig_dist = px.bar(
                dist_df,
                x="range",
                y="count",
                color="range",
                text_auto=True,
                color_discrete_sequence=["#10B981", "#3B82F6", "#6366F1", "#F59E0B", "#EF4444"],
            )
            fig_dist.update_layout(showlegend=False, xaxis_title="Spam Probability Band", yaxis_title="Messages")
            _apply_chart_theme(fig_dist, is_light)
            st.plotly_chart(fig_dist, use_container_width=True, config=CHART_CONFIG)

    records = fetch_history(limit=10)
    st.subheader("Recent Detection History")
    if not records:
        st.caption("No saved detection records yet. Visit Email Detection or Bulk Detection to begin.")
    else:
        df = pd.DataFrame(records)
        display_cols = ["created_at", "sender", "subject", "prediction", "confidence", "risk_level", "model_used"]
        st.dataframe(df[display_cols], use_container_width=True, hide_index=True)


if __name__ == "__main__":
    render()
