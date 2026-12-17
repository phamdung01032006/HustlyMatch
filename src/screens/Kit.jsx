// Design system reference — tokens and live components, rendered with the real code.
import { ArrowRight, Bookmark, Check, CircleHelp, X, Search, Puzzle } from 'lucide-react'
import { Avatar, Badge, Button, Chip, ChoiceTile, EmptyState, IconButton, Label, Meter, ScoreTile, Segmented, Slots, SimTag, StickerArrow, StickerBurst, StickerDot, StickerPiece, StickerStar } from '../components/ui.jsx'
import { levelOf } from '../engine/matching.js'

const SW = [
  ['Ink 950', '--ink-950', 'Canvas (keeps Hustlyspace dark mode)'], ['Ink 900', '--ink-900', 'Raised panels on dark'], ['Ink 400', '--ink-400', 'Muted text on dark'],
  ['Paper 100', '--paper-100', 'Primary slab surface'], ['Paper 200', '--paper-200', 'Wells, secondary surface'], ['Paper 600', '--paper-600', 'Secondary text on paper'],
  ['Ember 500', '--ember-500', 'The only action colour'], ['Ember 600', '--ember-600', 'Pressed action'],
]
const ACC = [['Lilac', '--lilac'], ['Sky', '--sky'], ['Sage', '--sage'], ['Sun', '--sun'], ['Blush', '--blush']]
const SEM = [['Success', 'success'], ['Warning', 'warning'], ['Danger', 'danger'], ['Info', 'info']]

