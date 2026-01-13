type LogEntryPayload = {
  timestamp: string
  ip: string
  endpoint: string
  status: number
  bytes: number
}

type Subscriber = (batch: LogEntryPayload[]) => void

const subscribers = new Set<Subscriber>()

export function subscribe(callback: Subscriber): () => void {
  subscribers.add(callback)
  return () => {
    subscribers.delete(callback)
  }
}

export function broadcast(batch: LogEntryPayload[]): void {
  for (const callback of subscribers) {
    callback(batch)
  }
}
