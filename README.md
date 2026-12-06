# Offer Brake Pilot - POC

A delegation redesign of the **Zillow Offers** purchase workflow, built as a working
proof-of-concept for **ITAI 4373** (Group 3).

**Repository:** https://github.com/215506300/Capstone-Project-AI-Implementation-Strategy

> **This is a class pilot built from the public case. Zillow did not commission it.**
> It uses public sources only. There is no live Zillow feed, no seller file, and no
> real offer is ever placed. *Build the block, not the bid.*

---

## What it is

In 2021 Zillow Offers kept buying into a turning market because a model-generated price
could be raised by hand (an "overlay," up to ~7%) to hit volume targets, and nothing
forced purchasing to slow when forecast error or renovation backlog rose. The unit took a
**$304.4M** Q3 inventory write-down, reported **$500M+** in total losses, and cut
**~2,000** jobs before shutting down on 2 November 2021.

This POC implements the missing **brake**: a four-tier human-in-the-loop control that
monitors metros, refuses to let a volume-paid desk raise a model price without a named
risk owner, and fails closed when it cannot see repair capacity.

## The four tiers

| Tier | Function | Delegation | Rule |
|------|----------|-----------|------|
| **1** | Exception, overlay & metro freeze | Human decides | The model cannot raise itself. Default is **deny**. |
| **2** | Recommended offer, stable metro | AI recommends, person releases | At or under the model. No raise key. |
| **3** | Cap service & error flag | AI releases inside a hard cap | May close a metro. May not open an exception. **Fails closed.** |
| **4** | Offer-letter format | AI executes a format task | Format only. Cannot change the number. |

Flow is one direction: **Tier 3** (open/close the metro) → **Tier 2** (recommend a price)
→ **Tier 1** (the only path that can raise a price) → **Tier 4** (print the released number).

## Live demo in 60 seconds

1. **Metro monitor** - Austin and Phoenix are watched each week. Step the week forward with
   *Next ›*. By **W3** the predicted-vs-resale gap breaches the line and the repair series
   goes missing, so both metros close (**fail-closed**).
2. **Route a clean offer** (W1, requested = model) → it becomes a **Tier 2 recommendation**;
   a purchaser can release it.
3. **Try an overlay** (requested **above** model) → it is **blocked** and routed to the
   **Tier 1 exception gate**.
4. As **Purchasing**, you cannot approve it. Switch to **Head of Home-Buying Risk**, enter a
   name and reason, and approve or deny. Default is deny; nothing releases on silence.
5. **Letter (Tier 4)** prints only after a release, at the released price, with the model
   disclosure and no concession.
6. **Analytics** show live KPIs and the five **tabletop pass/fail** checks.

## Running it

No build step, no dependencies - it is plain HTML/CSS/vanilla JS.

```bash
# from the repo root:
cd 01-poc-application

# option A: just open it
open index.html            # macOS  (use `xdg-open` on Linux, or double-click)

# option B: serve it (recommended, avoids any file:// quirks)
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Running the tests

The brake engine is pure (no DOM), so it is tested directly with Node:

```bash
node tests/brake.test.js
```

## Project structure

```
01-poc-application/
├── README.md
├── index.html          # layout + section scaffolding
├── css/
│   └── styles.css      # design tokens (validated data-viz palette) + layout
├── js/
│   ├── data.js         # case facts, declared thresholds, weekly metro signals, tier scores
│   ├── brake.js        # the brake engine: evaluateMetro, routeOffer, decideException,
│   │                   #   generateLetter, tabletopChecks  (pure functions)
│   └── app.js          # UI state + rendering; forwards actions to the engine
└── tests/
    └── brake.test.js   # 14 unit checks on the engine
```

## Architecture notes

- **`data.js` is the only place with numbers.** Public case facts are labelled and never
  recomputed. The weekly metro signals are *illustrative pilot inputs* that reproduce the
  public 2021 pattern; they are not Zillow's internal figures. Thresholds are **declared in
  advance** - a brake's lines are policy, never tuned to the week they judge.
- **`brake.js` holds every decision** as pure functions, which is why it can be unit-tested
  without a browser. The UI cannot overrule it.
- **Fail-closed by construction:** a missing repair series closes the metro on its own.
- **Separation of duty:** `decideException` rejects any approval that is not from the risk
  role or that lacks a named owner.
- **Tier 4 cannot change a price:** the letter copies the released price verbatim; a
  tabletop check asserts `letter.price === releasedPrice`.

## Sources

Zillow Form 8-K (2 Nov 2021); Form 10-Q for the quarter ended 30 Sep 2021; Inman; GeekWire;
RealTrends / HousingWire. Full discovery notes and the decision log are in the project's
written documentation.

## Team - Group 3

Elizabeth Carrillo (PM & response path) · Eduardo Cabrera Lopez (technical lead, tier design) ·
Kaire Campomanes (business analyst) · Maira Tanweer (case analyst & sourcing).
