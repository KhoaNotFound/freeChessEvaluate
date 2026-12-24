import { Chess } from 'chess.js'
import { isBookMove, type Book } from './openings'
import type { MoveNode } from './pgn'
import { capturedBy, improvesPosition, isObviousCapture, isSacrifice, materialSwing, replyCount } from './tactics'

/** Tăng số này khi dữ liệu phân tích đổi, để ván đã lưu được phân tích lại. */
export const EVAL_VERSION = 2

/** Mọi điểm số đều nhìn từ phía Trắng. */
export interface Eval {
  cp?: number
  mate?: number
  over?: '1-0' | '0-1' | '1/2-1/2'
  best?: string
  /** Điểm của nước tốt thứ nhì, để biết nước tốt nhất có phải nước duy nhất không. */
  second?: { cp?: number; mate?: number }
  pv: string[]
  depth: number
  v?: number
}

export type Grade = 'book' | 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'mistake' | 'miss' | 'blunder'

export const GRADES: Record<Grade, { label: string; symbol: string }> = {
  book: { label: 'Sách giáo khoa', symbol: '📖' },
  brilliant: { label: 'Thiên tài', symbol: '!!' },
  great: { label: 'Tuyệt vời', symbol: '!' },
  best: { label: 'Tốt nhất', symbol: '★' },
  excellent: { label: 'Rất tốt', symbol: '✓✓' },
  good: { label: 'Tốt', symbol: '✓' },
  mistake: { label: 'Sai lầm', symbol: '!?' },
  miss: { label: 'Bỏ lỡ cơ hội', symbol: '✗' },
  blunder: { label: 'Sai lầm nghiêm trọng', symbol: '??' },
}

export function terminalEval(fen: string): Eval | null {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return { over: chess.turn() === 'w' ? '0-1' : '1-0', pv: [], depth: 0, v: EVAL_VERSION }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { over: '1/2-1/2', pv: [], depth: 0, v: EVAL_VERSION }
  return null
}

/** Tỉ lệ thắng ước tính của Trắng, 0–100 (công thức mở của Lichess). */
export function whiteWinPercent(e: Pick<Eval, 'cp' | 'mate' | 'over'>): number {
  if (e.over) return e.over === '1-0' ? 100 : e.over === '0-1' ? 0 : 50
  if (e.mate !== undefined) return e.mate > 0 ? 100 : 0
  return 100 / (1 + Math.exp(-0.00368208 * (e.cp ?? 0)))
}

/** Cơ hội thắng 0–100 nhìn từ phía `color`. */
const winFor = (color: 'w' | 'b', e: Pick<Eval, 'cp' | 'mate' | 'over'>) =>
  color === 'w' ? whiteWinPercent(e) : 100 - whiteWinPercent(e)

/** Số nước để `color` chiếu hết; âm nếu `color` bị chiếu hết. */
const mateFor = (color: 'w' | 'b', e: Eval) => (e.mate === undefined ? undefined : color === 'w' ? e.mate : -e.mate)

export function winLoss(move: MoveNode, before: Eval, after: Eval): number {
  return Math.max(0, winFor(move.color, before) - winFor(move.color, after))
}

/**
 * Các loại có thể chồng lên nhau: tiêu cực lấy mức xấu nhất, tích cực lấy mức cao nhất.
 * Vì vậy mỗi nhóm được xét từ mức mạnh nhất xuống.
 */
export function classify(move: MoveNode, before: Eval, after: Eval, previous?: MoveNode): Grade {
  const { color } = move
  if (after.over && after.over !== '1/2-1/2') return 'best' // chiếu hết
  const winBefore = winFor(color, before)
  const winAfter = winFor(color, after)
  const isBest = move.uci === before.best
  const loss = isBest ? 0 : winLoss(move, before, after)
  const mateBefore = mateFor(color, before) ?? 0
  const mateAfter = mateFor(color, after) ?? 0

  if (!isBest) {
    // ?? : để đối phương có chuỗi chiếu hết, thế trận sụp đổ, hoặc mất trắng quân.
    if (mateAfter < 0 && mateBefore >= 0 && winBefore >= 5) return 'blunder'
    if (loss >= 20 && winAfter <= 35) return 'blunder'
    const missedMate = mateBefore > 0 && mateBefore <= 5 && mateAfter <= 0
    if (loss >= 10 || missedMate) {
      const played = capturedBy(move) + materialSwing(move.after, after.pv, color)
      const ideal = materialSwing(move.before, before.pv, color)
      if (loss >= 10 && played <= -3 && ideal - played >= 3) return 'blunder'
      // ✗ : bỏ lỡ chiếu hết, thế thắng, hoặc đòn ăn quân.
      if (missedMate || winBefore >= 75 || (ideal >= 2 && ideal - played >= 2)) return 'miss'
    }
    if (loss >= 5) return 'mistake'
  }

  if (loss < 2) {
    const gap = before.second ? winBefore - winFor(color, before.second) : 0
    // Đối phương bị ràng buộc: sắp bị chiếu hết, gần như hết nước, hoặc chỉ còn một nước đỡ được.
    const bound = () =>
      mateAfter > 0 || replyCount(move.after) <= 3 ||
      (!!after.second && winFor(color, after.second) - winAfter >= 10)
    // Engine không chọn nước này, nhưng đi xong mới thấy nó mạnh hơn hẳn dự tính.
    const unforeseen = !isBest && winBefore < 90 && (mateAfter > 0 || winAfter - winBefore >= 5)
    // Thí quân khi đi nước khác cũng thắng dễ thì không tính, trừ khi dẫn tới chiếu hết.
    const meaningful = mateAfter > 0 || !before.second || winFor(color, before.second) < 90
    if (winAfter >= 50 && bound() && (unforeseen || (meaningful && isSacrifice(move)))) return 'brilliant'
    // ! : nước duy nhất giữ được thế cờ hoặc tận dụng được cơ hội, và không hiển nhiên hay bắt buộc.
    if (isBest && gap >= 10 && winAfter >= 35 && replyCount(move.before) > 3 && !isObviousCapture(move, previous)) return 'great'
  }
  if (isBest) return 'best'
  return loss < 2 && improvesPosition(move) ? 'excellent' : 'good'
}

const cache = new WeakMap<MoveNode, { before: Eval; after: Eval; grade: Grade }>()

/** Nước khai cuộc có trong sách được ưu tiên; còn lại chờ Stockfish chấm xong mới xếp loại. */
export function gradeMove(
  move: MoveNode, evals: Record<string, Eval>, book: Book, previous?: MoveNode,
): Grade | undefined {
  if (isBookMove(book, move)) return 'book'
  const before = evals[move.before]
  const after = evals[move.after]
  if (!before || !after) return undefined
  const hit = cache.get(move)
  if (hit?.before === before && hit.after === after) return hit.grade
  const grade = classify(move, before, after, previous)
  cache.set(move, { before, after, grade })
  return grade
}

export function formatEval(e: Eval): string {
  if (e.over) return e.over === '1/2-1/2' ? '½–½' : e.over
  if (e.mate !== undefined) return `${e.mate < 0 ? '−' : ''}M${Math.abs(e.mate)}`
  const pawns = (e.cp ?? 0) / 100
  return `${pawns > 0 ? '+' : pawns < 0 ? '−' : ''}${Math.abs(pawns).toFixed(1)}`
}
