import { withSupabase } from 'npm:@supabase/server@1.10.0'
import { Chess } from 'npm:chess.js@1.4.0'

const SYSTEM = `Bạn là kiện tướng cờ vua, bình luận một nước đi bằng tiếng Việt cho người chơi khoảng 1100-1200 Elo.
Mỗi mục đúng một câu ngắn, cụ thể, dựa trên quân và ô có thật trong thế cờ:
- y_do: ý đồ của nước đi.
- duoc: nước đi được gì.
- mat: nước đi mất gì hoặc để lộ điểm yếu nào; nếu không đáng kể thì nói vậy.
- nen: nên đi nước nào và để làm gì; nếu nước đã đi trùng nước Stockfish chọn thì nói cứ đi vậy và nêu kế hoạch tiếp theo.
- ly_do: lý do cốt lõi, giải thích bằng thế cờ.
Không xếp loại nước đi (tốt, sai lầm, thiên tài...). Được đọc điểm và biến của Stockfish để hiểu thế cờ, nhưng lý do phải là chuyện trên bàn cờ chứ không phải con số.
Chỉ dùng nước đi, vị trí quân và quan hệ tấn công/bảo vệ có trong dữ liệu; không tự bịa.`

const FIELDS = { y_do: 'Ý đồ', duoc: 'Được', mat: 'Mất', nen: 'Nên', ly_do: 'Lý do' } as const
const SCHEMA = {
  type: 'object',
  properties: Object.fromEntries(Object.keys(FIELDS).map((k) => [k, { type: 'string' }])),
  required: Object.keys(FIELDS),
}

/** Ghép JSON của Gemini thành 5 dòng cố định; thiếu mục nào thì coi như hỏng. */
function format(text: string): string {
  const data = JSON.parse(text)
  return Object.entries(FIELDS).map(([key, label]) => {
    const value = typeof data[key] === 'string' ? data[key].replace(/\s+/g, ' ').trim() : ''
    if (!value) throw new Error(`missing ${key}`)
    return `${label}: ${value}`
  }).join('\n')
}

const PIECES: Record<string, string> = { p: 'tốt', n: 'mã', b: 'tượng', r: 'xe', q: 'hậu', k: 'vua' }

class BadInput extends Error {}
const fail = (status: number, error: string) => Response.json({ error }, { status })

function play(chess: Chess, uci: unknown) {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new BadInput()
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
}

// deno-lint-ignore no-explicit-any
const describe = (m: any) =>
  `${m.color === 'w' ? 'Trắng' : 'Đen'} ${m.san} (${PIECES[m.piece]} ${m.from}-${m.to}${m.captured ? ` ăn ${PIECES[m.captured]}` : ''})`

function line(fen: string, moves: unknown): string {
  if (!Array.isArray(moves) || moves.length > 10) throw new BadInput()
  const chess = new Chess(fen)
  return moves.map((m) => describe(play(chess, m))).join('; ') || '(không có)'
}

function score(s: { cp?: unknown; mate?: unknown } | null): string {
  if (Number.isInteger(s?.mate)) {
    const mate = s!.mate as number
    return mate === 0 ? 'chiếu hết trên bàn cờ' : `${mate > 0 ? 'Trắng' : 'Đen'} chiếu hết sau ${Math.abs(mate)} nước`
  }
  if (typeof s?.cp !== 'number' || !Number.isFinite(s.cp)) throw new BadInput()
  return `${(s.cp / 100).toFixed(2)} (dương là Trắng ưu)`
}

function pieces(chess: Chess, color: 'w' | 'b'): string {
  return chess.board().flat().filter((p) => p?.color === color).map((p) => `${PIECES[p!.type]} ${p!.square}`).join(', ')
}

/** Liệt kê quân đang bị tấn công, để Gemini không phải tự suy ra (và suy sai). */
function contacts(chess: Chess): string {
  const name = (sq: string) => { const p = chess.get(sq as never)!; return `${PIECES[p.type]} ${sq}` }
  const out: string[] = []
  for (const p of chess.board().flat()) {
    if (!p) continue
    const enemies = chess.attackers(p.square, p.color === 'w' ? 'b' : 'w')
    if (!enemies.length) continue
    const friends = chess.attackers(p.square, p.color)
    out.push(`- ${name(p.square)} của ${p.color === 'w' ? 'Trắng' : 'Đen'} bị ${enemies.map(name).join(', ')} tấn công; ${friends.length ? `được ${friends.map(name).join(', ')} bảo vệ` : 'không được bảo vệ'}`)
  }
  return out.join('\n') || '- không có'
}

