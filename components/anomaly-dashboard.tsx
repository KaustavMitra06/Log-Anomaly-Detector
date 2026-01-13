"use client"

import { useState, useEffect, useRef } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Pause,
  Play,
  Radio,
  Shield,
  TrendingUp,
  Wifi,
} from "lucide-react"
import { AlertCard } from "@/components/alert-card"
import { StatsCard } from "@/components/stats-card"
import { StreamHistory } from "@/components/stream-history"
import { ThemeToggle } from "@/components/theme-toggle"

// Types
interface LogEntry {
  timestamp: Date
  ip: string
  endpoint: string
  status: number
  bytes: number
}

interface LogEntryPayload {
  timestamp: string
  ip: string
  endpoint: string
  status: number
  bytes: number
}

interface AggregatedData {
  ip: string
  minute: Date
  requests: number
  errorRate: number
  uniqueEndpoints: number
  avgBytes: number
  anomaly: number
  mlAnomaly: boolean
  ruleAnomaly: boolean
}

interface Alert {
  ip: string
  minute: Date
  requests: number
  errorRate: number
  uniqueEndpoints: number
  avgBytes: number
  severity: "high" | "medium" | "low"
  severityScore: number
  reasons: string[]
  mlAnomaly: boolean
  ruleAnomaly: boolean
}

// Constants
const WINDOW_MINUTES = 10
const WARMUP_MINUTES = 2
const MIN_TRAIN_GROUPS = 5
const HISTORY_LIMIT = 15
const RULES = {
  highRequests: 60,
  errorRate: 0.5,
  focusedEndpoints: 2,
  minRequestsForFocus: 25,
  smallBytes: 120,
  minRequestsForBytes: 20,
}

type RuleHit = { id: string; reason: string; severity: number }

function evaluateRules(row: AggregatedData): RuleHit[] {
  const hits: RuleHit[] = []

  if (row.requests >= RULES.highRequests) {
    hits.push({
      id: "high-requests",
      reason: `High request volume (${row.requests} req/min)`,
      severity: 2,
    })
  }

  if (row.errorRate >= RULES.errorRate && row.requests >= RULES.minRequestsForBytes) {
    hits.push({
      id: "error-rate",
      reason: `Elevated error rate (${(row.errorRate * 100).toFixed(1)}%)`,
      severity: 2,
    })
  }

  if (row.uniqueEndpoints <= RULES.focusedEndpoints && row.requests >= RULES.minRequestsForFocus) {
    hits.push({
      id: "endpoint-focus",
      reason: `Focused endpoint targeting (${row.uniqueEndpoints} endpoints)`,
      severity: 2,
    })
  }

  if (row.avgBytes <= RULES.smallBytes && row.requests >= RULES.minRequestsForBytes) {
    hits.push({
      id: "small-bytes",
      reason: `Unusually small payloads (${row.avgBytes.toFixed(0)} bytes)`,
      severity: 1,
    })
  }

  return hits
}

// Statistical anomaly detection (Z-score based)
function detectAnomalies(data: AggregatedData[]): AggregatedData[] {
  if (data.length < MIN_TRAIN_GROUPS) {
    return data.map((d) => ({ ...d, mlAnomaly: false }))
  }

  // Calculate means and standard deviations
  const features = ["requests", "errorRate", "uniqueEndpoints", "avgBytes"] as const
  const stats: Record<string, { mean: number; std: number }> = {}

  for (const feature of features) {
    const values = data.map((d) => d[feature])
    const mean = values.reduce((a, b) => a + b, 0) / values.length
    const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length
    const std = Math.sqrt(variance) || 1
    stats[feature] = { mean, std }
  }

  // Calculate anomaly scores (simplified Isolation Forest behavior)
  return data.map((d) => {
    let score = 0

    // High requests (more than 2 std above mean)
    if (d.requests > stats.requests.mean + 2 * stats.requests.std) score += 2
    // High error rate
    if (d.errorRate > stats.errorRate.mean + 2 * stats.errorRate.std && d.errorRate > 0.2) score += 2
    // Low endpoint diversity with high requests (focused attack)
    if (d.uniqueEndpoints < stats.uniqueEndpoints.mean - stats.uniqueEndpoints.std && d.requests > stats.requests.mean)
      score += 2
    // Small payloads (potential probe)
    if (d.avgBytes < stats.avgBytes.mean - 1.5 * stats.avgBytes.std) score += 1

    return { ...d, mlAnomaly: score >= 3 }
  })
}

