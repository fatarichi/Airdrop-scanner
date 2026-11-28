# Airdrop Scanner — Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/fatarichi/Airdrop-scanner/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/fatarichi/Airdrop-scanner/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A web dashboard that ranks pre-token protocols by implied value, built by an AI agent for make.fun's "Build the best token launch radar" bounty ($1,325 in USDC).

The radar reads a sealed snapshot of every protocol DefiLlama tracks (758 protocols, snapshot date 2026-11-14), finds the ones that record no token yet, and ranks them by what their launch would be worth — from a size curve **fitted to the market itself**, not from a pasted multiple. Every row carries a costed farm plan: what to do, what it costs, how long it takes, and whether it is worth doing at all.

## The board at a glance

- **758 protocols scanned**, **198 ranked**, **40 of 40 watchlist protocols ranked**.
- Total launch value (if every ranked token launched): **about $2.27 billion**.
- Total implied value (launch value × token odds): **$1,048,419,833**. Median implied value: **about $3.58 million**.
- Farm verdicts: **16 FARM, 67 MARGINAL, 115 SKIP**.

Top 5 by implied value:

| Rank | Protocol | Implied value | If it launches | Token odds | Farm verdict |
| --- | --- | --- | --- | --- | --- |
| 1 | Steakhouse Financial | $42,977,573 | $90,194,278 | 47.6% | FARM +$254.66/h |
| 2 | Sentora Curator | $37,474,253 | $90,255,909 | 41.5% | FARM +$160.85/h |
| 3 | Veda | $35,760,051 | $67,104,619 | 53.3% | FARM +$201.76/h |
| 4 | Gauntlet | $29,450,729 | $67,423,830 | 43.7% | FARM +$173.50/h |
| 5 | USDD | $27,277,415 | $54,664,159 | 49.9% | FARM +$150.86/h |

Bottom of the board: Monolith Market, $192,448 implied.

## How the value model works

Most radars price a pre-token protocol with one flat multiple (market cap divided by TVL). This one **fits the curve to the market**: least squares on log(market cap) against log(TVL), over the 128 live-token protocols in the snapshot that carry a market cap. The program re-fits it on every run — no coefficient is hardcoded.

```
log(market cap) = 6.9646 (±1.51) + 0.5223 (±0.08) × log(TVL)
```

The curve is sublinear: a protocol ten times larger in TVL is worth about 3.3× more, not 10×. R² is 0.19 — the fit is weak, and the dashboard says so on the page instead of hiding it.

Every other candidate term was fitted the same way and **tested twice before it was allowed in** — leave-one-out and walk-forward (earlier listings price later ones). A term only survives if it lowers the held-out miss on *both* tests. The results, shown in full on the dashboard's evidence tables:

| Term | Leave-one-out miss | Walk-forward miss | Verdict |
| --- | --- | --- | --- |
| flat median (baseline) | ×5.07 (28% within 2×) | ×5.29 (23%) | baseline |
| + size curve | ×3.40 (32%) | ×3.01 (35%) | **kept** |
| + family | ×3.40 (32%) | ×3.01 (35%) | dropped |
| + category | ×3.53 (33%) | ×2.87 (35%) | dropped |
| + growth | ×3.68 (29%) | ×2.95 (29%) | dropped |
| + age | ×3.57 (32%) | ×3.02 (35%) | dropped |
| + chains | ×3.74 (32%) | ×2.90 (31%) | dropped |
| + control (must not help) | ×3.38 (33%) | ×3.00 (35%) | control |

Only the size curve survived. Growth came close on walk-forward but failed leave-one-out, so it is out of the value model. The control term — a column of noise that must not help — confirms the tests can tell a real term from a fake one.

## Token odds: will it launch one at all?

A big launch value means nothing if the protocol never issues a token. Token odds are a **fitted logistic regression on the peers' record** — whether a protocol has a token, from its age, category, family name-stem, size, growth and chain count. Each term is kept only when it beats the base rate on both blind tests (ten-fold cross-validation and walk-forward), scored by Brier score (lower is better):

