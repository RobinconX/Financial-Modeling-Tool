import {
  computePerformanceP0,
  computePerformanceP1,
  type PerformanceP0Request,
  type PerformanceP0Result,
  type PerformanceP1Request,
} from './performanceComputeBundle'
import type { TwrResult } from './portfolioPerformanceStats'
import type {
  PerformanceWorkerRequest,
  PerformanceWorkerResponse,
} from '../workers/performanceCompute.worker'

let worker: Worker | null = null
let nextId = 1
const pending = new Map<
  number,
  { resolve: (value: PerformanceWorkerResponse) => void; reject: (reason: Error) => void }
>()

function workerAvailable(): boolean {
  return typeof Worker !== 'undefined'
}

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/performanceCompute.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event: MessageEvent<PerformanceWorkerResponse>) => {
      const entry = pending.get(event.data.id)
      if (!entry) return
      pending.delete(event.data.id)
      if (event.data.kind === 'error') {
        entry.reject(new Error(event.data.message))
        return
      }
      entry.resolve(event.data)
    }
    worker.onerror = () => {
      for (const [, entry] of pending) {
        entry.reject(new Error('performance worker crashed'))
      }
      pending.clear()
      worker?.terminate()
      worker = null
    }
  }
  return worker
}

function postToWorker(
  msg: Omit<PerformanceWorkerRequest, 'id'>,
): Promise<PerformanceWorkerResponse> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject })
    getWorker().postMessage({ ...msg, id } as PerformanceWorkerRequest)
  })
}

export async function runPerformanceP0Async(
  payload: PerformanceP0Request,
): Promise<PerformanceP0Result> {
  if (!workerAvailable()) {
    return computePerformanceP0(payload)
  }
  try {
    const res = await postToWorker({ kind: 'p0', payload })
    if (res.kind !== 'p0') throw new Error('unexpected worker response')
    return res.result
  } catch {
    return computePerformanceP0(payload)
  }
}

export async function runPerformanceP1Async(
  payload: PerformanceP1Request,
): Promise<Record<string, TwrResult>> {
  if (!workerAvailable()) {
    return computePerformanceP1(payload)
  }
  try {
    const res = await postToWorker({ kind: 'p1', payload })
    if (res.kind !== 'p1') throw new Error('unexpected worker response')
    return res.result
  } catch {
    return computePerformanceP1(payload)
  }
}

/** For tests. */
export function terminatePerformanceWorker(): void {
  worker?.terminate()
  worker = null
  pending.clear()
}