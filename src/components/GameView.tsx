import { useEffect, useMemo, useRef, useState } from 'react'
import { useAnalysis } from '../hooks/useAnalysis'
import { useGameNavigation } from '../hooks/useGameNavigation'
import { EVAL_VERSION, gradeMove } from '../lib/classify'
import { loadBook, openingName, type Book } from '../lib/openings'
import { resultText, uciToSan, type ParsedGame } from '../lib/pgn'
import { saveAnalysis, type StoredGame } from '../lib/supabase'
import { Board } from './Board'
import { Controls } from './Controls'
import { EvalBar } from './EvalBar'
import { MoveList } from './MoveList'
import { ReviewPanel } from './ReviewPanel'

export function GameView({ stored, game }: { stored: StoredGame; game: ParsedGame }) {
  const { state, dispatch, move, fen } = useGameNavigation(game.moves, game.startFen)
  const [flipped, setFlipped] = useState(false)
  const [bestOn, setBestOn] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [book, setBook] = useState<Book>({})
  useEffect(() => {
    // Thiếu sách khai cuộc thì app vẫn chấm bằng Stockfish như thường.
    loadBook().then(setBook).catch((e) => console.warn('Không tải được sách khai cuộc', e))
  }, [])

  const mainFens = useMemo(() => [game.startFen, ...game.moves.map((m) => m.after)], [game])
  const wanted = useMemo(
    () => [fen, ...(move ? [move.before] : []), ...state.branch.flatMap((m) => [m.before, m.after]), ...mainFens],
    [fen, move, state.branch, mainFens],
  )
  // Kết quả theo cách phân tích cũ thì bỏ qua để phân tích lại.
  const [savedEvals] = useState(() =>
    Object.fromEntries(Object.entries(stored.analysis ?? {}).filter(([, e]) => e.v === EVAL_VERSION)))
  const { evals, error } = useAnalysis(savedEvals, wanted)
  const doneCount = mainFens.filter((f) => evals[f]).length
  const total = mainFens.length

  // Lưu theo từng đợt để đóng trang giữa chừng không mất hết kết quả.
  const saved = useRef(mainFens.filter((f) => savedEvals[f]).length)
  useEffect(() => {
    if (doneCount <= saved.current || (doneCount < total && doneCount - saved.current < 20)) return
    saved.current = doneCount
    saveAnalysis(stored.id, Object.fromEntries(mainFens.filter((f) => evals[f]).map((f) => [f, evals[f]])))
      .then(() => setSaveError(''))
      .catch((e: Error) => setSaveError(e.message))
  }, [doneCount])

  useEffect(() => {
    const keys = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'start', End: 'end' } as const
    const onKey = (e: KeyboardEvent) => {
      const type = keys[e.key as keyof typeof keys]
      if (!type || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      dispatch({ type })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch])

  const inBranch = state.branch.length > 0
  const atMainEnd = !inBranch && state.ply === game.moves.length
  const now = evals[fen]
  const path = [...state.main.slice(0, state.ply), ...state.branch.slice(0, state.branchPly)]
  const grade = move ? gradeMove(move, evals, book, path.at(-2)) : undefined
  const opening = openingName(book, path)
  const [top, bottom] = flipped ? [game.white, game.black] : [game.black, game.white]

  return (
    <main className="game-view">
      <div className="board-side">
        <p className="player">{top}</p>
        <div className="board-row">
          <EvalBar value={now} flipped={flipped} />
          <Board fen={fen} lastMove={move} grade={grade} best={bestOn ? now?.best : undefined} flipped={flipped}
            onMove={(m) => dispatch({ type: 'play', move: m })} />
        </div>
        <p className="player">{bottom}</p>
        <Controls
          atStart={!inBranch && state.ply === 0}
          atEnd={inBranch ? state.branchPly === state.branch.length : atMainEnd}
          bestOn={bestOn} dispatch={dispatch}
          onBest={() => setBestOn((v) => !v)} onFlip={() => setFlipped((v) => !v)}
        />
      </div>
      <div className="info-side">
        {error && <p className="error" role="alert">{error}</p>}
        {saveError && <p className="error" role="alert">Chưa lưu được phân tích. {saveError}</p>}
        {!error && doneCount < total && (
          <label className="progress">Đang phân tích {doneCount}/{total} thế cờ<progress value={doneCount} max={total} /></label>
        )}
        {inBranch && (
          <div className="panel notice">Bạn đang đi thử, ván gốc không đổi.
            <button onClick={() => dispatch({ type: 'leaveBranch' })}>Quay lại ván đấu</button>
          </div>
        )}
        {atMainEnd && <div className="panel notice"><strong>{resultText(game)} ({game.result})</strong><span>{game.termination}</span></div>}
        {bestOn && (
          <div className="panel notice">
            {!now ? 'Đang tìm nước tốt nhất…'
              : now.best ? <span>Nước tốt nhất: <strong>{uciToSan(fen, [now.best])[0]}</strong> <span className="muted">({uciToSan(fen, now.pv).slice(0, 6).join(' ')})</span></span>
              : 'Ván cờ đã kết thúc ở thế này.'}
          </div>
        )}
        <ReviewPanel move={move} grade={grade} opening={opening} before={move ? evals[move.before] : undefined} after={now} />
        <MoveList state={state} evals={evals} book={book} dispatch={dispatch} />
      </div>
    </main>
  )
}
