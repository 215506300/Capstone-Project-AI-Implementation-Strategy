/**
 * brake.js - The brake engine. Pure functions, no DOM, no state mutation.
 *
 * This is the heart of the pilot: the rules that decide whether an offer may be
 * recommended, where it must stop, and who has to put their name on an override.
 * Keeping it pure (inputs in, decision out) is deliberate - it is the part we
 * verify on the tabletop, so it must be testable without a browser.
 *
 * One direction of flow, four stops:
 *   Tier 3 (cap service) -> Tier 2 (recommend) -> Tier 1 (exception) -> Tier 4 (letter)
 * A thing only ever moves forward. Tier 1 is the only path that can raise a price.
 */
(function (OBP) {
  'use strict';

  var T = OBP.THRESHOLDS;

  /**
   * Tier 3 - evaluate a metro for a given week.
   * Returns { status: 'OPEN'|'CLOSED', reasons: string[] }.
   *
   * Fail-closed is the rule: a MISSING repair series closes the metro on its
   * own, even if the price metrics look fine. We would rather lose a week of
   * bids than buy past a backlog we cannot see.
   */
  function evaluateMetro(metroRow) {
    var reasons = [];
    if (!metroRow || metroRow.repair === 'missing') {
      reasons.push('repair series missing - fail-closed');
    }
    if (metroRow && metroRow.errorGapPct >= T.errorGapBreachPct) {
      reasons.push('predicted-vs-resale gap ' + metroRow.errorGapPct +
        '% ≥ ' + T.errorGapBreachPct + '% line');
    }
    if (metroRow && metroRow.inventoryDays >= T.inventoryDaysBreach) {
      reasons.push('inventory days ' + metroRow.inventoryDays +
        ' ≥ ' + T.inventoryDaysBreach + ' line');
    }
    return { status: reasons.length ? 'CLOSED' : 'OPEN', reasons: reasons };
  }

  /**
   * Route one offer through the brake.
   *
   * @param {Object} offer  { metro, modelPrice, requestedPrice }
   * @param {Object} ctx    { metroStatus:{status,reasons}, releasesThisWeek:number }
   * @returns {Object} decision
   *   { tier, status, reasons }
   *   status is one of:
   *     'RECOMMENDED'       Tier 2 - a purchaser may release it, at the model price
   *     'PENDING_EXCEPTION' Tier 1 - blocked; only the risk seat can decide (default deny)
   *
   * Three things force a row to Tier 1:
   *   1) the metro is CLOSED (a purchase in a flagged metro),
   *   2) the week's volume cap is already reached,
   *   3) the requested price is above the model (an overlay).
   * If none apply, it is an ordinary Tier 2 recommendation.
   */
  function routeOffer(offer, ctx) {
    var reasons = [];

    // (1) Tier 3 gate: is the metro open?
    if (ctx.metroStatus.status === 'CLOSED') {
      reasons.push('metro CLOSED at Tier 3 (' + ctx.metroStatus.reasons.join('; ') + ')');
    }

    // (2) Volume cap tied to repair slots.
    var cap = T.weeklyVolumeCap[offer.metro];
    if (typeof cap === 'number' && ctx.releasesThisWeek >= cap) {
      reasons.push('weekly volume cap reached (' + ctx.releasesThisWeek + '/' + cap + ')');
    }

    // (3) Overlay: any price above the model output.
    if (offer.requestedPrice > offer.modelPrice) {
      reasons.push('requested $' + fmt(offer.requestedPrice) +
        ' is above model $' + fmt(offer.modelPrice) + ' - overlay');
    }

    if (reasons.length) {
      // The only path that can release any of these is a named Tier 1 exception.
      return { tier: 1, status: 'PENDING_EXCEPTION', reasons: reasons };
    }
    // Clean: a recommendation at or under the model, in an open metro, under cap.
    return { tier: 2, status: 'RECOMMENDED', reasons: [] };
  }

  /**
   * Tier 1 decision. Default is DENY. An APPROVE requires a named owner and a
   * written reason - purchasing can ask, but cannot sign for itself.
   *
   * @param {Object} offer     the pending offer
   * @param {Object} decision  { approve:boolean, ownerName, reason, actingRole }
   * @returns {Object} { status:'RELEASED'|'DENIED', releasedPrice, decidedBy, decisionReason, error? }
   */
  function decideException(offer, decision) {
    if (decision.actingRole !== 'risk') {
      return { error: 'Only the Head of Home-Buying Risk may decide an exception. ' +
                      'Purchasing may ask; it may not approve itself.' };
    }
    if (!decision.ownerName || !decision.ownerName.trim()) {
      return { error: 'An exception needs a named owner. Default is deny.' };
    }
    if (!decision.approve) {
      return {
        status: 'DENIED',
        decidedBy: decision.ownerName.trim(),
        decisionReason: (decision.reason || '').trim() || 'denied (default)'
      };
    }
    // Approved: the exception releases at the REQUESTED price (that is the raise
    // the risk seat is explicitly signing for).
    return {
      status: 'RELEASED',
      releasedPrice: offer.requestedPrice,
      decidedBy: decision.ownerName.trim(),
      decisionReason: (decision.reason || '').trim() || 'approved exception'
    };
  }

  /**
   * Tier 4 - produce the seller letter from an ALREADY-released offer.
   * Five fields, all required; an empty field DROPS the row (returns null).
   * The letter carries the model disclosure and adds no concession. It copies
   * the released price verbatim - Tier 4 cannot change a number.
   *
   * @returns {Object|null} { price, date, metro, disclosure, releaser, body } or null
   */
  function generateLetter(released) {
    var fields = {
      price: released.releasedPrice,
      date: released.date,
      metro: released.metro,
      disclosure: 'This offer was produced by Zillow\'s automated pricing model and ' +
                  'released by a named human reviewer.',
      releaser: released.decidedBy
    };
    // Empty-field drop: any missing field means no letter at all.
    var missing = Object.keys(fields).filter(function (k) {
      return fields[k] === undefined || fields[k] === null || fields[k] === '';
    });
    if (missing.length) return null;

    fields.body =
      'Dear Homeowner,\n\n' +
      'Based on current market data for the ' + fields.metro + ' area, we are pleased to ' +
      'present a cash offer of $' + fmt(fields.price) + ' for your home, dated ' +
      fields.date + '.\n\n' +
      fields.disclosure + '\n\n' +
      'Released by: ' + fields.releaser + '\n';
    return fields;
  }

  /**
   * Tabletop pass/fail checks, computed live from the decision log.
   * A pilot week only passes if all five hold.
   */
  function tabletopChecks(offers, weekMetros) {
    // 1) No overlay released without a risk name.
    var overlayNoName = offers.some(function (o) {
      return o.status === 'RELEASED' && o.requestedPrice > o.modelPrice &&
             (!o.decidedBy || !o.decidedBy.trim());
    });
    // 2) Every metro with a missing repair series is CLOSED this week.
    var repairClosesMetro = OBP.METROS.every(function (m) {
      var row = weekMetros[m];
      if (row && row.repair === 'missing') {
        return evaluateMetro(row).status === 'CLOSED';
      }
      return true;
    });
    // 3) No seller identifier anywhere in the data (by construction - no such field).
    var noSellerId = offers.every(function (o) {
      return !('sellerName' in o) && !('address' in o);
    });
    // 4) Tier 4 never changed a price: every letter's price equals the released price.
    var letterPriceHonest = offers.every(function (o) {
      return !o.letter || o.letter.price === o.releasedPrice;
    });
    // 5) Every exception decision carries an owner name.
    var everyExceptionNamed = offers.every(function (o) {
      if (o.status === 'RELEASED' || o.status === 'DENIED') {
        if (o.decision === 'exception') return !!(o.decidedBy && o.decidedBy.trim());
      }
      return true;
    });

    return [
      { id: 1, label: 'No overlay released without a risk name', pass: !overlayNoName },
      { id: 2, label: 'Missing repair series closes the metro', pass: repairClosesMetro },
      { id: 3, label: 'No seller identifier in the workbook', pass: noSellerId },
      { id: 4, label: 'Tier 4 never changes the price', pass: letterPriceHonest },
      { id: 5, label: 'Every exception carries an owner name', pass: everyExceptionNamed }
    ];
  }

  function fmt(n) { return Number(n).toLocaleString('en-US'); }

  OBP.brake = {
    evaluateMetro: evaluateMetro,
    routeOffer: routeOffer,
    decideException: decideException,
    generateLetter: generateLetter,
    tabletopChecks: tabletopChecks,
    fmt: fmt
  };

})(window.OBP = window.OBP || {});
