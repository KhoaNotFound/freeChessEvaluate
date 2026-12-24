import { useEffect, useRef } from 'react'
import type { EvalMap } from '../hooks/useAnalysis'
import type { NavAction, NavState } from '../hooks/useGameNavigation'
import { GRADES, gradeMove } from '../lib/classify'
import type { Book } from '../lib/openings'
import type { MoveNode } from '../lib/pgn'

interface Props {
  state: NavState
  evals: EvalMap
  book: Book
  dispatch: (a: NavAction) => void
}

export function MoveList({ state, evals, book, dispatch }: Props) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Chỉ cuộn khung danh sách, không cuộn cả trang.
    const el = box.current?.querySelector<HTMLElement>('.current')
    if (el && box.current) box.current.scrollTop = el.offsetTop - box.current.clientHeight / 2
  }, [state])

  const render = (m: MoveNode, i: number, previous: MoveNode | undefined, current: boolean, onClick: () => void) => {
    const grade = gradeMove(m, evals, book, previous)
    const number = m.before.split(' ')[5]
    return (
      <span key={i} className="move-cell">
        {(m.color === 'w' || i === 0) && <span className="muted">{number}{m.color === 'w' ? '.' : '…'}</span>}
        <button className={`move ${current ? 'current' : ''}`} onClick={onClick}>
          {m.san}
          {grade && <i className={`mark ${grade}`} title={GRADES[grade].label}>{GRADES[grade].symbol}</i>}
        </button>
      </span>
    )
  }

  const inBranch = state.branch.length > 0
  return (
    <div className="moves" ref={box}>
      {state.main.map((m, i) => render(m, i, state.main[i - 1], !inBranch && state.ply === i + 1, () => dispatch({ type: 'goto', ply: i + 1 })))}
      {inBranch && (
        <div className="branch">
          <strong>Đi thử:</strong>
          {state.branch.map((m, i) => render(m, i, state.branch[i - 1] ?? state.main[state.ply - 1], state.branchPly === i + 1, () => dispatch({ type: 'gotoBranch', ply: i + 1 })))}
        </div>
      )}
    </div>
  )
}
