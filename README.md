# Log Anomaly Detector (ML + Security)

This project detects anomalous behavior in server logs using unsupervised
machine learning and a real-time web dashboard.

## Features
- Real-time dashboard with live alerts and warm-up status
- HTTP log ingestion with server-sent events (SSE) streaming
- Aggregates traffic per IP per minute
- Detects suspicious behavior with baseline heuristics
- Explains anomalies in human-readable terms

## Threat Model
Detects:
- Brute-force login attempts
- Traffic spikes
- Misconfigured or abusive clients

Does NOT detect:
- Encrypted payload attacks
- Low-and-slow attacks without behavioral shifts

## Tech Stack
Next.js (App Router), React, Tailwind, SSE (Node.js runtime)

## Getting Started
1) Install dependencies:
   - `npm install`
2) Start the app:
   - `npm run dev`
3) Send logs:
   - `npm run send-logs`

## HTTP Ingestion
Send logs to `POST /api/logs` as JSON.

Single entry example:
```json
{
  "timestamp": "2025-01-01T12:00:00.000Z",
  "ip": "203.0.113.5",
  "endpoint": "/api/auth",
  "status": 401,
  "bytes": 52
}
```

Batch example:
```json
[
  {
    "timestamp": "2025-01-01T12:00:00.000Z",
    "ip": "203.0.113.5",
    "endpoint": "/api/auth",
    "status": 401,
    "bytes": 52
  },
  {
    "timestamp": "2025-01-01T12:00:02.000Z",
    "ip": "192.168.1.101",
    "endpoint": "/api/orders",
    "status": 200,
    "bytes": 2600
  }
]
```

## Future Work
- Alert routing (Slack/email)
- Hybrid rule + ML detection
