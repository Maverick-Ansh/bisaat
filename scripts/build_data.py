"""Build data/players/<id>.json from raw PGN files.

Usage:  python -I scripts/build_data.py <raw_dir> [player_id ...]

<raw_dir> holds the downloads (kept outside the repo), laid out as scripts/players.json says.
Every game is replayed with python-chess. A game whose moves are not legal from its start
position is dropped and counted, never guessed at. For each kept game we store:
  san  the moves as written in a PGN (for the move list and the PGN text)
  uci  the same moves as from-square to-square (so the app can draw the board without a
       chess engine; castling is written king-takes-rook, which also covers Chess960)
"""
import collections
import glob
import hashlib
import io
import json
import logging
import os
import re
import sys

import chess
import chess.pgn

logging.getLogger("chess.pgn").setLevel(logging.CRITICAL)
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


# ---------- opening names (lichess-org/chess-openings, CC0) ----------
def load_openings(raw):
    table = {}
    for f in sorted(glob.glob(os.path.join(raw, "openings", "*.tsv"))):
        with open(f, encoding="utf-8") as fh:
            next(fh)
            for line in fh:
                eco, name, pgn = line.rstrip("\n").split("\t")
                g = chess.pgn.read_game(io.StringIO(pgn))
                b = g.board()
                for m in g.mainline_moves():
                    b.push(m)
                table[b.epd()] = (eco, name)
    return table


# ---------- names ----------
def split_name(n):
    n = re.sub(r"\s+", " ", n.strip())
    if "," in n:
        sur, given = n.split(",", 1)
        return sur.strip(), given.strip()
    parts = n.split(" ")
    if len(parts) >= 2 and not re.search(r"\(|computer|deep|fritz|junior|world", n, re.I):
        return parts[-1], " ".join(parts[:-1])
    return n, ""


def join_name(sur, given):
    return f"{sur}, {given}" if given else sur


def is_short(given):
    g = given.replace(".", "").replace(" ", "")
    return len(g) <= 2


def tidy(n, aliases):
    n = re.sub(r"\s+", " ", n.strip())
    n = aliases.get(n, n)
    m = re.match(r"^comp (.+)$", n, re.I)
    if m:
        n = f"{m.group(1)} (computer)"
    elif n.isupper() and len(n) > 3:  # "DEEP JUNIOR"
        n = n.title() + (" (computer)" if re.search(r"deep|fritz|junior", n, re.I) else "")
    return n


def build_name_map(names):
    """Map 'Karpov,A' and 'Karpov, A.' to 'Karpov, Anatoly' when that is the only Karpov A. we know."""
    count = collections.Counter(names)
    groups = collections.defaultdict(list)
    for n in count:
        if ":" in n:  # consultation pairs like "Short, Nigel:Vujatovic, Rajko" stay as written
            continue
        sur, given = split_name(n)
        key = (sur.lower(), given[:1].lower())
        groups[key].append((n, sur, given))
    out = {}
    for key, items in groups.items():
        full = [(n, s, g) for n, s, g in items if g and not is_short(g)]
        firsts = sorted({g.split(" ")[0].strip(".").lower() for _, _, g in full}, key=len)
        for n, s, g in items:
            out[n] = join_name(s, g)
        # "Ana" and "Anatoly" are the same person; "Andrei" and "Alexander" are not
        if firsts and all(firsts[-1].startswith(f) for f in firsts):
            best = max(full, key=lambda x: count[x[0]])
            canon = join_name(best[1], best[2])
            for n, _, _ in items:
                out[n] = canon
    return out


# ---------- game type, guessed from the event name ----------
TYPE_RULES = [
    ("960", r"960|9lx|clutch|fischerandom"),
    ("computer", r"computer|deep blue|deep junior|x3d|fritz|man\+comp|man vs machine|man-machine"),
    ("simul", r"\bsim\b|sim\d|simul|handicap|consult"),
    ("blitz", r"blitz|(?<!\d)5'|\bbl\b"),
    ("rapid", r"rapid|immopar|25'|g/60|express|active|intel-gp|pca-gp|giants|eurotel|credit suisse|tv m|tvm|korchnoi birthday|murcia m|london m"),
    ("online", r"internet|kasparovchess|vs the world|online"),
]


def game_type(event, white, black):
    s = f"{event} | {white} | {black}".lower()
    for code, rx in TYPE_RULES:
        if re.search(rx, s):
            return code
    return "classical"


def year_of(date):
    m = re.match(r"(\d{4})", date or "")
    return int(m.group(1)) if m else 0


def round_key(r):
    return tuple(int(x) for x in re.findall(r"\d+", r or ""))


def read_games(path):
    with open(path, encoding="utf-8", errors="replace") as fh:
        while True:
            g = chess.pgn.read_game(fh)
            if g is None:
                return
            yield g


