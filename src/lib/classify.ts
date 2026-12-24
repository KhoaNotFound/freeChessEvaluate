import { Chess } from 'chess.js'
import { isBookMove, type Book } from './openings'
import type { MoveNode } from './pgn'

/** Mọi điểm số đều nhìn từ phía Trắng. */
export interface Eval {
  cp?: number
  mate?: number
  over?: '1-0' | '0-1' | '1/2-1/2'
  best?: string
  pv: string[]
  depth: number
}

export type Grade = 'book' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

export const GRADES: Record<Grade, { label: string; symbol: string }> = {
  book: { label: 'Sách giáo khoa', symbol: '📖' },
  best: { label: 'Tốt nhất', symbol: '★' },
  excellent: { label: 'Rất tốt', symbol: '✓✓' },
  good: { label: 'Tốt', symbol: '✓' },
  inaccuracy: { label: 'Thiếu chính xác', symbol: '?!' },
  mistake: { label: 'Sai lầm', symbol: '?' },
  blunder: { label: 'Sai lầm nghiêm trọng', symbol: '??' },
}

export function terminalEval(fen: string): Eval | null {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return { over: chess.turn() === 'w' ? '0-1' : '1-0', pv: [], depth: 0 }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { over: '1/2-1/2', pv: [], depth: 0 }
  return null
}

/** Tỉ lệ thắng ước tính của Trắng, 0–100 (công thức mở của Lichess). */
export function whiteWinPercent(e: Eval): number {
  if (e.over) return e.over === '1-0' ? 100 : e.over === '0-1' ? 0 : 50
  if (e.mate !== undefined) return e.mate > 0 ? 100 : 0
  return 100 / (1 + Math.exp(-0.00368208 * (e.cp ?? 0)))
}

export function winLoss(move: MoveNode, before: Eval, after: Eval): number {
  const change = whiteWinPercent(before) - whiteWinPercent(after)
  return Math.max(0, move.color === 'w' ? change : -change)
}

export function classify(move: MoveNode, before: Eval, after: Eval): Grade {
  if (move.uci === before.best) return 'best'
  // Mọi nước chiếu hết đều là nước tốt nhất, kể cả khi engine chọn nước chiếu hết khác.
  if (after.over === (move.color === 'w' ? '1-0' : '0-1')) return 'best'
  const loss = winLoss(move, before, after)
  if (loss < 2) return 'excellent'
  if (loss < 5) return 'good'
  if (loss < 10) return 'inaccuracy'
  if (loss < 20) return 'mistake'
  return 'blunder'
}

/** Nước khai cuộc có trong sách được ưu tiên; còn lại chờ Stockfish chấm xong mới xếp loại. */
export function gradeMove(move: MoveNode, evals: Record<string, Eval>, book: Book): Grade | undefined {
  if (isBookMove(book, move)) return 'book'
  const before = evals[move.before]
  const after = evals[move.after]
  return before && after ? classify(move, before, after) : undefined
}

export function formatEval(e: Eval): string {
  if (e.over) return e.over === '1/2-1/2' ? '½–½' : e.over
  if (e.mate !== undefined) return `${e.mate < 0 ? '−' : ''}M${Math.abs(e.mate)}`
  const pawns = (e.cp ?? 0) / 100
  return `${pawns > 0 ? '+' : pawns < 0 ? '−' : ''}${Math.abs(pawns).toFixed(1)}`
}
