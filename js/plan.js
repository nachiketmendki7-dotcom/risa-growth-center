/* Pune 2027 growth plan model (the quantitative model behind Slide 1 & 2).
 * Calibrated LIVE on the current per-channel actuals of the dataset in the app (spend, leads, registrations,
 * verified visitors), so if the data changes the plan re-calibrates. Assumptions are explicit parameters. */
(function (root) {
  'use strict';
  const E = root.GCEngine || (typeof require !== 'undefined' ? require('./engine.js') : null);
  const CH = { college: 'college_partners', ambassador: 'ambassadors', paid: 'paid_social', creator: 'creators', community: 'community', organic: 'organic', referral: 'referrals' };
  const LABEL = { college: 'College & club partnerships', ambassador: 'Campus ambassadors', paid: 'Paid social', creator: 'Creator partners', community: 'Community groups', organic: 'Organic search & content', referral: 'Student referrals', afteroffice: 'After-office passes (new)' };

  function calibrate(db) {
    const cm = E.campaignMetrics(db, {});
    const C = {}; let totSpend = 0;
    for (const [k, channel] of Object.entries(CH)) {
      const rows = cm.campaigns.filter((r) => r.channel === channel);
      const s = rows.reduce((a, r) => a + r.spend_inr, 0), l = rows.reduce((a, r) => a + r.identified_leads, 0), g = rows.reduce((a, r) => a + r.registered, 0), v = rows.reduce((a, r) => a + r.verified_visitors, 0), rc = rows.reduce((a, r) => a + (r.reported_reach || 0), 0);
      C[k] = [s, l, g, v, rc]; totSpend += s;
    }
    // ASSUMPTION: new young-professional segment priced like Community Groups, with lower intent (L→R 75%, R→A 70%)
    C.afteroffice = [C.community[0], C.community[1], C.community[1] * 0.75, C.community[1] * 0.75 * 0.70, C.community[4]];
    const ref = C.referral[2]; const nonRef = Object.entries(C).filter(([k]) => !['referral', 'afteroffice'].includes(k)).reduce((a, [, v]) => a + v[2], 0);
    const regVisitors = cm.campaigns.reduce((a, r) => a + r.verified_visitors, 0);
    const tot = { spend: cm.totals.spend_inr, reach: cm.campaigns.reduce((a, r) => a + (r.reported_reach || 0), 0), leads: cm.campaigns.reduce((a, r) => a + r.identified_leads, 0), reg: cm.totals.registered, att: cm.totals.verified_visitors };
    return { C, totSpend, tot, k: nonRef ? ref / nonRef : 0, walk: regVisitors ? cm.unattributed_walk_in_visitors / regVisitors : 0, mix: Object.fromEntries(Object.keys(CH).map((k) => [k, totSpend ? C[k][0] / totSpend : 0])) };
  }

  function simulate(cal, alloc, p) {
    const out = {}; let seedReg = 0, seedAtt = 0, leads = 0, reach = 0;
    for (const [ch, b] of Object.entries(alloc)) {
      if (ch === 'referral' || b <= 0) continue;
      const [s, l, r, a, rc] = cal.C[ch]; if (!s || !l || !r) continue;
      const cpl = (s / l) * Math.pow(Math.max(b / s, 1), p.E) * (1 - (p.cpl_gain[ch] || 0)); const ld = b / cpl;
      const reg = ld * Math.min((r / l) * (1 + (p.lr_gain[ch] || 0)), 0.95); const att = reg * Math.min((a / r) * (1 + (p.sr_gain[ch] || 0)), 0.90);
      const rch = ld * ((rc || 0) / l);
      out[ch] = { budget: b, reach: rch, leads: ld, reg, att }; seedReg += reg; seedAtt += att; leads += ld; reach += rch;
    }
    const [, l, r, a, rc] = cal.C.referral; const rreg = p.k * seedReg; const ratt = rreg * Math.min((a / r) * (1 + (p.sr_gain.referral || 0)), 0.90);
    const rld = rreg / (r / l); const rrch = rld * ((rc || 0) / l);
    out.referral = { budget: alloc.referral || 0, reach: rrch, leads: rld, reg: rreg, att: ratt }; leads += rld; reach += rrch;
    const reg = seedReg + rreg, att = seedAtt + ratt, tot = att * (1 + cal.walk);
    const spend = Object.values(alloc).reduce((x, y) => x + y, 0) + (p.extra || 0);
    return { rows: out, reach, leads, reg, att_reg: att, walkins: att * cal.walk, att: tot, spend, cpa: spend / tot, showup: att / reg };
  }

  const BETS = [
    { id: 'B1', name: 'Squad captains in college clubs', alloc: { college: 300000 }, base: { cpl_gain: { college: 0.20 } }, up: { cpl_gain: { college: 0.30 } } },
    { id: 'B2', name: 'Plus-one passes', alloc: { referral: 150000 }, base: { k: 0.35 }, up: { k: 0.50 } },
    { id: 'B3', name: 'Turn-up engine', spend: 60000, base: { sr_all: 0.08 }, up: { sr_all: 0.08 } },
    { id: 'B4', name: 'Paid social, retargeting only', alloc: { paid: 120000, creator: 20000 }, base: { lr_gain: { paid: 0.10 }, sr_gain: { paid: 0.20 } }, up: { lr_gain: { paid: 0.10 }, sr_gain: { paid: 0.20 } } },
    { id: 'B5', name: 'After-office passes for IT parks', alloc: { afteroffice: 100000 }, base: {}, up: {} },
  ];
  const CORE = { ambassador: 120000, community: 60000, organic: 40000 }; const RESERVE = 30000;

  function plan(cal, on, mode, budget, E_) {
    const scaleK = budget / 1000000; // all fixed amounts scale with total budget
    const alloc = {}; Object.entries(CORE).forEach(([k, v]) => { alloc[k] = v * scaleK; });
    const p = { k: cal.k, cpl_gain: {}, lr_gain: {}, sr_gain: {}, E: E_, extra: RESERVE * scaleK };
    let off = 0;
    for (const b of BETS) {
      const bud = (Object.values(b.alloc || {}).reduce((x, y) => x + y, 0) + (b.spend || 0)) * scaleK;
      if (!on.includes(b.id)) { off += bud; continue; }
      Object.entries(b.alloc || {}).forEach(([k, v]) => { alloc[k] = (alloc[k] || 0) + v * scaleK; });
      p.extra += (b.spend || 0) * scaleK;
      const prm = b[mode];
      if (prm.k !== undefined) p.k = prm.k;
      Object.assign(p.cpl_gain, prm.cpl_gain || {}); Object.assign(p.lr_gain, prm.lr_gain || {});
      Object.entries(prm.sr_gain || {}).forEach(([k, v]) => { p.sr_gain[k] = (p.sr_gain[k] || 0) + v; });
      if (prm.sr_all) Object.keys(cal.C).forEach((k) => { p.sr_gain[k] = (p.sr_gain[k] || 0) + prm.sr_all; });
    }
    Object.entries(cal.mix).forEach(([k, w]) => { alloc[k] = (alloc[k] || 0) + off * w; });
    return simulate(cal, alloc, p);
  }

  function summary(budget = 1000000, db) {
    db = db || (root.GCStore && root.GCStore.db);
    const cal = calibrate(db); const ids = BETS.map((b) => b.id);
    const floorAlloc = Object.fromEntries(Object.entries(cal.mix).map(([k, w]) => [k, budget * w]));
    const floor = simulate(cal, floorAlloc, { k: cal.k, cpl_gain: {}, lr_gain: {}, sr_gain: {}, E: 0.25, extra: 0 });
    const base = plan(cal, ids, 'base', budget, 0.25);
    const stretch = plan(cal, ids, 'up', budget, 0.15);
    const loo = BETS.map((b) => { const w = plan(cal, ids.filter((x) => x !== b.id), 'base', budget, 0.25); const bud = (Object.values(b.alloc || {}).reduce((x, y) => x + y, 0) + (b.spend || 0)) * budget / 1e6; return { bet: `${b.id} ${b.name}`, budget_inr: Math.round(bud), incremental_attendees_vs_2025_playbook: Math.round(base.att - w.att), per_lakh: Math.round((base.att - w.att) / (bud / 1e5)) }; });
    const cap = Math.round(2 * 9000 / (2775 / 2050));
    const fmt = (x) => ({ verified_attendees: Math.round(x.att), registered_attendees: Math.round(x.att_reg), registrations: Math.round(x.reg), identified_leads: Math.round(x.leads), reach_summed_daily: Math.round(x.reach), show_up: Math.round(x.showup * 1000) / 10 + '%', walk_ins: Math.round(x.walkins),
      rates: { reach_to_lead: +(x.leads / x.reach).toFixed(4), lead_to_registration: +(x.reg / x.leads).toFixed(3), show_up: +x.showup.toFixed(3), gates_per_registration: +(x.att / x.reg).toFixed(3) },
      unit_costs_inr: { per_lead: Math.round(x.spend / x.leads), per_registration: Math.round(x.spend / x.reg), per_attendee: Math.round(x.cpa) },
      cost_per_attendee_inr: Math.round(x.cpa), channels: Object.fromEntries(Object.entries(x.rows).map(([k, v]) => [LABEL[k], { budget_inr: Math.round(v.budget), reach: Math.round(v.reach), leads: Math.round(v.leads), registrations: Math.round(v.reg), attendees: Math.round(v.att) }])) });
    return {
      label: 'MODEL ESTIMATE — Pune 2027 plan (not observed data)', budget_inr: budget,
      calibration_from_current_data: { channels: Object.fromEntries(Object.entries(cal.C).filter(([k]) => k !== 'afteroffice').map(([k, [s, l, r, a, rc]]) => [LABEL[k], { spend: s, reach: rc, leads: l, registrations: r, verified_visitors: a, reach_to_lead: rc ? +(l / rc).toFixed(4) : null, lead_to_reg: +(r / l).toFixed(3), show_up: +(a / r).toFixed(3) }])), referral_k: +cal.k.toFixed(3), walk_in_ratio: +cal.walk.toFixed(3) },
      floor_2025_playbook: fmt(floor), base_case_with_bets: fmt(base), stretch_upside: fmt(stretch), venue_unique_capacity: cap,
      actual_2025: (() => { const t = cal.tot; return { spend_inr: t.spend, reach_summed_daily: t.reach, campaign_leads: t.leads, registrations: t.reg, through_the_gates: t.att, rates: { reach_to_lead: +(t.leads / t.reach).toFixed(4), lead_to_registration: +(t.reg / t.leads).toFixed(3), gates_per_registration: +(t.att / t.reg).toFixed(3) }, unit_costs_inr: { per_lead: Math.round(t.spend / t.leads), per_registration: Math.round(t.spend / t.reg), per_attendee: Math.round(t.spend / t.att) } }; })(),
      bet_contribution_leave_one_out: loo,
      assumptions: ['Cost per lead rises with scale: CPL × (budget ÷ 2025 spend)^E, E = 0.25 base / 0.15 stretch', 'Floor = same ₹ spent in the 2025 channel mix', 'Plus-one passes: referred registrations = k × other registrations (2025 k = ' + cal.k.toFixed(2) + '; commit 0.35, stretch 0.50)', 'Squad captains: −20% (commit) / −30% (stretch) cost per lead in the college channel through group sign-ups', 'Turn-up engine: +8% relative show-up, capped at 90%', 'Retargeting-only paid: +10% lead→registration, +20% relative show-up', 'After-office segment priced like Community Groups with 75% lead→reg and 70% show-up', 'Walk-ins at the 2025 ratio of walk-ins to registered visitors', 'Venue: 9,000/day gate capacity × 2 days ÷ 1.35 days per visitor (2025) ≈ 13,300 unique'],
    };
  }
  /** Spend → outcome curve for the three cases, and where each crosses the venue cap. */
  function curve(db, budgets) {
    db = db || (root.GCStore && root.GCStore.db);
    const pts = (budgets || [250000, 500000, 750000, 1000000, 1250000, 1500000, 2000000]).map((b) => { const s = summary(b, db); return { budget_inr: b, floor: s.floor_2025_playbook.verified_attendees, commit: s.base_case_with_bets.verified_attendees, stretch: s.stretch_upside.verified_attendees, commit_cost_per_attendee: s.base_case_with_bets.cost_per_attendee_inr }; });
    for (let i = 1; i < pts.length; i++) pts[i].commit_marginal_cost_per_extra_attendee = Math.round((pts[i].budget_inr - pts[i - 1].budget_inr) / Math.max(1, pts[i].commit - pts[i - 1].commit));
    const cap = Math.round(2 * 9000 / (2775 / 2050));
    const cross = (k) => { for (let i = 1; i < pts.length; i++) if (pts[i][k] >= cap && pts[i - 1][k] < cap) return Math.round(pts[i - 1].budget_inr + (pts[i].budget_inr - pts[i - 1].budget_inr) * (cap - pts[i - 1][k]) / (pts[i][k] - pts[i - 1][k])); return null; };
    return { label: 'MODEL ESTIMATE', venue_unique_capacity: cap, points: pts, budget_where_stretch_hits_cap_inr: cross('stretch'), budget_where_commit_hits_cap_inr: cross('commit') };
  }

  /* Bet gates (slide 3), run on readings the team enters. dir 'up' = higher is better. */
  const GATES = [
    { id: 'B1', bet: 'Squad captains', test: '10-club pilot', gate: 'Week 2', metric: 'Registrations per captain', dir: 'up', scale: 15, kill: 10, early: 'Captain sign-ups in week 1; squads of 4+ formed within 7 days', risk: 'Clubs sign up but captains go quiet after the launch week', scale_action: 'Roll out to all 150 clubs and open the inter-college league', fix_action: 'Swap the perk (priority entry instead of merch) and re-read in a week', kill_action: 'Move the ₹3.0L to plus-one passes' },
    { id: 'B2', bet: 'Plus-one passes', test: 'A/B on the reward', gate: 'Week 3', metric: 'Referred registrations per registrant', dir: 'up', scale: 0.20, kill: 0.15, early: 'Share-link clicks per registrant in the first 48 hours', risk: 'Friends register but do not turn up (referred show-up under 65%)', scale_action: 'Add a 5-friend tier', fix_action: 'Test a cash reward against a status reward', kill_action: 'Fold the rewards budget into squads' },
    { id: 'B3', bet: 'Turn-up engine', test: '10% holdout', gate: 'D-7', metric: 'Show-up lift vs holdout, points', dir: 'up', scale: 5, kill: 2, early: 'WhatsApp opt-in rate and D-7 confirm clicks', risk: 'Nudges annoy people; opt-outs above 3%', scale_action: 'Send to everyone and add a D-0 call for no-replies', fix_action: 'Change send time or channel', kill_action: 'Stop the sends and keep only the calendar hold' },
    { id: 'B4', bet: 'Paid, warm audiences only', test: '2-week cells', gate: 'Every 2 weeks', metric: '₹ per confirmed vs blended (×)', dir: 'down', scale: 0.75, hold: 1.2, kill: 1.75, early: 'Cost per lead and landing → form-start rate in the first 3 days of a cell', risk: 'Retargeting pools are too small, so cost per result climbs fast', scale_action: 'Add 20% to the winning cell', fix_action: 'New creative and audience before the next read', kill_action: 'Pause the cell and move the money to squads' },
    { id: 'B5', bet: 'After-office passes', test: '₹25k with 3 companies', gate: 'Week 5', metric: '₹ per confirmed registration', dir: 'down', scale: 130, kill: 200, early: 'Company-club RSVPs in the first week', risk: 'Professionals register but weekday evenings clash with work', scale_action: 'Release the remaining ₹75k', fix_action: 'Sell bulk company passes instead of single ones', kill_action: 'Move the ₹75k to squads' },
  ];
  function gateCall(g, v) {
    if (v === null || v === undefined || v === '' || !isFinite(Number(v))) return { call: 'WAITING', action: `Read ${g.metric.toLowerCase()} at ${g.gate}` };
    v = Number(v);
    if (g.dir === 'up') { if (v >= g.scale) return { call: 'SCALE', action: g.scale_action }; if (v < g.kill) return { call: 'KILL', action: g.kill_action }; return { call: 'FIX', action: g.fix_action }; }
    if (v <= g.scale) return { call: 'SCALE', action: g.scale_action }; if (v >= g.kill) return { call: 'KILL', action: g.kill_action }; if (g.hold && v <= g.hold) return { call: 'HOLD', action: 'Keep spending at the current level and re-read in two weeks' }; return { call: 'FIX', action: g.fix_action };
  }
  function gates(readings) {
    readings = readings || (root.GCStore && root.GCStore.db && root.GCStore.db.bet_readings) || {};
    return { label: 'Pune 2027 bet gates. Readings are entered by the team; sample readings are marked.', gates: GATES.map((g) => { const r = readings[g.id] || {}; const c = gateCall(g, r.value); return { id: g.id, bet: g.bet, test: g.test, gate: g.gate, metric: g.metric, rule: g.dir === 'up' ? `scale at ≥ ${g.scale}, fix between, kill below ${g.kill}` : `scale at ≤ ${g.scale}${g.hold ? `, hold to ${g.hold}` : ''}, fix between, kill at ≥ ${g.kill}`, early_signal: g.early, biggest_risk: g.risk, reading: r.value ?? null, reading_date: r.date || null, reading_note: r.note || null, sample_reading: !!r.sample, call: c.call, next_action: c.action }; }) };
  }

  const api = { summary, calibrate, curve, gates, gateCall, GATES, BETS, LABEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GCPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
