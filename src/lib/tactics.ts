import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { MoveNode } from './pgn'

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
const step = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })

/** Quân bên `color` hơn đối phương bao nhiêu (tính bằng tốt). */
export function balance(chess: Chess, color: Color): number {
  let sum = 0
  for (const p of chess.board().flat()) if (p && p.type !== 'k') sum += p.color === color ? VALUE[p.type] : -VALUE[p.type]
  return sum
}

/** Lời/lỗ quân của `color` theo biến chính, chỉ chốt ở chỗ chuỗi ăn quân đã dừng. */
export function materialSwing(fen: string, pv: string[], color: Color): number {
  const chess = new Chess(fen)
  const start = balance(chess, color)
  let settled = 0
  for (let i = 0; i < pv.length; i++) {
    try { chess.move(step(pv[i])) } catch { break }
    const next = pv[i + 1]
    if (next && !chess.get(next.slice(2, 4) as Square)) settled = balance(chess, color) - start
  }
  return settled
}

/** Bên đang tới lượt ăn ở `square` thì lời bao nhiêu sau khi đổi quân qua lại. */
function exchangeGain(chess: Chess, square: Square): number {
  const target = chess.get(square)
  if (!target) return 0
  const attackers = chess.attackers(square, chess.turn())
    .sort((a, b) => VALUE[chess.get(a)!.type] - VALUE[chess.get(b)!.type])
  for (const from of attackers) {
    try { chess.move({ from, to: square, promotion: 'q' }) } catch { continue } // quân bị ghim
    const gain = VALUE[target.type] - exchangeGain(chess, square)
    chess.undo()
    return Math.max(0, gain)
  }
  return 0
}

/** Số điểm quân ăn được ngay bằng nước này (tính cả phong cấp). */
export const capturedBy = (move: MoveNode) =>
  balance(new Chess(move.after), move.color) - balance(new Chess(move.before), move.color)

/** Nước đi chấp nhận để đối phương ăn lời từ 2 điểm quân trở lên. */
export function isSacrifice(move: MoveNode): boolean {
  const after = new Chess(move.after)
  let offered = 0
  for (const p of after.board().flat()) {
    if (p && p.color === move.color && p.type !== 'p' && p.type !== 'k') offered = Math.max(offered, exchangeGain(after, p.square))
  }
  return offered - capturedBy(move) >= 2
}

const mobility = (fen: string, color: Color) => {
  const parts = fen.split(' ')
  parts[1] = color
  parts[3] = '-'
  return new Chess(parts.join(' ')).moves().length
}

/** Nước làm thế cờ năng động hơn: chiếu, ăn quân, nhập thành, hoặc quân có thêm nhiều nước đi. */
export function improvesPosition(move: MoveNode): boolean {
  if (/[x+#=]|O-O/.test(move.san)) return true
  return mobility(move.after, move.color) > mobility(move.before, move.color)
}

/** Ăn lại quân vừa bị ăn, hoặc ăn quân không được bảo vệ: đúng nhưng hiển nhiên. */
export function isObviousCapture(move: MoveNode, previous?: MoveNode): boolean {
  if (!move.san.includes('x')) return false
  const square = move.uci.slice(2, 4) as Square
  if (previous?.san.includes('x') && previous.uci.slice(2, 4) === square) return true
  return new Chess(move.after).attackers(square, other(move.color)).length === 0
}

export const replyCount = (fen: string) => new Chess(fen).moves().length
