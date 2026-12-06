/**
 * data.js - Case-derived inputs for the Offer Brake Pilot POC.
 *
 * SOURCING NOTE (read this first):
 * Every public figure below comes from Zillow's 2 Nov 2021 Form 8-K, the
 * Q3-2021 Form 10-Q, and contemporaneous reporting (Inman, GeekWire,
 * RealTrends/HousingWire). The *weekly metro series* (error gaps, inventory
 * days, repair-series status) are ILLUSTRATIVE pilot inputs built to reproduce
 * the public 2021 pattern - a hot metro, a widening predicted-vs-resale gap,
 * and a renovation backlog. They are NOT Zillow's internal numbers. We never
 * had the offer file, the overlay log, or a contractor headcount, and we do not
 * invent them. The thresholds are declared in advance, in writing, exactly as a
 * brake should be - never learned from the week it is judging.
 *
 * This is a class pilot built from the public case. Zillow did not commission it.
 */
(function (OBP) {
  'use strict';

  // ---- Public case facts (filings + reporting). Displayed, never recomputed. ----
  OBP.CASE = {
    org: 'Zillow Offers',
    window: '2018 - 2 November 2021',
    buysQ2_2021: 3800,          // ~3,800 homes purchased, Q2 2021
    buysQ3_2021: 10000,         // nearly 10,000 homes purchased, Q3 2021
    resoldQ3_2021: 3000,        // ~3,000 homes resold, Q3 2021
    overlayUpToPct: 7,          // staff raised offers by hand, up to ~7% over model
    writedownUSD: 304_400_000,  // $304.4M Q3 inventory write-down
    totalLossUSD: 500_000_000,  // reported total losses above $500M
    jobsCut: 2000,              // ~2,000 roles (~25% of workforce)
    unitEconSwingBps: 1200,     // ~1,200 bps swing Q2 -> expected -500 to -700 bps Q4
    metrosNamed: ['Austin', 'Phoenix'] // named in analyst reviews
  };

  // ---- Declared-in-advance brake thresholds (the "written line"). ----
  // Illustrative values for the pilot. A brake's thresholds are policy, set
  // before the week is seen; they are not tuned to pass a given week.
  OBP.THRESHOLDS = {
    errorGapBreachPct: 3.0,     // predicted-vs-resale gap at/above this => metro closes
    inventoryDaysBreach: 90,    // inventory days at/above this => metro closes
    weeklyVolumeCap: { Austin: 4, Phoenix: 3 } // releases/week, tied to repair slots
  };

  // ---- Four-tier delegation scores (from the midterm; Module 02 scoring). ----
  // Higher total = more human control. 20-25 Tier 1, 15-19 Tier 2,
  // 10-14 Tier 3, 5-9 Tier 4. The tier is on the TASK.
  OBP.TIERS = [
    {
      tier: 1, name: 'Exception, overlay & metro freeze', total: 24,
      rule: 'Human decides. The model cannot raise itself.',
      scores: { financial: 5, operational: 5, reputational: 5, complexity: 4, expertise: 5 }
    },
    {
      tier: 2, name: 'Recommended offer, stable metro', total: 17,
      rule: 'AI recommends at/under its own price. A person releases. No raise key.',
      scores: { financial: 4, operational: 3, reputational: 3, complexity: 3, expertise: 4 }
    },
    {
      tier: 3, name: 'Cap service & error flag', total: 13,
      rule: 'May close a metro. May not open an exception. Fails closed.',
      scores: { financial: 3, operational: 3, reputational: 2, complexity: 3, expertise: 2 }
    },
    {
      tier: 4, name: 'Offer-letter format', total: 6,
      rule: 'Format only. Cannot change the number.',
      scores: { financial: 1, operational: 1, reputational: 2, complexity: 1, expertise: 1 }
    }
  ];

  // ---- Weekly monitored series, one row per metro per week (ILLUSTRATIVE). ----
  // Reproduces the arc: stable through early 2021, then a widening gap and a
  // repair backlog appear and the brake closes the metro. `repair: 'missing'`
  // models the October 2021 contractor/inspector shortage (binary, because the
  // case gave a shortage, not a headcount).
  OBP.WEEKS = [
    {
      label: 'W1 · early 2021 (stable)',
      metros: {
        Austin:  { errorGapPct: 1.1, inventoryDays: 52, repair: 'available', modelMedianPrice: 465000 },
        Phoenix: { errorGapPct: 0.9, inventoryDays: 48, repair: 'available', modelMedianPrice: 395000 }
      }
    },
    {
      label: 'W2 · market heating',
      metros: {
        Austin:  { errorGapPct: 2.0, inventoryDays: 68, repair: 'available', modelMedianPrice: 472000 },
        Phoenix: { errorGapPct: 1.8, inventoryDays: 60, repair: 'available', modelMedianPrice: 401000 }
      }
    },
    {
      label: 'W3 · gap widening, backlog appears',
      metros: {
        Austin:  { errorGapPct: 3.4, inventoryDays: 93, repair: 'missing', modelMedianPrice: 468000 },
        Phoenix: { errorGapPct: 3.1, inventoryDays: 88, repair: 'missing', modelMedianPrice: 398000 }
      }
    },
    {
      label: 'W4 · turning market (Oct-2021 pattern)',
      metros: {
        Austin:  { errorGapPct: 4.2, inventoryDays: 110, repair: 'missing', modelMedianPrice: 459000 },
        Phoenix: { errorGapPct: 3.9, inventoryDays: 102, repair: 'missing', modelMedianPrice: 389000 }
      }
    }
  ];

  OBP.METROS = ['Austin', 'Phoenix'];

})(window.OBP = window.OBP || {});
