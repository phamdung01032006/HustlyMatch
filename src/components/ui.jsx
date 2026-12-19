// ---------------------------------------------------------------------------
// HUSTLY MATCH — COMPONENT LIBRARY
// Small, prop-driven primitives. Visual styles live in styles/app.css under the
// same class names, so FE can port them to Tailwind/shadcn 1:1 later.
// ---------------------------------------------------------------------------
import { useEffect, useId, useRef } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { AlertTriangle, Check, CircleHelp, Info, Loader2, X, CircleCheck, CircleSlash } from 'lucide-react'
import { CAPS, PEOPLE, TEAMS } from '../data/mock.js'

const cx = (...a) => a.filter(Boolean).join(' ')

/* ---------- Button ------------------------------------------------------- */
export function Button({ variant = 'primary', size = 'md', icon: Icon, iconRight: IconR, loading, className, children, ...rest }) {
  return (
    <button className={cx('btn', `btn--${variant}`, `btn--${size}`, loading && 'is-loading', className)} aria-busy={loading || undefined} {...rest} disabled={rest.disabled || loading}>
      {loading ? <Loader2 className="btn__icon spin" aria-hidden /> : Icon && <Icon className="btn__icon" aria-hidden />}
      {children && <span>{children}</span>}
      {IconR && !loading && <IconR className="btn__icon" aria-hidden />}
    </button>
  )
}

export function IconButton({ icon: Icon, label, variant = 'secondary', size = 'md', className, ...rest }) {
  return (
    <button className={cx('ibtn', `ibtn--${variant}`, `ibtn--${size}`, className)} aria-label={label} title={label} {...rest}>
      <Icon aria-hidden />
    </button>
  )
}

/* ---------- Labels, chips, badges ---------------------------------------- */
export const Label = ({ as: As = 'span', className, children, ...r }) => <As className={cx('label', className)} {...r}>{children}</As>

/** Skill / capability tag. tone: plain | covered | need | missing | ghost */
export function Chip({ tone = 'plain', icon: Icon, children, className, ...r }) {
  return (
    <span className={cx('chip', `chip--${tone}`, className)} {...r}>
      {Icon && <Icon className="chip__icon" aria-hidden />}
      {children}
    </span>
  )
}

const BADGE_ICON = { success: CircleCheck, warning: AlertTriangle, danger: CircleSlash, info: Info, neutral: null, unknown: CircleHelp }
/** Status badge — the only pill shape in the system. Always icon + text (never colour alone). */
export function Badge({ tone = 'neutral', children, icon, className }) {
  const Icon = icon === undefined ? BADGE_ICON[tone] : icon
  return (
    <span className={cx('badge', `badge--${tone}`, className)}>
      {Icon && <Icon className="badge__icon" aria-hidden />}
      {children}
    </span>
  )
}

/* ---------- Avatar (monogram tile — no photos, by design) ------------------ */
export function Avatar({ id, size = 'md', className }) {
  const e = TEAMS[id] || PEOPLE[id]
  if (!e) return null
  const isTeam = !!TEAMS[id]
  return (
    <span className={cx('avatar', `avatar--${size}`, `bg-${e.accent || 'sky'}`, isTeam && 'avatar--team', className)} aria-hidden>
      {e.initials}
    </span>
  )
}

export function AvatarStack({ ids, max = 4, size = 'sm' }) {
  return (
    <span className="avatar-stack">
      {ids.slice(0, max).map((id) => <Avatar key={id} id={id} size={size} />)}
    </span>
  )
}

/* ---------- Slots: member pips  ●●●○ 3/4 ---------------------------------- */
export function Slots({ filled, capacity, compact }) {
  return (
    <span className="slots" aria-label={`${filled} of ${capacity} members`}>
      <span className="slots__pips" aria-hidden>
        {Array.from({ length: capacity }).map((_, i) => <i key={i} className={i < filled ? 'on' : ''} />)}
      </span>
      {!compact && <span className="slots__txt">{filled}/{capacity}</span>}
    </span>
  )
}

