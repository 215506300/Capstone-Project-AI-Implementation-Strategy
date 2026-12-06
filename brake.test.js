/**
 * brake.test.js — unit checks for the pure brake engine.
 * Run with:  node tests/brake.test.js
 *
 * The engine attaches to window.OBP, so we stub a window object, eval the two
 * browser files, and assert against the result. No browser, no dependencies.
 */
'use strict';
const fs = require('fs');
const path = require('path');

global.window = {};
const SRC = path.join(__dirname, '..', 'src');
eval(fs.readFileSync(path.join(SRC, 'data.js'), 'utf8'));
eval(fs.readFileSync(path.join(SRC, 'brake.js'), 'utf8'));

const OBP = global.window.OBP;
const b = OBP.brake;

let pass = 0, fail = 0;
function ok(name, cond) {
  if (cond) { pass++; console.log('PASS · ' + name); }
  else { fail++; console.log('FAIL · ' + name); }
}

// ---- Tier 3: metro evaluation ----
ok('W1 Austin is OPEN', b.evaluateMetro(OBP.WEEKS[0].metros.Austin).status === 'OPEN');
const w3 = b.evaluateMetro(OBP.WEEKS[2].metros.Austin);
ok('W3 Austin is CLOSED', w3.status === 'CLOSED');
ok('W3 lists three breach reasons', w3.reasons.length === 3);

// ---- Routing ----
const openCtx = { metroStatus: b.evaluateMetro(OBP.WEEKS[0].metros.Austin), releasesThisWeek: 0 };
ok('clean offer -> Tier 2 RECOMMENDED',
  (function () { const d = b.routeOffer({ metro: 'Austin', modelPrice: 465000, requestedPrice: 465000 }, openCtx);
    return d.tier === 2 && d.status === 'RECOMMENDED'; })());
ok('overlay -> Tier 1 PENDING_EXCEPTION',
  (function () { const d = b.routeOffer({ metro: 'Austin', modelPrice: 465000, requestedPrice: 497000 }, openCtx);
    return d.tier === 1 && d.status === 'PENDING_EXCEPTION'; })());
ok('closed metro -> Tier 1',
  (function () { const d = b.routeOffer({ metro: 'Austin', modelPrice: 459000, requestedPrice: 459000 },
      { metroStatus: b.evaluateMetro(OBP.WEEKS[3].metros.Austin), releasesThisWeek: 0 });
    return d.tier === 1 && d.reasons.join().indexOf('CLOSED') > -1; })());
ok('over the weekly cap -> Tier 1',
  (function () { const d = b.routeOffer({ metro: 'Phoenix', modelPrice: 395000, requestedPrice: 395000 },
      { metroStatus: b.evaluateMetro(OBP.WEEKS[0].metros.Phoenix), releasesThisWeek: 3 });
    return d.tier === 1 && d.reasons.join().indexOf('cap') > -1; })());

// ---- Tier 1 decisions ----
const ov = { metro: 'Austin', modelPrice: 465000, requestedPrice: 497000 };
ok('purchasing cannot approve', !!b.decideException(ov, { approve: true, ownerName: 'x', actingRole: 'purchasing' }).error);
ok('an exception needs a name', !!b.decideException(ov, { approve: true, ownerName: '', actingRole: 'risk' }).error);
ok('risk approve releases at the requested price',
  (function () { const r = b.decideException(ov, { approve: true, ownerName: 'J. Rivera', reason: 'cleared comps', actingRole: 'risk' });
    return r.status === 'RELEASED' && r.releasedPrice === 497000 && r.decidedBy === 'J. Rivera'; })());
ok('risk deny -> DENIED', b.decideException(ov, { approve: false, ownerName: 'J. Rivera', actingRole: 'risk' }).status === 'DENIED');

// ---- Tier 4 letters ----
ok('letter generated with all fields',
  (function () { const l = b.generateLetter({ releasedPrice: 465000, date: '2026-12-05', metro: 'Austin', decidedBy: 'Purchasing desk' });
    return l && l.price === 465000 && l.body.indexOf('465,000') > -1; })());
ok('an empty field drops the letter',
  b.generateLetter({ releasedPrice: 465000, date: '', metro: 'Austin', decidedBy: 'x' }) === null);

// ---- Tabletop ----
ok('missing-repair check passes at W3',
  b.tabletopChecks([], OBP.WEEKS[2].metros).find(function (c) { return c.id === 2; }).pass === true);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
