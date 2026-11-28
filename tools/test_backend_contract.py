"""Guards against the backend changing a field the website relies on.
Runs the real recf_elo.py pipeline on synthetic matches (tools/backend_fixture.py) and checks every field the site reads.
    python tools/test_backend_contract.py
If you update recf_elo.py and this fails, a website feature will quietly lose its data: tell me which line failed."""
import json, os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(__file__))
import backend_fixture as F

NEED = {
    "meta.json": ["generatedAt", "methodVersion", "counts", "source"],
    "teams.json": ["teams"], "solo.json": ["solo"], "events.json": ["events"],
}
EVENT = ["id", "name", "start", "end", "city", "region", "live", "is_test", "matches", "teams", "divisions", "team_stats", "solo"]
EVENT_MATCH = ["id", "name", "round", "instance", "matchnum", "scheduled", "scheduled_est", "time_estimated", "scored", "division", "red", "blue"]
TEAM_IN_MATCH = ["code", "sitting", "elo_before", "elo_after", "elo_delta"]
TEAM_MATCH = ["event_id", "name", "round", "instance", "matchnum", "scheduled_est", "time_estimated", "scored", "color", "partners", "opponents",
              "score_for", "score_against", "result", "sitting", "elo_before", "elo_after", "elo_delta"]
HISTORY = ["event_id", "rating", "adj_rating", "ts_rating", "value"]


class Contract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        F.main(cls.tmp.name)
        cls.v1 = os.path.join(cls.tmp.name, "v1")

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def load(self, rel):
        with open(os.path.join(self.v1, rel), encoding="utf-8") as f:
            return json.load(f)

    def need(self, obj, keys, where):
        for k in keys:
            self.assertIn(k, obj, f"{where} is missing '{k}'")

    def test_index_files(self):
        for f, keys in NEED.items():
            self.need(self.load(f), keys, f)

    def test_event_files(self):
        ev = self.load("events/9001.json")
        self.need(ev, EVENT, "events/9001.json")
        for m in ev["matches"]:
            self.need(m, EVENT_MATCH, "event match")
            for side in ("red", "blue"):
                for t in m[side]["teams"]:
                    self.need(t, TEAM_IN_MATCH, "team in event match")

    def test_every_match_has_an_estimated_time_and_it_is_flagged(self):
        ev = self.load("events/9001.json")
        self.assertTrue(all(m["scheduled_est"] for m in ev["matches"]))
        self.assertTrue(all(m["time_estimated"] == (m["scheduled"] is None) for m in ev["matches"]))
        self.assertTrue(any(m["time_estimated"] for m in ev["matches"]), "the fixture should include playoff matches without a posted time")
        self.assertFalse(any(m["scheduled_est"].endswith("Z") for m in ev["matches"]), "scheduled_est is naive UTC; the site appends Z")

    def test_scored_matches_have_elo_and_unscored_do_not(self):
        for m in self.load("events/9003.json")["matches"]:
            for side in ("red", "blue"):
                for t in m[side]["teams"]:
                    if m["scored"]:
                        self.assertIsNotNone(t["elo_delta"])
                    else:
                        self.assertIsNone(t["elo_delta"])

    def test_win_never_lowers_and_loss_never_raises(self):
        for eid in (9001, 9002):
            for m in self.load(f"events/{eid}.json")["matches"]:
                rs, bs = m["red"]["score"], m["blue"]["score"]
                for side, mine, theirs in (("red", rs, bs), ("blue", bs, rs)):
                    for t in m[side]["teams"]:
                        if t["elo_delta"] is None or t["sitting"]:
                            continue
                        if mine > theirs:
                            self.assertGreaterEqual(t["elo_delta"], 0)
                        elif mine < theirs:
                            self.assertLessEqual(t["elo_delta"], 0)

    def test_team_files(self):
        t = self.load("teams/1004A.json")
        self.need(t, ["team", "events", "matches", "history"], "team file")
        for m in t["matches"]:
            self.need(m, TEAM_MATCH, "team match")
        for h in t["history"]:
            self.need(h, HISTORY, "history entry")

    def test_team_elo_chain(self):
        t = self.load("teams/1004A.json")
        scored = sorted((m for m in t["matches"] if m["scored"]), key=lambda m: m["scheduled_est"])
        for a, b in zip(scored, scored[1:]):
            self.assertAlmostEqual(a["elo_after"], b["elo_before"], places=1)

    def test_estimated_times_follow_the_order_matches_are_played(self):
        """Practice, qualification, Round of 16 (code 6), quarterfinals (3), semifinals (4), finals (5). The codes are not in this order."""
        order = {1: 0, 2: 1, 6: 2, 3: 3, 4: 4, 5: 5}
        ms = sorted(self.load("events/9001.json")["matches"], key=lambda m: m["scheduled_est"])
        ranks = [order[m["round"]] for m in ms]
        self.assertEqual(ranks, sorted(ranks), "a later round was given an earlier estimated time (Round of 16 after the finals?)")

    def test_bracket_matches_exist_with_instances(self):
        ev = self.load("events/9001.json")
        self.assertEqual(sorted({m["round"] for m in ev["matches"] if m["round"] > 2}), [3, 4, 5, 6])


if __name__ == "__main__":
    unittest.main()
