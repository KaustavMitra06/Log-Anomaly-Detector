# Log Anomaly Detector (ML + Security)

This project detects anomalous behavior in server logs using hybrid
rule-based heuristics and lightweight ML scoring, plus a real-time web
dashboard.

## Features
- Real-time dashboard with live alerts and warm-up status
- HTTP log ingestion with server-sent events (SSE) streaming
- Hybrid detection: rule-based checks + ML baseline scoring
- Aggregates traffic per IP per minute
- Explains anomalies with rule/ML reasoning and severity badges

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

## Workflow
1) Install dependencies:
   - `npm install`
2) Start the app:
   - `npm run dev`
3) Send logs (demo stream):
   - `npm run send-logs`
4) Watch the dashboard update in real time.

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

## Log Sender Tuning
The `send-logs` script can be tuned via environment variables:

- `BATCH_SIZE`: number of logs per batch (default: `30`)
- `INTERVAL_MS`: time between batches in milliseconds (default: `3000`)

Example:
```powershell
$env:BATCH_SIZE=50
$env:INTERVAL_MS=2000
npm run send-logs
```

## Future Work
- Persist baselines so warm-up survives restarts
- Alert routing (Slack/email/webhooks)
- Storage for historical logs and anomaly review
- Source adapters (file tailing, Kafka, cloud log streams)
- Model evaluation harness with labeled datasets