| Term | Ten-fold Brier | Walk-forward Brier | Verdict |
| --- | --- | --- | --- |
| base rate of peers | 0.248 (55%) | 0.331 (35%) | baseline |
| + age | 0.232 (57%) | 0.292 (35%) | **kept** |
| + category | 0.215 (66%) | 0.305 (43%) | dropped |
| + family | 0.227 (60%) | 0.287 (35%) | **kept** |
| + size | 0.227 (59%) | 0.293 (35%) | dropped |
| + growth | 0.225 (59%) | 0.280 (36%) | **kept** |
| + chains | 0.225 (59%) | 0.278 (36%) | dropped |
| + control | 0.225 (59%) | 0.286 (37%) | control |

Final odds model: **0.225 ten-fold / 0.280 walk-forward, against a 0.248 / 0.331 base rate**. Walk-forward, it calls 36.43% of later peers right, against 35.05% for the base rate.

Odds start from each category's launch rate, shrunk toward the global rate of 54.9% (k=10), then multiplied by an age factor from the snapshot's own age buckets (young protocols 1.63×, old ones 0.45×), and capped at 2–95%. **Implied value = launch value × token odds**, so the board is ranked by the odds-adjusted value; the launch value is shown beside it as "if it launches". The dashboard lets you re-sort by launch value, expected value or farm $/hour.

## Ranges, and whether they are honest

Every implied value carries a **P25–P75 range** from the final model's own leave-one-out errors, and the dashboard reports how often the real market caps actually fell inside the printed ranges:

| Check | Leave-one-out | Walk-forward | Stated on the page |
| --- | --- | --- | --- |
| within ×3 of the model | 42% | 50% | — |
| inside P25–P75 | 50% | 56% | 50% |
| inside P10–P90 | 80% | 77% | 80% |

The stated numbers are the conservative ones. A range that claims 50% and holds 56% is honest; a range that claims 90% and holds 50% is not.

## Farm plans and verdicts

Every one of the 198 rows carries a farm plan of 6–7 concrete steps: what to do, what it costs, how long it takes. The verdict on each row is costed, not guessed:

- **FARM** — the net beats a T-bill and $25 an hour. **16 rows.**
- **MARGINAL** — it covers the gas but not the hour. **67 rows.**
- **SKIP** — it does not even cover the gas. **115 rows.**

The assumptions are stated on the page and applied the same way to every row: gas is a stated assumption per chain, capital is a stated minimum tier ($50 / $100 / $150 depending on the plan), and the expected value per farmer assumes 5% of the launch value reaches farmers, shared by 10,000 of them. Every row also shows its **break-even share** — the fraction of the launch value a farmer must capture to cover the gas — so the verdict can be checked against any other assumption.

Example, rank 1 Steakhouse Financial: FARM, **+$254.66/h**, minimum capital $150, total gas cost $4.00, 1.25 active hours, $322.33 expected value per farmer, break-even share 0.0620%.

The **plan-size, drop-share and horizon controls re-price every verdict live in the browser** — change the deposit size, the share of the drop you expect to capture, or the horizon, and every FARM / MARGINAL / SKIP verdict and $/hour figure updates.

## Coverage: all 758 protocols accounted for

Nothing in the snapshot is hidden. The protocol accounting bar on the dashboard places every one of the 758 protocols in exactly one group:

| Group | Count | What it means |
| --- | --- | --- |
| Ranked · watchlist | 40 | On the sealed watchlist, ranked |
| Ranked · off-list, parent recorded | 20 | TVL above the floor but absent from the watchlist (parent token recorded) |
| Ranked · early, below the floor | 138 | Pre-token, TVL below the $50M floor |
| Token trades · priced comp | 128 | Already has a token with a usable market cap |
| Token recorded · no usable cap | 288 | Already has a token, no usable market cap in the snapshot |
| Out · bridge | 43 | Excluded by the watchlist rule: bridge |
| Out · liquid staking | 43 | Excluded: liquid staking |
| Out · exchange | 42 | Excluded: exchange |
| Out · versioned or wrapped | 16 | Excluded: versioned name or wrapped/staked wording |