/* ---------- Meter: segmented retro bar. value 0–1 or null (unknown) ---------- */
export function Meter({ value, segments = 10, label, tone = 'ink' }) {
  const on = value === null ? 0 : Math.round(value * segments)
  return (
    <span className={cx('meter', value === null && 'meter--unknown', `meter--${tone}`)} role="img" aria-label={label ? `${label}: ${value === null ? 'unknown' : `${Math.round(value * 100)}%`}` : undefined}>
      {Array.from({ length: segments }).map((_, i) => <i key={i} className={i < on ? 'on' : ''} />)}
    </span>
  )
}

/* ---------- Score tile — the signature "fit" block ------------------------- */
export function ScoreTile({ score, level, size = 'md', onClick, fallback }) {
  const As = onClick ? 'button' : 'div'
  return (
    <As className={cx('score', `score--${size}`, `score--${level.key}`, onClick && 'score--btn')} onClick={onClick} aria-label={onClick ? `${score}% fit, ${level.label}. Open compatibility details` : undefined}>
      <span className="score__hatch" aria-hidden />
      <span className="score__num">{score}<span className="score__pct">%</span></span>
      <span className="score__lvl">{fallback ? 'Rule-based' : level.label}</span>
    </As>
  )
}

/* ---------- Capability chip helper ------------------------------------------ */
export const CapChip = ({ cap, tone, icon }) => <Chip tone={tone} icon={icon}>{CAPS[cap].label}</Chip>

/* ---------- Segmented control ------------------------------------------------ */
export function Segmented({ value, onChange, options, label, size = 'md' }) {
  return (
    <div className={cx('seg', `seg--${size}`)} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={cx('seg__opt', value === o.value && 'is-on')} onClick={() => onChange(o.value)} disabled={o.disabled} title={o.title}>
          {o.icon && <o.icon aria-hidden className="seg__icon" />}
          <span>{o.label}</span>
          {o.count !== undefined && <span className="seg__count">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

/* ---------- Choice tile (radio / checkbox card) -------------------------------- */
export function ChoiceTile({ selected, onSelect, title, desc, icon: Icon, accent, disabled, type = 'radio', className, children }) {
  return (
    <button type="button" role={type} aria-checked={!!selected} aria-disabled={disabled || undefined} onClick={disabled ? undefined : onSelect}
      className={cx('tile', selected && 'is-on', disabled && 'is-disabled', accent && `tile--${accent}`, className)}>
      {Icon && <span className="tile__icon" aria-hidden><Icon /></span>}
      <span className="tile__body">
        <span className="tile__title">{title}</span>
        {desc && <span className="tile__desc">{desc}</span>}
        {children}
      </span>
      <span className="tile__check" aria-hidden>{selected && <Check />}</span>
    </button>
  )
}

/* ---------- Overlay: Modal + Drawer ------------------------------------------- */
function useOverlay(open, onClose, ref) {
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement
    const t = setTimeout(() => {
      const el = ref.current?.querySelector('[data-autofocus]') || ref.current?.querySelector('button, [href], input, textarea, [tabindex]:not([tabindex="-1"])')
      el?.focus()
    }, 30)
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose?.() }
      if (e.key === 'Tab' && ref.current) {
        const f = [...ref.current.querySelectorAll('button:not([disabled]), [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')]
        if (!f.length) return
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
      }
    }
    document.addEventListener('keydown', onKey, true)
    document.body.classList.add('no-scroll')
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', onKey, true)
      document.body.classList.remove('no-scroll')
      prev?.focus?.()
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
}

export function Modal({ open, onClose, title, label, size = 'md', tone = 'paper', children, className, hideClose }) {
  const ref = useRef(null)
  const id = useId()
  const reduce = useReducedMotion()
  useOverlay(open, onClose, ref)
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-labelledby={title ? id : undefined} aria-label={title ? undefined : label}
            className={cx('modal', `modal--${size}`, `modal--${tone}`, className)}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}>
            {!hideClose && <IconButton icon={X} label="Close" variant="ghost-ink" size="sm" className="modal__close" onClick={onClose} />}
            {title && <h2 id={id} className="modal__title">{title}</h2>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Drawer({ open, onClose, title, children, className }) {
  const ref = useRef(null)
  const id = useId()
  const reduce = useReducedMotion()
  useOverlay(open, onClose, ref)
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="overlay overlay--drawer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
          <motion.aside ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className={cx('drawer', className)}
            initial={reduce ? { opacity: 0 } : { x: '100%' }} animate={reduce ? { opacity: 1 } : { x: 0 }} exit={reduce ? { opacity: 0 } : { x: '100%' }}
            transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}>
            <header className="drawer__head">
              <h2 id={id} className="drawer__title">{title}</h2>
              <IconButton icon={X} label="Close" variant="ghost-ink" size="sm" onClick={onClose} />
            </header>
            <div className="drawer__body">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ---------- Toasts ---------------------------------------------------------------- */
export function Toasts({ toasts, onDismiss }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} className={cx('toast', t.tone && `toast--${t.tone}`)} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.2 }}>
            <span className="toast__txt">{t.short ? <><span className="lbl-long">{t.text}</span><span className="lbl-short">{t.short}</span></> : t.text}</span>
            {t.action && <button className="toast__act" onClick={() => { t.action.run(); onDismiss(t.id) }}>{t.action.label}</button>}
            <button className="toast__x" aria-label="Dismiss" onClick={() => onDismiss(t.id)}><X aria-hidden /></button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

