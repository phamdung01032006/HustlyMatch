// Ambient confetti — slow-drifting sticker shapes behind the whole app.
// Purely decorative: aria-hidden, no pointer events, frozen under reduced motion.
const STAR = 'M12 1.5l2.9 6.6 7.1.6-5.4 4.7 1.6 7-6.2-3.7-6.2 3.7 1.6-7L2 8.7l7.1-.6z'

// Kept in the page margins so they never sit under text. x/y in % of the viewport, s = size px, d = duration s, delay s
const BITS = [
  { k: 'sq', c: 'ember', x: 1.6, y: 16, s: 16, d: 19, r: 14 },
  { k: 'star', c: 'sun', x: 97, y: 12, s: 20, d: 23, r: -10 },
  { k: 'ci', c: 'lilac', x: 2.4, y: 44, s: 14, d: 17, r: 0 },
  { k: 'di', c: 'sage', x: 97.6, y: 38, s: 14, d: 21, r: 45 },
  { k: 'plus', c: 'ink', x: 1.2, y: 70, s: 16, d: 18, r: 0 },
  { k: 'star', c: 'blush', x: 96.6, y: 64, s: 16, d: 22, r: 12 },
  { k: 'ring', c: 'ember', x: 2.2, y: 90, s: 18, d: 27, r: 0 },
  { k: 'sq', c: 'sky', x: 98, y: 86, s: 12, d: 25, r: -18 },
  { k: 'plus', c: 'lilac', x: 96, y: 24, s: 14, d: 24, r: 0 },
  { k: 'di', c: 'sun', x: 1.4, y: 30, s: 12, d: 20, r: 45 },
]

export default function Ambient() {
  return (
    <div className="ambient" aria-hidden>
      {BITS.map((b, i) => (
        <span key={i} className={`amb amb--${b.k} amb--${b.c}`}
          style={{ left: `${b.x}%`, top: `${b.y}%`, width: b.s, height: b.s, '--r': `${b.r}deg`, '--d': `${b.d}s`, '--delay': `${-i * 2.3}s` }}>
          {b.k === 'star' && <svg viewBox="0 0 24 24"><path d={STAR} /></svg>}
        </span>
      ))}
    </div>
  )
}
