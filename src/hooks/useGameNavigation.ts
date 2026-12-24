import { useReducer } from 'react'
import type { MoveNode } from '../lib/pgn'

export interface NavState {
  main: MoveNode[]
  startFen: string
  ply: number // số nước đã đi trong ván chính
  branch: MoveNode[] // các nước đi thử, rẽ từ `ply`
  branchPly: number
}

export type NavAction =
  | { type: 'start' | 'prev' | 'next' | 'end' | 'leaveBranch' }
  | { type: 'goto'; ply: number }
  | { type: 'gotoBranch'; ply: number }
  | { type: 'play'; move: MoveNode }

export const initNav = (main: MoveNode[], startFen: string): NavState => ({
  main, startFen, ply: 0, branch: [], branchPly: 0,
})

const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max))

export function navReducer(s: NavState, a: NavAction): NavState {
  const at = (ply: number): NavState => ({ ...s, ply: clamp(ply, s.main.length), branch: [], branchPly: 0 })
  const inBranch = s.branch.length > 0
  switch (a.type) {
    case 'start': return at(0)
    case 'end': return at(s.main.length)
    case 'goto': return at(a.ply)
    case 'leaveBranch': return at(s.ply)
    case 'gotoBranch': return { ...s, branchPly: clamp(a.ply, s.branch.length) }
    case 'prev':
      if (!inBranch) return at(s.ply - 1)
      // Lùi hết nhánh thì trở lại ván chính ở điểm rẽ.
      return s.branchPly > 1 ? { ...s, branchPly: s.branchPly - 1 } : at(s.ply)
    case 'next':
      return inBranch ? { ...s, branchPly: clamp(s.branchPly + 1, s.branch.length) } : at(s.ply + 1)
    case 'play': {
      if (!inBranch && s.main[s.ply]?.uci === a.move.uci) return at(s.ply + 1)
      const branch = [...s.branch.slice(0, s.branchPly), a.move]
      return { ...s, branch, branchPly: branch.length }
    }
  }
}

export function currentMove(s: NavState): MoveNode | null {
  return (s.branchPly ? s.branch[s.branchPly - 1] : s.main[s.ply - 1]) ?? null
}

export const currentFen = (s: NavState) => currentMove(s)?.after ?? s.startFen

export function useGameNavigation(main: MoveNode[], startFen: string) {
  const [state, dispatch] = useReducer(navReducer, null, () => initNav(main, startFen))
  return { state, dispatch, move: currentMove(state), fen: currentFen(state) }
}
