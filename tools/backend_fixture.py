#!/usr/bin/env python3
"""
Generates SYNTHETIC data using the REAL recf_elo.py pipeline, so the website can be tested against exactly the
files the backend publishes (ratings.csv, solo_scores.csv and the whole v1/ JSON folder) without calling the RECF API.

It builds the same `events` / `world` / `report` structures fetch_all() returns (invented teams, scores, brackets,
a live two-division event, a future event with registered teams, a test event) and then runs the same steps as
recf_elo.main(): Elo, TrueSkill, CCWM, profile, value, history, publish_json.

    RECF_ELO=/path/to/recf_elo.py python tools/backend_fixture.py OUT_DIR   (defaults to tools/recf_elo.py, a copy of the backend)
Never deploy this output.
"""
import importlib.util, os, random, sys, types
from datetime import datetime, timedelta, timezone

path = os.environ.get("RECF_ELO") or os.path.join(os.path.dirname(__file__), "recf_elo.py")
spec = importlib.util.spec_from_file_location("recf_elo", path)
R = importlib.util.module_from_spec(spec); sys.modules["recf_elo"] = R; spec.loader.exec_module(R)

rnd = random.Random(11)
NOW = datetime.now(timezone.utc).replace(microsecond=0)
iso = lambda d: d.strftime("%Y-%m-%dT%H:%M:%SZ")

