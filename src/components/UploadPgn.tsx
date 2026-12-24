import { useState } from 'react'

export function UploadPgn({ onText }: { onText: (text: string) => Promise<void> }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)

  async function read(file?: File) {
    if (!file || busy) return
    setError('')
    setBusy(true)
    try {
      if (file.size > 200_000) throw new Error('File quá lớn. Hãy chọn PGN của một ván cờ.')
      await onText(await file.text())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <label
        className={`upload ${over ? 'over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]) }}
      >
        <strong>{busy ? 'Đang mở ván cờ…' : 'Chọn hoặc kéo file PGN vào đây'}</strong>
        <span>Tải file PGN của ván đấu từ chess.com</span>
        <input type="file" accept=".pgn,.txt" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  )
}
