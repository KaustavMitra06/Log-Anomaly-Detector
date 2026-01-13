const ENDPOINTS = [
  "/api/users",
  "/api/products",
  "/api/auth",
  "/api/orders",
  "/api/search",
  "/health",
  "/api/payments",
]

const IPS = [
  "192.168.1.100",
  "192.168.1.101",
  "192.168.1.102",
  "192.168.1.103",
  "10.0.0.50",
  "10.0.0.51",
  "172.16.0.10",
  "172.16.0.11",
  "203.0.113.5",
  "198.51.100.23",
]

const TARGET_URL = process.env.LOG_INGEST_URL || "http://localhost:3000/api/logs"
const BATCH_SIZE = Number(process.env.BATCH_SIZE || 30)
const INTERVAL_MS = Number(process.env.INTERVAL_MS || 3000)

function pick(items) {
  return items[Math.floor(Math.random() * items.length)]
}

function buildBatch() {
  const batch = []
  for (let i = 0; i < BATCH_SIZE; i += 1) {
    const ip = pick(IPS)
    const isAttacker = ip.startsWith("203.") || ip.startsWith("198.")
    const endpoint = isAttacker ? pick(ENDPOINTS.slice(0, 2)) : pick(ENDPOINTS)

    const status = isAttacker
      ? Math.random() > 0.4
        ? Math.random() > 0.5
          ? 401
          : 403
        : 200
      : Math.random() > 0.95
        ? 500
        : Math.random() > 0.9
          ? 404
          : 200

    const bytes = isAttacker ? Math.floor(Math.random() * 100) : Math.floor(Math.random() * 5000) + 500

    batch.push({
      timestamp: new Date().toISOString(),
      ip,
      endpoint,
      status,
      bytes,
    })
  }
  return batch
}

async function sendBatch() {
  const batch = buildBatch()
  const response = await fetch(TARGET_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(batch),
  })

  if (!response.ok) {
    const text = await response.text()
    console.error(`Failed to send logs: ${response.status} ${text}`)
    return
  }

  process.stdout.write(`Sent ${batch.length} logs at ${new Date().toLocaleTimeString()}
`)
}

console.log(`Sending logs to ${TARGET_URL}`)
console.log(`Batch size: ${BATCH_SIZE}, interval: ${INTERVAL_MS}ms`)

sendBatch()
setInterval(sendBatch, INTERVAL_MS)
