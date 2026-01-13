export const runtime = "nodejs"
export const dynamic = "force-dynamic"

import { subscribe } from "@/lib/log-stream"

export async function GET() {
  const encoder = new TextEncoder()
  let unsubscribe: (() => void) | null = null
  let keepalive: ReturnType<typeof setInterval> | null = null

  const stream = new ReadableStream({
    start(controller) {
      const send = (batch: unknown) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(batch)}\n\n`))
      }

      unsubscribe = subscribe(send)
      keepalive = setInterval(() => {
        controller.enqueue(encoder.encode(`: keepalive ${Date.now()}\n\n`))
      }, 15000)

      controller.enqueue(encoder.encode(": stream ready\n\n"))
    },
    cancel() {
      if (unsubscribe) {
        unsubscribe()
      }
      if (keepalive) {
        clearInterval(keepalive)
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  })
}
