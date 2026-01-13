# Log Anomaly Detector (ML + Security)

This project detects anomalous behavior in server logs using unsupervised
machine learning.

## Features
- Aggregates traffic per IP per minute
- Detects suspicious behavior using Isolation Forest
- Explains anomalies in human-readable terms
- Streamlit-based UI

## Threat Model
Detects:
- Brute-force login attempts
- Traffic spikes
- Misconfigured or abusive clients

Does NOT detect:
- Encrypted payload attacks
- Low-and-slow attacks without behavioral shifts

## Tech Stack
Python, pandas, scikit-learn, Streamlit

## Future Work
- Real-time ingestion
- Alert routing (Slack/email)
- Hybrid rule + ML detection
