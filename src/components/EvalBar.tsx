import { formatEval, whiteWinPercent, type Eval } from '../lib/classify'

export function EvalBar({ value, flipped }: { value?: Eval; flipped: boolean }) {
  const white = value ? whiteWinPercent(value) : 50
  const text = value ? formatEval(value) : '…'
  return (
    <div className={`evalbar ${flipped ? 'flipped' : ''}`} role="img" aria-label={`Ưu thế: ${text}`}>
      <div className="white" style={{ height: `${white}%` }} />
      <span className={white >= 50 ? 'on-white' : 'on-black'}>{text}</span>
    </div>
  )
}
