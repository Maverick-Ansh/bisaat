# Bisaat

**Every game of a chess champion, on your phone, struck off one by one as you study them.**

Starts with **Garry Kasparov: 2,190 games, 1976 to 2026**, from the World Under-16 Championship at age 13 to the 2026 Clutch Chess Legends match against Topalov. More players later.

**[Download the Android app (APK)](https://github.com/Maverick-Ansh/bisaat/releases/latest/download/Bisaat.apk)** · [Open in the browser](https://maverick-ansh.github.io/bisaat/)

<p>
<img src="docs/home.png" width="24%"> <img src="docs/list.png" width="24%"> <img src="docs/game.png" width="24%"> <img src="docs/pgn.png" width="24%">
</p>

## What it does

- **The full list**, oldest first: who he played, his colour, the result from his side (W / D / L), the number of moves, the opening, the event, place and date. Grouped by year, with his age.
- **Strike off** a game with one tap on its circle. Struck games get a line through them. Undo is right there.
- **To study / Studied / All**, plus filters for Won, Drawn, Lost, As White, As Black and the type of game (Classical, Rapid, Blitz, Simul, vs Computer, Chess960, Online). Search finds opponents, events, openings, places and years (`karpov 1985`, `najdorf`, `deep blue`).
- **Jump to a year** from the calendar button. Each year shows how many games and how many you have studied.
- **Open a game** to replay it on a board (tap the right half of the board for the next move, the left half to go back, or swipe), read the moves, copy or share the **PGN**, open it in Lichess, and keep your own notes.
- **Studied · next** marks the game and opens the next one in your current list, so you can work straight through.
- **Back up** your progress as a short code (copy or share it) and **restore** it on any phone.

Everything stays on the phone. No account, no internet needed after install.

## Where the games come from

| Source | Games | Years |
|---|---|---|
| [PGN Mentor](https://www.pgnmentor.com/files.html) Kasparov file | 2,120 | 1976 to 2021 |
| [Lichess broadcasts](https://lichess.org/broadcast) (Saint Louis Chess 9LX, Clutch Chess) | 70 | 2018 to 2026 |

Honest notes:

- Every game was replayed move by move with python-chess when the list was built. 12 broadcast games whose moves were broken or whose Chess960 start position was missing were left out, not guessed.
- 8 games by a different "Kasparov, Georgy" (an amateur at Kislovodsk 2013) are in the PGN Mentor file. They are excluded.
- The earliest games here are from 1976. Kasparov's games from 1973 to 1975 exist in some databases, but those sites do not allow downloads.
- The game type is read from the event name (for example "Brussels blitz", "Galicia simul"), so a few may be marked wrong.
- Opponent spellings are merged where it is clearly one person ("Short, N" and "Short, Nigel D").

## Adding another player

1. Put the raw PGN files somewhere outside the repo (this repo uses `../bisaat-data/raw`).
2. Add an entry to [`scripts/players.json`](scripts/players.json): name, how to recognise the player in PGN headers, and the source files.
3. Run `python -I scripts/build_data.py ../bisaat-data/raw <id>` (needs `pip install chess`). It writes `data/players/<id>.json` and adds the player to `data/players.json`.
4. `npm test` replays every game again in JavaScript and checks it ends on the same position python-chess found.

Struck-off games are stored per player and per game id. Ids come from the date, players and moves, so rebuilding the data keeps your progress.

## Build

Plain HTML, CSS and ES modules, no bundler. The board is [chessground](https://github.com/lichess-org/chessground) (lichess's board, GPL-3.0). Opening names are from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).

```sh
npm install
npm test                       # every game replays, filters, PGN, backup
node test/serve.mjs 8781       # then open http://localhost:8781
node test/e2e.mjs              # phone-sized Chrome run (needs the server)
```

The Android app is built by GitHub Actions ([android.yml](.github/workflows/android.yml)) with Capacitor 8: every push to `main` makes an APK artifact, and a `v*` tag makes a Release with `Bisaat.apk`. Until the release key is uploaded (`bash scripts/set-signing-secrets.sh`, run by the owner; the key itself never enters the repo) the APK is debug-signed. The debug key is kept in the Actions cache so consecutive builds can install over each other. If a new APK ever refuses to install over the old one, back up your progress in the app first, uninstall, install, restore.

## License

GPL-3.0-or-later. Game scores are facts. PGN files from PGN Mentor and Lichess.