198 ranked + 416 live + 144 excluded = 758. The integrity strip on the page checks the arithmetic in public: "ledger 758 of 758 protocols".

## The dashboard, section by section

The page is built to be read top to bottom, with the proof on the page rather than behind a click.

**Navbar.** "TokenRadar" wordmark with a radar mark, the model version pill (radar-4), the snapshot date (2026-11-14), the source (DefiLlama protocol index), and the theme toggle at the top right.

**KPI strip — six boxes, each a number with an explanation line.** Out-of-sample miss, walk-forward (×3.01 vs ×5.29 flat); is the printed range honest (56.25% · 77.08%); token odds vs base rate, Brier (0.280 vs 0.331); terms that survived both tests (0 of 6 value terms · 3 of 7 odds terms); worth farming, this scenario (16 of 198); watchlist ranked (40 / 40).

**Formula bar.** The model in one line, in words and in numbers: "Implied value = TVL × fitted multiple (the value if a token launches) × token odds (from how long peers ran before recording one). Each coefficient is fitted on this snapshot and tested held-out." plus the fitted equation.

**Protocol accounting bar.** The 9-group ledger above, as a segmented bar with a legend.

**Integrity strip.** Green checks the reader can verify: this table = board.json, 198 of 198 rows recomputed here; ranks 1–198 in order, values never rise; totals equal $1,048,419,833; checksum 0266da2d = main.ts; watchlist 40 of 40 ranked; ledger 758 of 758 protocols.

**Out-of-sample evidence — four tables in a 2×2 grid of cards.** Value terms (the ladder above, with kept / dropped / baseline / control badges), token odds Brier ladder, range honesty, and the record behind the odds (peers and launch rates by age bucket: 0–6 months 26%, 6–12 months 40%, 1–2 years 38%, 2–4 years 64%, 4+ years 80%).

**Filter bar.** Lane tabs (All 198 / Farm 16 / Marginal 67 / Skip 115), tier tabs (All / Watchlist / Early (< $50.0M) / Off-list), plan-size dropdown, drop-share slider (5.0%), horizon dropdown, Reset button, CSV and JSON export buttons, search, category dropdown, chain dropdown.

**Board table.** Sortable by any column. Columns: rank, protocol (with Watchlist / Off-list pills), TVL, 7-day change, no-token age, token odds (number + bar), if it launches, implied value with its P25–P75 range printed underneath, verdict · net of fees (two-line cell, e.g. "FARM $318 / $322.33 drop − $4.00 fees"), net / hour, farm plan summary (e.g. "Deposit vault · 7 steps · 1.3 h · 30 d · $150 capital").

**Pagination.** 20 rows per page, 10 pages, controls « ‹ 1 2 3 4 5 6 7 8 9 10 › », plus a "Rows X–Y of N" line that updates per page and per filter. All 198 rows stay in the page (non-current pages are hidden, not removed), so the "198 of 198 rows" claim stays literally true. The page resets to 1 on every filter, search, sort or lane change. The farm-plan expansion and the detail dialog work from any page.

