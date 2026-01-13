export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { broadcast } from "@/lib/log-stream"

type LogEntryPayload = {
  timestamp: string
  ip: string
  endpoint: string
  status: number
  bytes: number
}

function normalizeEntry(entry: Partial<LogEntryPayload>): LogEntryPayload | null {
  if (!entry.ip || !entry.endpoint || typeof entry.status !== "number" || typeof entry.bytes !== "number") {
    return null
  }

  const timestamp = entry.timestamp ? new Date(entry.timestamp) : new Date()
  if (Number.isNaN(timestamp.getTime())) {
    return null
  }

  return {
    timestamp: timestamp.toISOString(),
    ip: String(entry.ip),
    endpoint: String(entry.endpoint),
    status: entry.status,
    bytes: entry.bytes,
  }
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    })
  }

  const entries = Array.isArray(body) ? body : [body]
  const normalized: LogEntryPayload[] = []

  for (const entry of entries) {
    const cleaned = normalizeEntry(entry as Partial<LogEntryPayload>)
    if (cleaned) {
      normalized.push(cleaned)
    }
  }

  if (normalized.length > 0) {
    broadcast(normalized)
  }

  return new Response(JSON.stringify({ accepted: normalized.length }), {
    status: 202,
    headers: { "Content-Type": "application/json" },
  })
}
