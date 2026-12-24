import { EVAL_VERSION, terminalEval, type Eval } from './classify'

/** Đọc một dòng "info ..." của UCI; đổi điểm sang góc nhìn của Trắng. */
export function parseInfo(line: string, turn: 'w' | 'b'): Eval | null {
  if (/\b(lowerbound|upperbound)\b/.test(line)) return null
  const score = line.match(/\bscore (cp|mate) (-?\d+)/)
  const pv = line.match(/ pv (.+)$/)
  if (!score || !pv) return null
  const value = Number(score[2]) * (turn === 'w' ? 1 : -1)
  const moves = pv[1].trim().split(/\s+/)
  return {
    ...(score[1] === 'cp' ? { cp: value } : { mate: value }),
    best: moves[0],
    pv: moves.slice(0, 8),
    depth: Number(line.match(/\bdepth (\d+)/)?.[1] ?? 0),
    v: EVAL_VERSION,
  }
}

/** Dùng khoảng nửa số nhân CPU để máy vẫn mượt; tối đa 8, máy ít RAM tối đa 2. */
export function engineCount(
  cores = navigator.hardwareConcurrency || 2,
  memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8,
): number {
  return Math.max(1, Math.min(Math.floor(cores / 2), memory < 4 ? 2 : 8))
}

/** Mỗi lần chỉ phân tích một thế cờ; bên gọi phải chờ xong mới gọi tiếp. */
export class Engine {
  private worker = new Worker(`${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`)
  private onLine: (line: string) => void = () => {}
  private onFail: (e: Error) => void = () => {}
  private failure: Error | null = null
  private ready: Promise<void>

  constructor() {
    this.worker.onmessage = (e) => String(e.data).split('\n').forEach((l) => this.onLine(l))
    this.worker.onerror = () => {
      this.failure = new Error('Không chạy được Stockfish trong trình duyệt này.')
      this.onFail(this.failure)
    }
    this.ready = this.run<void>((line, done) => line === 'uciok' && done(), 'uci', 'setoption name MultiPV value 2')
  }

  private run<T>(handle: (line: string, done: (v: T) => void) => void, ...commands: string[]) {
    return new Promise<T>((resolve, reject) => {
      if (this.failure) return reject(this.failure)
      this.onFail = reject
      this.onLine = (line) => handle(line, resolve)
      commands.forEach((c) => this.worker.postMessage(c))
    })
  }

  async analyse(fen: string): Promise<Eval> {
    const over = terminalEval(fen)
    if (over) return over
    await this.ready
    const turn = fen.split(' ')[1] as 'w' | 'b'
    let last: Eval | null = null
    let second: Eval | null = null
    return this.run<Eval>(
      (line, done) => {
        if (line.startsWith('info ')) {
          const info = parseInfo(line, turn)
          if (!info) return
          if (/ multipv 2 /.test(line)) second = info
          else last = info
        } else if (line.startsWith('bestmove')) {
          const best = line.split(' ')[1]
          if (!last) return done({ cp: 0, best, pv: [best], depth: 0, v: EVAL_VERSION })
          done({ ...last, best, ...(second && { second: { cp: second.cp, mate: second.mate } }) })
        }
      },
      `position fen ${fen}`,
      // Đo trên ván mẫu: độ sâu 16 chọn nước tốt ngang độ sâu 18 mà nhẹ hơn khoảng một nửa.
      'go depth 16 movetime 1000',
    )
  }

  dispose() {
    this.worker.terminate()
  }
}
