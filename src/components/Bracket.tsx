import { useEffect, useMemo, useRef, useState } from 'react';
import { buildBracket, ROUND_TITLE, type BAlliance, type BSeries } from '../data/bracket';
import type { EventMatch } from '../data/types';
import { watchStore } from '../lib/store';
import { Delta, Surrogate, TeamLink } from './team';
import { Icon } from './ui';

const CARD_MIN = 188, CARD_MAX = 360, GAP_MIN = 40, H = 70, ROW = 88, HEAD = 30;

const teamList = (codes: string[], sur: string[], watch: string[]) =>
  codes.map((c) => <span key={c}><TeamLink code={c} className={watch.includes(c) ? 'watched' : ''}>{c}</TeamLink>{sur.includes(c) && <Surrogate />}</span>);

const SHORT: Record<number, string> = { 0: 'Win', 6: 'R16', 3: 'QF', 4: 'SF', 5: 'Final' };

function Side({ al, win, watch, multi, seed, proj }: { al: BAlliance; win: boolean; watch: string[]; multi: boolean; seed: number | null; proj?: number }) {
  return (
    <div className={`bk-side ${al.side} ${win ? 'win' : ''}`}>
      <span className="bk-c" aria-label={al.side === 'red' ? 'Red' : 'Blue'}>{al.side === 'red' ? 'R' : 'B'}</span>
      {seed != null && <span className="bk-seed" title={`Seed ${seed}`}>{seed}</span>}
      <span className="bk-teams">{teamList(al.teams, al.surrogates, watch)}</span>
      {proj != null && <span className="muted" style={{ fontSize: 10.5 }} title="Projected finish before the playoffs began, an estimate">~{SHORT[proj]}</span>}
      <span className="bk-score num" title={al.points.join(', ')}>{multi ? al.wins : al.points[0] ?? '\u2014'}</span>
    </div>
  );
}

function Card({ s, x, y, w, watch, onOpen, proj }: { proj?: Map<number, number>; s: BSeries; x: number; y: number; w: number; watch: string[]; onOpen: () => void }) {
  const multi = s.games > 1;
  return (
    <div className={`bk-card ${multi ? 'multi' : ''}`} style={{ left: x, top: y, width: w, height: H }} role="group" aria-label={`${s.label}: ${s.a.teams.join(' ')} versus ${s.b.teams.join(' ')}`}
      onClick={multi ? onOpen : undefined}>
      <span className="bk-label">
        {s.label}
        {multi && <button type="button" className="bk-more" onClick={(e) => { e.stopPropagation(); onOpen(); }} aria-label={`Show all ${s.games} matches for ${s.label}`}>{s.games} matches{s.ties ? `, ${s.ties} tie${s.ties > 1 ? 's' : ''}` : ''}</button>}
      </span>
      <Side al={s.a} win={s.winner === 'a'} watch={watch} multi={multi} seed={s.seedA} proj={proj?.get(s.seedA ?? -1)} />
      <Side al={s.b} win={s.winner === 'b'} watch={watch} multi={multi} seed={s.seedB} proj={proj?.get(s.seedB ?? -1)} />
    </div>
  );
}

function SeriesDialog({ s, onClose, watch }: { s: BSeries; onClose: () => void; watch: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('keydown', k); prev?.focus?.(); };
  }, [onClose]);
  const outcome = (m: EventMatch) => (m.red.score == null || m.blue.score == null || !m.scored ? 'Not played' : m.red.score > m.blue.score ? 'Red wins' : m.blue.score > m.red.score ? 'Blue wins' : 'Tie');
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="dialog" role="dialog" aria-modal="true" aria-label={`${s.label} matches`} tabIndex={-1} ref={ref}>
        <div className="row"><h2>{s.label}</h2><span className="muted">{s.games} matches{s.ties ? `, ${s.ties} tie${s.ties > 1 ? 's' : ''}` : ''}</span><span className="spacer" />
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <div className="stack" style={{ gap: 8 }}>
          {s.matches.map((m) => (
            <div key={m.id} className="mcard dlg">
              <div className="mn"><b>{m.name}</b><span className={`chip ${outcome(m) === 'Tie' ? 'warn' : ''}`}>{outcome(m)}</span></div>
              {(['red', 'blue'] as const).map((side) => (
                <div key={side} className={`alliance ${side} ${outcome(m).startsWith(side === 'red' ? 'Red' : 'Blue') ? 'win' : ''}`}>
                  <span className="side"><span>{side === 'red' ? 'Red' : 'Blue'}</span><b className="num">{m.scored ? m[side].score ?? '\u2014' : '\u2014'}</b></span>
                  {m[side].teams.map((t) => <span key={t.code} className={`tm ${watch.includes(t.code) ? 'watched' : ''}`}><TeamLink code={t.code}>{t.code}</TeamLink>{t.sitting && <Surrogate />}<Delta v={t.eloDelta} /></span>)}
                </div>
              ))}
            </div>
          ))}
        </div>
        {s.autoRed && <p className="muted" style={{ fontSize: 13 }}>Three ties in a row, so the win went to the red alliance in {s.autoRed.match}.</p>}
      </div>
    </>
  );
}

