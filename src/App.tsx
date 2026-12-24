import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useState } from 'react'
import { GameList } from './components/GameList'
import { GameView } from './components/GameView'
import { Login } from './components/Login'
import { UploadPgn } from './components/UploadPgn'
import { parsePgn } from './lib/pgn'
import { deleteGame, listGames, openGame, saveGame, supabase, type GameSummary } from './lib/supabase'

type Opened = Awaited<ReturnType<typeof openGame>>

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null)
  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <p className="center muted">Đang tải…</p>
  if (supabase && !session) return <Login />
  return <Home key={session?.user.id} />
}

function Home() {
  const [games, setGames] = useState<GameSummary[]>([])
  const [opened, setOpened] = useState<Opened | null>(null)
  const [error, setError] = useState('')

  const run = useCallback(async (task: () => Promise<void>) => {
    setError('')
    try { await task() } catch (e) { setError((e as Error).message) }
  }, [])
  const refresh = useCallback(() => run(async () => setGames(await listGames())), [run])
  useEffect(() => void refresh(), [refresh])

  // Địa chỉ #id giúp tải lại trang vẫn ở đúng ván, và nút Back quay về danh sách.
  useEffect(() => {
    let latest = 0
    const sync = () => {
      const ticket = ++latest
      const id = location.hash.slice(1)
      if (!id) { setOpened(null); void refresh(); return }
      void run(async () => {
        const next = await openGame(id)
        if (ticket === latest) setOpened(next)
      })
    }
    sync()
    window.addEventListener('hashchange', sync)
    return () => { latest = -1; window.removeEventListener('hashchange', sync) }
  }, [refresh, run])

  async function upload(text: string) {
    location.hash = await saveGame(parsePgn(text))
  }
  function remove(game: GameSummary) {
    if (!confirm(`Xoá ván ${game.white} – ${game.black}?`)) return
    void run(async () => { await deleteGame(game.id); setGames(await listGames()) })
  }

  return (
    <>
      <header>
        {opened ? <button onClick={() => (location.hash = '')}>← Danh sách ván</button> : <h1>Đánh giá ván cờ</h1>}
        {supabase && <button onClick={() => void supabase!.auth.signOut({ scope: 'local' })}>Đăng xuất</button>}
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      {opened
        ? <GameView key={opened.stored.id} {...opened} />
        : <main className="home">
            <UploadPgn onText={upload} />
            <h2>Ván đã lưu</h2>
            <GameList games={games} onOpen={(id) => (location.hash = id)} onDelete={remove} />
          </main>}
      <footer className="muted">
        Phân tích bởi <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js</a> (GPL-3.0) ·{' '}
        <a href="https://github.com/KhoaNotFound/freeChessEvaluate">Mã nguồn</a>
      </footer>
    </>
  )
}
