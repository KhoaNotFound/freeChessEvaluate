// Tạo public/openings.json từ https://github.com/lichess-org/chess-openings (CC0).
// Cách dùng: node scripts/build-openings.mjs <thư mục chứa a.tsv … e.tsv>
import { Chess } from 'chess.js'
import { readFileSync, writeFileSync } from 'node:fs'

const dir = process.argv[2]
const book = {}
for (const file of 'abcde') {
  for (const row of readFileSync(`${dir}/${file}.tsv`, 'utf8').trim().split('\n').slice(1)) {
    const [, name, pgn] = row.split('\t')
    const chess = new Chess()
    chess.loadPgn(pgn)
    const keys = chess.history({ verbose: true }).map((m) => m.after.split(' ').slice(0, 3).join(' '))
    for (const key of keys) book[key] ??= ''
    book[keys.at(-1)] = name
  }
}
writeFileSync('public/openings.json', JSON.stringify(book))
console.log(Object.keys(book).length, 'thế cờ')
