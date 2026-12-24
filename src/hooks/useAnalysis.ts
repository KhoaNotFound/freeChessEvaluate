import { useEffect, useRef, useState } from 'react'
import type { Eval } from '../lib/classify'
import { Engine } from '../lib/engine'

export type EvalMap = Record<string, Eval>

/** Phân tích lần lượt các FEN trong `wanted`, theo đúng thứ tự ưu tiên. */
export function useAnalysis(initial: EvalMap, wanted: string[]) {
  const [evals, setEvals] = useState(initial)
  const [error, setError] = useState('')
  const done = useRef(initial)
  const queue = useRef(wanted)
  const wake = useRef(() => {})

  useEffect(() => {
    queue.current = wanted
    wake.current()
  }, [wanted])

  useEffect(() => {
    let alive = true
    const engine = new Engine()
    void (async () => {
      while (alive) {
        const fen = queue.current.find((f) => !done.current[f])
        if (!fen) {
          await new Promise<void>((r) => (wake.current = r))
          continue
        }
        const result = await engine.analyse(fen)
        if (!alive) return
        done.current = { ...done.current, [fen]: result }
        setEvals(done.current)
      }
    })().catch((e: Error) => alive && setError(e.message))
    return () => {
      alive = false
      wake.current()
      engine.dispose()
    }
  }, [])

  return { evals, error }
}
