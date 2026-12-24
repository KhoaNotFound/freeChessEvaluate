import { useEffect, useRef, useState } from 'react'
import type { Eval } from '../lib/classify'
import { Engine, engineCount } from '../lib/engine'

export type EvalMap = Record<string, Eval>

/** Phân tích các FEN trong `wanted` theo thứ tự ưu tiên, chia cho nhiều engine chạy song song. */
export function useAnalysis(initial: EvalMap, wanted: string[]) {
  const [evals, setEvals] = useState(initial)
  const [error, setError] = useState('')
  const done = useRef(initial)
  const queue = useRef(wanted)
  const wakeAll = useRef(() => {})

  useEffect(() => {
    queue.current = wanted
    wakeAll.current()
  }, [wanted])

  useEffect(() => {
    let alive = true
    let running = engineCount()
    const engines: Engine[] = []
    const busy = new Set<string>()
    let sleepers: (() => void)[] = []
    wakeAll.current = () => {
      const list = sleepers
      sleepers = []
      list.forEach((wake) => wake())
    }

    async function work() {
      let engine: Engine | undefined
      while (alive) {
        const fen = queue.current.find((f) => !done.current[f] && !busy.has(f))
        if (!fen) {
          await new Promise<void>((wake) => sleepers.push(wake))
          continue
        }
        busy.add(fen)
        try {
          // Chỉ tạo engine khi có việc: mở lại ván đã phân tích xong thì không tốn gì.
          if (!engine) engines.push((engine = new Engine()))
          const result = await engine.analyse(fen)
          if (!alive) return
          done.current = { ...done.current, [fen]: result }
          setEvals(done.current)
        } finally {
          busy.delete(fen)
        }
      }
    }

    const start = () =>
      void work().catch((e: Error) => {
        // Một engine hỏng (ví dụ thiếu bộ nhớ) thì các engine còn lại làm nốt phần của nó.
        if (--running === 0 && alive) setError(e.message)
        wakeAll.current()
      })
    for (let i = running; i > 0; i--) start()

    return () => {
      alive = false
      wakeAll.current()
      engines.forEach((e) => e.dispose())
    }
  }, [])

  return { evals, error }
}
