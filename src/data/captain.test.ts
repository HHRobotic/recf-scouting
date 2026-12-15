import { describe, expect, it } from 'vitest';
import { toEventDetail } from './adapters';

describe('captain order', () => {
  it('puts the higher ranked team first in playoff alliances', () => {
    const t = (...c: string[]) => ({ score: 1, teams: c.map((team) => ({ team, code: team })) });
    const d = toEventDetail({
      id: 1, rankings: [{ team: 'A', rank: 1 }, { team: 'B', rank: 2 }, { team: 'C', rank: 3 }, { team: 'D', rank: 4 }],
      matches: [{ round: 2, red: t('A', 'B'), blue: t('C', 'D') }, { round: 5, red: t('A', 'B'), blue: t('D', 'C') }],
    });
    const final = d.matchList.find((m) => m.round === 5)!;
    expect(final.red.teams.map((x) => x.code)).toEqual(['A', 'B']);
    expect(final.blue.teams.map((x) => x.code)).toEqual(['C', 'D']);
  });
});
