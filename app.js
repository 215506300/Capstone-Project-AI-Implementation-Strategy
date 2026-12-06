/**
 * app.js — UI state and rendering for the Offer Brake Pilot POC.
 *
 * All brake decisions live in brake.js; this file only holds screen state,
 * renders it, and forwards user actions to the engine. We re-render the whole
 * board on every change — the state is tiny and this keeps the UI honest (what
 * you see is always derived from state, never patched by hand).
 */
(function (OBP) {
  'use strict';

  var brake = OBP.brake;
  var fmt = brake.fmt;

  var state = {
    week: 0,
    role: 'purchasing',        // 'purchasing' | 'risk'
    offers: [],                // see addOffer() for shape
    nextId: 1
  };

  // ---------- derived helpers ----------
  function currentWeek() { return OBP.WEEKS[state.week]; }
  function metroStatus(metro) { return brake.evaluateMetro(currentWeek().metros[metro]); }
  function releasesThisWeek(metro) {
    return state.offers.filter(function (o) {
      return o.weekIndex === state.week && o.metro === metro && o.status === 'RELEASED';
    }).length;
  }
  function today() { return new Date().toISOString().slice(0, 10); }

  // ---------- actions ----------
  function addOffer(metro, modelPrice, requestedPrice) {
    var ctx = {
      metroStatus: metroStatus(metro),
      releasesThisWeek: releasesThisWeek(metro)
    };
    var offer = {
      id: state.nextId++,
      weekIndex: state.week,
      metro: metro,
      modelPrice: modelPrice,
      requestedPrice: requestedPrice
    };
    var decision = brake.routeOffer(offer, ctx);
    offer.tier = decision.tier;
    offer.status = decision.status;          // RECOMMENDED | PENDING_EXCEPTION
    offer.reasons = decision.reasons;
    offer.decision = decision.tier === 1 ? 'exception' : 'recommend';
    state.offers.unshift(offer);
    render();
  }

  // Tier 2 release by a purchaser — at the model price, never above.
  function releaseRecommended(id) {
    var o = find(id);
    if (!o || o.status !== 'RECOMMENDED') return;
    o.status = 'RELEASED';
    o.releasedPrice = o.modelPrice;
    o.date = today();
    o.decidedBy = 'Purchasing desk (release)';
    o.letter = brake.generateLetter(o);
    render();
  }

  // Tier 1 decision by the risk seat.
  function decide(id, approve) {
    var o = find(id);
    if (!o || o.status !== 'PENDING_EXCEPTION') return;
    var result = brake.decideException(o, {
      approve: approve,
      ownerName: val('name-' + id),
      reason: val('reason-' + id),
      actingRole: state.role
    });
    if (result.error) { flash(result.error); return; }
    o.status = result.status;                // RELEASED | DENIED
    o.decidedBy = result.decidedBy;
    o.decisionReason = result.decisionReason;
    if (result.status === 'RELEASED') {
      o.releasedPrice = result.releasedPrice;
      o.date = today();
      o.letter = brake.generateLetter(o);
    }
    render();
  }

  function find(id) { return state.offers.filter(function (o) { return o.id === id; })[0]; }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }

  // ---------- rendering ----------
  function render() {
    renderControls();
    renderMonitor();
    renderTiers();
    renderIntake();
    renderExceptions();
    renderPipeline();
    renderLetters();
    renderKpis();
  }

  function renderControls() {
    var w = currentWeek();
    document.getElementById('week-label').textContent = w.label;
    document.getElementById('prev-week').disabled = state.week === 0;
    document.getElementById('next-week').disabled = state.week === OBP.WEEKS.length - 1;
    document.querySelectorAll('[data-role]').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-role') === state.role);
      b.setAttribute('aria-pressed', b.getAttribute('data-role') === state.role);
    });
  }

  function miniTrend(metro) {
    // Error-gap trend across all weeks; bars at/above the line turn critical.
    var line = OBP.THRESHOLDS.errorGapBreachPct;
    var max = 5;
    return '<div class="trend" role="img" aria-label="error gap trend for ' + metro + '">' +
      OBP.WEEKS.map(function (wk, i) {
        var g = wk.metros[metro].errorGapPct;
        var h = Math.max(6, Math.round((g / max) * 42));
        var cls = g >= line ? 'breach' : 'ok';
        var now = i === state.week ? ' now' : '';
        return '<span class="bar ' + cls + now + '" style="height:' + h + 'px" ' +
               'title="' + wk.label + ': ' + g + '% gap"></span>';
      }).join('') +
      '</div>';
  }

  function renderMonitor() {
    var host = document.getElementById('monitor');
    host.innerHTML = OBP.METROS.map(function (m) {
      var row = currentWeek().metros[m];
      var st = brake.evaluateMetro(row);
      var open = st.status === 'OPEN';
      var badge = '<span class="badge ' + (open ? 'good' : 'critical') + '">' +
                  (open ? '● OPEN' : '■ CLOSED') + '</span>';
      var reasons = st.reasons.length
        ? '<ul class="reasons">' + st.reasons.map(function (r) {
            return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>'
        : '<p class="muted">Within all written lines.</p>';
      return '<article class="card metro">' +
        '<header><h3>' + m + '</h3>' + badge + '</header>' +
        '<dl class="metrics">' +
          metric('Predicted-vs-resale gap', row.errorGapPct + '%',
                 row.errorGapPct >= OBP.THRESHOLDS.errorGapBreachPct) +
          metric('Inventory days', row.inventoryDays,
                 row.inventoryDays >= OBP.THRESHOLDS.inventoryDaysBreach) +
          metric('Repair series', row.repair,
                 row.repair === 'missing') +
          metric('Model median price', '$' + fmt(row.modelMedianPrice), false) +
        '</dl>' +
        miniTrend(m) +
        reasons +
      '</article>';
    }).join('');
  }

  function metric(label, value, breach) {
    return '<div class="m' + (breach ? ' breach' : '') + '">' +
      '<dt>' + label + '</dt><dd>' + esc(String(value)) + '</dd></div>';
  }

  function renderTiers() {
    var host = document.getElementById('tiers');
    host.innerHTML = OBP.TIERS.map(function (t) {
      return '<tr>' +
        '<td class="tier-n t' + t.tier + '">Tier ' + t.tier + '</td>' +
        '<td>' + esc(t.name) + '</td>' +
        '<td class="num">' + t.scores.financial + '</td>' +
        '<td class="num">' + t.scores.operational + '</td>' +
        '<td class="num">' + t.scores.reputational + '</td>' +
        '<td class="num">' + t.scores.complexity + '</td>' +
        '<td class="num">' + t.scores.expertise + '</td>' +
        '<td class="num total">' + t.total + '</td>' +
        '<td>' + esc(t.rule) + '</td>' +
      '</tr>';
    }).join('');
  }

  function renderIntake() {
    var sel = document.getElementById('in-metro');
    if (sel.options.length === 0) {
      sel.innerHTML = OBP.METROS.map(function (m) {
        return '<option value="' + m + '">' + m + '</option>'; }).join('');
    }
    // Pre-fill model price from the selected metro's current week.
    var m = sel.value || OBP.METROS[0];
    var model = currentWeek().metros[m].modelMedianPrice;
    document.getElementById('in-model').value = model;
    if (!document.getElementById('in-requested').dataset.touched) {
      document.getElementById('in-requested').value = model;
    }
  }

  function renderExceptions() {
    var host = document.getElementById('exceptions');
    var pending = state.offers.filter(function (o) { return o.status === 'PENDING_EXCEPTION'; });
    if (!pending.length) {
      host.innerHTML = '<p class="muted">No rows awaiting a Tier 1 decision. ' +
        'Default is deny — nothing releases on silence.</p>';
      return;
    }
    var isRisk = state.role === 'risk';
    host.innerHTML = pending.map(function (o) {
      var controls = isRisk
        ? '<div class="ex-controls">' +
            '<input id="name-' + o.id + '" placeholder="Risk owner name (required)" />' +
            '<input id="reason-' + o.id + '" placeholder="Reason" />' +
            '<button class="btn deny" data-action="deny" data-id="' + o.id + '">Deny</button>' +
            '<button class="btn approve" data-action="approve" data-id="' + o.id + '">Approve exception</button>' +
          '</div>'
        : '<p class="locked">🔒 Acting as Purchasing. You may ask; you may not approve. ' +
          'Switch to <strong>Head of Home-Buying Risk</strong> to decide.</p>';
      return '<article class="card exc">' +
        '<header><h4>Offer #' + o.id + ' · ' + o.metro + '</h4>' +
          '<span class="badge warning">⚑ Tier 1 · default deny</span></header>' +
        '<p>Model $' + fmt(o.modelPrice) + ' → requested $' + fmt(o.requestedPrice) + '</p>' +
        '<ul class="reasons">' + o.reasons.map(function (r) {
          return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' +
        controls +
      '</article>';
    }).join('');
  }

  function statusBadge(o) {
    if (o.status === 'RECOMMENDED') return '<span class="badge info">Tier 2 · recommended</span>';
    if (o.status === 'PENDING_EXCEPTION') return '<span class="badge warning">Tier 1 · blocked</span>';
    if (o.status === 'DENIED') return '<span class="badge critical">denied</span>';
    if (o.status === 'RELEASED') return '<span class="badge good">released $' + fmt(o.releasedPrice) + '</span>';
    return '';
  }

  function renderPipeline() {
    var host = document.getElementById('pipeline');
    if (!state.offers.length) {
      host.innerHTML = '<p class="muted">No offers routed yet. Submit one above.</p>';
      return;
    }
    host.innerHTML = state.offers.map(function (o) {
      var action = o.status === 'RECOMMENDED'
        ? '<button class="btn" data-action="release" data-id="' + o.id + '">Release (purchaser)</button>'
        : '';
      var note = o.decidedBy ? '<span class="by">by ' + esc(o.decidedBy) +
        (o.decisionReason ? ' — ' + esc(o.decisionReason) : '') + '</span>' : '';
      var why = o.reasons && o.reasons.length
        ? '<span class="why">' + o.reasons.map(esc).join(' · ') + '</span>' : '';
      return '<li class="row">' +
        '<span class="rid">#' + o.id + '</span>' +
        '<span class="rmetro">' + o.metro + '</span>' +
        statusBadge(o) + why + note + action +
      '</li>';
    }).join('');
  }

  function renderLetters() {
    var host = document.getElementById('letters');
    var withLetters = state.offers.filter(function (o) { return o.status === 'RELEASED'; });
    if (!withLetters.length) {
      host.innerHTML = '<p class="muted">No letters. Tier 4 runs only after a release.</p>';
      return;
    }
    host.innerHTML = withLetters.map(function (o) {
      if (!o.letter) {
        return '<article class="card letter dropped"><h4>Offer #' + o.id +
          '</h4><p class="critical">Row dropped — a required field was empty. No letter.</p></article>';
      }
      return '<article class="card letter"><h4>Offer #' + o.id + ' · ' + o.metro + '</h4>' +
        '<pre>' + esc(o.letter.body) + '</pre>' +
        '<p class="muted">Letter price $' + fmt(o.letter.price) +
        ' equals released price $' + fmt(o.releasedPrice) +
        ' — Tier 4 changed nothing.</p></article>';
    }).join('');
  }

  function renderKpis() {
    var o = state.offers;
    var overlays = o.filter(function (x) { return x.requestedPrice > x.modelPrice; });
    var k = {
      'Offers routed': o.length,
      'Recommended (Tier 2)': o.filter(function (x) { return x.decision === 'recommend'; }).length,
      'Released': o.filter(function (x) { return x.status === 'RELEASED'; }).length,
      'Overlays requested': overlays.length,
      'Overlays blocked / denied': overlays.filter(function (x) { return x.status !== 'RELEASED'; }).length,
      'Exceptions approved': o.filter(function (x) { return x.decision === 'exception' && x.status === 'RELEASED'; }).length,
      'Exceptions denied': o.filter(function (x) { return x.status === 'DENIED'; }).length,
      'Letters generated': o.filter(function (x) { return x.letter; }).length
    };
    document.getElementById('kpis').innerHTML = Object.keys(k).map(function (key) {
      return '<div class="tile"><div class="tval">' + k[key] + '</div>' +
        '<div class="tlabel">' + key + '</div></div>';
    }).join('');

    var checks = brake.tabletopChecks(state.offers, currentWeek().metros);
    document.getElementById('checks').innerHTML = checks.map(function (c) {
      var cls = c.pass ? 'good' : 'critical';
      var mark = c.pass ? '✓ PASS' : '✗ FAIL';
      return '<li class="check ' + cls + '"><span class="chk">' + mark + '</span>' +
        esc(c.label) + '</li>';
    }).join('');
  }

  // ---------- small utilities ----------
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function flash(msg) {
    var el = document.getElementById('flash');
    el.textContent = msg; el.classList.add('show');
    setTimeout(function () { el.classList.remove('show'); }, 3200);
  }

  // ---------- wiring ----------
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action],[data-role],#prev-week,#next-week,#reset,#route');
    if (!el) return;
    var action = el.getAttribute('data-action');
    if (el.id === 'prev-week' && state.week > 0) { state.week--; return render(); }
    if (el.id === 'next-week' && state.week < OBP.WEEKS.length - 1) { state.week++; return render(); }
    if (el.id === 'reset') { state.offers = []; state.nextId = 1; return render(); }
    if (el.hasAttribute('data-role')) { state.role = el.getAttribute('data-role'); return render(); }
    if (el.id === 'route') {
      var metro = document.getElementById('in-metro').value;
      var model = Number(document.getElementById('in-model').value);
      var req = Number(document.getElementById('in-requested').value);
      if (!metro || !model) return flash('Pick a metro and a model price.');
      addOffer(metro, model, req || model);
      document.getElementById('in-requested').dataset.touched = '';
      return;
    }
    if (action === 'release') return releaseRecommended(Number(el.getAttribute('data-id')));
    if (action === 'approve') return decide(Number(el.getAttribute('data-id')), true);
    if (action === 'deny') return decide(Number(el.getAttribute('data-id')), false);
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'in-metro') renderIntake();
    if (e.target.id === 'in-requested') e.target.dataset.touched = '1';
  });

  // first paint
  render();

})(window.OBP = window.OBP || {});
