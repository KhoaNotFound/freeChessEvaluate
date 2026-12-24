import { Chess } from 'chess.js'

export interface MoveNode {
  san: string
  uci: string
  color: 'w' | 'b'
  before: string
  after: string
}

export interface ParsedGame {
  pgn: string
  white: string
  black: string
  result: string
  termination: string
  playedAt: string | null
  sourceUrl: string | null
  startFen: string
  moves: MoveNode[]
}

type VerboseMove = { san: string; lan: string; color: 'w' | 'b'; before: string; after: string }
const toNode = (m: VerboseMove): MoveNode => ({
  san: m.san, uci: m.lan, color: m.color, before: m.before, after: m.after,
})

export function parsePgn(text: string): ParsedGame {
  const chess = new Chess()
  const pgn = text.replace(/^\uFEFF/, '').trim()
  try {
    chess.loadPgn(pgn)
  } catch {
    throw new Error('File PGN không hợp lệ hoặc có nước đi sai luật.')
  }
  const moves = chess.history({ verbose: true }).map(toNode)
  if (!moves.length) throw new Error('File PGN không có nước đi nào.')
  const h = chess.getHeaders()
  const date = h.UTCDate ?? h.Date
  return {
    pgn,
    white: h.White || 'Trắng',
    black: h.Black || 'Đen',
    result: h.Result || '*',
    termination: h.Termination || '',
    playedAt: date && /^\d{4}\.\d{2}\.\d{2}$/.test(date) ? date.replaceAll('.', '-') : null,
    sourceUrl: h.Link?.startsWith('https://www.chess.com/') ? h.Link.split('?')[0] : null,
    startFen: moves[0].before,
    moves,
  }
}

/** Trả về null nếu nước đi không hợp lệ. */
export function tryMove(fen: string, from: string, to: string, promotion?: string): MoveNode | null {
  try {
    return toNode(new Chess(fen).move({ from, to, promotion }))
  } catch {
    return null
  }
}

export function legalTargets(fen: string, square: string) {
  return new Chess(fen).moves({ verbose: true }).filter((m) => m.from === square)
}

/** Đổi chuỗi nước UCI của engine sang ký hiệu SAN, dừng ở nước không hợp lệ. */
export function uciToSan(fen: string, line: string[]): string[] {
  const out: string[] = []
  let current = fen
  for (const uci of line) {
    const move = tryMove(current, uci.slice(0, 2), uci.slice(2, 4), uci[4])
    if (!move) break
    out.push(move.san)
    current = move.after
  }
  return out
}

export function resultText(game: ParsedGame): string {
  const text: Record<string, string> = { '1-0': 'Trắng thắng', '0-1': 'Đen thắng', '1/2-1/2': 'Hoà' }
  return text[game.result] ?? 'Ván chưa phân định kết quả'
}
