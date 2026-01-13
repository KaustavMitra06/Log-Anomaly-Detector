import streamlit as st
import pandas as pd
import time
from datetime import datetime
from sklearn.ensemble import IsolationForest

st.set_page_config(page_title="Real-Time Log Anomaly Detector", layout="wide")
st.title("Real-Time Log Anomaly Detector")

st.markdown(
    """
<style>
:root {
    --bg: #f6f5f1;
    --card: #ffffff;
    --ink: #1f2a37;
    --muted: #5b6b7a;
    --accent: #0f3d3e;
    --border: #e3e1da;
    --shadow: rgba(16, 24, 40, 0.08);
}

html, body {
    background-color: var(--bg);
    color: var(--ink);
    font-family: "Cambria", "Georgia", "Times New Roman", serif;
}

[data-testid="stAppViewContainer"] {
    background: var(--bg);
}

[data-testid="stHeader"] {
    background: rgba(246, 245, 241, 0.85);
    border-bottom: 1px solid var(--border);
}

.block-container {
    padding-top: 1.25rem;
    padding-bottom: 2rem;
}

.stMarkdown, .stCaption, .stText, label, p {
    color: var(--ink);
}

.stCaption {
    color: var(--muted);
}

[data-testid="stExpander"] > details {
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--card);
    box-shadow: 0 10px 18px var(--shadow);
    padding: 0.35rem 0.75rem;
}

[data-testid="stExpander"] summary {
    font-weight: 700;
    color: var(--ink);
}

.status-pill {
    display: inline-block;
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    font-size: 0.8rem;
    font-weight: 700;
    border: 1px solid transparent;
    text-transform: uppercase;
    letter-spacing: 0.03em;
}

.status-running {
    color: #14532d;
    background: #e6f4ea;
    border-color: #c2e4ce;
}

.status-paused {
    color: #7a4a00;
    background: #fff4d6;
    border-color: #ffe3a6;
}

.stButton > button {
    background: var(--accent);
    color: #ffffff;
    border: none;
    border-radius: 10px;
    padding: 0.5rem 1rem;
    font-weight: 700;
}

.stButton > button:hover {
    background: #24483e;
}

[data-testid="stDataFrame"] {
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
}
</style>
    """,
    unsafe_allow_html=True
)

REFRESH_SECONDS = 5
WINDOW_MINUTES = 10
WARMUP_MINUTES = 5
MIN_TRAIN_GROUPS = 10
BATCH_SIZE = 50
HISTORY_LIMIT = 20


@st.cache_data
def load_logs():
    df = pd.read_csv("logs.csv")
    df["timestamp"] = pd.to_datetime(df["timestamp"])
    return df.sort_values("timestamp")


logs = load_logs()

if "cursor" not in st.session_state:
    st.session_state.cursor = 0

if "history" not in st.session_state:
    st.session_state.history = []

if "buffer" not in st.session_state:
    st.session_state.buffer = pd.DataFrame(columns=logs.columns)

if "is_running" not in st.session_state:
    st.session_state.is_running = True


def toggle_stream():
    st.session_state.is_running = not st.session_state.is_running


status_text = "Streaming" if st.session_state.is_running else "Stopped"
status_class = "status-running" if st.session_state.is_running else "status-paused"

col_title, col_status, col_button = st.columns([3, 1, 1])
with col_title:
    st.markdown("### Stream Control")
    st.caption("Windowed anomaly detection with explainable alerts.")
with col_status:
    st.markdown(
        f'<span class="status-pill {status_class}">{status_text}</span>',
        unsafe_allow_html=True
    )
with col_button:
    if st.button(
        "Stop Stream" if st.session_state.is_running else "Start Stream",
        on_click=toggle_stream
    ):
        pass

st.divider()

# simulate log stream
new_logs = pd.DataFrame(columns=logs.columns)
if st.session_state.is_running:
    new_logs = logs.iloc[
        st.session_state.cursor : st.session_state.cursor + BATCH_SIZE
    ]
    st.session_state.cursor += BATCH_SIZE

    if new_logs.empty:
        st.info("End of log stream reached.")
        st.session_state.is_running = False
    else:
        current_time = datetime.now().strftime("%H:%M:%S")
        log_message = (
            f"Received {len(new_logs)} new log events at {current_time}"
        )
        st.session_state.history.append(log_message)
        # Keep only last N entries
        if len(st.session_state.history) > HISTORY_LIMIT:
            st.session_state.history = st.session_state.history[-HISTORY_LIMIT:]
else:
    st.caption("Stream stopped.")

with st.expander("Stream History", expanded=True):
    for message in reversed(st.session_state.history):
        st.write(message)

# rolling buffer
if st.session_state.is_running and not new_logs.empty:
    st.session_state.buffer = pd.concat(
        [st.session_state.buffer, new_logs],
        ignore_index=True
    )

buffer = st.session_state.buffer
if buffer.empty:
    st.info("Waiting for logs to build a baseline.")
