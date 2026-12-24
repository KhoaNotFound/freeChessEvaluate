import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { currentFen, initNav, navReducer } from '../src/hooks/useGameNavigation'
import { classify, formatEval, gradeMove, terminalEval, whiteWinPercent, type Eval } from '../src/lib/classify'
import { isBookMove, openingName } from '../src/lib/openings'
import { engineCount, parseInfo } from '../src/lib/engine'
import { parsePgn, tryMove, uciToSan } from '../src/lib/pgn'

const game = parsePgn(readFileSync('tests/fixtures/sample.pgn', 'utf8'))
const ev = (e: Partial<Eval>): Eval => ({ pv: [], depth: 10, ...e })

describe('pgn', () => {
  it('đọc đủ 87 nước và khớp thế cờ cuối', () => {
    expect(game.moves).toHaveLength(87)
    expect(game.moves.at(-1)!.after).toBe('2R2bkQ/1r3p2/4pB2/8/1p1P4/4P2P/1q3P2/6K1 b - - 4 44')
    expect(terminalEval(game.moves.at(-1)!.after)?.over).toBe('1-0')
    expect(game.sourceUrl).toBe('https://www.chess.com/analysis/game/live/123456789/games')
    expect(game.playedAt).toBe('2026-12-24')
  })
  it('báo lỗi khi PGN hỏng hoặc rỗng', () => {
    expect(() => parsePgn('1. e4 e5 2. Ke5')).toThrow('không hợp lệ')
    expect(() => parsePgn('')).toThrow()
  })
  it('phong cấp và đổi UCI sang SAN', () => {
    const fen = '7k/P7/8/8/8/8/8/K7 w - - 0 1'
    expect(tryMove(fen, 'a7', 'a8', 'n')?.uci).toBe('a7a8n')
    expect(tryMove(fen, 'a7', 'b8', 'q')).toBeNull()
    expect(uciToSan(game.startFen, ['e2e4', 'e7e5', 'a1a8'])).toEqual(['e4', 'e5'])
  })
})

describe('điểm số', () => {
  it('đổi điểm engine sang góc nhìn của Trắng', () => {
    expect(parseInfo('info depth 12 seldepth 3 score cp 50 nodes 1 pv e7e5 g1f3', 'b')).toMatchObject({ cp: -50, best: 'e7e5', depth: 12 })
    expect(parseInfo('info depth 5 score mate -2 pv a2a3', 'w')?.mate).toBe(-2)
    expect(parseInfo('info depth 5 score cp 9 lowerbound pv a2a3', 'w')).toBeNull()
  })
  it('chọn số engine theo cấu hình máy', () => {
    expect([engineCount(1, 8), engineCount(4, 8), engineCount(20, 8), engineCount(8, 2)]).toEqual([1, 2, 8, 2])
  })
  it('tính tỉ lệ thắng và định dạng', () => {
    expect(whiteWinPercent(ev({ cp: 0 }))).toBe(50)
    expect(whiteWinPercent(ev({ mate: -3 }))).toBe(0)
    expect(formatEval(ev({ mate: -3 }))).toBe('−M3')
    expect(formatEval(ev({ cp: 125 }))).toBe('+1.3')
  })
})

