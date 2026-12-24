import { withSupabase } from 'npm:@supabase/server@1.10.0'
import { Chess } from 'npm:chess.js@1.4.0'

const SYSTEM = `Bạn là một kiện tướng cờ vua kiêm nhà phê bình, bình luận ván đấu bằng tiếng Việt cho người chơi tầm 1100-1200 Elo.
Viết 3 đến 5 câu văn xuôi, thẳng thắn, sắc sảo, dễ hiểu; không dùng tiêu đề, danh sách hay Markdown.
Nói rõ ý đồ của nước đi, vì sao nó tốt hoặc dở, và nếu có nước tốt hơn thì nước đó đạt được điều gì.
Kết luận phải khớp với đánh giá của Stockfish. Chỉ nêu các biến có trong dữ liệu; không bịa nước đi, vị trí quân hay đòn chiến thuật. Nếu không chắc lý do, hãy nói ở mức kế hoạch chung.`

const PIECES: Record<string, string> = { p: 'tốt', n: 'mã', b: 'tượng', r: 'xe', q: 'hậu', k: 'vua' }

class BadInput extends Error {}
const fail = (status: number, error: string) => Response.json({ error }, { status })

function play(chess: Chess, uci: unknown) {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new BadInput()
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
}

function line(fen: string, moves: unknown): string {
  if (!Array.isArray(moves) || moves.length > 10) throw new BadInput()
  const chess = new Chess(fen)
  return moves.map((m) => play(chess, m).san).join(' ') || '(không có)'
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

// deno-lint-ignore no-explicit-any
function buildPrompt(b: any) {
  if (typeof b?.fenBefore !== 'string' || b.fenBefore.length > 100) throw new BadInput()
  const chess = new Chess(b.fenBefore)
  const fenBefore = chess.fen()
  const lists = `Quân Trắng: ${pieces(chess, 'w')}\nQuân Đen: ${pieces(chess, 'b')}`
  const move = play(chess, b.move)
  const grade = typeof b.grade === 'string' ? b.grade.slice(0, 30) : ''
  const prompt = `Thế cờ trước nước đi (FEN): ${fenBefore}
${lists}
Bên đi: ${move.color === 'w' ? 'Trắng' : 'Đen'}
Nước đã đi: ${move.san} (${PIECES[move.piece]} ${move.from} đến ${move.to}${move.captured ? `, ăn ${PIECES[move.captured]}` : ''}${chess.isCheckmate() ? ', chiếu hết' : chess.isCheck() ? ', chiếu' : ''})
Xếp loại: ${grade}
Điểm trước: ${score(b.before)}
Điểm sau: ${score(b.after)}
Nước Stockfish chọn: ${line(fenBefore, [b.best])}
Biến chính nếu đi nước đó: ${line(fenBefore, b.pv)}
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
      .eq('fen_before', fenBefore).eq('move_uci', input.move).maybeSingle()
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
        comment = (data.steps ?? []).filter((s: any) => s.type === 'model_output')
          // deno-lint-ignore no-explicit-any
          .flatMap((s: any) => s.content ?? []).filter((c: any) => c.type === 'text')
          // deno-lint-ignore no-explicit-any
          .map((c: any) => c.text).join('').trim()
      }
    } catch (e) {
      console.error('Gemini', e)
      return fail(504, 'Không gọi được Gemini. Hãy thử lại.')
    }
    if (!comment) return fail(502, 'Gemini không trả về lời bình trọn vẹn. Hãy thử lại.')

    const { error } = await ctx.supabase.from('move_comments')
      .upsert({ user_id: allowed, fen_before: fenBefore, move_uci: input.move, comment, model })
    if (error) console.error('save comment', error.message)
    return Response.json({ comment })
  }),
}
