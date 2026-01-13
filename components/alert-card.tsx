import { Badge } from "@/components/ui/badge"
import { AlertTriangle, AlertCircle, Info, Clock, Server, Gauge, FileText, HardDrive } from "lucide-react"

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

interface AlertCardProps {
  alert: Alert
}

export function AlertCard({ alert }: AlertCardProps) {
  const severityConfig = {
    high: {
      icon: AlertTriangle,
      bg: "bg-destructive/10",
      border: "border-destructive/30",
      badge: "bg-destructive text-destructive-foreground",
      iconColor: "text-destructive",
    },
    medium: {
      icon: AlertCircle,
      bg: "bg-warning/10",
      border: "border-warning/30",
      badge: "bg-warning text-warning-foreground",
      iconColor: "text-warning",
    },
    low: {
      icon: Info,
      bg: "bg-chart-1/10",
      border: "border-chart-1/30",
      badge: "bg-chart-1 text-primary-foreground",
      iconColor: "text-chart-1",
    },
  }

  const config = severityConfig[alert.severity]
  const Icon = config.icon

  return (
    <div className={`rounded-lg border ${config.border} ${config.bg} p-4`}>
      <div className="mb-3 flex items-start justify-between">
        <div className="flex items-center gap-2">
          <Icon className={`h-4 w-4 ${config.iconColor}`} />
          <Badge className={config.badge}>{alert.severity.toUpperCase()}</Badge>
          {alert.ruleAnomaly && (
            <Badge variant="secondary" className="bg-primary/10 text-primary">
              RULE
            </Badge>
          )}
          {alert.mlAnomaly && (
            <Badge variant="secondary" className="bg-secondary text-secondary-foreground">
              ML
            </Badge>
          )}
        </div>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Clock className="h-3 w-3" />
          {alert.minute.toLocaleTimeString()}
        </div>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-3 text-sm">
        <div className="flex items-center gap-2">
          <Server className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="font-mono">{alert.ip}</span>
        </div>
        <div className="flex items-center gap-2">
          <Gauge className="h-3.5 w-3.5 text-muted-foreground" />
          <span>{alert.requests} req/min</span>
        </div>
        <div className="flex items-center gap-2">
          <FileText className="h-3.5 w-3.5 text-muted-foreground" />
          <span>{(alert.errorRate * 100).toFixed(1)}% errors</span>
        </div>
        <div className="flex items-center gap-2">
          <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />
          <span>{alert.avgBytes.toFixed(0)} bytes avg</span>
        </div>
      </div>

      {alert.reasons.length > 0 && (
        <div className="rounded-md bg-background/50 p-2.5">
          <p className="mb-1.5 text-xs font-medium text-muted-foreground">Detection Reasoning</p>
          <ul className="space-y-1 text-xs">
            {alert.reasons.map((reason, i) => (
              <li key={i} className="flex items-start gap-1.5">
                <span className="mt-1.5 h-1 w-1 rounded-full bg-muted-foreground" />
                {reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