/**
 * Playoff bracket drawn from the match list, so any alliance count works.
 * Columns are spread across the full width: the first sits on the left edge and the last on the right edge.
 * Cards for a slot that took several matches open a list of all of them.
 */
export function Bracket({ matches, projected }: { matches: EventMatch[]; projected?: Map<number, number> }) {
  const bracket = useMemo(() => buildBracket(matches), [matches]);
  const watch = watchStore.useValue();
  const box = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(1100);
  const [open, setOpen] = useState<BSeries | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const upd = () => { const cs = getComputedStyle(el); setAvail(Math.floor(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight))); }; // the usable width, padding excluded
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bracket]);
  if (!bracket) return null;
  const { columns, nodes, ghosts, rows } = bracket;
  const n = columns.length;
  // Card width fills what is left after the minimum gaps; the real gap then absorbs any remainder so the last column touches the right edge.
  const cardW = Math.max(CARD_MIN, Math.min(CARD_MAX, n === 1 ? avail : (avail - (n - 1) * GAP_MIN) / n));
  const gap = n > 1 ? Math.max(GAP_MIN, (avail - n * cardW) / (n - 1)) : 0;
  const width = n * cardW + (n - 1) * gap;
  const px = (col: number) => col * (cardW + gap);
  const py = (row: number) => HEAD + row * ROW;
  const height = HEAD + rows * ROW;
  const nodeById = new Map(nodes.map((x) => [x.id, x]));
  const links: { d: string; key: string; win: boolean }[] = [];
  const link = (x1: number, y1: number, x2: number, y2: number, key: string, win: boolean) => { const xm = x1 + (x2 - x1) / 2; links.push({ d: `M${x1} ${y1} H${xm} V${y2} H${x2}`, key, win }); };
  const slotY = (node: { row: number }, i: number) => py(node.row) + (i === 0 ? H * 0.5 - 12 : H * 0.5 + 12);
  for (const nd of nodes) nd.from.forEach((fid, i) => {
    if (!fid) return;
    const f = nodeById.get(fid)!;
    link(px(f.col) + cardW, py(f.row) + H / 2, px(nd.col), slotY(nd, i), `${fid}-${nd.id}`, f.series.winner != null);
  });
  for (const g of ghosts) { const nd = nodeById.get(g.toNode)!; link(px(g.col) + cardW, py(g.row) + H / 2, px(nd.col), slotY(nd, g.slot), g.id, false); }
  return (
    <div className="bk-scroll" role="region" aria-label="Playoff bracket" ref={box}>
      <div className="bk" style={{ width, height }}>
        {columns.map((r, c) => <div key={r} className="bk-head" style={{ left: px(c), width: cardW }}>{ROUND_TITLE[r]}</div>)}
        <svg width={width} height={height} className="bk-lines" aria-hidden="true">
          {links.map((l) => <path key={l.key} d={l.d} fill="none" strokeWidth="1.5" className={l.win ? 'on' : ''} />)}
        </svg>
        {ghosts.map((g) => (
          <div key={g.id} className="bk-card bye" style={{ left: px(g.col), top: py(g.row), width: cardW, height: H }}>
            <span className="bk-label">Bye</span>
            <span className="bk-teams">{(() => { const sd = nodeById.get(g.toNode)!.series; const seed = g.slot === 0 ? sd.seedA : sd.seedB; return <>{seed != null && <span className="bk-seed" title={`Seed ${seed}`}>{seed}</span>}{teamList(g.teams, [], watch)}</>; })()}</span>
          </div>
        ))}
        {nodes.map((nd) => <Card proj={projected} key={nd.id} s={nd.series} x={px(nd.col)} y={py(nd.row)} w={cardW} watch={watch} onOpen={() => setOpen(nd.series)} />)}
      </div>
      {open && <SeriesDialog s={open} onClose={() => setOpen(null)} watch={watch} />}
    </div>
  );
}
