import { createClient, FunctionsHttpError } from '@supabase/supabase-js'
import type { EvalMap } from '../hooks/useAnalysis'
import { parsePgn, type ParsedGame } from './pgn'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
/** null = chế độ cục bộ: ván cờ lưu trong trình duyệt, không có lời bình AI. */
export const supabase = url && key ? createClient(url, key) : null

export interface GameSummary {
  id: string
  white: string
  black: string
  result: string
  played_at: string | null
}
export interface StoredGame extends GameSummary {
  pgn: string
  source_url: string | null
  analysis: EvalMap | null
}
export interface CommentRequest {
  fenBefore: string
  move: string
  before: { cp?: number; mate?: number }
  after: { cp?: number; mate?: number }
  best: string
  pv: string[]
  reply: string[]
}

const SUMMARY = 'id, white, black, result, played_at'
const LOCAL_KEY = 'free-chess-evaluate:games'
const readLocal = (): StoredGame[] => JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '[]')
const writeLocal = (games: StoredGame[]) => localStorage.setItem(LOCAL_KEY, JSON.stringify(games))

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(`Lỗi cơ sở dữ liệu: ${error.message}`)
  return data
}

export async function listGames(): Promise<GameSummary[]> {
  if (!supabase) return readLocal()
  return check(await supabase.from('games').select(SUMMARY).order('created_at', { ascending: false })) ?? []
}

export async function loadGame(id: string): Promise<StoredGame> {
  const game = supabase
    ? check(await supabase.from('games').select('*').eq('id', id).single())
    : readLocal().find((g) => g.id === id)
  if (!game) throw new Error('Không tìm thấy ván cờ.')
  return game as StoredGame
}

/** Lưu ván mới; nếu trùng đường link chess.com thì trả về ván đã có. */
export async function saveGame(game: ParsedGame): Promise<string> {
  const row = {
    pgn: game.pgn, source_url: game.sourceUrl, white: game.white, black: game.black,
    result: game.result, played_at: game.playedAt,
  }
  if (!supabase) {
    const games = readLocal()
    const old = games.find((g) => (game.sourceUrl ? g.source_url === game.sourceUrl : g.pgn === game.pgn))
    if (old) return old.id
    const id = crypto.randomUUID()
    writeLocal([{ id, ...row, analysis: null }, ...games])
    return id
  }
  const findByLink = async () =>
    game.sourceUrl
      ? check(await supabase!.from('games').select('id').eq('source_url', game.sourceUrl).maybeSingle())
      : null
  const old = await findByLink()
  if (old) return old.id
  const { data, error } = await supabase.from('games').insert(row).select('id').single()
  return check({ data, error })!.id
}

export async function deleteGame(id: string) {
  if (!supabase) return writeLocal(readLocal().filter((g) => g.id !== id))
  check(await supabase.from('games').delete().eq('id', id))
}

export async function saveAnalysis(id: string, analysis: EvalMap) {
  if (!supabase) return writeLocal(readLocal().map((g) => (g.id === id ? { ...g, analysis } : g)))
  check(await supabase.from('games').update({ analysis }).eq('id', id))
}

export async function findComment(fenBefore: string, move: string): Promise<string | null> {
  if (!supabase) return null
  const row = check(
    // Lời bình kiểu cũ (không có mục "Ý đồ") được coi như chưa có, để tạo lại theo mẫu mới.
    await supabase.from('move_comments').select('comment').eq('fen_before', fenBefore).eq('move_uci', move)
      .like('comment', 'Ý đồ:%').maybeSingle(),
  )
  return row?.comment ?? null
}

export async function requestComment(body: CommentRequest): Promise<string> {
  if (!supabase) throw new Error('Lời bình AI cần kết nối Supabase.')
  const { data, error } = await supabase.functions.invoke('comment-move', { body })
  if (error instanceof FunctionsHttpError) {
    const detail = await error.context.json().catch(() => null)
    throw new Error(detail?.error ?? 'Không tạo được lời bình.')
  }
  if (error) throw new Error('Không kết nối được dịch vụ bình luận.')
  return data.comment
}

export const openGame = async (id: string) => {
  const stored = await loadGame(id)
  return { stored, game: parsePgn(stored.pgn) }
}
