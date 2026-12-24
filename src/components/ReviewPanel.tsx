import { useEffect, useState } from 'react'
import { formatEval, GRADES, winLoss, type Eval, type Grade } from '../lib/classify'
import { uciToSan, type MoveNode } from '../lib/pgn'
import { findComment, requestComment, supabase } from '../lib/supabase'

const score = ({ cp, mate, over }: Eval) =>
  over ? { cp: 0, ...(over !== '1/2-1/2' && { cp: undefined, mate: 0 }) } : { cp, mate }

interface Props {
  move: MoveNode | null
  grade?: Grade
  opening: string
  before?: Eval
  after?: Eval
}

export function ReviewPanel({ move, grade, opening, before, after }: Props) {
  const [comments, setComments] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState<{ key: string; text: string } | null>(null)
  const key = move ? `${move.before}|${move.uci}` : ''

  useEffect(() => {
    if (!move || comments[key]) return
    let alive = true
    findComment(move.before, move.uci)
      .then((text) => alive && text && setComments((c) => ({ ...c, [key]: text })))
      .catch((e: Error) => alive && setError({ key, text: e.message }))
    return () => { alive = false }
  }, [key])

  if (!move) return <section className="panel review"><p className="muted">Bấm “Nước sau” để bắt đầu xem ván cờ, hoặc kéo quân để đi thử.</p></section>
  if (!before || !after || !grade) return <section className="panel review"><h2>{move.san}</h2><p className="muted">Stockfish đang phân tích nước này…</p></section>

  const loss = winLoss(move, before, after)
  const bestLine = uciToSan(move.before, before.pv.length ? before.pv : before.best ? [before.best] : [])

  async function comment() {
    if (!move || !before?.best || !after || !grade) return
    setBusy(key)
    setError(null)
    try {
      const text = await requestComment({
        fenBefore: move.before, move: move.uci, before: score(before), after: score(after),
        best: before.best, pv: before.pv, reply: after.pv,
      })
      setComments((c) => ({ ...c, [key]: text }))
    } catch (e) {
      setError({ key, text: (e as Error).message })
    } finally {
      setBusy('')
    }
  }

  return (
    <section className="panel review" aria-live="polite">
      <h2>{move.san} <span className={`badge ${grade}`}>{GRADES[grade].symbol} {GRADES[grade].label}</span></h2>
      <p>
        {move.color === 'w' ? 'Trắng' : 'Đen'} vừa đi. Điểm: {formatEval(before)} → {formatEval(after)}
        {loss >= 2 && `, giảm khoảng ${Math.round(loss)}% cơ hội thắng`}.
      </p>
      {opening && <p>Khai cuộc: <strong>{opening}</strong></p>}
      {move.uci !== before.best && grade !== 'book' && bestLine.length > 0 && <p>Nên đi <strong>{bestLine[0]}</strong> <span className="muted">({bestLine.slice(0, 6).join(' ')})</span></p>}
      {comments[key]
        ? <blockquote>{comments[key].split('\n').map((line, i) => {
            const colon = line.indexOf(':') + 1
            return <p key={i}><strong>{line.slice(0, colon)}</strong>{line.slice(colon)}</p>
          })}</blockquote>
        : <button className="primary" disabled={!!busy || !supabase} onClick={comment}>{busy === key ? 'Đang viết lời bình…' : 'Bình luận'}</button>}
      {!supabase && <p className="muted">Lời bình AI cần kết nối Supabase.</p>}
      {error?.key === key && <p className="error" role="alert">{error.text}</p>}
    </section>
  )
}
