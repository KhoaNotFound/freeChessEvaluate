import { useEffect, useState, type CSSProperties } from 'react'
import { Chessboard } from 'react-chessboard'
import { GRADES, type Grade } from '../lib/classify'
import { legalTargets, tryMove, type MoveNode } from '../lib/pgn'

interface Props {
  fen: string
  lastMove: MoveNode | null
  grade?: Grade
  best?: string
  flipped: boolean
  onMove: (move: MoveNode) => void
}

/** Đặt nhãn ở góc trên bên phải của ô, tính theo chiều bàn cờ đang hiển thị. */
function badgePosition(square: string, flipped: boolean): CSSProperties {
  const file = square.charCodeAt(0) - 97
  const row = 8 - Number(square[1])
  const [col, line] = flipped ? [7 - file, 7 - row] : [file, row]
  return { right: `${(7 - col) * 12.5}%`, top: `${line * 12.5}%` }
}

const PIECES = [['q', 'Hậu'], ['r', 'Xe'], ['b', 'Tượng'], ['n', 'Mã']] as const

export function Board({ fen, lastMove, grade, best, flipped, onMove }: Props) {
  const [selected, setSelected] = useState<string | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null)
  useEffect(() => { setSelected(null); setPromotion(null) }, [fen])

  const turn = fen.split(' ')[1]
  const targets = selected ? legalTargets(fen, selected) : []

  function attempt(from: string, to: string): boolean {
    const candidates = legalTargets(fen, from).filter((m) => m.to === to)
    if (!candidates.length) return false
    if (candidates[0].promotion) {
      setPromotion({ from, to })
      return false
    }
    onMove(tryMove(fen, from, to)!)
    return true
  }

  const styles: Record<string, CSSProperties> = {}
  if (lastMove) for (const sq of [lastMove.uci.slice(0, 2), lastMove.uci.slice(2, 4)]) styles[sq] = { background: 'rgba(240, 200, 60, .5)' }
  if (selected) styles[selected] = { background: 'rgba(60, 140, 220, .55)' }
  for (const m of targets) styles[m.to] = { ...styles[m.to], boxShadow: 'inset 0 0 0 4px rgba(60, 140, 220, .7)' }

  return (
    <div className="board">
      <Chessboard
        options={{
          id: 'main',
          position: fen,
          boardOrientation: flipped ? 'black' : 'white',
          animationDurationInMs: 150,
          squareStyles: styles,
          darkSquareStyle: { backgroundColor: '#6f8f72' },
          lightSquareStyle: { backgroundColor: '#ecebd8' },
          arrows: best ? [{ startSquare: best.slice(0, 2), endSquare: best.slice(2, 4), color: '#1f7ae0' }] : [],
          canDragPiece: ({ piece }) => piece.pieceType[0] === turn,
          onPieceDrop: ({ sourceSquare, targetSquare }) => !!targetSquare && attempt(sourceSquare, targetSquare),
          onSquareClick: ({ piece, square }) => {
            if (selected && square !== selected && attempt(selected, square)) return
            setSelected(piece?.pieceType[0] === turn && square !== selected ? square : null)
          },
        }}
      />
      {lastMove && grade && (
        <span
          key={fen}
          className={`square-badge badge ${grade}`}
          style={badgePosition(lastMove.uci.slice(2, 4), flipped)}
          role="img"
          aria-label={GRADES[grade].label}
        >
          {GRADES[grade].symbol}
        </span>
      )}
      {promotion && (
        <div className="promotion" role="dialog" aria-label="Chọn quân phong cấp">
          <p>Phong cấp thành</p>
          {PIECES.map(([p, name]) => (
            <button key={p} onClick={() => onMove(tryMove(fen, promotion.from, promotion.to, p)!)}>{name}</button>
          ))}
          <button onClick={() => setPromotion(null)}>Huỷ</button>
        </div>
      )}
    </div>
  )
}
