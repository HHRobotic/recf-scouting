import { useMemo } from 'react';
import { buildBracket, ROUND_TITLE, type BAlliance, type BSeries } from '../data/bracket';
import type { EventMatch } from '../data/types';
import { watchStore } from '../lib/store';
import { TeamLink } from './team';

const W = 212, H = 70, GAP_X = 56, ROW = 88, HEAD = 30;

function Side({ al, win, watch, showWins }: { al: BAlliance; win: boolean; watch: string[]; showWins: boolean }) {
  return (
    <div className={`bk-side ${al.side} ${win ? 'win' : ''}`}>
      <span className="bk-c" aria-label={al.side === 'red' ? 'Red' : 'Blue'}>{al.side === 'red' ? 'R' : 'B'}</span>
      <span className="bk-teams">{al.teams.map((c) => <TeamLink key={c} code={c} className={watch.includes(c) ? 'watched' : ''}>{c}</TeamLink>)}</span>
      <span className="bk-score num" title={al.points.join(', ')}>{showWins ? al.wins : al.points[0] ?? '\u2014'}</span>
    </div>
  );
}

function Card({ s, x, y, watch }: { s: BSeries; x: number; y: number; watch: string[] }) {
  const multi = s.games > 1;
  return (
    <div className="bk-card" style={{ left: x, top: y, width: W, height: H }} role="group" aria-label={`${s.label}: ${s.a.teams.join(' ')} versus ${s.b.teams.join(' ')}`}>
      <span className="bk-label">{s.label}{multi ? `, best of ${s.games}` : ''}</span>
      <Side al={s.a} win={s.winner === 'a'} watch={watch} showWins={multi} />
      <Side al={s.b} win={s.winner === 'b'} watch={watch} showWins={multi} />
    </div>
  );
}

/** Playoff bracket drawn from the match list. Shape follows the data, so any alliance count works. */
export function Bracket({ matches }: { matches: EventMatch[] }) {
  const bracket = useMemo(() => buildBracket(matches), [matches]);
  const watch = watchStore.useValue();
  if (!bracket) return null;
  const { columns, nodes, ghosts, rows } = bracket;
  const px = (col: number) => col * (W + GAP_X);
  const py = (row: number) => HEAD + row * ROW;
  const width = columns.length * W + (columns.length - 1) * GAP_X, height = HEAD + rows * ROW;
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  // Elbow connectors from the right edge of a feeder to the matching alliance row of the next match.
  const links: { d: string; key: string; win: boolean }[] = [];
  const link = (x1: number, y1: number, x2: number, y2: number, key: string, win: boolean) => {
    const xm = x1 + GAP_X / 2;
    links.push({ d: `M${x1} ${y1} H${xm} V${y2} H${x2}`, key, win });
  };
  for (const n of nodes) {
    n.from.forEach((fid, i) => {
      if (!fid) return;
      const f = nodeById.get(fid)!;
      link(px(f.col) + W, py(f.row) + H / 2, px(n.col), py(n.row) + (i === 0 ? H * 0.5 - 12 : H * 0.5 + 12), `${fid}-${n.id}`, f.series.winner != null);
    });
  }
  for (const g of ghosts) {
    const n = nodeById.get(g.toNode)!;
    link(px(g.col) + W, py(g.row) + H / 2, px(n.col), py(n.row) + (g.slot === 0 ? H * 0.5 - 12 : H * 0.5 + 12), g.id, false);
  }
  return (
    <div className="bk-scroll" role="region" aria-label="Playoff bracket" tabIndex={0}>
      <div className="bk" style={{ width, height }}>
        {columns.map((r, c) => <div key={r} className="bk-head" style={{ left: px(c), width: W }}>{ROUND_TITLE[r]}</div>)}
        <svg width={width} height={height} className="bk-lines" aria-hidden="true">
          {links.map((l) => <path key={l.key} d={l.d} fill="none" strokeWidth="1.5" className={l.win ? 'on' : ''} />)}
        </svg>
        {ghosts.map((g) => (
          <div key={g.id} className="bk-card bye" style={{ left: px(g.col), top: py(g.row), width: W, height: H }}>
            <span className="bk-label">Bye</span>
            <span className="bk-teams">{g.teams.map((c) => <TeamLink key={c} code={c} className={watch.includes(c) ? 'watched' : ''}>{c}</TeamLink>)}</span>
          </div>
        ))}
        {nodes.map((n) => <Card key={n.id} s={n.series} x={px(n.col)} y={py(n.row)} watch={watch} />)}
      </div>
    </div>
  );
}
