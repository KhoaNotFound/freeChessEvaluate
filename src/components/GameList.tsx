import type { GameSummary } from '../lib/supabase'

interface Props {
  games: GameSummary[]
  onOpen: (id: string) => void
  onDelete: (game: GameSummary) => void
}

export function GameList({ games, onOpen, onDelete }: Props) {
  if (!games.length) return <p className="muted">Chưa có ván nào được lưu.</p>
  return (
    <ul className="games">
      {games.map((g) => (
        <li key={g.id}>
          <button className="game" onClick={() => onOpen(g.id)}>
            <span>{g.white} – {g.black}</span>
            <span className="muted">{g.result}{g.played_at && ` · ${g.played_at.split('-').reverse().join('/')}`}</span>
          </button>
          <button aria-label={`Xoá ván ${g.white} – ${g.black}`} onClick={() => onDelete(g)}>Xoá</button>
        </li>
      ))}
    </ul>
  )
}