// deno-lint-ignore no-explicit-any
function buildPrompt(b: any) {
  if (typeof b?.fenBefore !== 'string' || b.fenBefore.length > 100) throw new BadInput()
  const chess = new Chess(b.fenBefore)
  const fenBefore = chess.fen()
  const move = play(chess, b.move)
  const prompt = `Nước vừa đi: ${describe(move)}${chess.isCheckmate() ? ', chiếu hết' : chess.isCheck() ? ', chiếu' : ''}
Thế cờ trước nước đi (FEN): ${fenBefore}
Thế cờ hiện tại, sau nước đi (FEN): ${chess.fen()}
Quân Trắng hiện tại: ${pieces(chess, 'w')}
Quân Đen hiện tại: ${pieces(chess, 'b')}
Quân đang bị tấn công hiện tại:
${contacts(chess)}
Điểm Stockfish trước: ${score(b.before)}
Điểm Stockfish sau: ${score(b.after)}
Nước Stockfish chọn: ${line(fenBefore, [b.best])}
Biến chính của nước đó: ${line(fenBefore, b.pv)}
Diễn biến dự kiến sau nước đã đi: ${line(chess.fen(), b.reply)}`
  return { prompt, move: move.lan }
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return fail(405, 'Phương thức không được hỗ trợ.')
    const allowed = Deno.env.get('ALLOWED_USER_ID')
    const apiKey = Deno.env.get('GEMINI_API_KEY')
    if (!allowed || !apiKey) return fail(503, 'Dịch vụ bình luận chưa được cấu hình.')
    if (ctx.userClaims?.id !== allowed) return fail(403, 'Tài khoản này không được dùng lời bình AI.')

    let input
    let fenBefore: string
    try {
      const text = await req.text()
      if (text.length > 4000) throw new BadInput()
      const body = JSON.parse(text)
      input = buildPrompt(body)
      fenBefore = body.fenBefore
    } catch {
      return fail(400, 'Dữ liệu nước đi không hợp lệ.')
    }

    const cached = await ctx.supabase.from('move_comments').select('comment')
      .eq('fen_before', fenBefore).eq('move_uci', input.move).like('comment', 'Ý đồ:%').maybeSingle()
    if (cached.data) return Response.json({ comment: cached.data.comment })

    const model = Deno.env.get('GEMINI_MODEL') || 'gemini-helium'
    let comment = ''
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' },
        body: JSON.stringify({
          model, store: false, system_instruction: SYSTEM, input: input.prompt,
          generation_config: { thinking_level: 'low', max_output_tokens: 4096 },
          response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA },
        }),
        signal: AbortSignal.timeout(60_000),
      })
      if (!res.ok) {
        console.error('Gemini', res.status, (await res.text()).slice(0, 500))
        return res.status === 429
          ? fail(429, 'Gemini đã hết hạn mức. Hãy thử lại sau.')
          : fail(502, 'Gemini trả về lỗi. Hãy kiểm tra API key và tên model.')
      }
      const data = await res.json()
      if (data.status && data.status !== 'completed') console.error('Gemini status', data.status)
      else {
        // deno-lint-ignore no-explicit-any
        comment = format((data.steps ?? []).filter((s: any) => s.type === 'model_output')
          // deno-lint-ignore no-explicit-any
          .flatMap((s: any) => s.content ?? []).filter((c: any) => c.type === 'text')
          // deno-lint-ignore no-explicit-any
          .map((c: any) => c.text).join(''))
      }
    } catch (e) {
      console.error('Gemini', e)
      return fail(504, 'Không nhận được lời bình từ Gemini. Hãy thử lại.')
    }
    if (!comment) return fail(502, 'Gemini không trả về lời bình trọn vẹn. Hãy thử lại.')

    const { error } = await ctx.supabase.from('move_comments')
      .upsert({ user_id: allowed, fen_before: fenBefore, move_uci: input.move, comment, model })
    if (error) console.error('save comment', error.message)
    return Response.json({ comment })
  }),
}