/* ---------- Empty / error state --------------------------------------------------- */
export function EmptyState({ sticker, title, children, actions, tone = 'paper' }) {
  return (
    <div className={cx('empty', `empty--${tone}`)}>
      {sticker && <div className="empty__sticker" aria-hidden>{sticker}</div>}
      <h3 className="empty__title">{title}</h3>
      {children && <p className="empty__txt">{children}</p>}
      {actions && <div className="empty__actions">{actions}</div>}
    </div>
  )
}

/* ---------- Stickers (decorative SVG, used only at emotional moments) ------------- */
export const StickerStar = ({ fill = 'var(--sun)', className, style }) => (
  <svg className={cx('sticker', className)} style={style} viewBox="0 0 64 64" aria-hidden><path d="M32 4l7.6 17.4L58 24l-14 12.6L48 56 32 46 16 56l4-19.4L6 24l18.4-2.6z" fill={fill} stroke="var(--ink-950)" strokeWidth="3" strokeLinejoin="round" /></svg>
)
export const StickerBurst = ({ fill = 'var(--lilac)', className, style }) => (
  <svg className={cx('sticker', className)} style={style} viewBox="0 0 64 64" aria-hidden><path d="M32 3l5 9 10-4 1 11 11 2-5 10 8 8-10 5 3 11-11-1-3 10-9-6-9 6-3-10-11 1 3-11-10-5 8-8-5-10 11-2 1-11 10 4z" fill={fill} stroke="var(--ink-950)" strokeWidth="3" strokeLinejoin="round" /></svg>
)
/** Puzzle piece — the product's core metaphor: "find your missing piece". */
export const StickerPiece = ({ fill = 'var(--ember-500)', className, style }) => (
  <svg className={cx('sticker', className)} style={style} viewBox="0 0 64 64" aria-hidden><path d="M10 18h12a6 6 0 1 1 12 0h12v12a6 6 0 1 1 0 12v12H34a6 6 0 1 0-12 0H10V42a6 6 0 1 0 0-12z" fill={fill} stroke="var(--ink-950)" strokeWidth="3" strokeLinejoin="round" /></svg>
)
export const StickerArrow = ({ fill = 'var(--sky)', className, style }) => (
  <svg className={cx('sticker', className)} style={style} viewBox="0 0 64 64" aria-hidden><path d="M8 40h28v12l22-20-22-20v12H8z" fill={fill} stroke="var(--ink-950)" strokeWidth="3" strokeLinejoin="round" /></svg>
)
export const StickerDot = ({ fill = 'var(--sage)', className, style }) => (
  <svg className={cx('sticker', className)} style={style} viewBox="0 0 64 64" aria-hidden><circle cx="32" cy="32" r="26" fill={fill} stroke="var(--ink-950)" strokeWidth="3" /><path d="M21 33l7 7 15-16" fill="none" stroke="var(--ink-950)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
)

/* ---------- Prototype honesty marker ---------------------------------------------- */
export function SimTag({ children = 'Simulated', title }) {
  return <span className="simtag" title={title || 'Prototype: this behaviour is simulated with mock data'}>{children}</span>
}

export { cx }
