// All user-facing text. No sentences inside components.
// Rules: plain and short, no hype, no exclamation marks, no emoji.
import { SITE_NAME, VALUE_LABEL, PROVISIONAL_MATCHES } from './constants';

export const COPY = {
  siteName: SITE_NAME,
  tagline: 'Team ratings, solo scores, and event results for RECF Achieve, all in one place.',
  disclaimer: 'RECF Scout is not affiliated with the RECF.',
  dataSource: 'Data comes from the public RECF Events API.',

  ratingsTitle: 'Ratings',
  ratingsIntro: `Teams are ranked by TrueSkill, while the ${VALUE_LABEL} gives a quick overall picture of how strong a team looks. Use the filters to look at one region or grade at a time.`,

  aboutParagraph: `${SITE_NAME} is a site that collects public match and skills data and turns it into ratings that are easy to compare. It is not affiliated with the RECF. Ratings are estimates, so they may change as teams play more matches.`,
  valueTip: `The ${VALUE_LABEL} is a number from 0 to 100 that combines a team's Elo, TrueSkill, CCWM, and solo match score. Each part uses a fixed scale, so a score only changes when that team's own stats change.`,
  valueMethod: `The score is a weighted mix of four parts: Elo (30%), TrueSkill (25%), solo match score (30%), and CCWM (15%). Elo and TrueSkill both come from match results, so together they carry 55% of the score. When a team has no solo score, the other parts are rescaled so the team is not punished for missing one.`,
  tsTip: 'TrueSkill is a skill rating built from wins and losses. The number shown is a cautious estimate, so teams with few matches rate lower until the system is more sure about them.',
  eloTip: 'Elo goes up or down after each match depending on how expected the result was. The number shown is adjusted, which pulls teams with few matches toward the middle.',
  oprTip: "OPR estimates how many points a team adds to its alliance's score.",
  dprTip: 'DPR estimates how many points opponents score against a team. A lower DPR is better.',
  ccwmTip: "CCWM is OPR minus DPR, which estimates how much a team adds to its alliance's winning margin. It is worked out separately at each event and then averaged.",
  winTip: 'Win rate counts a tie as half a win.',
  provTip: `This team has played fewer than ${PROVISIONAL_MATCHES} matches, so it is not ranked yet. Its numbers may move a lot.`,
  poolTip: 'This team has mostly played inside a smaller group of teams, so its rating may not compare directly with teams in the main pool.',
  rankTip: 'Overall rank for the column you are sorting by. Filters never change it.',
  runningTip: 'Row number in the current view. It restarts at 1 after any filter.',

  predictTitle: 'Match Predictor',
  predictIntro: 'The Match Predictor estimates how likely each alliance is to win based on team ratings. It is a rough estimate, so a lower rated alliance can still win.',
  predictMethod: "This estimate blends two rating methods and averages them. Elo compares the average rating of each alliance. TrueSkill adds up each team\u2019s skill and also takes into account how sure the system is about each team. Both only use past match results, so a lower rated alliance can still win.",
  predictConfidence: "Confidence is lower when teams have played few matches. The estimate uses each team's rating and how sure the system is about it, so teams with fewer matches make the result less certain.",
  predictPool: 'These teams are in different rating pools, so the estimate may be less reliable.',
  predictProvisional: 'One or more teams have played fewer than 5 matches, so the estimate may move a lot.',
  predictDuplicate: 'The same team is entered more than once.',
  predictNoTeam: 'No team has that number.',

  soloTitle: 'World Solo Standings',
  soloIntro: "Solo match standings follow the world ranking order. A team's score is its best combined driving and coding score from one event.",
  soloHow: 'Teams are ordered by combined score first. If teams are tied, the higher coding score wins, then the higher driving score. After that, the same checks are repeated using each team\u2019s second best result and then its third best result. Only teams tied on every check share a rank. The source only lists each team\u2019s best result at an event, so stop times are not used.',
  soloDataNote: "The source only gives each team's best result per event, so the 2nd and 3rd results are the 2nd and 3rd best events. Stop-time tiebreaks are not available.",
  soloTieTip: 'Tied with another team on every ranking check, so the rank is shared.',
  soloNoSecond: 'No 2nd best event yet',
  soloNoThird: 'No 3rd best event yet',
  soloNameMissing: 'name not in the data yet',

  freshnessUpdated: (ago: string) => `Updated ${ago}`,
  freshnessHover: (when: string) => `Data last built on ${when}`,
  freshnessNew: 'New data available, refresh',
  updateNote: '[Update schedule not decided yet. Fill in when known.]',

  emptyTeams: 'No teams match these filters.',
  emptyEvents: 'No events data yet. Check back after the next update.',
  emptyEventsFiltered: 'No events match these filters.',
  emptySolo: 'This team has no solo score yet.',
  emptyMatches: 'No matches found for this team.',
  emptyMatchesEvent: 'No matches found for these filters.',
  errorTitle: 'The data could not be loaded.',
  errorHint: 'If this keeps happening, try again in a few minutes.',
  notFoundTeam: 'No team has that number.',
  notFoundEvent: 'That event could not be found.',
  notesHelper: 'Notes are saved on this device only.',
  watchlistTip: 'The teams you have starred. The list is saved on this device only.',
  watchlistEmpty: 'You have not starred any teams yet. Use the star on a team to add it here.',
  watchlistShared: 'This is a shared list. Save it to add these teams to your own watchlist.',
  noSoloNote: 'No solo score yet. The other parts were rescaled so this team is not penalized.',

  teamsLandingTitle: 'Teams',
  teamsSearchPlaceholder: 'Search by team number or name',
  poolWarningCompare: 'These teams are in different rating pools, so their ratings may not compare directly.',

  eventsTitle: 'Events',
  eventsHeaderNote: 'Test events and events with no results are hidden by default.',
  printHint: 'Prints one row per team with a blank column for notes.',
} as const;
