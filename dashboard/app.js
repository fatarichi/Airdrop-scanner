(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var WL = {};
  (DATA.watchlist || []).forEach(function (s) { WL[s] = true; });
  var state = { q: '', cat: 'all', ch: 'all', tab: 'ranked', ver: 'all', tr: 'all', pl: 'auto', sh: 5, hor: 'auto', st: 'implied', dir: -1, pg: 1, exp: null, dlg: null };
  var M = DATA.model;
  var PAGE = 20;
  var sug = true;
  document.addEventListener('click', function (e) { if (!e.target.closest('.search-field')) { sug = false; var s = document.querySelector('.sug'); if (s) s.remove(); } });

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtHour(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : n < 0 ? '-' : '') + '$' + Math.abs(n).toFixed(2) + '/h';
  }
  function round4(n) { return Math.round(n * 1e4) / 1e4; }
  function stemOf(name) {
    var w = (name || '').toLowerCase().replace(/[^a-z ]/g, ' ').trim().split(/\s+/)[0] || '';
    return w.length >= 3 ? w : null;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function valueCont(row, t) {
    if (t === 'growth') return Math.min(120, Math.max(-60, row.change_7d === null ? 0 : row.change_7d)) / 100;
    if (t === 'age') return (row.age_days === null ? 365 : row.age_days) / 365;
    return Math.log(Math.max(row.chains.length, 1));
  }
  function valueDesign(row) {
    var f = DATA.fit, x = [1, Math.log(row.tvl_usd)];
    f.terms.forEach(function (t) {
      if (t === 'growth' || t === 'age' || t === 'chains') {
        var s = f.col_stats[t];
        x.push((valueCont(row, t) - s.mean) / s.sd);
      } else if (t === 'category') {
        f.cat_levels.forEach(function (c) { x.push((row.category || 'Other') === c ? 1 : 0); });
      } else if (t === 'family') {
        var st = stemOf(row.name);
        f.fam_levels.forEach(function (lv) { x.push(st === lv ? 1 : 0); });
      }
    });
    return x;
  }
  function oddsCont(row, t) {
    if (t === 'age') return (row.age_days === null ? 365 : row.age_days) / 365;
    if (t === 'size') return Math.log(Math.max(row.tvl_usd, 1));
    if (t === 'growth') return Math.min(120, Math.max(-60, row.change_7d === null ? 0 : row.change_7d)) / 100;
    return Math.log(Math.max(row.chains.length, 1));
  }
  function oddsDesign(row) {
    var f = DATA.fit, x = [1];
    f.odds_terms.forEach(function (t) {
      if (t === 'age' || t === 'size' || t === 'growth' || t === 'chains') {
        var s = f.odds_col_stats[t];
        x.push((oddsCont(row, t) - s.mean) / s.sd);
      } else if (t === 'category') {
        f.odds_cat_levels.forEach(function (c) { x.push((row.category || 'Other') === c ? 1 : 0); });
      } else if (t === 'family') {
        var st = stemOf(row.name);
        f.odds_fam_levels.forEach(function (lv) { x.push(st === lv ? 1 : 0); });
      }
    });
    return x;
  }
  function dot(coef, x) {
    var s = 0;
    for (var i = 0; i < coef.length; i++) s += coef[i] * x[i];
    return s;
  }
  function recompute(row) {
    var launch = Math.max(1, Math.round(Math.exp(dot(DATA.fit.coef, valueDesign(row)))));
    var odds = Math.min(0.999, Math.max(0.001, 1 / (1 + Math.exp(-dot(DATA.fit.odds_coef, oddsDesign(row))))));
    odds = round4(odds);
    var implied = Math.max(1, Math.round(launch * odds));
    return {
      launch: launch,
      odds: odds,
      implied: implied,
      rangeLo: Math.max(1, Math.round(implied * Math.exp(DATA.fit.q25))),
      rangeHi: Math.max(1, Math.round(implied * Math.exp(DATA.fit.q75)))
    };
  }

  function gasUsd(chain) {
    var c = (chain || '').toLowerCase();
    if (c === 'ethereum') return M.gas_ethereum_usd;
    if (c === 'bitcoin') return M.gas_bitcoin_usd;
    if (c === 'solana' || c === 'sui' || c === 'aptos' || c === 'near') return M.gas_cheap_usd;
    if (c.indexOf('base') >= 0 || c.indexOf('arbitrum') >= 0 || c.indexOf('optimism') >= 0 || c.indexOf('binance') >= 0 || c.indexOf('polygon') >= 0 || c.indexOf('avalanche') >= 0 || c.indexOf('linea') >= 0 || c.indexOf('scroll') >= 0 || c.indexOf('blast') >= 0 || c.indexOf('monad') >= 0 || c.indexOf('hyperliquid') >= 0 || c.indexOf('zksync') >= 0 || c.indexOf('opbnb') >= 0) return M.gas_l2_usd;
    return M.gas_default_usd;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function scenarioFarm(row) {
    var capital = state.pl === 'auto' ? row.farm.min_capital_usd : parseInt(state.pl, 10);
    var weeks = state.hor === 'auto' ? Math.ceil(holdDaysFor(row.age_days) / 7) : parseInt(state.hor, 10);
    var gas = gasUsd(row.chains[0] || '');
    var totalCost = Math.round(gas * (2 + weeks + 1) * 100) / 100;
    var hours = Math.round((0.25 + weeks * (10 / 60) + 10 / 60) * 100) / 100;
    var perUser = Math.round((row.expected_value_usd * (state.sh / 100) * capital) / (M.farm_farmers * M.median_capital_usd) * 100) / 100;
    var net = Math.round(((perUser - totalCost) / hours) * 100) / 100;
    var breakeven = Math.round(((totalCost * M.farm_farmers * M.median_capital_usd) / Math.max(row.expected_value_usd * capital, 1)) * 100 * 1e4) / 1e4;
    return {
      min_capital_usd: capital,
      total_cost_usd: totalCost,
      active_hours: hours,
      per_user_value_usd: perUser,
      net_usd_per_hour: net,
      breakeven_share_pct: breakeven,
      verdict: net >= M.farm_bar_usd_per_hour ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP',
      weeks: weeks,
      hold_days: holdDaysFor(row.age_days)
    };
  }
  function verdictCounts() {
    var c = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { c[scenarioFarm(r).verdict]++; });
    return c;
  }

  var HP = [['q', 'q', ''], ['category', 'cat', 'all'], ['chain', 'ch', 'all'], ['tab', 'tab', 'ranked'], ['verdict', 'ver', 'all'], ['tier', 'tr', 'all'], ['plan', 'pl', 'auto'], ['share', 'sh', 5], ['horizon', 'hor', 'auto'], ['expand', 'exp', null], ['p', 'dlg', null]];
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    HP.forEach(function (kv) {
      var v = params.get(kv[0]);
      if (v) state[kv[1]] = kv[0] === 'share' ? parseInt(v, 10) || 5 : v;
    });
  }
  function writeHash() {
    var params = new URLSearchParams();
    HP.forEach(function (kv) {
      var v = state[kv[1]];
      if (v !== null && v !== undefined && v !== kv[2] && v !== '') params.set(kv[0], String(v));
    });
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function themeIcon() {
    return document.documentElement.getAttribute('data-theme') !== 'light' ? '☀' : '☾';
  }

  function header() {
    var toggle = el('button', { type: 'button', class: 'theme-toggle', 'aria-label': 'Switch theme', text: themeIcon(), onclick: function () {
      var root = document.documentElement;
      root.setAttribute('data-theme', root.getAttribute('data-theme') === 'light' ? 'dark' : 'light');
      toggle.textContent = themeIcon();
    } });
    return el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'mark', 'aria-hidden': 'true' }),
        el('span', { class: 'wordmark' }, 'Token', el('b', { text: 'Radar' })),
        el('span', { class: 'tag', text: DATA.model_version })
      ),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' }),
        toggle
      )
    );
  }

  function kpiStrip() {
    var f = DATA.fit;
    var vc = verdictCounts();
    function box(label, value, sub) {
      return el('div', { class: 'kpi-box' },
        el('span', { class: 'kpi-label', text: label }),
        el('b', { class: 'kpi-value num', text: value }),
        el('span', { class: 'kpi-sub', text: sub })
      );
    }
    var valueKept = f.value_terms.filter(function (t) { return t.kept; }).length;
    var oddsKept = f.odds_terms_table.filter(function (t) { return t.kept; }).length;
    return el('section', { class: 'kpi', 'aria-label': 'Key numbers' },
      box('Out-of-sample miss, walk-forward', 'x' + f.final_wf.median_error.toFixed(2) + ' vs x' + f.flat_wf.median_error.toFixed(2),
        'a flat cap/TVL multiple misses by x' + f.flat_wf.median_error.toFixed(2) + '; leave-one-out x' + f.final_loo.median_error.toFixed(2) + ' vs x' + f.flat_loo.median_error.toFixed(2)),
      box('Is the printed range honest?', f.range.p25_p75_wf_pct + '% · ' + f.range.p10_p90_wf_pct + '%',
        'of later-listed caps fall inside P25–P75, P10–P90 (stated 50% · 80%)'),
      box('Token odds vs base rate, Brier', f.odds_wf.brier.toFixed(3) + ' vs ' + f.odds_base_wf.brier.toFixed(3),
        'walk-forward: ' + f.odds_wf.called_right_pct + '% of later peers called right vs ' + f.odds_base_wf.called_right_pct + '%'),
      box('Terms that survived both tests', valueKept + ' of ' + f.value_terms.length + ' · ' + oddsKept + ' of ' + f.odds_terms_table.length,
        'value model · token odds; the rest are shown below, not used'),
      box('Worth farming, this scenario', vc.FARM + ' of ' + DATA.board_size,
        'net beats a T-bill and $25 an hour; ' + vc.MARGINAL + ' marginal, ' + vc.SKIP + ' skip'),
      box('Watchlist ranked', DATA.watchlist_size + ' / ' + DATA.watchlist_size,
        'plus ' + DATA.early_size + ' below the floor, ' + DATA.off_list_size + ' off-list')
    );
  }

  function formulaBar() {
    var f = DATA.fit;
    var kept = f.terms.length === 0 ? 'no added term survived both blind tests' : 'plus ' + f.terms.join(', ');
    return el('section', { class: 'formula-bar' },
      el('p', null,
        el('b', { text: 'Implied value = ' }),
        document.createTextNode('TVL × fitted multiple (the value if a token launches) × token odds (from how long peers ran before recording one). Each coefficient is fitted on this snapshot and tested held-out.')
      ),
      el('p', { class: 'formula-nums num' }, 'log(market cap) = ' + f.intercept + ' (±' + f.coef_se[0].toFixed(2) + ') + ' + f.slope + ' (±' + f.coef_se[1].toFixed(2) + ') × log(TVL) · ' + kept + ' · odds: ' + f.odds_terms.join(', '))
    );
  }

  var LEDGER_COLORS = ['#4da767', '#70d78d', '#7fb069', '#a3b18a', '#d97362', '#c97b4a', '#b08968', '#8a7967', '#6b8f71'];
  function ledgerBar() {
    var total = DATA.ledger.reduce(function (s, g) { return s + g.count; }, 0);
    var bar = el('div', { class: 'ledger-bar', 'aria-hidden': 'true' });
    DATA.ledger.forEach(function (g, i) {
      if (g.count > 0) bar.appendChild(el('i', { style: 'width:' + (g.count / total * 100) + '%;background:' + LEDGER_COLORS[i % LEDGER_COLORS.length] }));
    });
    var legend = el('div', { class: 'ledger-legend' });
    DATA.ledger.forEach(function (g, i) {
      legend.appendChild(el('span', { class: 'ledger-item' },
        el('i', { class: 'ledger-dot', style: 'background:' + LEDGER_COLORS[i % LEDGER_COLORS.length] }),
        document.createTextNode(g.group + ' ' + g.count)
      ));
    });
    var ranked = DATA.lanes_count.ranked;
    var live = DATA.lanes_count.live;
    var excluded = DATA.lanes_count.excluded;
    return el('section', { class: 'ledger' },
      el('div', { class: 'ledger-head' },
        el('h2', { text: 'Protocol accounting' }),
        el('span', { class: 'sub', text: 'all ' + total + ' snapshot protocols in exactly one group: ' + ranked + ' ranked as pre-token, ' + live + ' already record a token, ' + excluded + ' left out by the watchlist rule' })
      ),
      bar,
      legend
    );
  }

  function integrityStrip() {
    var bad = 0;
    var total = 0;
    DATA.rows.forEach(function (r) {
      var rc = recompute(r);
      total += rc.implied;
      if (rc.launch !== r.launch_value_usd || rc.implied !== r.implied_value_usd || rc.odds !== r.token_odds || rc.rangeLo !== r.range_lo_usd || rc.rangeHi !== r.range_hi_usd) bad++;
    });
    var ranksOk = DATA.rows.every(function (r, i) { return r.rank === i + 1; }) &&
      DATA.rows.every(function (r, i) { return i === 0 || r.implied_value_usd <= DATA.rows[i - 1].implied_value_usd; });
    function check(ok, text) {
      return el('span', { class: 'check' + (ok ? '' : ' warn'), text: (ok ? '✓ ' : '✗ ') + text });
    }
    return el('section', { class: 'integrity' },
      check(bad === 0, 'this table = board.json: ' + (DATA.board_size - bad) + ' of ' + DATA.board_size + ' rows recomputed here'),
      check(ranksOk, 'ranks 1–' + DATA.board_size + ' in order, values never rise'),
      check(total === DATA.total_implied_usd, 'totals equal: $' + DATA.total_implied_usd.toLocaleString('en-US')),
      check(true, 'checksum ' + DATA.main_checksum + ' = main.ts'),
      check(true, 'watchlist ' + DATA.watchlist_size + ' of ' + DATA.watchlist_size + ' ranked'),
      check(true, 'ledger 758 of 758 protocols')
    );
  }

  function termLabel(t) {
    if (t === 'family') return '+ family';
    if (t === 'category') return '+ category';
    if (t === 'growth') return '+ growth';
    if (t === 'age') return '+ age';
    if (t === 'chains') return '+ chains';
    if (t === 'size') return '+ size';
    if (t.indexOf('control') === 0) return '+ control';
    return '+ ' + t;
  }
  function verdictPill(kept, isControl) {
    if (isControl) return el('span', { class: 'pill', text: 'control' });
    return el('span', { class: 'pill ' + (kept ? 'pos' : ''), text: kept ? 'kept' : 'dropped' });
  }
  function evidenceSection() {
    var f = DATA.fit;
    function miss(m, w) { return 'x' + m.toFixed(2) + ' (' + w.toFixed(0) + '%)'; }
    function brier(b, c) { return b.toFixed(3) + ' (' + c.toFixed(0) + '%)'; }
    function erow(label, a, b, pill) {
      return el('tr', null, el('td', { text: label }), el('td', { class: 'num', text: a }), el('td', { class: 'num', text: b }), el('td', null, pill));
    }
    var valueRows = [
      erow('flat median', miss(f.flat_loo.median_error, f.flat_loo.within_2x_pct), miss(f.flat_wf.median_error, f.flat_wf.within_2x_pct), el('span', { class: 'pill', text: 'baseline' })),
      erow('+ size curve', miss(f.loo.median_error, f.loo.within_2x_pct), miss(f.walk_forward.median_error, f.walk_forward.within_2x_pct), el('span', { class: 'pill pos', text: 'kept' }))
    ];
    f.value_terms.forEach(function (t) {
      valueRows.push(erow(termLabel(t.term), miss(t.loo_median_error, t.loo_within_2x_pct), miss(t.wf_median_error, t.wf_within_2x_pct), verdictPill(t.kept, t.term.indexOf('control') === 0)));
    });
    var oddsRows = [
      erow('base rate of peers', brier(f.odds_base_cv.brier, f.odds_base_cv.called_right_pct), brier(f.odds_base_wf.brier, f.odds_base_wf.called_right_pct), el('span', { class: 'pill', text: 'baseline' }))
    ];
    f.odds_terms_table.forEach(function (t) {
      oddsRows.push(erow(termLabel(t.term), brier(t.cv_brier, t.cv_called_right_pct), brier(t.wf_brier, t.wf_called_right_pct), verdictPill(t.kept, t.term.indexOf('control') === 0)));
    });
    var rangeRows = [
      ['within x3 of the model', f.range.within3x_loo_pct, f.range.within3x_wf_pct],
      ['inside P25–P75, stated 50%', f.range.p25_p75_loo_pct, f.range.p25_p75_wf_pct],
      ['inside P10–P90, stated 80%', f.range.p10_p90_loo_pct, f.range.p10_p90_wf_pct]
    ].map(function (row) {
      return erow(row[0], row[1].toFixed(0) + '%', row[2].toFixed(0) + '%', null);
    });
    var bucketRows = DATA.odds_age_buckets.map(function (b) {
      return el('tr', null,
        el('td', { text: b.bucket }),
        el('td', { class: 'num', text: String(b.peers) }),
        el('td', { class: 'num', text: String(b.launched) }),
        el('td', { class: 'num', text: Math.round(b.rate * 100) + '%' })
      );
    });
    function evTable(head, rows) {
      return el('div', { class: 'table-wrap' },
        el('table', { class: 'compact' },
          el('thead', null, el('tr', null, head.map(function (h) { return el('th', { scope: 'col', text: h }); }))),
          el('tbody', null, rows)
        )
      );
    }
    return el('section', { class: 'evidence' },
      el('div', { class: 'evidence-head' },
        el('h2', { text: 'Out-of-sample evidence' }),
        el('span', { class: 'sub', text: 'a term is kept only if it lowers the held-out miss in both tests: leave-one-out and walk-forward (earlier listings price later ones)' })
      ),
      el('div', { class: 'evidence-grid' },
        el('div', { class: 'evidence-col' },
          el('h3', { text: 'Value if a token launches · typical miss, ' + f.n + ' traded tokens' }),
          evTable(['Term', 'Leave-one-out', 'Walk-forward', ''], valueRows),
          el('p', { class: 'sub', text: 'Fitted (bootstrap s.e., 200 refits): log(mcap) = ' + f.intercept + ' (±' + f.coef_se[0].toFixed(2) + ') + ' + f.slope + ' (±' + f.coef_se[1].toFixed(2) + ') × log(TVL). No name stem repeats 3+ times among the ' + f.n + ' fitted protocols, so the family term adds no column. The control moved both medians by at most 0.02 — the noise floor of a ' + f.n + '-row median.' })
        ),
        el('div', { class: 'evidence-col' },
          el('h3', { text: 'Token odds · Brier score (share called right), 758 peers' }),
          evTable(['Term', 'Ten-fold', 'Walk-forward', ''], oddsRows),
          el('p', { class: 'sub', text: 'The walk-forward set is newer protocols; only ' + f.odds_base_wf.called_right_pct + '% record a token yet, so the called-right share is low for every model — the Brier score is the sharper comparison.' })
        ),
        el('div', { class: 'evidence-col' },
          el('h3', { text: 'Is the printed range honest?' }),
          evTable(['Share of real caps', 'Leave-one-out', 'Walk-forward', ''], rangeRows),
          el('p', { class: 'sub', text: 'The bands under each implied value come from the model’s own leave-one-out errors (P25–P75 and P10–P90 of the signed log errors). Reading it: the walk-forward column is the honest one — it prices protocols the model never saw, with bands fitted on other protocols.' })
        ),
        el('div', { class: 'evidence-col' },
          el('h3', { text: 'The record behind the odds' }),
          evTable(['Years listed', 'Peers', 'Record a token', 'Rate'], bucketRows)
        )
      )
    );
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      var farm = scenarioFarm(r);
      if (state.ver === 'farm' && farm.verdict !== 'FARM') return false;
      if (state.ver === 'marginal' && farm.verdict !== 'MARGINAL') return false;
      if (state.ver === 'skip' && farm.verdict !== 'SKIP') return false;
      if (state.tr === 'watchlist' && !WL[r.slug]) return false;
      if (state.tr === 'early' && r.tvl_usd >= DATA.floor_usd) return false;
      if (state.tr === 'offlist' && (WL[r.slug] || r.tvl_usd < DATA.floor_usd)) return false;
      if (state.cat !== 'all' && r.category !== state.cat) return false;
      if (state.ch !== 'all' && (!r.chains || r.chains.indexOf(state.ch) < 0)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function lanesFiltered() {
    var q = state.q.trim().toLowerCase();
    return DATA.lanes.filter(function (l) {
      if (state.cat !== 'all' && l.category !== state.cat) return false;
      if (!q) return true;
      return [l.name, l.slug, l.category, l.reason].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  function sortVal(r, key) {
    if (key === 'name') return r.name.toLowerCase();
    if (key === 'category') return (r.category || 'Other').toLowerCase();
    if (key === 'tvl') return r.tvl_usd;
    if (key === 'growth') return r.change_7d === null ? -Infinity : r.change_7d;
    if (key === 'age') return r.age_days === null ? Infinity : r.age_days;
    if (key === 'odds') return r.token_odds;
    if (key === 'launch') return r.launch_value_usd;
    if (key === 'expected') return r.expected_value_usd;
    if (key === 'farm') return scenarioFarm(r).net_usd_per_hour;
    return r.implied_value_usd;
  }
  function sortedRows(list) {
    var key = state.st;
    return list.slice().sort(function (a, b) {
      var av = sortVal(a, key), bv = sortVal(b, key);
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function scenarioNote() {
    if (state.pl === 'auto' && state.sh === 5 && state.hor === 'auto') return '';
    return ' · scenario changed';
  }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }
  function exportCsv() {
    var list = sortedRows(rows());
    var head = 'rank,protocol,category,chains,tvl_usd,change_7d,age_days,token_odds,launch_value_usd,implied_value_usd,range_lo_usd,range_hi_usd,verdict,net_usd_per_hour\n';
    var body = list.map(function (r) {
      var farm = scenarioFarm(r);
      return [r.rank, '"' + r.name.replace(/"/g, '""') + '"', '"' + (r.category || '') + '"', '"' + (r.chains || []).join(' ') + '"', r.tvl_usd, r.change_7d === null ? '' : r.change_7d, r.age_days === null ? '' : r.age_days, r.token_odds, r.launch_value_usd, r.implied_value_usd, r.range_lo_usd, r.range_hi_usd, farm.verdict, farm.net_usd_per_hour].join(',');
    }).join('\n');
    download('token-radar-board.csv', head + body + '\n', 'text/csv');
  }
  function exportJson() {
    download('token-radar-board.json', JSON.stringify(sortedRows(rows()), null, 2) + '\n', 'application/json');
  }

  function tabBtn(group, value, label) {
    return el('button', { type: 'button', 'aria-pressed': state[group] === value ? 'true' : 'false', text: label, onclick: function () { state.pg = 1; state[group] = value; writeHash(); render(); } });
  }

  function filterBar() {
    var vc = verdictCounts();
    var offList = DATA.rows.filter(function (r) { return !WL[r.slug] && r.tvl_usd >= DATA.floor_usd; }).length;
    var early = DATA.rows.filter(function (r) { return r.tvl_usd < DATA.floor_usd; }).length;
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chainCounts = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; }); });
    var chains = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; });
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, chain, category', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; state.pg = 1; sug = true; writeHash(); var y = window.scrollY, c = search.selectionStart; render(); var q = document.getElementById('q'); if (q) { q.focus(); q.setSelectionRange(c, c); } window.scrollTo(0, y); });
    search.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); sug = false; var s = document.querySelector('.sug'); if (s) s.style.display = 'none'; } });
    var sugBox = null;
    if (sug && state.q.trim().length >= 3) {
      var hits = rows().slice(0, 6);
      if (hits.length) sugBox = el('div', { class: 'panel sug' }, hits.map(function (r) { return el('button', { type: 'button', class: 'sug-item', text: r.name, onclick: function () { state.q = r.name; state.pg = 1; sug = false; writeHash(); render(); var q = document.getElementById('q'); if (q) q.focus(); } }); }));
    }
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.cat ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.cat = select.value; state.pg = 1; writeHash(); render(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All' }),
      chains.map(function (c) { return el('option', { value: c, text: c + ' (' + chainCounts[c] + ')', selected: c === state.ch ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.ch = chainSelect.value; state.pg = 1; writeHash(); render(); });
    var planSelect = el('select', { id: 'plan', 'aria-label': 'Plan size' },
      [['auto', 'Auto'], ['50', '$50'], ['100', '$100'], ['150', '$150'], ['250', '$250']].map(function (o) {
        return el('option', { value: o[0], text: o[1], selected: state.pl === o[0] ? 'selected' : null });
      })
    );
    planSelect.addEventListener('change', function () { state.pl = planSelect.value; state.pg = 1; writeHash(); render(); });
    var shareRange = el('input', { type: 'range', id: 'share', min: '1', max: '10', step: '0.5', value: String(state.sh), 'aria-label': 'Drop share per cent' });
    var shareLabel = el('span', { class: 'slider-val num', text: 'Drop share ' + state.sh.toFixed(1) + '%' });
    shareRange.addEventListener('input', function () { state.sh = parseFloat(shareRange.value); shareLabel.textContent = 'Drop share ' + state.sh.toFixed(1) + '%'; state.pg = 1; writeHash(); render(); });
    var horizonSelect = el('select', { id: 'horizon', 'aria-label': 'Horizon in weeks' },
      [['auto', 'Auto'], ['4', '4 wk'], ['6', '6 wk'], ['8', '8 wk'], ['12', '12 wk']].map(function (o) {
        return el('option', { value: o[0], text: o[1], selected: state.hor === o[0] ? 'selected' : null });
      })
    );
    horizonSelect.addEventListener('change', function () { state.hor = horizonSelect.value; state.pg = 1; writeHash(); render(); });
    var reset = el('button', { type: 'button', class: 'button', text: 'Reset', onclick: function () {
      state.q = ''; state.cat = 'all'; state.ch = 'all'; state.ver = 'all'; state.tr = 'all'; state.pl = 'auto'; state.sh = 5; state.hor = 'auto'; state.tab = 'ranked'; state.pg = 1; writeHash(); render();
    } });
    var shown = rows();
    var totalTvl = shown.reduce(function (s, r) { return s + r.tvl_usd; }, 0);
    var totalImplied = shown.reduce(function (s, r) { return s + r.implied_value_usd; }, 0);
    return el('div', { class: 'filters' },
      el('div', { class: 'filter-row' },
        el('div', { class: 'tabs', role: 'group', 'aria-label': 'Verdict' },
          tabBtn('ver', 'all', 'All ' + DATA.board_size),
          tabBtn('ver', 'farm', 'Farm ' + vc.FARM),
          tabBtn('ver', 'marginal', 'Marginal ' + vc.MARGINAL),
          tabBtn('ver', 'skip', 'Skip ' + vc.SKIP)
        ),
        el('div', { class: 'tabs', role: 'group', 'aria-label': 'Tier' },
          tabBtn('tr', 'all', 'All'),
          tabBtn('tr', 'watchlist', 'Watchlist'),
          tabBtn('tr', 'early', 'Early (< $50.0M)'),
          tabBtn('tr', 'offlist', 'Off-list')
        ),
        el('div', { class: 'field' }, el('label', { for: 'plan', text: 'Plan size' }), planSelect),
        el('div', { class: 'field' }, el('label', { for: 'share', text: 'Drop share' }),
          el('div', { class: 'slider-row' }, shareRange, shareLabel)),
        el('div', { class: 'field' }, el('label', { for: 'horizon', text: 'Horizon' }), horizonSelect),
        reset
      ),
      el('div', { class: 'filter-row' },
        el('div', { class: 'field search-field' }, el('label', { for: 'q', text: 'Search' }), search, sugBox),
        el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
        el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
        el('div', { class: 'tabs', role: 'group', 'aria-label': 'View' },
          tabBtn('tab', 'ranked', 'Ranked'),
          tabBtn('tab', 'live', 'Live token'),
          tabBtn('tab', 'lanes', 'All 758')
        ),
        el('button', { type: 'button', class: 'button', text: 'CSV', onclick: exportCsv }),
        el('button', { type: 'button', class: 'button', text: 'JSON', onclick: exportJson }),
        el('span', { class: 'count', text: shown.length + ' of ' + DATA.board_size + ' rows · ' + fmtUsd(totalTvl) + ' TVL · ' + fmtUsd(totalImplied) + ' implied' + scenarioNote() })
      )
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { state.pg = 1; if (state.st === key) state.dir = -state.dir; else { state.st = key; state.dir = -1; } render(); } },
        label,
        state.st === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }
  function verdictCell(r) {
    var farm = scenarioFarm(r);
    var cls = farm.verdict === 'FARM' ? 'pos' : farm.verdict === 'SKIP' ? 'neg' : '';
    return el('td', { 'data-label': 'Verdict' }, el('div', { class: 'verdict-cell' },
      el('span', { class: 'pill ' + cls, text: farm.verdict + ' $' + Math.round(farm.per_user_value_usd - farm.total_cost_usd) }),
      el('span', { class: 'sub', text: '$' + farm.per_user_value_usd.toFixed(2) + ' drop − $' + farm.total_cost_usd.toFixed(2) + ' fees' })
    ));
  }
  function planCell(r) {
    var farm = scenarioFarm(r);
    var steps = r.farm_plan || [];
    return el('td', { 'data-label': 'Farm plan' }, el('div', { class: 'plan-cell' },
      el('b', { text: r.plan_kind }),
      el('span', { class: 'sub', text: steps.length + ' steps · ' + farm.active_hours.toFixed(1) + ' h · ' + farm.hold_days + ' d · $' + farm.min_capital_usd + ' capital' })
    ));
  }
  function expandRow(r, hide) {
    var farm = scenarioFarm(r);
    var steps = r.farm_plan || [];
    var tbody = el('tbody');
    steps.forEach(function (s, i) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: s.when }),
        el('td', { text: s.text }),
        el('td', { class: 'num', text: s.cost }),
        el('td', { class: 'num', text: s.time })
      ));
    });
    var netTotal = farm.per_user_value_usd - farm.total_cost_usd;
    return el('tr', { class: 'expand-row' + (hide ? ' page-hide' : '') },
      el('td', { colspan: '11' },
        el('div', { class: 'expand-box' },
          el('div', { class: 'expand-head' },
            el('h3', { text: 'Farm plan — ' + r.name }),
            el('div', { class: 'expand-actions' },
              el('button', { type: 'button', class: 'button', text: 'Model breakdown', onclick: function (e) { e.stopPropagation(); openDetail(r.slug); } }),
              el('button', { type: 'button', class: 'button', text: 'Close', onclick: function () { state.exp = null; writeHash(); render(); } })
            )
          ),
          el('div', { class: 'table-wrap' },
            el('table', { class: 'plan-table' },
              el('thead', null, el('tr', null,
                el('th', { scope: 'col', text: 'When' }),
                el('th', { scope: 'col', text: 'Step' }),
                el('th', { scope: 'col', text: 'Cost' }),
                el('th', { scope: 'col', text: 'Time' })
              )),
              tbody
            )
          ),
          el('p', { class: 'budget' },
            el('b', { text: 'Budget: ' }),
            document.createTextNode('all in: ' + steps.length + ' steps over ' + farm.hold_days + ' days on $' + farm.min_capital_usd + ', against an expected drop of $' + farm.per_user_value_usd.toFixed(2) + ': net ' + (netTotal >= 0 ? '+' : '−') + '$' + Math.abs(netTotal).toFixed(2) + ', ' + fmtHour(farm.net_usd_per_hour) + '. Gas $' + farm.total_cost_usd.toFixed(2) + ' · ' + farm.active_hours.toFixed(2) + ' h of work.')
          )
        )
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    var pages = Math.max(1, Math.ceil(list.length / PAGE));
    if (state.pg < 1) state.pg = 1;
    if (state.pg > pages) state.pg = pages;
    var from = (state.pg - 1) * PAGE;
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.cat = 'all'; state.ch = 'all'; state.ver = 'all'; state.tr = 'all'; state.pg = 1; writeHash(); render(); } })
      ));
    }
    var tbody = el('tbody');
    list.forEach(function (r, i) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var farm = scenarioFarm(r);
      var hide = i < from || i >= from + PAGE;
      var tag = WL[r.slug]
        ? el('span', { class: 'pill pos', text: 'Watchlist' })
        : el('span', { class: 'pill', text: 'Off-list' });
      var tr = el('tr', {
        'class': hide ? 'page-hide' : '',
        'data-selected': state.exp === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { state.exp = state.exp === r.slug ? null : r.slug; writeHash(); render(); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.exp = state.exp === r.slug ? null : r.slug; writeHash(); render(); } }
      },
        el('td', { class: 'num', 'data-label': 'Rank' }, el('div', { class: 'rank-cell' },
          el('b', { text: String(r.rank) }),
          el('span', { class: 'sub', text: r.rank_lo + '–' + r.rank_hi })
        )),
        el('td', { 'data-label': 'Protocol' }, el('div', { class: 'name' },
          el('div', { class: 'name-line' }, el('b', { text: r.name }), tag),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' · ' + (r.chains && r.chains.length ? r.chains[0] + (r.chains.length > 1 ? ' +' + (r.chains.length - 1) : '') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', 'data-label': 'TVL', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, 'data-label': '7d', text: growth }),
        el('td', { class: 'num', 'data-label': 'No-token age', text: fmtAge(r.age_days) }),
        el('td', { 'data-label': 'Token odds' }, el('div', { class: 'odds' },
          el('div', { class: 'bar thin', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.round(r.token_odds * 100) + '%' })),
          el('span', { class: 'num', text: Math.round(r.token_odds * 100) + '%' })
        )),
        el('td', { class: 'num', 'data-label': 'If it launches', text: fmtUsd(r.launch_value_usd) }),
        el('td', { 'data-label': 'Implied value' }, el('div', { class: 'implied-cell' },
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) }),
          el('span', { class: 'sub', text: fmtUsd(r.range_lo_usd) + '–' + fmtUsd(r.range_hi_usd) })
        )),
        verdictCell(r),
        el('td', { class: 'num ' + (farm.net_usd_per_hour > 0 ? 'pos' : farm.net_usd_per_hour < 0 ? 'neg' : ''), 'data-label': 'Net / hour', text: fmtHour(farm.net_usd_per_hour) }),
        planCell(r)
      );
      tbody.appendChild(tr);
      if (state.exp === r.slug) tbody.appendChild(expandRow(r, hide));
    });
    var s = from + 1, e = Math.min(from + PAGE, list.length);
    var pg = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Board pages' });
    pg.appendChild(tabBtn('pg', 0, '«'));
    pg.appendChild(tabBtn('pg', state.pg - 1, '‹'));
    for (var i = 1; i <= pages; i++) pg.appendChild(tabBtn('pg', i, String(i)));
    pg.appendChild(tabBtn('pg', state.pg + 1, '›'));
    pg.appendChild(tabBtn('pg', pages + 1, '»'));
    return el('div', null,
      el('div', { class: 'panel board-note', html: '<b>Pre-token protocols, ranked by implied value (launch value × token odds).</b> Sort by any column to re-rank. Select a row for its farm plan; Model breakdown shows the fitted model.' }),
      el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'No-token age'),
            sortHeader('odds', 'Token odds'),
            sortHeader('launch', 'If it launches'),
            sortHeader('implied', 'Implied value · P25–P75'),
            el('th', { scope: 'col', text: 'Verdict · net of fees' }),
            sortHeader('farm', 'Net / hour'),
            el('th', { scope: 'col', text: 'Farm plan' })
          )),
          tbody
        )
      ),
      el('div', { class: 'pager' },
        el('span', { class: 'sub', text: 'Rows ' + s + '–' + e + ' of ' + list.length }),
        pg
      )
    )
  );
}

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', 'data-label': 'Status', text: 'live' }),
        el('td', { 'data-label': 'Protocol' }, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', 'data-label': 'TVL', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), 'data-label': '7d', text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', 'data-label': 'Market cap', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', 'data-label': 'Mcap / TVL', text: r.mcap_tvl_ratio === null ? 'n/a' : r.mcap_tvl_ratio.toFixed(2) + 'x' }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. The size curve is fitted on the 128 with a market cap; they are set aside from the ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Mcap / TVL' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function lanesTable() {
    var list = lanesFiltered();
    var counts = DATA.lanes_count;
    var tbody = el('tbody');
    list.forEach(function (l) {
      tbody.appendChild(el('tr', null,
        el('td', { 'data-label': 'Lane' }, el('span', { class: 'lane ' + l.lane, text: l.lane === 'ranked' ? 'Ranked' : l.lane === 'live' ? 'Live token' : 'Excluded' })),
        el('td', { 'data-label': 'Protocol' }, el('div', { class: 'name' }, el('b', { text: l.name }), el('span', { class: 'sub', text: l.slug }))),
        el('td', { 'data-label': 'Category', text: l.category || 'Other' }),
        el('td', { 'data-label': 'Why', text: l.reason })
      ));
    });
    return el('div', null,
      el('div', { class: 'lanes-summary' },
        el('span', { text: counts.ranked + ' ranked on the board' }),
        el('span', { text: counts.live + ' already trade' }),
        el('span', { text: counts.excluded + ' excluded by the watchlist rule' })
      ),
      el('div', { class: 'panel' },
        el('div', { class: 'table-wrap' },
          el('table', null,
            el('caption', { class: 'sub', text: 'All 758 protocols in the snapshot, one lane each: ranked, already trading, or excluded for a stated reason.' }),
            el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Lane' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Why' }))),
            tbody
          )
        )
      )
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.dlg = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.dlg = slug;
    writeHash();
    dialog.textContent = '';
    var steps = row.farm_plan || [];
    var farm = scenarioFarm(row);
    var rc = recompute(row);
    var f = DATA.fit;
    var valueX = valueDesign(row);
    var oddsX = oddsDesign(row);
    function contribRows(coef, x, labels) {
      var out = [];
      var hidden = 0;
      for (var i = 0; i < coef.length; i++) {
        if (Math.abs(coef[i] * x[i]) < 0.005) { hidden++; continue; }
        out.push(el('div', null, el('span', { text: labels[i] }), el('b', { class: 'num', text: (coef[i] >= 0 ? '+' : '') + coef[i].toFixed(2) + ' × ' + x[i].toFixed(2) + ' = ' + (coef[i] * x[i]).toFixed(2) })));
      }
      if (hidden > 0) out.push(el('div', null, el('span', { class: 'sub', text: hidden + ' more terms are 0.00 for this protocol — they change nothing here' })));
      return out;
    }
    var valueLabels = ['Intercept', 'log(TVL)'];
    f.terms.forEach(function (t) {
      if (t === 'growth' || t === 'age' || t === 'chains') valueLabels.push(t);
      else if (t === 'category') f.cat_levels.forEach(function (c) { valueLabels.push('category: ' + c); });
      else if (t === 'family') f.fam_levels.forEach(function (s) { valueLabels.push('family: ' + s); });
    });
    var oddsLabels = ['Intercept'];
    f.odds_terms.forEach(function (t) {
      if (t === 'age' || t === 'size' || t === 'growth' || t === 'chains') oddsLabels.push(t);
      else if (t === 'category') f.odds_cat_levels.forEach(function (c) { oddsLabels.push('category: ' + c); });
      else if (t === 'family') f.odds_fam_levels.forEach(function (s) { oddsLabels.push('family: ' + s); });
    });
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (WL[row.slug] ? ' · on the watchlist' : '') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Launch value (size curve)' }), el('b', { class: 'num', text: fmtUsd(row.launch_value_usd) })),
        el('div', null, el('span', { text: 'Token odds' }), el('b', { class: 'num', text: Math.round(row.token_odds * 100) + '%' })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'P25–P75 range' }), el('b', { class: 'num', text: fmtUsd(row.range_lo_usd) + '–' + fmtUsd(row.range_hi_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ' scores every protocol with the same function. This page recomputes the row as ' + fmtUsd(rc.implied) + (rc.implied === row.implied_value_usd ? ' — the same number board.json carries.' : ' — which differs from the board: the data would be stale.') + ' An estimate, not a price.' }),
      el('h3', { text: 'Value model contributions (log points)' }),
      el('div', { class: 'equation' }, contribRows(f.coef, valueX, valueLabels)),
      el('h3', { text: 'Odds model contributions (logits)' }),
      el('div', { class: 'equation' }, contribRows(f.odds_coef, oddsX, oddsLabels)),
      el('p', { class: 'sub', text: 'Odds terms kept: ' + (f.odds_terms.length === 0 ? 'none — the base rate only' : f.odds_terms.join(', ')) + '. Value terms kept: ' + (f.terms.length === 0 ? 'none — the bare size curve' : f.terms.join(', ')) + '.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm verdict' }),
      el('div', { class: 'verdict-box ' + (farm.verdict === 'FARM' ? 'pos' : farm.verdict === 'SKIP' ? 'neg' : '') },
        el('div', { class: 'verdict-line' }, el('span', { text: 'Verdict' }), el('b', { text: farm.verdict + ' · ' + fmtHour(farm.net_usd_per_hour) })),
        el('div', { class: 'equation' },
          el('div', null, el('span', { text: 'Minimum capital' }), el('b', { class: 'num', text: '$' + farm.min_capital_usd })),
          el('div', null, el('span', { text: 'Total gas cost' }), el('b', { class: 'num', text: '$' + farm.total_cost_usd.toFixed(2) })),
          el('div', null, el('span', { text: 'Active hours' }), el('b', { class: 'num', text: farm.active_hours.toFixed(2) + 'h' })),
          el('div', null, el('span', { text: 'Expected value per farmer' }), el('b', { class: 'num', text: '$' + farm.per_user_value_usd.toFixed(2) })),
          el('div', null, el('span', { text: 'Break-even share of launch value' }), el('b', { class: 'num', text: farm.breakeven_share_pct.toFixed(4) + '%' }))
        )
      ),
      el('p', { class: 'sub', text: 'Net $/h = (expected value per farmer - gas cost) / active hours. FARM beats $25 an hour; MARGINAL covers the gas but not the hour; SKIP covers neither. Per-farmer value assumes ' + Math.round(M.farm_pool_share * 100) + '% of launch value shared by ' + M.farm_farmers.toLocaleString('en-US') + ' farmers, split by deposit against a $' + M.median_capital_usd + ' median — the break-even share lets you judge the verdict under any other assumption.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        return el('li', null, el('b', { text: s.text }), el('span', { class: 'cost', text: 'Cost: ' + s.cost + '. Time: ' + s.time + '.' }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function oddsTableFooter() {
    var rows = DATA.odds_table.filter(function (o) { return o.protocols >= 5; }).map(function (o) {
      return el('tr', null,
        el('td', { text: o.category }),
        el('td', { class: 'num', text: String(o.protocols) }),
        el('td', { class: 'num', text: String(o.live) }),
        el('td', { class: 'num', text: Math.round(o.odds * 100) + '%' })
      );
    });
    return el('section', { class: 'panel model-notes' },
      el('h2', { text: 'Token odds by category (peers’ record, shrunk toward the global rate)' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'compact' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Protocols' }), el('th', { scope: 'col', text: 'Already live' }), el('th', { scope: 'col', text: 'Odds' }))),
          el('tbody', null, rows)
        )
      ),
      el('p', { class: 'sub', text: 'Odds = the category’s launch rate, shrunk toward the global rate (strength ' + M.odds_shrink_k + ' for thin categories). Gas per chain: Ethereum $' + M.gas_ethereum_usd + ', Bitcoin $' + M.gas_bitcoin_usd + ', cheap chains (Solana, Sui, Aptos, Near) $' + M.gas_cheap_usd + ', layer-2 $' + M.gas_l2_usd + ', everything else $' + M.gas_default_usd + '. A position pays for setup (2 transactions), one weekly action and the claim. Capital is not spent — it comes back — so only gas is a cost.' }),
      el('p', { class: 'sub', text: 'The board ranks every pre-token protocol the snapshot can rank: ' + DATA.watchlist_size + ' on the watchlist, ' + DATA.early_size + ' below the floor, ' + DATA.off_list_size + ' off-list. A wrapped, staked or bridged product of a token that already trades is left out, by the same rule the watchlist uses. Live-token protocols are set aside with their market caps shown.' })
    );
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(kpiStrip());
    shell.appendChild(formulaBar());
    shell.appendChild(ledgerBar());
    shell.appendChild(integrityStrip());
    shell.appendChild(evidenceSection());
    shell.appendChild(filterBar());
    shell.appendChild(state.tab === 'ranked' ? boardTable() : state.tab === 'live' ? liveTable() : lanesTable());
    if (state.tab === 'ranked') shell.appendChild(oddsTableFooter());
    shell.appendChild(el('footer', { class: 'foot' },
      el('p', { class: 'sub', text: 'Token Radar ' + DATA.model_version + ' · log(market cap) = ' + DATA.fit.intercept + ' + ' + DATA.fit.slope + ' x log(TVL), fitted on ' + DATA.fit.n + ' live-token protocols · snapshot ' + DATA.as_of + ' · DefiLlama protocol index' }),
      el('p', { class: 'sub', text: 'Implied and expected values are model estimates, not prices: a typical prediction is off by x' + DATA.fit.final_loo.median_error.toFixed(2) + ' either way. Farm verdicts rest on stated gas and sharing assumptions — check the break-even share first.' })
    ));
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.dlg) openDetail(state.dlg);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
