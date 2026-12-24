import type { MoveNode } from './pgn'

/** Thế cờ khai cuộc → tên khai cuộc ('' nếu chỉ là bước trung gian). */
export type Book = Record<string, string>

const key = (fen: string) => fen.split(' ').slice(0, 3).join(' ')

export async function loadBook(): Promise<Book> {
  const res = await fetch(`${import.meta.env.BASE_URL}openings.json`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export const isBookMove = (book: Book, move: MoveNode) => Object.hasOwn(book, key(move.after))

/** Tên khai cuộc cụ thể nhất đã đi qua. */
export function openingName(book: Book, path: MoveNode[]): string {
  return path.map((m) => book[key(m.after)]).filter(Boolean).at(-1) ?? ''
}
