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
      const s = rows.reduce((a, r) => a + r.spend_inr, 0), l = rows.reduce((a, r) => a + r.identified_leads, 0), g = rows.reduce((a, r) => a + r.registered, 0), v = rows.reduce((a, r) => a + r.verified_visitors, 0);
      C[k] = [s, l, g, v]; totSpend += s;
    }
    // ASSUMPTION: new young-professional segment priced like Community Groups, with lower intent (L→R 75%, R→A 70%)
    C.afteroffice = [C.community[0], C.community[1], C.community[1] * 0.75, C.community[1] * 0.75 * 0.70];
    const ref = C.referral[2]; const nonRef = Object.entries(C).filter(([k]) => !['referral', 'afteroffice'].includes(k)).reduce((a, [, v]) => a + v[2], 0);
    const regVisitors = cm.campaigns.reduce((a, r) => a + r.verified_visitors, 0);
    return { C, totSpend, k: nonRef ? ref / nonRef : 0, walk: regVisitors ? cm.unattributed_walk_in_visitors / regVisitors : 0, mix: Object.fromEntries(Object.keys(CH).map((k) => [k, totSpend ? C[k][0] / totSpend : 0])) };
  }

  function simulate(cal, alloc, p) {
    const out = {}; let seedReg = 0, seedAtt = 0, leads = 0;
    for (const [ch, b] of Object.entries(alloc)) {
      if (ch === 'referral' || b <= 0) continue;
      const [s, l, r, a] = cal.C[ch]; if (!s || !l || !r) continue;
      const cpl = (s / l) * Math.pow(Math.max(b / s, 1), p.E) * (1 - (p.cpl_gain[ch] || 0)); const ld = b / cpl;
      const reg = ld * Math.min((r / l) * (1 + (p.lr_gain[ch] || 0)), 0.95); const att = reg * Math.min((a / r) * (1 + (p.sr_gain[ch] || 0)), 0.90);
      out[ch] = { budget: b, leads: ld, reg, att }; seedReg += reg; seedAtt += att; leads += ld;
    }
    const [, l, r, a] = cal.C.referral; const rreg = p.k * seedReg; const ratt = rreg * Math.min((a / r) * (1 + (p.sr_gain.referral || 0)), 0.90);
    out.referral = { budget: alloc.referral || 0, leads: rreg / (r / l), reg: rreg, att: ratt }; leads += rreg / (r / l);
    const reg = seedReg + rreg, att = seedAtt + ratt, tot = att * (1 + cal.walk);
    const spend = Object.values(alloc).reduce((x, y) => x + y, 0) + (p.extra || 0);
    return { rows: out, leads, reg, att_reg: att, walkins: att * cal.walk, att: tot, spend, cpa: spend / tot, showup: att / reg };
  }

  const BETS = [
    { id: 'B1', name: 'Squad Captains + inter-college league', alloc: { college: 300000 }, base: { cpl_gain: { college: 0.20 } }, up: { cpl_gain: { college: 0.30 } } },
    { id: 'B2', name: 'Bring-your-squad referral loop', alloc: { referral: 150000 }, base: { k: 0.35 }, up: { k: 0.50 } },
    { id: 'B3', name: 'Show-up engine (reminders + commitment + waitlist release)', spend: 60000, base: { sr_all: 0.08 }, up: { sr_all: 0.08 } },
    { id: 'B4', name: 'Paid social → retargeting only; micro-creators', alloc: { paid: 120000, creator: 20000 }, base: { lr_gain: { paid: 0.10 }, sr_gain: { paid: 0.20 } }, up: { lr_gain: { paid: 0.10 }, sr_gain: { paid: 0.20 } } },
    { id: 'B5', name: 'After-office passes for young IT professionals', alloc: { afteroffice: 100000 }, base: {}, up: {} },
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
    const fmt = (x) => ({ verified_attendees: Math.round(x.att), registrations: Math.round(x.reg), identified_leads: Math.round(x.leads), show_up: Math.round(x.showup * 1000) / 10 + '%', walk_ins: Math.round(x.walkins), cost_per_attendee_inr: Math.round(x.cpa), channels: Object.fromEntries(Object.entries(x.rows).map(([k, v]) => [LABEL[k], { budget_inr: Math.round(v.budget), leads: Math.round(v.leads), registrations: Math.round(v.reg), attendees: Math.round(v.att) }])) });
    return {
      label: 'MODEL ESTIMATE — Pune 2027 plan (not observed data)', budget_inr: budget,
      calibration_from_current_data: { channels: Object.fromEntries(Object.entries(cal.C).filter(([k]) => k !== 'afteroffice').map(([k, [s, l, r, a]]) => [LABEL[k], { spend: s, leads: l, registrations: r, verified_visitors: a, lead_to_reg: +(r / l).toFixed(3), show_up: +(a / r).toFixed(3) }])), referral_k: +cal.k.toFixed(3), walk_in_ratio: +cal.walk.toFixed(3) },
      floor_2025_playbook: fmt(floor), base_case_with_bets: fmt(base), stretch_upside: fmt(stretch), venue_unique_capacity: cap,
      bet_contribution_leave_one_out: loo,
      assumptions: ['Cost per lead rises with scale: CPL × (budget ÷ 2025 spend)^E, E = 0.25 base / 0.15 stretch', 'Floor = same ₹ spent in the 2025 channel mix', 'Referral loop: referred registrations = k × other registrations (2025 k = ' + cal.k.toFixed(2) + '; base 0.35, stretch 0.50)', 'Squad Captains: −20% (base) / −30% (stretch) cost per lead in college channel via group sign-ups', 'Show-up engine: +8% relative show-up, capped at 90%', 'Retargeting-only paid: +10% lead→registration, +20% relative show-up', 'After-office segment priced like Community Groups with 75% lead→reg and 70% show-up', 'Walk-ins at the 2025 ratio of walk-ins to registered visitors', 'Venue: 9,000/day gate capacity × 2 days ÷ 1.35 days per visitor (2025) ≈ 13,300 unique'],
    };
  }
  const api = { summary, calibrate, BETS, LABEL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GCPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
