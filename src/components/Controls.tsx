import type { NavAction } from '../hooks/useGameNavigation'

interface Props {
  atStart: boolean
  atEnd: boolean
  bestOn: boolean
  dispatch: (a: NavAction) => void
  onBest: () => void
  onFlip: () => void
}

export function Controls({ atStart, atEnd, bestOn, dispatch, onBest, onFlip }: Props) {
  return (
    <div className="controls">
      <button onClick={() => dispatch({ type: 'start' })} disabled={atStart}>« Đầu ván</button>
      <button onClick={() => dispatch({ type: 'prev' })} disabled={atStart}>◀ Nước trước</button>
      <button onClick={() => dispatch({ type: 'next' })} disabled={atEnd}>Nước sau ▶</button>
      <button onClick={() => dispatch({ type: 'end' })}>Cuối ván »</button>
      <button className={bestOn ? 'primary' : ''} aria-pressed={bestOn} onClick={onBest}>★ Best</button>
      <button onClick={onFlip}>⇅ Lật bàn cờ</button>
    </div>
  )
}
