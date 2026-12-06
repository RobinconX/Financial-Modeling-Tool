import {
  computePerformanceP0,
  computePerformanceP1,
  type PerformanceP0Request,
  type PerformanceP1Request,
} from '../lib/performanceComputeBundle'

export type PerformanceWorkerRequest =
  | { kind: 'p0'; id: number; payload: PerformanceP0Request }
  | { kind: 'p1'; id: number; payload: PerformanceP1Request }

export type PerformanceWorkerResponse =
  | { kind: 'p0'; id: number; result: ReturnType<typeof computePerformanceP0> }
  | { kind: 'p1'; id: number; result: ReturnType<typeof computePerformanceP1> }
  | { kind: 'error'; id: number; message: string }

self.onmessage = (event: MessageEvent<PerformanceWorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.kind === 'p0') {
      const result = computePerformanceP0(msg.payload)
      const response: PerformanceWorkerResponse = { kind: 'p0', id: msg.id, result }
      self.postMessage(response)
      return
    }
    const result = computePerformanceP1(msg.payload)
    const response: PerformanceWorkerResponse = { kind: 'p1', id: msg.id, result }
    self.postMessage(response)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'performance worker failed'
    const response: PerformanceWorkerResponse = { kind: 'error', id: msg.id, message }
    self.postMessage(response)
  }
}