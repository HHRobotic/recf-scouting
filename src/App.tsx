import { Navigate, Route, Routes } from 'react-router-dom';
import { FEATURES } from './config/features';
import { Layout } from './components/Layout';
import { EmptyState } from './components/ui';
import { About } from './pages/About';
import { Compare } from './pages/Compare';
import { EventPage } from './pages/Event';
import { Events } from './pages/Events';
import { Predict } from './pages/Predict';
import { Ratings } from './pages/Ratings';
import { Solo } from './pages/Solo';
import { Stats } from './pages/Stats';
import { TeamPage } from './pages/Team';
import { Teams } from './pages/Teams';
import { Watchlist } from './pages/Watchlist';

// Routes. To add a page: add a Route here and an entry in config/nav.ts.
export function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/ratings" replace />} />
        <Route path="/ratings" element={<Ratings />} />
        <Route path="/solo" element={<Solo />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/team/:code" element={<TeamPage />} />
        {FEATURES.events && <Route path="/events" element={<Events />} />}
        {FEATURES.events && <Route path="/event/:id" element={<EventPage />} />}
        {FEATURES.stats && <Route path="/stats" element={<Stats />} />}
        {FEATURES.compare && <Route path="/compare" element={<Compare />} />}
        {FEATURES.predictor && <Route path="/predict" element={<Predict />} />}
        {FEATURES.watchlist && <Route path="/watchlist" element={<Watchlist />} />}
        <Route path="/about" element={<About />} />
        <Route path="*" element={<EmptyState title="Page not found" />} />
      </Routes>
    </Layout>
  );
}
