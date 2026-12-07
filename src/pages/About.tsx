import { SITE_NAME, VALUE_LABEL } from '../config/constants';
import { COPY } from '../config/copy';
import { useData } from '../data/DataContext';
import { fmtDateTime } from '../lib/format';
import { useTitle } from '../lib/hooks';

const SECTIONS: { id: string; title: string; body: string }[] = [
  { id: 'team-rating', title: VALUE_LABEL, body: `${COPY.valueTip} ${COPY.valueMethod}` },
  { id: 'trueskill', title: 'TrueSkill', body: COPY.tsTip },
  { id: 'elo', title: 'Elo', body: COPY.eloTip },
  { id: 'ccwm', title: 'CCWM', body: COPY.ccwmTip },
  { id: 'opr', title: 'OPR', body: COPY.oprTip },
  { id: 'dpr', title: 'DPR', body: COPY.dprTip },
  { id: 'pools', title: 'Rating pools', body: `${COPY.poolTip} Ratings are only directly comparable inside a pool. Pools show up as a warning in Compare and the Match Predictor.` },
  { id: 'solo', title: 'Solo standings', body: `${COPY.soloIntro} ${COPY.soloHow}` },
  { id: 'predictor', title: 'Match Predictor', body: `${COPY.predictMethod} ${COPY.predictConfidence}` },
];

export function About() {
  useTitle('About RECF Scouting | RECF Analytics', 'Learn about RECF Scouting\'s independent ratings, Elo calculations, statistics, and data methodology.');
  const { meta } = useData();
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-head"><div><h1>About and method</h1><p>{COPY.aboutParagraph}</p></div></div>
      <div className="stack" style={{ gap: 18 }}>
        {SECTIONS.map((s) => <section key={s.id} id={s.id}><h2 style={{ marginBottom: 4 }}>{s.title}</h2><p className="muted">{s.body}</p></section>)}
        <section id="data"><h2 style={{ marginBottom: 4 }}>Data and updates</h2>
          <p className="muted">{COPY.dataSource} {meta?.generatedAt ? COPY.freshnessHover(fmtDateTime(meta.generatedAt)) + '.' : ''} {COPY.updateNote}{meta?.methodVersion ? ` Rating method version ${meta.methodVersion}.` : ''}</p></section>
        <section id="privacy"><h2 style={{ marginBottom: 4 }}>Privacy</h2><p className="muted">There are no accounts and no tracking cookies. Your watchlist, notes, and filter choices are saved on this device only.</p></section>
        <p className="muted">{COPY.disclaimer}</p>
      </div>
    </div>
  );
}