describe('xếp loại', () => {
  const mv = (fen: string, uci: string) => tryMove(fen, uci.slice(0, 2), uci.slice(2, 4), uci[4])!
  const [white, black] = game.moves
  it('?? khi thế trận sụp đổ hoặc để bị chiếu hết, theo đúng bên đi', () => {
    expect(classify(white, ev({ cp: 0 }), ev({ cp: -500 }))).toBe('blunder')
    expect(classify(white, ev({ cp: 0 }), ev({ mate: -3 }))).toBe('blunder')
    expect(classify(black, ev({ cp: 0 }), ev({ cp: 500 }))).toBe('blunder')
  })
  it('?? khi mất trắng quân dù chưa thua hẳn', () => {
    // Trắng đưa hậu vào ô bị tốt ăn.
    const m = mv('4k3/8/2p5/8/8/8/8/3QK1R1 w - - 0 1', 'd1d5')
    expect(classify(m, ev({ cp: 600, pv: ['d1d4', 'e8e7'] }), ev({ cp: 200, pv: ['c6d5', 'e1e2'] }))).toBe('blunder')
  })
  it('✗ khi bỏ lỡ chiếu hết hoặc thế thắng mà chưa hỏng ván', () => {
    expect(classify(white, ev({ mate: 2 }), ev({ cp: 500 }))).toBe('miss')
    expect(classify(white, ev({ cp: 450 }), ev({ cp: 50 }))).toBe('miss')
  })
  it('!? khi không chính xác nhưng ván chưa ngã ngũ', () => {
    expect(classify(white, ev({ cp: 30 }), ev({ cp: -60 }))).toBe('mistake')
  })
  it('★ ✓✓ ✓ cho nước tốt', () => {
    expect(classify(white, ev({ cp: 30, best: white.uci }), ev({ cp: 0 }))).toBe('best')
    expect(classify(white, ev({ cp: 20 }), ev({ cp: 15 }))).toBe('excellent')
    expect(classify(white, ev({ cp: 20 }), ev({ cp: -20 }))).toBe('good')
    expect(classify(game.moves.at(-1)!, ev({ mate: 1 }), ev({ over: '1-0' }))).toBe('best')
  })
  it('! khi là nước duy nhất, trừ nước ăn lại hiển nhiên', () => {
    const only = ev({ cp: 30, best: white.uci, second: { cp: -200 } })
    expect(classify(white, only, ev({ cp: 30 }))).toBe('great')
    const forced = mv('7k/8/8/8/8/8/r7/K7 w - - 0 1', 'a1a2')
    expect(classify(forced, ev({ cp: 0, best: 'a1a2', second: { cp: -900 } }), ev({ cp: 0 }))).toBe('best')
    const d4 = mv('4k3/8/8/3p4/8/8/8/3QK3 w - - 0 1', 'd1d5')
    expect(classify(d4, ev({ cp: 900, best: 'd1d5', second: { cp: 100 } }), ev({ cp: 900 }))).toBe('best')
  })
  it('!! khi thí quân và ép được đối phương', () => {
    // Chiếu hết nghẹt thở: 1. Qg8+ Rxg8 2. Nf7#
    const m = mv('r6k/6pp/7N/8/2Q5/8/8/6K1 w - - 0 1', 'c4g8')
    expect(classify(m, ev({ mate: 2, best: 'c4g8' }), ev({ mate: 1, pv: ['a8g8', 'h6f7'] }))).toBe('brilliant')
  })
  it('!! khi engine không lường trước, và chỉ khi đối phương bị ràng buộc', () => {
    expect(classify(white, ev({ cp: 0, best: 'a2a3' }), ev({ cp: 200, second: { cp: 500 } }))).toBe('brilliant')
    expect(classify(white, ev({ cp: 0, best: 'a2a3' }), ev({ cp: 200, second: { cp: 210 } }))).toBe('excellent')
  })
})

describe('sách khai cuộc', () => {
  const book = JSON.parse(readFileSync('public/openings.json', 'utf8'))
  it('nhận ra nước khai cuộc và tên khai cuộc, kể cả khi chưa có điểm', () => {
    expect(gradeMove(game.moves[0], {}, book)).toBe('book')
    const sicilian = parsePgn('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6').moves
    expect(sicilian.every((m) => isBookMove(book, m))).toBe(true)
    expect(openingName(book, sicilian)).toContain('Najdorf')
  })
  it('ra khỏi sách thì chấm bằng engine', () => {
    const last = game.moves.at(-1)!
    expect(gradeMove(last, {}, book)).toBeUndefined()
    expect(gradeMove(last, { [last.before]: ev({ mate: 1, best: last.uci }), [last.after]: ev({ over: '1-0' }) }, book)).toBe('best')
  })
})

describe('điều hướng', () => {
  const start = initNav(game.moves, game.startFen)
  it('đi từng nước, không vượt hai đầu', () => {
    expect(navReducer(start, { type: 'prev' }).ply).toBe(0)
    expect(navReducer(start, { type: 'next' }).ply).toBe(1)
    const end = navReducer(start, { type: 'end' })
    expect(navReducer(end, { type: 'next' }).ply).toBe(87)
  })
  it('đi thử tạo nhánh rồi quay lại ván', () => {
    const at2 = navReducer(start, { type: 'goto', ply: 2 })
    const branch = navReducer(at2, { type: 'play', move: tryMove(currentFen(at2), 'e2', 'e4')! })
    expect(branch.branch).toHaveLength(1)
    expect(branch.main).toBe(at2.main)
    expect(currentFen(navReducer(branch, { type: 'leaveBranch' }))).toBe(currentFen(at2))
    expect(navReducer(branch, { type: 'prev' }).branch).toHaveLength(0)
  })
  it('đi trùng nước trong ván thì đi tiếp ván chính', () => {
    const s = navReducer(start, { type: 'play', move: game.moves[0] })
    expect([s.ply, s.branch.length]).toEqual([1, 0])
  })
})
