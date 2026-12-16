import { useEffect, useState } from 'react';
import { loadLevels } from '../data/load';

/** An event's competition level, 0 to 100, worked out from its scores. Events without results show a dash. */
export function EventLevel({ id }: { id: string | number }) {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => { loadLevels().then((m) => setLevel(m?.[id]?.level ?? null)).catch(() => setLevel(null)); }, [id]);
  const word = level == null ? '' : level >= 60 ? 'higher' : level <= 40 ? 'lower' : 'typical';
  return <span className="num" title="Competition level from match scores, 0 to 100. 50 is typical.">{level == null ? '\u2014' : `${level} ${word}`}</span>;
}
