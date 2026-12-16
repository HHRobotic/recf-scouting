import { useEffect, useState } from 'react';
import { loadTeamLevels } from '../data/load';

/** Average competition level of the events a team has played, 0 to 100. */
export function TeamLevel({ code }: { code: string }) {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => { loadTeamLevels().then((m) => setLevel(m?.[code] ?? null)).catch(() => setLevel(null)); }, [code]);
  return <span className="num muted">{level ?? '\u2014'}</span>;
}