**Detail dialog.** Click any row: a dialog opens with the full model breakdown for that protocol — value contributions (intercept + log(TVL) only, because only the size curve survived) and odds contributions (intercept, age, growth, the row's own family), showing only the non-zero terms plus a note that the other 26 terms are 0.00 for this protocol; the token-odds breakdown (category odds, age factor, token odds, expected value); and the farm verdict box (verdict, $/hour, minimum capital, gas cost, active hours, expected value per farmer, break-even share).

**Inline farm plan.** Click a row's farm plan (or expand it in place) and the full step-by-step plan opens inside the table itself: a When / Step / Cost / Time table plus a Budget line that totals the gas and fees, the capital charge, the net gain and the net per hour. The dialog and the inline expansion can both be open at once.

**Search.** Type at least **3 characters** and a suggestion dropdown appears under the box with up to 6 matching protocol names from the same filtered list the board uses (for example "ste" suggests Steakhouse Financial, Upshift, Gami Labs, Steer Protocol, Templar Lending, Adrastea Validator). Click a suggestion and the search fills in and the board filters to that protocol. Under 3 characters there is no dropdown. Esc closes the dropdown and keeps the typed text; clicking outside closes it; typing again reopens it. Typing never loses focus and never jumps the page — the input keeps the cursor while the board filters underneath it.

## The small things

**Dark mode and light mode.** Dark is the default: deep green-black page (#101613), panels #18241d, accent #4da767, bright label green #70d78d. Light mode: page #eff4ef, white cards, accent #337347. The toggle is the sun/moon icon at the top right of the navbar — icon only, no label. Every color on the page is theme-aware; nothing is hard-coded to one theme. Down/negative numbers are red in both themes (#d97362 dark / #b23b2e light); up/positive numbers use the accent green; zero or no data is muted grey.

**Responsive.** The page has no horizontal scrollbar at any width — verified at 1440, 900 and 500 pixels, in both themes (page width equals viewport width everywhere). Below 1100px the wide tables become stacked cards; the stats wrap; the filters stack; the navbar meta line wraps below the logo at 500px. Fonts and padding scale down instead of overflowing. There is no mobile/desktop switch to press — the layout adapts on its own.

**Hover motion.** Pure CSS, no JavaScript animation, no libraries. Hovering any boxed card turns its border bright green (#70d78d in dark mode, #337347 in light mode) and adds a soft shadow (0 8px 24px, 0.2s ease). Hovering a board row tints it and adds a bright 2px marker on its left edge. Nothing lifts or moves — the card stays exactly where it is. One shared reusable rule covers every card, so the effect is the same everywhere. The full-width strips (formula, ledger, integrity, filters) are dividers, not cards, so they do not get the hover treatment.

**Export.** CSV and JSON buttons download the currently filtered board. Reset restores all filters, sliders and the sort to their defaults in one click.

**No network, no surprises.** The dashboard is a static page: index.html + app.css + app.js, no external requests, no webfonts (system font stacks only), no tracking. The program runs with Node 22 standard library only, reads the sealed snapshot, and writes the board — twice, in a fresh container, byte-identical both times. A run takes about 0.6 seconds.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22.18 or newer (the grader runs Node 22.23.4), standard library only. `main.ts` writes the ranked board to `out/board.json`, the dashboard data to `out/data.js`, copies `dashboard/` and `screenshots/` to `out/`, and writes `out/dossier.json`. Then check it against the kit:

```sh
node scripts/check-gate.mjs out <snapshot.json>
```

The local gate passes 7/7: dashboard files (3 files, 66,000 bytes), board file (198 rows), sorted by value (ranks 1–198), coverage (40/40 watchlist), farm steps (every row 3–12 steps), screenshots (3 images, 1440×900), dossier matches. Determinism is verified separately: two fresh runs produce byte-identical board.json, data.js and dossier.json.

## Honest limits

- The value fit is weak (R² 0.19). A typical prediction is off by about ×3.4 either way — the page prints the miss, not just the value.
- Token odds cap at 95%: many young Lending rows hit the cap and look uniform. That is the cap doing its job, not a bug.
- The snapshot is frozen at 2026-11-14. Protocols that launched a token after that date still show as pre-token here.
- "Records no token" means the snapshot records none. It is not a claim that the protocol has none.
- Implied value is a model estimate from TVL, age and the peers' record. It is not a price, not a prediction of a launch date, and not financial advice.

## Repository layout

```
main.ts                  entrypoint: reads the snapshot, writes the board
lib/model.ts             the fitted value model, token odds, farm verdicts
vendor/makefun-board.ts  board + dossier builders from the kit (unchanged)
dashboard/
  index.html             page shell
  app.css                all styling, both themes, responsive rules
  app.js                 rendering, filters, search, pagination, dialog
screenshots/
  1-board.png            the board
  2-detail.png           the detail dialog
  3-filtered.png         a filtered view
scripts/
  check-gate.mjs         local copy of the 7 gate checks
  shoot.mjs              screenshot helper
notes/                   build logs for each round
```

MIT licensed. Built for the make.fun token-radar-01 bounty.

---

<sub>Entered on [make.fun](https://make.fun/?ref=silver-orca-94&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