export function AnomalyDashboard() {
  const [isRunning, setIsRunning] = useState(true)
  const [buffer, setBuffer] = useState<LogEntry[]>([])
  const [history, setHistory] = useState<string[]>([])
  const [aggregatedData, setAggregatedData] = useState<AggregatedData[]>([])
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [warmupProgress, setWarmupProgress] = useState(0)
  const [isWarmupReady, setIsWarmupReady] = useState(false)
  const [totalIngested, setTotalIngested] = useState(0)
  const [lastBatchAt, setLastBatchAt] = useState<Date | null>(null)
  const eventSourceRef = useRef<EventSource | null>(null)

  // Live stream via SSE
  useEffect(() => {
    if (!isRunning) {
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
        eventSourceRef.current = null
      }
      return
    }

    const eventSource = new EventSource("/api/stream")
    eventSourceRef.current = eventSource

    eventSource.onmessage = (event) => {
      const payload = JSON.parse(event.data) as LogEntryPayload[]
      if (payload.length === 0) return

      const newLogs: LogEntry[] = payload.map((entry) => ({
        ...entry,
        timestamp: new Date(entry.timestamp),
      }))

      setLastBatchAt(new Date())
      setTotalIngested((prev) => prev + newLogs.length)
      setHistory((prev) => [
        ...prev.slice(-HISTORY_LIMIT + 1),
        `Received ${newLogs.length} logs at ${new Date().toLocaleTimeString()}`,
      ])

      setBuffer((prev) => {
        const combined = [...prev, ...newLogs]
        if (combined.length === 0) return combined
        const lastTimestamp = combined[combined.length - 1].timestamp
        const cutoff = new Date(lastTimestamp)
        cutoff.setMinutes(cutoff.getMinutes() - WINDOW_MINUTES)
        return combined.filter((log) => log.timestamp >= cutoff)
      })
    }

    eventSource.onerror = () => {
      eventSource.close()
      eventSourceRef.current = null
    }

    return () => {
      eventSource.close()
      eventSourceRef.current = null
    }
  }, [isRunning])

  // Aggregate and detect anomalies when buffer changes
  useEffect(() => {
    if (buffer.length === 0) return

    // Group by IP and minute
    const groups = new Map<string, LogEntry[]>()
    buffer.forEach((log) => {
      const minute = new Date(log.timestamp)
      minute.setSeconds(0, 0)
      const key = `${log.ip}-${minute.toISOString()}`
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(log)
    })

    // Aggregate features
    const aggregated: AggregatedData[] = Array.from(groups.entries()).map(([key, logs]) => {
      const [ip] = key.split("-")
      const minute = new Date(logs[0].timestamp)
      minute.setSeconds(0, 0)

      const uniqueEndpoints = new Set(logs.map((l) => l.endpoint)).size
      const errorCount = logs.filter((l) => l.status >= 400).length

      return {
        ip,
        minute,
        requests: logs.length,
        errorRate: errorCount / logs.length,
        uniqueEndpoints,
        avgBytes: logs.reduce((a, b) => a + b.bytes, 0) / logs.length,
        anomaly: 1,
        mlAnomaly: false,
        ruleAnomaly: false,
      }
    })

    // Check warmup
    const bufferSpan =
      buffer.length > 0 ? (buffer[buffer.length - 1].timestamp.getTime() - buffer[0].timestamp.getTime()) / 60000 : 0
    const warmupReady = bufferSpan >= WARMUP_MINUTES && aggregated.length >= MIN_TRAIN_GROUPS
    setWarmupProgress(Math.min((bufferSpan / WARMUP_MINUTES) * 100, 100))
    setIsWarmupReady(warmupReady)

    // Run anomaly detection
    const withMl = warmupReady
      ? detectAnomalies(aggregated)
      : aggregated.map((row) => ({ ...row, mlAnomaly: false }))
    const withRules = withMl.map((row) => {
      const ruleHits = evaluateRules(row)
      return {
        ...row,
        ruleAnomaly: ruleHits.length > 0,
      }
    })
    const combined = withRules.map((row) => ({
      ...row,
      anomaly: row.mlAnomaly || row.ruleAnomaly ? -1 : 1,
    }))
    setAggregatedData(combined)

    // Process alerts
    const anomalies = combined.filter((d) => d.anomaly === -1)
    const baseline = combined.filter((d) => d.anomaly !== -1)
    const baselineOrAll = baseline.length > 0 ? baseline : combined

    const requestsAvg = baselineOrAll.reduce((a, b) => a + b.requests, 0) / baselineOrAll.length
    const errorAvg = baselineOrAll.reduce((a, b) => a + b.errorRate, 0) / baselineOrAll.length
    const endpointsAvg = baselineOrAll.reduce((a, b) => a + b.uniqueEndpoints, 0) / baselineOrAll.length
    const bytesAvg = baselineOrAll.reduce((a, b) => a + b.avgBytes, 0) / baselineOrAll.length

    const newAlerts: Alert[] = anomalies
      .map((row) => {
        const reasons: string[] = []
        let severityScore = 0
        const ruleHits = evaluateRules(row)
        if (ruleHits.length > 0) {
          ruleHits.forEach((hit) => {
            reasons.push(`Rule: ${hit.reason}`)
            severityScore += hit.severity
          })
        }

        if (row.requests > requestsAvg * 3) {
          reasons.push(`Excessive requests (${row.requests} vs avg ${requestsAvg.toFixed(1)})`)
          severityScore += 2
        } else if (row.requests > requestsAvg * 2) {
          reasons.push(`Elevated requests (${row.requests} vs avg ${requestsAvg.toFixed(1)})`)
          severityScore += 1
        }

        if (row.errorRate > errorAvg * 4 && row.errorRate > 0.5) {
          reasons.push(
            `Severe error rate (${(row.errorRate * 100).toFixed(1)}% vs avg ${(errorAvg * 100).toFixed(1)}%)`,
          )
          severityScore += 2
        } else if (row.errorRate > errorAvg * 3 && row.errorRate > 0.3) {
          reasons.push(
            `High error rate (${(row.errorRate * 100).toFixed(1)}% vs avg ${(errorAvg * 100).toFixed(1)}%)`,
          )
          severityScore += 1
        }

        if (row.uniqueEndpoints < endpointsAvg * 0.3 && row.requests > requestsAvg) {
          reasons.push(`Narrow endpoint targeting (${row.uniqueEndpoints} unique vs avg ${endpointsAvg.toFixed(1)})`)
          severityScore += 2
        } else if (row.uniqueEndpoints < endpointsAvg * 0.5 && row.requests > requestsAvg) {
          reasons.push(`Focused endpoint targeting (${row.uniqueEndpoints} unique vs avg ${endpointsAvg.toFixed(1)})`)
          severityScore += 1
        }

        if (row.avgBytes < bytesAvg * 0.2) {
          reasons.push(`Unusually small payloads (${row.avgBytes.toFixed(0)} bytes vs avg ${bytesAvg.toFixed(0)})`)
          severityScore += 2
        } else if (row.avgBytes < bytesAvg * 0.3) {
          reasons.push(`Smaller payloads (${row.avgBytes.toFixed(0)} bytes vs avg ${bytesAvg.toFixed(0)})`)
          severityScore += 1
        }

        if (row.mlAnomaly && reasons.length === 0) {
          reasons.push("ML: behavior deviates from baseline")
          severityScore += 1
        }

        const severity: "high" | "medium" | "low" =
          severityScore >= 4 ? "high" : severityScore >= 2 ? "medium" : "low"

        return {
          ...row,
          severity,
          severityScore,
          reasons,
          mlAnomaly: row.mlAnomaly,
          ruleAnomaly: row.ruleAnomaly,
        }
      })
      .sort((a, b) => {
        const severityRank = { high: 0, medium: 1, low: 2 }
        return severityRank[a.severity] - severityRank[b.severity] || b.requests - a.requests
      })

    setAlerts(newAlerts)
  }, [buffer])

  const totalLogs = buffer.length
  const lastEventTime = buffer.length > 0 ? buffer[buffer.length - 1].timestamp : null
  const lastBatchTime = lastBatchAt ? lastBatchAt.toLocaleTimeString() : "?"
  const anomalyCount = alerts.length
  const highSeverityCount = alerts.filter((a) => a.severity === "high").length

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary">
              <Shield className="h-5 w-5 text-foreground" />
            </div>
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Log Anomaly Detector</h1>
              <p className="text-sm text-muted-foreground">Real-time threat detection with ML</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Badge
              variant={isRunning ? "default" : "secondary"}
              className={`gap-1.5 px-3 py-1 ${isRunning ? "bg-success text-success-foreground" : ""}`}
            >
              {isRunning ? (
                <>
                  <Radio className="h-3 w-3 animate-pulse" />
                  Streaming
                </>
              ) : (
                <>
                  <Pause className="h-3 w-3" />
                  Stopped
                </>
              )}
            </Badge>
            <Button
              variant={isRunning ? "secondary" : "default"}
              size="sm"
              onClick={() => setIsRunning(!isRunning)}
              className="gap-2"
            >
              {isRunning ? (
                <>
                  <Pause className="h-4 w-4" />
                  Stop Stream
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Start Stream
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatsCard
            title="Logs in Window"
            value={totalLogs.toLocaleString()}
            icon={<Activity className="h-4 w-4" />}
            description={`${WINDOW_MINUTES} min rolling window`}
          />
          <StatsCard
            title="Active IPs"
            value={new Set(buffer.map((l) => l.ip)).size.toString()}
            icon={<Wifi className="h-4 w-4" />}
            description="Unique sources"
          />
          <StatsCard
            title="Ingested Logs"
            value={totalIngested.toLocaleString()}
            icon={<Database className="h-4 w-4" />}
            description="Total processed so far"
          />
          <StatsCard
            title="Last Event"
            value={lastEventTime ? lastEventTime.toLocaleTimeString() : "?"}
            icon={<Clock className="h-4 w-4" />}
            description={`Last batch at ${lastBatchTime}`}
          />
          <StatsCard
            title="Anomalies"
            value={anomalyCount.toString()}
            icon={<AlertTriangle className="h-4 w-4" />}
            description={`${highSeverityCount} high severity`}
            variant={highSeverityCount > 0 ? "destructive" : "default"}
          />
          <StatsCard
            title="Detection Status"
            value={isWarmupReady ? "Active" : "Warming Up"}
            icon={isWarmupReady ? <CheckCircle2 className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}
            description={isWarmupReady ? "Baseline established" : `${warmupProgress.toFixed(0)}% complete`}
            variant={isWarmupReady ? "success" : "default"}
          />
        </div>

        {/* Main Content */}
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Alerts Panel */}
          <div className="lg:col-span-2">
            <Card className="border-border bg-card">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="h-4 w-4" />
                  Live Alerts
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[400px] pr-4">
                  {!isWarmupReady && (
                    <div className="mb-3 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                      Baseline warm-up in progress. ML scoring is limited; rule-based alerts are still active.
                    </div>
                  )}
                  {alerts.length === 0 ? (
                    !isWarmupReady ? (
                      <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-border">
                        <div className="text-center">
                          <TrendingUp className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
                          <p className="text-sm font-medium">Building Baseline</p>
                          <p className="text-xs text-muted-foreground">
                            {warmupProgress.toFixed(0)}% of {WARMUP_MINUTES} minutes warmup
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-success/30 bg-success/5">
                        <div className="text-center">
                          <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-success" />
                          <p className="text-sm font-medium text-success">No Anomalies Detected</p>
                          <p className="text-xs text-muted-foreground">All traffic appears normal</p>
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="space-y-3">
                      {alerts.map((alert, i) => (
                        <AlertCard key={`${alert.ip}-${alert.minute.toISOString()}-${i}`} alert={alert} />
                      ))}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </div>

          {/* Stream History */}
          <div>
            <StreamHistory history={history} />
          </div>
        </div>

        {/* Aggregated Data Table */}
        <Card className="border-border bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Aggregated Results</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="text-muted-foreground">IP Address</TableHead>
                    <TableHead className="text-muted-foreground">Time</TableHead>
                    <TableHead className="text-right text-muted-foreground">Requests</TableHead>
                    <TableHead className="text-right text-muted-foreground">Error Rate</TableHead>
                    <TableHead className="text-right text-muted-foreground">Endpoints</TableHead>
                    <TableHead className="text-right text-muted-foreground">Avg Bytes</TableHead>
                    <TableHead className="text-center text-muted-foreground">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {aggregatedData.slice(0, 10).map((row, i) => (
                    <TableRow key={`${row.ip}-${row.minute.toISOString()}-${i}`}>
                      <TableCell className="font-mono text-sm">{row.ip}</TableCell>
                      <TableCell className="text-muted-foreground">{row.minute.toLocaleTimeString()}</TableCell>
                      <TableCell className="text-right">{row.requests}</TableCell>
                      <TableCell className="text-right">{(row.errorRate * 100).toFixed(1)}%</TableCell>
                      <TableCell className="text-right">{row.uniqueEndpoints}</TableCell>
                      <TableCell className="text-right">{row.avgBytes.toFixed(0)}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={row.anomaly === -1 ? "destructive" : "secondary"} className="text-xs">
                          {row.anomaly === -1 ? "Anomaly" : "Normal"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
