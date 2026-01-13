import type React from "react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface StatsCardProps {
  title: string
  value: string
  icon: React.ReactNode
  description: string
  variant?: "default" | "destructive" | "success"
}

export function StatsCard({ title, value, icon, description, variant = "default" }: StatsCardProps) {
  return (
    <Card
      className={cn(
        "border-border bg-card",
        variant === "destructive" && "border-destructive/30 bg-destructive/5",
        variant === "success" && "border-success/30 bg-success/5",
      )}
    >
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">{title}</p>
          <div
            className={cn(
              "rounded-md bg-secondary p-1.5",
              variant === "destructive" && "bg-destructive/20 text-destructive",
              variant === "success" && "bg-success/20 text-success",
            )}
          >
            {icon}
          </div>
        </div>
        <div className="mt-2">
          <p
            className={cn(
              "text-2xl font-semibold",
              variant === "destructive" && "text-destructive",
              variant === "success" && "text-success",
            )}
          >
            {value}
          </p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </CardContent>
    </Card>
  )
}