else:
    # rolling time window
    cutoff = buffer["timestamp"].max() - pd.Timedelta(minutes=WINDOW_MINUTES)
    buffer = buffer[buffer["timestamp"] >= cutoff]
    st.session_state.buffer = buffer

    buffer = buffer.copy()
    buffer["minute"] = buffer["timestamp"].dt.floor("min")

    # feature aggregation
    agg = buffer.groupby(["ip", "minute"]).agg(
        requests=("endpoint", "count"),
        error_rate=("status", lambda x: (x >= 400).mean()),
        unique_endpoints=("endpoint", "nunique"),
        avg_bytes=("bytes", "mean")
    ).reset_index()

    features = agg[[
        "requests",
        "error_rate",
        "unique_endpoints",
        "avg_bytes"
    ]]

    buffer_span = buffer["timestamp"].max() - buffer["timestamp"].min()
    warmup_ready = (
        buffer_span >= pd.Timedelta(minutes=WARMUP_MINUTES)
        and len(agg) >= MIN_TRAIN_GROUPS
    )

    if warmup_ready:
        model = IsolationForest(
            n_estimators=200,
            contamination=0.05,
            random_state=42
        )
        agg["anomaly"] = model.fit_predict(features)
    else:
        agg["anomaly"] = 1

    with st.expander("Live Alerts", expanded=True):
        if not warmup_ready:
            warmup_minutes = buffer_span.total_seconds() / 60
            st.info(
                "Baseline warm-up in progress "
                f"({warmup_minutes:.1f} / {WARMUP_MINUTES} minutes)."
            )

        alerts = agg[agg["anomaly"] == -1].sort_values(
            by="requests", ascending=False
        )

        if alerts.empty:
            st.success("No anomalies detected in current window.")
        else:
            baseline = agg[agg["anomaly"] != -1]
            if baseline.empty:
                baseline = agg

            requests_avg = baseline["requests"].mean()
            error_avg = baseline["error_rate"].mean()
            endpoints_avg = baseline["unique_endpoints"].mean()
            bytes_avg = baseline["avg_bytes"].mean()

            alert_details = []
            for _, row in alerts.iterrows():
                # Calculate detailed reasoning
                reasons = []
                severity_score = 0

                if row["requests"] > requests_avg * 3:
                    reasons.append(
                        f"Excessive requests ({int(row['requests'])} vs avg "
                        f"{requests_avg:.1f})"
                    )
                    severity_score += 2
                elif row["requests"] > requests_avg * 2:
                    reasons.append(
                        f"Elevated requests ({int(row['requests'])} vs avg "
                        f"{requests_avg:.1f})"
                    )
                    severity_score += 1

                if row["error_rate"] > error_avg * 4 and row["error_rate"] > 0.5:
                    reasons.append(
                        f"Severe error rate ({row['error_rate']:.1%} vs avg "
                        f"{error_avg:.1%})"
                    )
                    severity_score += 2
                elif row["error_rate"] > error_avg * 3 and row["error_rate"] > 0.3:
                    reasons.append(
                        f"High error rate ({row['error_rate']:.1%} vs avg "
                        f"{error_avg:.1%})"
                    )
                    severity_score += 1

                if (
                    row["unique_endpoints"] < endpoints_avg * 0.3
                    and row["requests"] > requests_avg
                ):
                    reasons.append(
                        "Narrow endpoint targeting "
                        f"({int(row['unique_endpoints'])} unique vs avg "
                        f"{endpoints_avg:.1f})"
                    )
                    severity_score += 2
                elif (
                    row["unique_endpoints"] < endpoints_avg * 0.5
                    and row["requests"] > requests_avg
                ):
                    reasons.append(
                        "Focused endpoint targeting "
                        f"({int(row['unique_endpoints'])} unique vs avg "
                        f"{endpoints_avg:.1f})"
                    )
                    severity_score += 1

                if row["avg_bytes"] < bytes_avg * 0.2:
                    reasons.append(
                        "Unusually small payloads "
                        f"({int(row['avg_bytes'])} bytes vs avg {bytes_avg:.0f})"
                    )
                    severity_score += 2
                elif row["avg_bytes"] < bytes_avg * 0.3:
                    reasons.append(
                        "Smaller payloads "
                        f"({int(row['avg_bytes'])} bytes vs avg {bytes_avg:.0f})"
                    )
                    severity_score += 1

                if severity_score >= 4:
                    severity = "high"
                elif severity_score >= 2:
                    severity = "medium"
                else:
                    severity = "low"

                alert_details.append({
                    "row": row,
                    "severity": severity,
                    "severity_score": severity_score,
                    "reasons": reasons
                })

            severity_rank = {"high": 0, "medium": 1, "low": 2}
            alert_details.sort(
                key=lambda x: (
                    severity_rank[x["severity"]],
                    -int(x["row"]["requests"])
                )
            )

            for detail in alert_details:
                row = detail["row"]
                severity = detail["severity"]
                reasons = detail["reasons"]
                reason_text = (
                    "\n".join(reasons)
                    if reasons
                    else "Behavior deviates from recent baseline"
                )

                alert_box = {
                    "low": st.info,
                    "medium": st.warning,
                    "high": st.error
                }[severity]

                alert_box(
                    f"""
**Severity:** {severity.upper()}  
**IP:** {row['ip']}  
**Time:** {row['minute']}  
**Requests/min:** {int(row['requests'])}  
**Error rate:** {row['error_rate']:.1%}  
**Unique endpoints:** {int(row['unique_endpoints'])}  
**Avg bytes:** {int(row['avg_bytes'])}

**Reasoning:**
{reason_text}
"""
                )

    with st.expander("Aggregated Results", expanded=False):
        st.dataframe(agg)

if st.session_state.is_running:
    time.sleep(REFRESH_SECONDS)
    st.rerun()