def main():
    raw = os.path.abspath(sys.argv[1])
    want = sys.argv[2:]
    cfg = json.load(open(os.path.join(HERE, "players.json"), encoding="utf-8"))
    openings = load_openings(raw)
    print(f"{len(openings)} named opening positions")
    index = []
    for pid, p in cfg.items():
        if want and pid not in want:
            continue
        surname = p["match"]["surname"]
        exclude = [x.lower() for x in p["match"].get("exclude", [])]
        aliases = p.get("aliases", {})

        def is_player(name):
            n = name.lower()
            return surname in n and not any(x in n for x in exclude)

        rows, dropped, seen, sources = [], collections.Counter(), {}, []
        for si, src in enumerate(p["sources"]):
            files = sorted(glob.glob(os.path.join(raw, src["glob"]))) if "glob" in src else [os.path.join(raw, src["path"])]
            kept_here = 0
            for f in files:
                for order, g in enumerate(read_games(f)):
                    h = g.headers
                    W, B = tidy(h.get("White", "?"), aliases), tidy(h.get("Black", "?"), aliases)
                    if not (is_player(W) or is_player(B)):
                        continue
                    if g.errors:
                        dropped["illegal or unreadable moves"] += 1
                        continue
                    board = g.board()
                    start_fen = None if board.fen() == chess.STARTING_FEN else board.fen()
                    chess960 = bool(start_fen) or h.get("Variant", "").lower() in ("chess960", "fischerandom", "from position")
                    san, uci, epds = [], [], []
                    for m in g.mainline_moves():
                        san.append(board.san(m))
                        uci.append(board.uci(m, chess960=True))
                        board.push(m)
                        if len(epds) < 40:
                            epds.append(board.epd())
                    if not san:
                        dropped["no moves"] += 1
                        continue
                    date = h.get("Date", "????.??.??")
                    y = year_of(date)
                    event = h.get("Event", "?")
                    site = h.get("Site", "?")
                    if "event_by_year" in src:
                        event = src["event_by_year"].get(str(y), event)
                        site = src.get("site_by_year", {}).get(str(y), site)
                    key = (date, W.lower(), B.lower(), " ".join(uci))
                    if key in seen:
                        dropped["duplicate"] += 1
                        continue
                    seen[key] = True
                    eco, op = h.get("ECO", ""), ""
                    if not start_fen:
                        for e in reversed(epds):
                            if e in openings:
                                eco2, op = openings[e]
                                eco = eco or eco2
                                break
                    rows.append({
                        # one big file is already in playing order; broadcast files are one per event, so use date and round
                        "_sort": (y, si, date.replace("?", "0") if len(files) > 1 else "", round_key(h.get("Round", "")) if len(files) > 1 else (), files.index(f), order),
                        "d": date, "y": y, "e": event, "s": site, "r": h.get("Round", "?"),
                        "w": W, "b": B, "res": h.get("Result", "*"),
                        "we": h.get("WhiteElo", ""), "be": h.get("BlackElo", ""),
                        "eco": eco, "op": op, "fen": start_fen, "v": "960" if (chess960 and start_fen) else "",
                        "san": " ".join(san), "uci": " ".join(uci), "src": src["label"],
                        "_final": board.board_fen(),
                    })
                    kept_here += 1
            sources.append({"label": src["label"], "url": src.get("url", ""), "games": kept_here})

        # one spelling per person
        nmap = build_name_map([r["w"] for r in rows] + [r["b"] for r in rows])
        for r in rows:
            for side in ("w", "b"):
                r[side] = p["canonical"] if is_player(r[side]) else nmap.get(r[side], r[side])
        rows.sort(key=lambda r: r["_sort"])

        out, ids, finals = [], set(), {}
        for r in rows:
            r.pop("_sort")
            final = r.pop("_final")
            r["t"] = "960" if r["v"] else game_type(r["e"], r["w"], r["b"])
            h = hashlib.sha1(f'{r["d"]}|{r["w"]}|{r["b"]}|{r["uci"]}'.encode()).hexdigest()[:10]
            while h in ids:  # same game twice in a source with different headers: keep both, distinct ids
                h = hashlib.sha1(h.encode()).hexdigest()[:10]
            ids.add(h)
            finals[h] = final
            rec = {"id": h}
            rec.update({k: v for k, v in r.items() if v not in ("", None)})
            out.append(rec)

        span = f'{min(r["y"] for r in out if r["y"])}-{max(r["y"] for r in out)}'
        meta = {"id": pid, "name": p["name"], "short": p["short"], "born": p["born"], "title": p["title"],
                "canonical": p["canonical"], "games": len(out), "span": span, "sources": sources}
        os.makedirs(os.path.join(ROOT, "data", "players"), exist_ok=True)
        with open(os.path.join(ROOT, "data", "players", f"{pid}.json"), "w", encoding="utf-8", newline="\n") as fh:
            json.dump({"player": meta, "games": out}, fh, ensure_ascii=False, separators=(",", ":"))
        # final position of every game, so the tests can check the app's own move replay
        os.makedirs(os.path.join(ROOT, "test", "fixtures"), exist_ok=True)
        with open(os.path.join(ROOT, "test", "fixtures", f"{pid}-final.json"), "w", encoding="utf-8", newline="\n") as fh:
            json.dump(finals, fh, separators=(",", ":"))
        index.append({k: meta[k] for k in ("id", "name", "short", "born", "title", "games", "span")})
        types = collections.Counter(r["t"] for r in out)
        print(f"{pid}: kept {len(out)} games {span}; dropped {dict(dropped)}; types {dict(types)}")
        for s in sources:
            print(f"   {s['label']}: {s['games']}")

    # keep entries for players not rebuilt this run
    ipath = os.path.join(ROOT, "data", "players.json")
    old = json.load(open(ipath, encoding="utf-8")) if os.path.exists(ipath) else []
    done = {x["id"] for x in index}
    index = [x for x in old if x["id"] not in done] + index
    order = list(cfg.keys())
    index.sort(key=lambda x: order.index(x["id"]) if x["id"] in order else 999)
    with open(ipath, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(index, fh, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