export default function Kit() {
  return (
    <div className="page container kit">
      <header className="kit__head">
        <Label className="on-dark-muted">Hustly Match · design system v0.1</Label>
        <h1 className="kit__title">Ink &amp; Slab</h1>
        <p className="kit__lead">A dark ink board — Hustlyspace's existing dark mode — with paper and colour slabs pinned on top. Neo-brutalist outlines and hard shadows mark what you can touch; bento slabs group information; mono labels and oversized numerals bring a retro-instrument precision; stickers appear only at emotional moments.</p>
        <ul className="kit__principles">
          <li><b>One action colour.</b> Ember orange means “do this”. Decoration never uses it.</li>
          <li><b>Shadows mean touch.</b> Hard offset shadows only on interactive or focal elements.</li>
          <li><b>Honest numbers.</b> Unknown is shown as unknown, never as a low score.</li>
          <li><b>Stickers are rewards.</b> Onboarding, empty states and matches — never on task screens.</li>
        </ul>
      </header>

      <section className="kit__sec">
        <h2 className="kit__h2">Colour</h2>
        <div className="kit__swatches">
          {SW.map(([n, v, r]) => <div key={v} className="swatch"><span className="swatch__c" style={{ background: `var(${v})` }} /><b>{n}</b><code>{v}</code><small>{r}</small></div>)}
        </div>
        <h3 className="kit__h3">Sticker accents — decoration only, never states</h3>
        <div className="kit__swatches kit__swatches--sm">
          {ACC.map(([n, v]) => <div key={v} className="swatch"><span className="swatch__c" style={{ background: `var(${v})` }} /><b>{n}</b><code>{v}</code></div>)}
        </div>
        <h3 className="kit__h3">Semantic — always icon + label</h3>
        <div className="kit__row">{SEM.map(([n, t]) => <Badge key={t} tone={t}>{n}</Badge>)}<Badge tone="unknown">Unknown</Badge><Badge tone="neutral">Neutral</Badge></div>
      </section>

      <section className="kit__sec">
        <h2 className="kit__h2">Type</h2>
        <div className="kit__type">
          <div><Label>Display · Bricolage Grotesque 800</Label><p className="t-display-xl">Find your people.</p></div>
          <div><Label>H1 · 40/1.02</Label><p className="t-h1">Teams that need you</p></div>
          <div><Label>H2 · 28/1.1</Label><p className="t-h2">You've found a teammate!</p></div>
          <div><Label>Body · Be Vietnam Pro 15/1.55</Label><p>Your data analysis skills fill a gap in The Next Wave. Tiếng Việt: Đặng Thùy Linh · Phạm Đức Anh · Nguyễn Minh Anh.</p></div>
          <div><Label>Label · JetBrains Mono 11 caps</Label><p><Label>Why you match · 03 / 07</Label></p></div>
          <div><Label>Number · display 88</Label><p className="t-num">97<span>%</span></p></div>
        </div>
      </section>

      <section className="kit__sec">
        <h2 className="kit__h2">Shape, space, depth</h2>
        <div className="kit__row kit__row--wrap">
          {[['xs', 6], ['sm', 10], ['md', 16], ['lg', 22], ['xl', 30]].map(([k, v]) => <div key={k} className="radius" style={{ borderRadius: v }}><code>--r-{k}</code><small>{v}px</small></div>)}
        </div>
        <div className="kit__row kit__row--wrap">
          {[4, 8, 12, 16, 24, 32, 48, 64].map((s) => <div key={s} className="space"><i style={{ width: s, height: s }} /><small>{s}</small></div>)}
        </div>
        <div className="kit__row kit__row--wrap">
          {[['sm', '3px 3px'], ['md', '5px 5px'], ['lg', '8px 8px']].map(([k, v]) => <div key={k} className="shadowdemo" style={{ boxShadow: `${v} 0 0 var(--ember-500)` }}><code>--sh-{k}</code></div>)}
        </div>
      </section>

      <section className="kit__sec kit__sec--paper">
        <h2 className="kit__h2">Buttons</h2>
        <div className="kit__row kit__row--wrap">
          <Button iconRight={ArrowRight}>Primary</Button>
          <Button variant="secondary" icon={Bookmark}>Secondary</Button>
          <Button variant="ink">Ink</Button>
          <Button variant="ghost-ink">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
          <IconButton icon={X} label="Icon button" />
        </div>
        <p className="fine">Hover lifts 1px and grows the shadow; press sinks into it; focus shows a 3px sky ring. Primary/secondary use the same geometry — only colour changes.</p>
        <div className="kit__row kit__row--wrap kit__acts">
          <button className="act act--skip"><X aria-hidden /><span>Skip</span></button>
          <button className="act act--save"><Bookmark aria-hidden /><span>Save</span></button>
          <button className="act act--yes"><span>Interested</span><ArrowRight aria-hidden /></button>
        </div>
      </section>

      <section className="kit__sec kit__sec--paper">
        <h2 className="kit__h2">Data & status</h2>
        <div className="kit__row kit__row--wrap">
          <ScoreTile score={97} level={levelOf(97)} />
          <ScoreTile score={74} level={levelOf(74)} />
          <ScoreTile score={58} level={levelOf(58)} />
          <ScoreTile score={33} level={levelOf(33)} />
          <ScoreTile score={69} level={levelOf(69)} fallback />
        </div>
        <div className="kit__grid2">
          <div className="kit__meters">
            <span><Label>Meter 0.9</Label><Meter value={0.9} /></span>
            <span><Label>Meter 0.55</Label><Meter value={0.55} /></span>
            <span><Label>Unknown</Label><Meter value={null} /></span>
          </div>
          <div className="kit__stack">
            <div className="kit__row"><Chip>Plain skill</Chip><Chip tone="covered" icon={Check}>Covered</Chip><Chip tone="need">Needed</Chip><Chip tone="ghost" icon={CircleHelp}>Not set</Chip></div>
            <div className="kit__row"><Avatar id="u-linh" /><Avatar id="t-nextwave" /><Avatar id="u-minhanh" size="lg" /><Slots filled={3} capacity={4} /><SimTag /></div>
          </div>
        </div>
      </section>

      <section className="kit__sec kit__sec--paper">
        <h2 className="kit__h2">Inputs & choices</h2>
        <div className="kit__grid2">
          <div className="kit__stack">
            <ChoiceTile accent="sky" icon={Search} selected title="Selected tile" desc="Ink outline + ember shadow + check" onSelect={() => {}} />
            <ChoiceTile accent="lilac" icon={Puzzle} title="Default tile" desc="Hover lifts" onSelect={() => {}} />
            <ChoiceTile title="Disabled tile" desc="Explains why it's unavailable" disabled onSelect={() => {}} />
          </div>
          <div className="kit__stack">
            <Segmented value="b" onChange={() => {}} label="Demo" options={[{ value: 'a', label: '2–5h' }, { value: 'b', label: '6–10h' }, { value: 'c', label: '10h+' }]} />
            <input className="input" placeholder="Default input" />
            <input className="input is-error" defaultValue="Invalid value" aria-invalid="true" />
            <p className="form-error">Answer at least one question — or choose “Skip for now”.</p>
          </div>
        </div>
      </section>

      <section className="kit__sec">
        <h2 className="kit__h2">Stickers & empty states</h2>
        <div className="kit__row kit__row--wrap kit__stickers">
          <StickerPiece /><StickerStar /><StickerBurst /><StickerDot /><StickerArrow />
        </div>
        <div className="kit__grid2">
          <EmptyState sticker={<StickerStar />} title="You're all caught up!" actions={<Button size="sm">Edit preferences</Button>}>Every empty state explains why, and offers a way forward.</EmptyState>
          <div className="note note--warning"><span aria-hidden>⚠</span><div><b>Warning note.</b> Used for rule-based fallbacks and availability changes.</div></div>
        </div>
      </section>
      <footer className="foot"><a href="#/">← Back to the prototype</a></footer>
    </div>
  )
}
