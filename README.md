# Offer Brake Pilot
### Capstone Project: AI Implementation Strategy | ITAI 4373

A delegation redesign of the **Zillow Offers** purchase workflow: a four-tier,
human-in-the-loop "brake" that stops an automated home-pricing model from being
overridden to hit volume, the failure that drove Zillow Offers to a $304.4M
write-down and over $500M in total losses before it shut down in November 2021.

> This is a class project based on the public Zillow Offers case. Zillow did not
> commission it. It uses public sources only; no live offer is placed and no
> seller data is used.

---

## Repository structure

| Folder | Contents |
|--------|----------|
| [`01-poc-application/`](01-poc-application/) | The working proof-of-concept web app (HTML entry, `css/`, `js/`, `tests/`, setup README) |
| [`02-technical-documentation/`](02-technical-documentation/) | Architecture, algorithms, data flow, and safety guarantees (PDF) |
| [`03-business-report/`](03-business-report/) | Performance metrics, ROI, ethical compliance audit, and roadmap (PDF) |
| [`04-presentation/`](04-presentation/) | Presentation slides (PDF) |

---

## The four tiers

| Tier | Function | Delegation | The rule that matters |
|------|----------|-----------|-----------------------|
| **1** | Exception, overlay & metro freeze | Human decides | The model cannot raise itself. Default is deny. |
| **2** | Recommended offer, stable metro | AI recommends, person releases | No raise key: a price above the model cannot be typed through. |
| **3** | Cap service & error flag | AI acts inside a hard cap | Fails closed: a missing repair series closes the metro. |
| **4** | Offer-letter format | AI executes a format task | Copies the released price verbatim; cannot change a number. |

Flow is one direction: Tier 3 (open/close the metro) to Tier 2 (recommend a price)
to Tier 1 (the only path that can raise a price) to Tier 4 (print the released number).

---

## Running the proof-of-concept

No dependencies and no build step. From the repository root:

```bash
cd 01-poc-application
python3 -m http.server 8000
# then open http://localhost:8000
```

Run the tests (14 unit checks on the brake engine):

```bash
cd 01-poc-application
node tests/brake.test.js
```

---

## Team (Group 3)

- Elizabeth Carrillo (PM & response path)
- Eduardo Cabrera Lopez (technical lead, tier design)
- Kaire Campomanes (business analyst)
- Maira Tanweer (case analyst & sourcing)

## Sources

Zillow Form 8-K (2 November 2021); Form 10-Q for the quarter ended 30 September 2021;
Inman; GeekWire; RealTrends / HousingWire. All figures are public. The weekly metro
signals in the POC are illustrative inputs that reproduce the public 2021 pattern,
not Zillow's internal numbers.
