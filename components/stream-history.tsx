import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { History } from "lucide-react"

interface StreamHistoryProps {
  history: string[]
}

export function StreamHistory({ history }: StreamHistoryProps) {
  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <History className="h-4 w-4" />
          Stream History
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ScrollArea className="h-[400px]">
          {history.length === 0 ? (
            <div className="flex h-20 items-center justify-center text-sm text-muted-foreground">
              Waiting for stream data...
            </div>
          ) : (
            <div className="space-y-2">
              {[...history].reverse().map((message, i) => (
                <div key={i} className="rounded-md bg-secondary/50 px-3 py-2 text-xs font-mono text-muted-foreground">
                  {message}
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