def build():
    teams = [f"{1000 + i}A" for i in range(28)]
    truth = {c: rnd.gauss(0, 110) for c in teams}
    region = {c: ("North" if i < 14 else "Central") for i, c in enumerate(teams)}
    meta = {c: {"grade": "High School" if i % 4 else "Middle School", "team_region": region[c], "organization": f"School {i}"} for i, c in enumerate(teams)}
    names = {c: f"Team {c}" for c in teams}
    next_id = [1000]
    def new_id():
        next_id[0] += 1; return next_id[0]

    def mk(eid, div, when, name, rd, inst, num, red, blue, scored=True, wins=None):
        if scored:
            a = sum(truth[c] for c in red) / len(red); b = sum(truth[c] for c in blue) / len(blue)
            redwin = (a + rnd.gauss(0, 60) > b) if wins is None else wins
            rs, bs = (rnd.randint(50, 95), rnd.randint(15, 49)) if redwin else (rnd.randint(15, 49), rnd.randint(50, 95))
        else:
            rs = bs = None
        sched = iso(when) if rd == 2 else None   # playoff matches carry no time, like the real API: the backend must estimate them
        norm = {"key": (sched or "9999", rd, inst, num), "red": [(c, names[c], False) for c in red], "blue": [(c, names[c], False) for c in blue],
                "rs": rs or 0, "bs": bs or 0, "playoff": rd != 2, "id": new_id(), "name": name, "round": rd, "instance": inst, "matchnum": num,
                "scheduled": sched, "field": f"Field {num % 4 + 1}", "sur": set(), "div": div}
        side = lambda t, s: {"score": s, "teams": [{"code": c, "name": names[c], "sitting": False} for c in t]}
        jm = {"id": norm["id"], "name": name, "round": rd, "instance": inst, "matchnum": num, "scheduled": sched, "field": norm["field"],
              "scored": scored, "division": div, "red": side(red, rs), "blue": side(blue, bs)}
        return norm, jm, (rs or 0) > (bs or 0)

    def quals(eid, div, start, pool, n):
        out = []
        for i in range(n):
            t = rnd.sample(pool, 4)
            out.append(mk(eid, div, start + timedelta(minutes=8 * i), f"Q{i + 1}", 2, 1, i + 1, t[:2], t[2:]))
        return out

    PAIRS = [(1, 16), (8, 9), (4, 13), (5, 12), (2, 15), (7, 10), (3, 14), (6, 11)]   # R16 slot k: better seed first
    TAG = {6: "R16", 3: "QF", 4: "SF", 5: "F"}
    CHILD = {3: 6, 4: 3, 5: 4}

    def bracket(eid, div, start, al, first_round=None):
        """Single elimination with the official numbering: R16 slot k is PAIRS[k-1], QF j takes R16 2j-1 and 2j, and so on.
        al[i] is seed i+1. Seeds that do not exist never appear, so the better seed of a pair gets a bye."""
        n = len(al)
        out, t = [], [start + timedelta(hours=5)]
        def play(rd, inst, hi, lo):
            red, blue = al[hi - 1], al[lo - 1]          # red is always the better seed
            w = [0, 0]; res = None
            for g in range(1, (3 if rd == 5 else 1) + 1):
                r2, b2 = (red, blue) if g % 2 else (blue, red)
                nrm, jm, rw = mk(eid, div, t[0], f"{TAG[rd]} {inst}-{g}", rd, inst, g, r2, b2, wins=None); out.append((nrm, jm, rw)); t[0] += timedelta(minutes=9)
                winner = r2 if rw else b2
                w[0 if winner == red else 1] += 1
                if rd == 5 and max(w) == 2: break
            return hi if w[0] >= w[1] else lo
        def node(rd, inst):
            if rd == 6:
                pr = [x for x in PAIRS[inst - 1] if x <= n]
                if len(pr) == 2: return play(6, inst, pr[0], pr[1])
                return pr[0] if pr else None
            left, right = node(CHILD[rd], 2 * inst - 1), node(CHILD[rd], 2 * inst)
            if left and right: return play(rd, inst, min(left, right), max(left, right))
            return left or right
        node(5, 1)
        return out

    spec = [  # id, name, days ago, teams, division(s), qual count, playoff size, first round
        (9001, "Harness Past Regional", -20, teams[:24], [1], 36, 12, 6),
        (9002, "Harness Quarterfinals Only", -10, teams[:16], [1], 24, 8, 3),
        (9003, "Harness Live Signature", 0, teams[4:28], [1, 2], 14, 0, 0),
        (9005, "Diana's Test event", -30, teams[:8], [1], 6, 0, 0),
    ]
    events, report, jms, info, regs, ranks, by_event, records = [], {}, {}, {}, {}, {}, {}, {}
    for eid, name, ago, pool, divs, nq, npo, r0 in spec:
        start = NOW + timedelta(days=ago)
        norms, jl = [], []
        for di, div in enumerate(divs):
            sub = pool[di::len(divs)]
            q = quals(eid, div, start, sub, nq // len(divs)); norms += [x[0] for x in q]; jl += [x[1] for x in q]
            if npo and div == divs[0]:
                al = [pool[2 * i: 2 * i + 2] for i in range(npo)]
                b = bracket(eid, div, start, al); norms += [x[0] for x in b]; jl += [x[1] for x in b]
        if eid == 9003:  # a few matches still to play
            for k in range(3):
                t = rnd.sample(pool, 4); n, j, _ = mk(eid, 1, NOW + timedelta(minutes=20 * (k + 1)), f"Q{99 + k}", 2, 1, 99 + k, t[:2], t[2:], scored=False); jl.append(j)
        est = R.estimate_times(jl, iso(start))                      # the same step load_event() runs
        for nm in norms:
            nm["key"] = (est[nm["id"]], nm["key"][1], nm["key"][2], nm["key"][3])
        events.append({"id": eid, "name": name, "start": iso(start), "level": "Regional", "event_type": "tournament", "matches": norms})
        report[eid] = {"status": "ok", "name": name, "matches": len(norms), "detail": ""}
        jms[eid] = jl
        info[eid] = {"name": name, "start": iso(start), "region": "North" if eid != 9003 else "Central"}
        regs[eid] = [{"code": c, "name": names[c], "organization": meta[c]["organization"], "grade": meta[c]["grade"], "region": region[c]} for c in sorted(pool)]
        qm = [m for m in norms if not m["playoff"]]
        rec = {c: [0, 0, 0] for c in pool}
        for m in qm:
            for side, mine, theirs in (("red", m["rs"], m["bs"]), ("blue", m["bs"], m["rs"])):
                for c, _, _ in m[side]:
                    rec[c][0 if mine > theirs else 1 if mine < theirs else 2] += 1
        order = sorted(pool, key=lambda c: (-(2 * rec[c][0] + rec[c][2]), c))
        ranks[eid] = [{"division": 1, "rank": i + 1, "team": c, "name": names[c], "wins": rec[c][0], "losses": rec[c][1], "ties": rec[c][2], "wp": 2 * rec[c][0] + rec[c][2], "ap": rnd.randint(5, 40), "sp": rnd.randint(50, 400), "high_score": rnd.randint(60, 95), "average_points": 55.5, "total_points": 500} for i, c in enumerate(order)]
        by_event[eid] = {c: {"driver": rnd.randint(15, 90), "programming": rnd.randint(0, 70), "name": names[c]} for c in pool[:18]}
        records[eid] = {"name": name, "sku": f"RE-ACH-26-{eid}", "start": iso(start), "end": iso(start + timedelta(days=1)), "level": "Regional", "event_type": "tournament",
                        "location": {"city": "Harness City", "region": info[eid]["region"], "country": "US"}, "divisions": [{"id": d, "name": f"Division {d}"} for d in divs]}
    # a future event with registered teams but no matches yet, and a pending one
    fut = 9004; fs = NOW + timedelta(days=9)
    report[fut] = {"status": "future", "name": "Harness Future Open", "matches": 0, "detail": ""}
    info[fut] = {"name": "Harness Future Open", "start": iso(fs), "region": "North"}
    regs[fut] = [{"code": c, "name": names[c], "organization": meta[c]["organization"], "grade": meta[c]["grade"], "region": region[c]} for c in teams[:10]]
    records[fut] = {"name": "Harness Future Open", "sku": "RE-ACH-26-9004", "start": iso(fs), "end": iso(fs + timedelta(days=1)), "location": {"city": "Next Town", "region": "North", "country": "US"}, "divisions": []}
    ids = [e["id"] for e in events] + [fut]
    return events, report, jms, info, regs, ranks, by_event, records, meta, ids

class Client:
    def __init__(self, records): self.records = records
    def cache_read(self, key):
        if key.startswith("event_"): return self.records.get(int(key.split("_")[1])), NOW.timestamp(), False
        return [], NOW.timestamp(), False

def main(out):
    events, report, jms, info, regs, ranks, by_event, records, meta, ids = build()
    a = types.SimpleNamespace(out=out, json_out=None, min_matches=5, include_playoffs=True, skills_seed=True, event_ids=None, upcoming_days=30, heartbeat=True, time_budget_min=0)
    world = {"by_event": by_event, "info": info, "meta": meta, "teams_ok": True, "event_matches": jms, "event_teams": regs, "rankings": ranks, "rankings_ok": True, "upcoming": [9004], "ids": ids}
    os.makedirs(out, exist_ok=True)
    ws_rows = R.build_solo_scores(by_event, info, meta); R.write_solo_scores(ws_rows, out)
    seeds = R.build_seeds(R.best_skills(by_event))
    elo = R.Elo(seeds); elo.run(events)
    rows, sizes = elo.results(a.min_matches)
    ts = R.run_trueskill(events, seeds); ccwm_ev = {}
    R.add_extras(rows, ts, R.run_ccwm(events, ccwm_ev)); R.add_profile(rows, meta, R.team_regions_from_matches(events, info), ws_rows); R.add_value(rows)
    R.write_outputs(rows, out)
    history = R.build_history(events, seeds, by_event, info, ccwm_ev)
    jdir, nt, ne, nev, nw = R.publish_json(a, rows, ws_rows, events, world, report, Client(records), ccwm_ev, history, __import__("time").time(), elo.log)
    print(f"wrote {nt} teams, {ne} event files, {nev} events to {jdir}")
    return events, world, report, Client(records), seeds

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/bk")
