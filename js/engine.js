/* CampusFest Growth Center — metrics engine.
 * Pure functions over the working dataset. Runs in the browser (window.GCEngine) and in Node (tests).
 * All timestamps are naive IST wall-clock strings "YYYY-MM-DD HH:MM:SS" (dates "YYYY-MM-DD").
 * A selected as-of date D means "end of day D in Asia/Kolkata": records with ts <= "D 23:59:59".
 */
(function (root) {
  'use strict';

  // ---------- schema & import normalisation ----------
  const SCHEMA = {
    event: { sheets: ['Event', 'event'], key: null, fields: ['event_name', 'history_start', 'history_end', 'event_starts_at', 'event_ends_at', 'timezone', 'currency', 'fictional'], ts: ['event_starts_at', 'event_ends_at'], dates: ['history_start', 'history_end'], nums: [] },
    targets: { sheets: ['Targets', 'targets'], key: null, fields: ['target_version', 'effective_at', 'identified_external_people_goal', 'registration_goal', 'unique_external_visitors_goal', 'marketing_budget_inr'], ts: ['effective_at'], dates: [], nums: ['identified_external_people_goal', 'registration_goal', 'unique_external_visitors_goal', 'marketing_budget_inr'] },
    campaigns: { sheets: ['Campaigns', 'campaigns'], key: 'campaign_id', fields: ['campaign_id', 'campaign_name', 'channel', 'target_audience', 'objective', 'owner_id', 'owner_name', 'created_at', 'planned_start_at', 'planned_end_at', 'status', 'planned_budget_inr', 'notes'], ts: ['created_at', 'planned_start_at', 'planned_end_at'], dates: [], nums: ['planned_budget_inr'] },
    daily: { sheets: ['Daily Marketing', 'campaign_daily', 'daily'], key: 'activity_id', fields: ['activity_id', 'activity_date', 'campaign_id', 'owner_id', 'impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts', 'marketing_spend_inr', 'platform'], ts: [], dates: ['activity_date'], nums: ['impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts', 'marketing_spend_inr'] },
    people: { sheets: ['People', 'people'], key: 'person_id', fields: ['person_id', 'person_name', 'person_type', 'first_seen_at', 'first_touch_source', 'first_campaign_id', 'owner_id'], ts: ['first_seen_at'], dates: [], nums: [] },
    interactions: { sheets: ['Interest and Engagement', 'lead_interactions', 'interactions'], key: 'interaction_id', fields: ['interaction_id', 'person_id', 'campaign_id', 'occurred_at', 'event_type'], ts: ['occurred_at'], dates: [], nums: [] },
    registrations: { sheets: ['Registrations', 'registrations'], key: 'registration_id', fields: ['registration_id', 'person_id', 'campaign_id', 'registered_at'], ts: ['registered_at'], dates: [], nums: [] },
    reg_history: { sheets: ['Registration History', 'registration_history', 'reg_history'], key: 'history_id', fields: ['history_id', 'registration_id', 'person_id', 'campaign_id', 'effective_at', 'status'], ts: ['effective_at'], dates: [], nums: [] },
    checkins: { sheets: ['Check-ins', 'checkins'], key: 'event_id', fields: ['event_id', 'person_id', 'registration_id', 'campaign_id', 'occurred_at', 'result', 'verification', 'source'], ts: ['occurred_at'], dates: [], nums: [] },
  };
  const TABLE_LABELS = { event: 'Event', targets: 'Targets', campaigns: 'Campaigns', daily: 'Daily Marketing', people: 'People', interactions: 'Interest and Engagement', registrations: 'Registrations', reg_history: 'Registration History', checkins: 'Check-ins', tasks: 'Tasks' };

  const pad = (n) => String(n).padStart(2, '0');
  function serialToNaive(serial) {
    const ms = Math.round(serial * 86400) * 1000 - 25569 * 86400000;
    const d = new Date(ms);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
  }
  /** Convert any supported timestamp representation to naive IST "YYYY-MM-DD HH:MM:SS". */
  function toNaiveIST(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number' && isFinite(v)) return serialToNaive(v);
    if (v instanceof Date) { // interpret as UTC instant -> IST
      const d = new Date(v.getTime() + 330 * 60000);
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
    }
    let s = String(v).trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/);
    if (!m) return s; // leave unparseable text as-is (surfaced by data-quality checks)
    let [, Y, Mo, D, h = '00', mi = '00', se = '00', tz] = m;
    if (tz && tz !== '+05:30' && tz !== '+0530') {
      const sign = tz === 'Z' ? 1 : (tz[0] === '-' ? -1 : 1);
      const off = tz === 'Z' ? 0 : sign * (parseInt(tz.slice(1, 3), 10) * 60 + parseInt(tz.slice(-2), 10));
      const utc = Date.UTC(+Y, +Mo - 1, +D, +h, +mi, +se) - off * 60000;
      const d = new Date(utc + 330 * 60000);
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
    }
    return `${Y}-${Mo}-${D} ${h}:${mi}:${se}`;
  }
  const toDate = (v) => { const t = toNaiveIST(v); return t ? t.slice(0, 10) : null; };
  const toNum = (v) => (v === null || v === undefined || v === '' ? null : (typeof v === 'number' ? v : (isNaN(Number(String(v).replace(/,/g, ''))) ? null : Number(String(v).replace(/,/g, '')))));
  const toStr = (v) => (v === null || v === undefined || v === '' ? null : String(v).trim());

  /** sheets: { sheetName: [rowObj,...] } (raw values). Returns a working db. */
  function normalizeWorkbook(sheets, sourceName) {
    const db = { meta: { source: sourceName || 'upload', imported_at: new Date().toISOString(), event_name: null }, owners: {} };
    const lowerMap = {};
    Object.keys(sheets).forEach((k) => { lowerMap[k.toLowerCase().trim()] = k; });
    for (const [tbl, sc] of Object.entries(SCHEMA)) {
      const sheetName = sc.sheets.map((s) => lowerMap[s.toLowerCase()]).find(Boolean);
      const rows = sheetName ? sheets[sheetName] : [];
      db[tbl] = rows.map((r) => {
        const o = {};
        for (const f of sc.fields) {
          let v = r[f];
          if (sc.ts.includes(f)) v = toNaiveIST(v);
          else if (sc.dates.includes(f)) v = toDate(v);
          else if (sc.nums.includes(f)) v = toNum(v);
          else if (f === 'fictional') v = v === true || String(v).toLowerCase() === 'true';
          else v = toStr(v);
          o[f] = v === undefined ? null : v;
        }
        // owners dictionary from any sheet that carries owner_id + owner_name
        if (r.owner_id && r.owner_name) db.owners[String(r.owner_id)] = String(r.owner_name);
        return o;
      });
    }
    db.campaigns.forEach((c) => { if (!c.status) c.status = 'active'; });
    db.meta.event_name = db.event[0] ? db.event[0].event_name : null;
    db.tasks = db.tasks || [];
    db.log = db.log || [];
    return db;
  }

  // ---------- cleaning (dedupe + indexes), memoised per db revision ----------
  const memo = new WeakMap();
  function dedupe(rows, key) {
    if (!key) return { rows: rows.slice(), dups: 0 };
    const seen = new Set(); const out = []; let dups = 0;
    for (const r of rows) { const k = r[key]; if (k == null) { out.push(r); continue; } if (seen.has(k)) { dups++; continue; } seen.add(k); out.push(r); }
    return { rows: out, dups };
  }
  function clean(db) {
    const rev = db.__rev || 0;
    const m = memo.get(db);
    if (m && m.rev === rev) return m.C;
    const C = { dups: {} };
    for (const tbl of Object.keys(SCHEMA)) { const d = dedupe(db[tbl] || [], SCHEMA[tbl].key); C[tbl] = d.rows; C.dups[tbl] = d.dups; }
    C.campaignById = {}; C.campaigns.forEach((c) => { C.campaignById[c.campaign_id] = c; });
    C.personById = {}; C.people.forEach((p) => { C.personById[p.person_id] = p; });
    C.regById = {}; C.registrations.forEach((r) => { C.regById[r.registration_id] = r; });
    C.reg_history = C.reg_history.slice().sort((a, b) => (a.registration_id < b.registration_id ? -1 : a.registration_id > b.registration_id ? 1 : (a.effective_at < b.effective_at ? -1 : a.effective_at > b.effective_at ? 1 : (a.history_id < b.history_id ? -1 : 1))));
    C.histByReg = {}; C.reg_history.forEach((h) => { (C.histByReg[h.registration_id] = C.histByReg[h.registration_id] || []).push(h); });
    C.targets = C.targets.slice().sort((a, b) => (a.effective_at < b.effective_at ? -1 : 1));
    C.owners = Object.assign({}, db.owners || {});
    C.campaigns.forEach((c) => { if (c.owner_id && c.owner_name) C.owners[c.owner_id] = c.owner_name; });
    const ev = C.event[0] || {};
    C.ev = ev;
    C.eventStartDate = ev.event_starts_at ? ev.event_starts_at.slice(0, 10) : null;
    C.defaultAsOf = ev.history_end || maxDate(C);
    C.historyStart = ev.history_start || minDate(C);
    memo.set(db, { rev, C });
    return C;
  }
  function maxDate(C) { let m = '0000'; C.daily.forEach((r) => { if (r.activity_date > m) m = r.activity_date; }); C.checkins.forEach((r) => { if (r.occurred_at && r.occurred_at.slice(0, 10) > m) m = r.occurred_at.slice(0, 10); }); return m; }
  function minDate(C) { let m = '9999'; C.daily.forEach((r) => { if (r.activity_date < m) m = r.activity_date; }); return m; }
  const endOf = (d) => (d && d.length === 10 ? d + ' 23:59:59' : d);
  const startOf = (d) => (d && d.length === 10 ? d + ' 00:00:00' : d);

  // ---------- helpers ----------
  const r2 = (x, n = 2) => (x === null || x === undefined || !isFinite(x) ? null : Math.round(x * 10 ** n) / 10 ** n);
  const div = (a, b) => (b ? a / b : null);
  function resolveCampaigns(C, campaign) {
    if (campaign === undefined || campaign === null || campaign === '' || campaign === 'all') return null;
    const list = Array.isArray(campaign) ? campaign : [campaign];
    const ids = [];
    for (const c of list) {
      const s = String(c).trim().toLowerCase();
      if (s === 'unattributed' || s === 'walk-in' || s === 'walk-ins' || s === 'none') { ids.push(null); continue; }
      const hit = C.campaigns.find((x) => x.campaign_id.toLowerCase() === s || (x.campaign_name || '').toLowerCase() === s)
        || C.campaigns.find((x) => (x.campaign_name || '').toLowerCase().includes(s) || (x.channel || '').toLowerCase() === s);
      if (!hit) throw new Error(`Unknown campaign "${c}". Known: ${C.campaigns.map((x) => `${x.campaign_id} ${x.campaign_name}`).join('; ')}`);
      ids.push(hit.campaign_id);
    }
    return new Set(ids);
  }
  const inSet = (set, v) => !set || set.has(v === undefined ? null : v);
  function latestStatus(C, regId, end) {
    const hs = C.histByReg[regId]; if (!hs) return null;
    let last = null; for (const h of hs) { if (h.effective_at <= end) last = h; else break; }
    return last ? last.status : null;
  }
  function campaignName(C, id) { if (!id) return 'Unattributed (walk-in)'; const c = C.campaignById[id]; return c ? c.campaign_name : id; }
  function isExternal(C, pid) { const p = C.personById[pid]; return !!p && p.person_type === 'external'; }

  // ---------- core metrics ----------
  /** Funnel for one campaign set (or all) as of a date; optional window [from,to] for flow metrics. */
  function funnel(db, opt = {}) {
    const C = clean(db);
    const asOf = opt.asOf || C.defaultAsOf; const end = endOf(asOf);
    const from = opt.from ? startOf(opt.from) : null;
    const set = resolveCampaigns(C, opt.campaign);
    const inWin = (ts) => ts && ts <= end && (!from || ts >= from);
    const out = { as_of: asOf, window_from: opt.from || null, campaign_filter: set ? [...set].map((id) => campaignName(C, id)) : 'all' };
    let imp = 0, clk = 0, reach = 0, lps = 0, rst = 0, spend = 0;
    for (const r of C.daily) {
      if (!inSet(set, r.campaign_id)) continue;
      const d = r.activity_date; if (!d || d > asOf || (opt.from && d < opt.from)) continue;
      imp += r.impressions || 0; clk += r.clicks || 0; reach += r.reported_reach || 0; lps += r.landing_page_sessions || 0; rst += r.registration_starts || 0; spend += r.marketing_spend_inr || 0;
    }
    const identified = new Set();
    for (const p of C.people) { if (p.person_type !== 'external' || !inWin(p.first_seen_at)) continue; if (!inSet(set, p.first_campaign_id)) continue; identified.add(p.person_id); }
    const engaged = new Set(); const starters = new Set(); const optedOut = new Set(); const byType = {};
    for (const i of C.interactions) {
      if (!inWin(i.occurred_at) || !inSet(set, i.campaign_id) || !isExternal(C, i.person_id)) continue;
      byType[i.event_type] = (byType[i.event_type] || 0) + 1;
      if (i.event_type === 'opted_out') optedOut.add(i.person_id);
      else if (i.event_type !== 'nurture_email_sent') engaged.add(i.person_id);
      if (i.event_type === 'registration_start') starters.add(i.person_id);
    }
    const regPeople = new Set(); const status = { confirmed: 0, interested: 0, waitlisted: 0, cancelled: 0, unknown: 0 }; let regRows = 0; let internalRegs = 0;
    for (const r of C.registrations) {
      if (!inWin(r.registered_at) || !inSet(set, r.campaign_id)) continue;
      if (!isExternal(C, r.person_id)) { internalRegs++; continue; }
      regRows++; regPeople.add(r.person_id);
      const s = latestStatus(C, r.registration_id, end) || 'unknown'; status[s] = (status[s] || 0) + 1;
    }
    const visitors = new Set(); const regVisitors = new Set(); const walkins = new Set(); const byDay = {};
    let denied = 0, pending = 0, admittedEvents = 0, nonExternalAdmits = new Set();
    for (const k of C.checkins) {
      if (!inWin(k.occurred_at) || !inSet(set, k.campaign_id)) continue;
      if (k.result === 'denied') { denied++; continue; }
      if (!(k.result === 'admitted' && k.verification === 'verified')) { pending++; continue; }
      if (!isExternal(C, k.person_id)) { nonExternalAdmits.add(k.person_id); continue; }
      admittedEvents++; visitors.add(k.person_id);
      if (k.registration_id) regVisitors.add(k.person_id); else walkins.add(k.person_id);
      const day = k.occurred_at.slice(0, 10); (byDay[day] = byDay[day] || new Set()).add(k.person_id);
    }
    Object.assign(out, {
      spend_inr: spend,
      anonymous_platform_counts: { impressions: imp, clicks: clk, reported_reach_summed_not_unique: reach, landing_page_sessions: lps, registration_starts_anonymous: rst },
      identified_external_people: identified.size,
      engaged_external_people: engaged.size,
      identified_registration_starters: starters.size,
      opted_out_people: optedOut.size,
      registered_external_people: regPeople.size,
      registrations_external: regRows,
      registrations_internal_excluded: internalRegs,
      latest_registration_status: status,
      verified_external_visitors: visitors.size,
      verified_visitors_with_registration: regVisitors.size,
      walk_in_visitors_no_registration: walkins.size,
      verified_visitors_by_day: Object.fromEntries(Object.entries(byDay).sort().map(([d, s]) => [d, s.size])),
      admission_events_verified_external: admittedEvents,
      checkins_denied: denied, checkins_pending_or_unverified: pending, non_external_admitted_excluded: nonExternalAdmits.size,
      interactions_by_type: byType,
    });
    out.rates = {
      click_through: r2(div(clk, imp), 4),
      lead_to_registration: r2(div(regPeople.size, identified.size), 4),
      registration_confirmed_share: r2(div(status.confirmed, regRows), 4),
      registration_cancelled_share: r2(div(status.cancelled, regRows), 4),
      show_up_rate_registered: r2(div(regVisitors.size, regPeople.size), 4),
      opt_out_rate: r2(div(optedOut.size, identified.size), 4),
    };
    out.unit_costs_inr = {
      cost_per_identified_lead: r2(div(spend, identified.size)),
      cost_per_registration: r2(div(spend, regPeople.size)),
      cost_per_confirmed_registration: r2(div(spend, status.confirmed)),
      cost_per_verified_visitor: r2(div(spend, set ? regVisitors.size : visitors.size)),
    };
    out.notes = [
      'Identified leads use first-touch campaign (people.first_campaign_id); registrations use the recorded acquisition campaign; visitors use the check-in campaign (empty = unattributed walk-in).',
      'Visitors = distinct external people with admitted + verified check-ins; staff/internal/test, denied and pending records are excluded; duplicate import rows are counted once.',
      'Reach/impressions/clicks are anonymous platform counts and are not unique people.',
    ];
    if (set) out.notes.push('Campaign-filtered cost per verified visitor uses visitors who registered via that campaign.');
    return out;
  }

  function targetsAsOf(db, asOf) {
    const C = clean(db); const end = endOf(asOf || C.defaultAsOf);
    let t = null; for (const x of C.targets) if (x.effective_at <= end) t = x;
    return t;
  }

  function overview(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf;
    const f = funnel(db, { asOf });
    const t = targetsAsOf(db, asOf);
    const att = (a, g) => (g ? r2(a / g, 4) : null);
    const res = {
      event: C.ev.event_name, event_dates: [C.ev.event_starts_at, C.ev.event_ends_at], as_of: asOf,
      phase: !C.eventStartDate ? 'unknown' : asOf < C.eventStartDate ? 'pre-event' : (C.ev.event_ends_at && asOf <= C.ev.event_ends_at.slice(0, 10) ? 'event in progress' : 'post-event'),
      targets_in_effect: t,
      kpis: {
        identified_external_people: { actual: f.identified_external_people, goal: t && t.identified_external_people_goal, attainment: att(f.identified_external_people, t && t.identified_external_people_goal) },
        registered_external_people: { actual: f.registered_external_people, goal: t && t.registration_goal, attainment: att(f.registered_external_people, t && t.registration_goal) },
        unique_verified_external_visitors: { actual: f.verified_external_visitors, goal: t && t.unique_external_visitors_goal, attainment: att(f.verified_external_visitors, t && t.unique_external_visitors_goal) },
        marketing_spend_inr: { actual: f.spend_inr, budget: t && t.marketing_budget_inr, utilisation: att(f.spend_inr, t && t.marketing_budget_inr) },
      },
      funnel: f,
      data_quality: dataQuality(db),
    };
    return res;
  }

  const DEFAULT_THRESHOLDS = { scale_cost_ratio: 0.75, stop_cost_ratio: 1.75, change_cost_ratio: 1.2, weak_stage_ratio: 0.85, min_spend_inr: 5000, min_leads: 30 };

  function campaignMetrics(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf;
    const all = funnel(db, { asOf, from: opt.from });
    const rows = C.campaigns.map((c) => {
      const f = funnel(db, { asOf, from: opt.from, campaign: c.campaign_id });
      return {
        campaign_id: c.campaign_id, campaign_name: c.campaign_name, channel: c.channel, owner: c.owner_name, status: c.status || 'active', planned_budget_inr: c.planned_budget_inr ?? null,
        spend_inr: f.spend_inr, impressions: f.anonymous_platform_counts.impressions, reported_reach: f.anonymous_platform_counts.reported_reach_summed_not_unique, clicks: f.anonymous_platform_counts.clicks, landing_page_sessions: f.anonymous_platform_counts.landing_page_sessions, registration_starts_anonymous: f.anonymous_platform_counts.registration_starts_anonymous,
        identified_leads: f.identified_external_people, registered: f.registered_external_people, confirmed: f.latest_registration_status.confirmed, cancelled: f.latest_registration_status.cancelled, waitlisted: f.latest_registration_status.waitlisted, interested: f.latest_registration_status.interested,
        verified_visitors: f.verified_visitors_with_registration, opted_out: f.opted_out_people,
        lead_to_registration: f.rates.lead_to_registration, show_up_rate: f.rates.show_up_rate_registered, cancel_share: f.rates.registration_cancelled_share, ctr: f.rates.click_through,
        cost_per_lead: f.unit_costs_inr.cost_per_identified_lead, cost_per_registration: f.unit_costs_inr.cost_per_registration, cost_per_confirmed: f.unit_costs_inr.cost_per_confirmed_registration, cost_per_verified_visitor: f.unit_costs_inr.cost_per_verified_visitor,
        spend_share: r2(div(f.spend_inr, all.spend_inr), 4), visitor_share: r2(div(f.verified_visitors_with_registration, all.verified_external_visitors), 4),
      };
    });
    const unattributedVisitors = all.walk_in_visitors_no_registration;
    return { as_of: asOf, window_from: opt.from || null, campaigns: rows, unattributed_walk_in_visitors: unattributedVisitors, totals: { spend_inr: all.spend_inr, identified_leads: all.identified_external_people, registered: all.registered_external_people, verified_visitors: all.verified_external_visitors, cost_per_verified_visitor: all.unit_costs_inr.cost_per_verified_visitor, cost_per_registration: all.unit_costs_inr.cost_per_registration, lead_to_registration: all.rates.lead_to_registration, show_up_rate: all.rates.show_up_rate_registered } };
  }

  /** Efficiency KPI: cost per verified visitor once check-ins exist, otherwise cost per confirmed registration. */
  function recommend(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf; const th = Object.assign({}, DEFAULT_THRESHOLDS, opt.thresholds || {});
    const cm = campaignMetrics(db, { asOf });
    const postEvent = cm.totals.verified_visitors > 0;
    const effKey = postEvent ? 'cost_per_verified_visitor' : 'cost_per_confirmed';
    const totConfirmed = cm.campaigns.reduce((s, r) => s + r.confirmed, 0);
    const totRegVisitors = cm.campaigns.reduce((s, r) => s + r.verified_visitors, 0);
    const blendedEff = postEvent ? div(cm.totals.spend_inr, totRegVisitors) : div(cm.totals.spend_inr, totConfirmed);
    const qualKey = postEvent ? 'show_up_rate' : 'lead_to_registration';
    const blendedQual = postEvent ? cm.totals.show_up_rate : cm.totals.lead_to_registration;
    const per = postEvent ? 'per person through the gates' : 'per confirmed registration';
    const qn = qualKey === 'show_up_rate' ? 'show-up' : 'lead → registration';
    const B = Math.round(blendedEff || 0).toLocaleString('en-IN');
    const recs = cm.campaigns.map((r) => {
      const eff = r[effKey]; const q = r[qualKey]; const ratio = eff && blendedEff ? eff / blendedEff : null;
      let decision = 'HOLD'; let why = [];
      const E0 = eff ? Math.round(eff).toLocaleString('en-IN') : null; const R = r2(ratio, 2);
      if (r.spend_inr < th.min_spend_inr && r.identified_leads < th.min_leads) { decision = 'INSUFFICIENT DATA'; why.push(`only ₹${r.spend_inr.toLocaleString('en-IN')} spent and ${r.identified_leads} leads so far; no call below ₹${th.min_spend_inr.toLocaleString('en-IN')} or ${th.min_leads} leads`); }
      else if (ratio === null) { decision = 'INSUFFICIENT DATA'; why.push(`no ${postEvent ? 'verified visitors' : 'confirmed registrations'} yet`); }
      else if (ratio <= th.scale_cost_ratio && (q === null || q >= blendedQual)) { decision = 'SCALE'; why.push(`₹${E0} ${per}, ${R}× the blended ₹${B} (scale line ${th.scale_cost_ratio}×), with ${qn} at ${pct(q)} vs ${pct(blendedQual)} overall`); }
      else if (ratio >= th.stop_cost_ratio && (q === null || q < blendedQual)) { decision = 'STOP / CUT'; why.push(`₹${E0} ${per}, ${R}× the blended ₹${B} (cut line ${th.stop_cost_ratio}×), and ${qn} only ${pct(q)} vs ${pct(blendedQual)} overall`); }
      else if (ratio >= th.change_cost_ratio || (q !== null && q < blendedQual * th.weak_stage_ratio)) { decision = 'CHANGE'; why.push(`₹${E0} ${per}, ${R}× the blended ₹${B} (change line ${th.change_cost_ratio}×); ${qn} ${pct(q)} vs ${pct(blendedQual)} overall`); }
      else { why.push(`₹${E0} ${per}, ${R}× the blended ₹${B}: inside the hold band (${th.scale_cost_ratio}× to ${th.change_cost_ratio}×)`); }
      return { campaign_id: r.campaign_id, campaign_name: r.campaign_name, status: r.status, decision, reason: why.join('; '), efficiency_metric: effKey, efficiency_value_inr: r2(eff, 0), efficiency_vs_blended: r2(ratio, 2), quality_metric: qualKey, quality_value: q, spend_inr: r.spend_inr };
    });
    return { as_of: asOf, phase: postEvent ? 'post-event (check-ins available)' : 'pre-event (no verified check-ins yet)', efficiency_metric: effKey, blended_efficiency_inr: r2(blendedEff, 0), quality_metric: qualKey, blended_quality: blendedQual, thresholds: th, recommendations: recs, rule: `SCALE if ${effKey} ≤ ${th.scale_cost_ratio}× blended and ${qualKey} ≥ blended; STOP if ≥ ${th.stop_cost_ratio}× blended and ${qualKey} < blended; CHANGE if ≥ ${th.change_cost_ratio}× blended or ${qualKey} < ${th.weak_stage_ratio}× blended; minimum sample ₹${th.min_spend_inr} spend or ${th.min_leads} leads.` };
  }
  function pct(x) { return x === null || x === undefined ? 'n/a' : (Math.round(x * 1000) / 10) + '%'; }

  /** Stage conversion per campaign vs blended, bottlenecks, week-over-week changes and flags. */
  function diagnose(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf; const th = Object.assign({}, DEFAULT_THRESHOLDS, opt.thresholds || {});
    const cm = campaignMetrics(db, { asOf });
    const stages = [
      ['click_to_session', (r) => div(r.landing_page_sessions, r.clicks)],
      ['session_to_form_start', (r) => div(r.registration_starts_anonymous, r.landing_page_sessions)],
      ['lead_to_registration', (r) => div(r.registered, r.identified_leads)],
      ['registration_to_confirmed', (r) => div(r.confirmed, r.registered)],
      ['registered_to_verified_visit', (r) => (cm.totals.verified_visitors > 0 ? div(r.verified_visitors, r.registered) : null)],
    ];
    const sum = (k) => cm.campaigns.reduce((s, r) => s + (r[k] || 0), 0);
    const tot = { clicks: sum('clicks'), landing_page_sessions: sum('landing_page_sessions'), registration_starts_anonymous: sum('registration_starts_anonymous'), registered: sum('registered'), identified_leads: sum('identified_leads'), confirmed: sum('confirmed'), verified_visitors: sum('verified_visitors') };
    const blended = Object.fromEntries(stages.map(([k, fn]) => [k, r2(fn(tot), 4)]));
    const matrix = cm.campaigns.map((r) => {
      const row = { campaign_id: r.campaign_id, campaign_name: r.campaign_name };
      let worst = null;
      for (const [k, fn] of stages) {
        const v = fn(r); row[k] = r2(v, 4);
        const ratio = v !== null && blended[k] ? v / blended[k] : null; row[k + '_vs_blended'] = r2(ratio, 2);
        if (ratio !== null && ratio < th.weak_stage_ratio && (!worst || ratio < worst.ratio)) worst = { stage: k, value: r2(v, 4), blended: blended[k], ratio: r2(ratio, 2) };
      }
      row.bottleneck = worst;
      // people lost vs the blended rate at each people-stage (anonymous stages are events, not people)
      const base = { lead_to_registration: r.identified_leads, registration_to_confirmed: r.registered, registered_to_verified_visit: r.registered };
      row.people_lost_vs_blended = Object.entries(base).map(([k, n]) => { const v = row[k]; const b = blended[k]; return v === null || b === null || v === undefined || v >= b ? null : { stage: k, people: Math.round(n * (b - v)) }; }).filter((x) => x && x.people > 0).sort((a, b) => b.people - a.people);
      return row;
    });
    const leaks = matrix.flatMap((m) => m.people_lost_vs_blended.map((l) => ({ campaign_name: m.campaign_name, stage: l.stage, people_lost: l.people, campaign_rate: m[l.stage], blended_rate: blended[l.stage] }))).sort((a, b) => b.people_lost - a.people_lost);
    // week over week: last 7 days ending as-of (or ending on the last day with spend, once campaigns have stopped) vs the 7 before
    const lastAct = C.daily.reduce((m, d) => (d.activity_date <= asOf && (d.marketing_spend_inr || 0) > 0 && d.activity_date > m ? d.activity_date : m), '');
    const wEnd = lastAct && daysBetween(lastAct, asOf) >= 3 ? lastAct : asOf;
    const d0 = addDays(wEnd, -6), p1 = addDays(wEnd, -7), p0 = addDays(wEnd, -13);
    const wow = cm.campaigns.map((r) => {
      const cur = funnel(db, { asOf: wEnd, from: d0, campaign: r.campaign_id }); const prev = funnel(db, { asOf: p1, from: p0, campaign: r.campaign_id });
      const ch = (a, b) => (b ? r2((a - b) / b, 3) : (a ? null : 0));
      return { campaign_name: r.campaign_name, window: `${d0}..${wEnd} vs ${p0}..${p1}`, leads: [cur.identified_external_people, prev.identified_external_people, ch(cur.identified_external_people, prev.identified_external_people)], registrations: [cur.registered_external_people, prev.registered_external_people, ch(cur.registered_external_people, prev.registered_external_people)], spend_inr: [cur.spend_inr, prev.spend_inr, ch(cur.spend_inr, prev.spend_inr)] };
    });
    const flags = [];
    const t = targetsAsOf(db, asOf);
    if (t && cm.totals.spend_inr > t.marketing_budget_inr) flags.push({ severity: 'high', flag: `Spend ₹${cm.totals.spend_inr} exceeds approved budget ₹${t.marketing_budget_inr}` });
    const blendedCancel = div(sum('cancelled'), tot.registered);
    cm.campaigns.forEach((r) => {
      if (r.cancel_share !== null && blendedCancel && r.cancel_share > blendedCancel * 1.5 && r.registered >= 20) flags.push({ severity: 'medium', flag: `${r.campaign_name}: cancellation share ${pct(r.cancel_share)} vs blended ${pct(blendedCancel)}` });
      const camp = C.campaignById[r.campaign_id];
      if (camp && camp.status && camp.status !== 'active') {
        const after = C.daily.filter((d) => d.campaign_id === r.campaign_id && d.activity_date <= asOf && (camp.status_changed_at ? d.activity_date > camp.status_changed_at.slice(0, 10) : false) && (d.marketing_spend_inr || 0) > 0);
        if (after.length) flags.push({ severity: 'high', flag: `${r.campaign_name} is ${camp.status} but still has spend after the status change` });
      }
      if (r.planned_budget_inr && r.spend_inr > r.planned_budget_inr) flags.push({ severity: 'medium', flag: `${r.campaign_name}: spend ₹${r.spend_inr} over its planned budget ₹${r.planned_budget_inr}` });
    });
    const f = funnel(db, { asOf });
    if (asOf < (C.eventStartDate || '9999')) {
      if (f.latest_registration_status.waitlisted) flags.push({ severity: 'medium', flag: `${f.latest_registration_status.waitlisted} registrations waitlisted — release capacity or confirm before the event` });
      if (f.latest_registration_status.interested) flags.push({ severity: 'low', flag: `${f.latest_registration_status.interested} registrations still only 'interested' — nudge to confirm` });
    }
    if (f.opted_out_people) flags.push({ severity: 'low', flag: `${f.opted_out_people} people opted out — exclude from nurture sends` });
    const dq = dataQuality(db); if (dq.duplicate_rows_removed_total) flags.push({ severity: 'info', flag: `${dq.duplicate_rows_removed_total} duplicate import rows ignored (${Object.entries(dq.duplicate_rows_removed).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(', ')})` });
    return { as_of: asOf, blended_stage_conversion: blended, stage_matrix: matrix, bottlenecks: matrix.filter((m) => m.bottleneck).map((m) => ({ campaign_name: m.campaign_name, ...m.bottleneck })), biggest_leaks_people: leaks.slice(0, 8), week_over_week: wow, week_over_week_end: wEnd, week_over_week_note: wEnd !== asOf ? `No spend after ${wEnd}, so the comparison uses the last 7 days with activity.` : null, flags, notes: ['Stage ratios < ' + th.weak_stage_ratio + '× blended are flagged as bottlenecks.', 'biggest_leaks_people = people a campaign lost at a step compared with converting at the blended rate (upstream count × rate gap).', 'Anonymous stages (click→session→form start) are event counts, not people.'] };
  }

  function addDays(d, n) { const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) + n * 86400000; const x = new Date(t); return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`; }
  function daysBetween(a, b) { return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000); }
  function weekStart(d) { const t = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))); const dow = (t.getUTCDay() + 6) % 7; return addDays(d, -dow); }

  const SERIES_METRICS = ['spend_inr', 'impressions', 'clicks', 'reported_reach', 'landing_page_sessions', 'registration_starts_anonymous', 'new_identified_leads', 'new_registrations', 'cancellations', 'confirmations', 'opt_outs', 'verified_visitors', 'interactions'];
  function series(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf; const to = opt.to && opt.to < asOf ? opt.to : asOf; const from = opt.from || C.historyStart;
    const metric = opt.metric || 'new_registrations'; const gran = opt.granularity || 'day'; const set = resolveCampaigns(C, opt.campaign);
    if (!SERIES_METRICS.includes(metric)) throw new Error(`Unknown metric ${metric}. Use one of ${SERIES_METRICS.join(', ')}`);
    const bucket = (d) => (gran === 'week' ? weekStart(d) : d);
    const acc = {}; const add = (d, v) => { if (!d || d < from || d > to) return; const b = bucket(d); acc[b] = (acc[b] || 0) + v; };
    const dailyMap = { spend_inr: 'marketing_spend_inr', impressions: 'impressions', clicks: 'clicks', reported_reach: 'reported_reach', landing_page_sessions: 'landing_page_sessions', registration_starts_anonymous: 'registration_starts' };
    if (dailyMap[metric]) C.daily.forEach((r) => { if (inSet(set, r.campaign_id)) add(r.activity_date, r[dailyMap[metric]] || 0); });
    else if (metric === 'new_identified_leads') C.people.forEach((p) => { if (p.person_type === 'external' && inSet(set, p.first_campaign_id) && p.first_seen_at) add(p.first_seen_at.slice(0, 10), 1); });
    else if (metric === 'new_registrations') C.registrations.forEach((r) => { if (inSet(set, r.campaign_id) && isExternal(C, r.person_id) && r.registered_at) add(r.registered_at.slice(0, 10), 1); });
    else if (metric === 'cancellations' || metric === 'confirmations') { const st = metric === 'cancellations' ? 'cancelled' : 'confirmed'; C.reg_history.forEach((h) => { if (h.status === st && inSet(set, h.campaign_id) && isExternal(C, h.person_id)) add(h.effective_at.slice(0, 10), 1); }); }
    else if (metric === 'opt_outs' || metric === 'interactions') C.interactions.forEach((i) => { if ((metric === 'interactions' || i.event_type === 'opted_out') && inSet(set, i.campaign_id) && isExternal(C, i.person_id)) add(i.occurred_at.slice(0, 10), 1); });
    else if (metric === 'verified_visitors') { const seen = {}; C.checkins.forEach((k) => { if (k.result === 'admitted' && k.verification === 'verified' && inSet(set, k.campaign_id) && isExternal(C, k.person_id)) { const d = k.occurred_at.slice(0, 10); const key = bucket(d) + '|' + k.person_id; if (!seen[key]) { seen[key] = 1; add(d, 1); } } }); }
    // fill gaps
    const pts = []; let d = gran === 'week' ? weekStart(from) : from; const last = gran === 'week' ? weekStart(to) : to; let guard = 0;
    while (d <= last && guard++ < 2000) { pts.push({ period: d, value: acc[d] || 0 }); d = addDays(d, gran === 'week' ? 7 : 1); }
    const total = pts.reduce((s, p) => s + p.value, 0);
    return { metric, granularity: gran, from, to, campaign_filter: set ? [...set].map((id) => campaignName(C, id)) : 'all', total, points: pts, note: metric === 'verified_visitors' && gran === 'week' ? 'Weekly visitors are distinct per week.' : undefined };
  }

  /** Compare one metric across two date ranges: totals, calendar-day averages and % change. */
  function comparePeriods(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf; const metric = opt.metric || 'new_registrations';
    if (!opt.a_from || !opt.a_to || !opt.b_from || !opt.b_to) throw new Error('Give both periods: period_a_from, period_a_to, period_b_from, period_b_to (YYYY-MM-DD)');
    // never average over days after the metric stopped (e.g. registrations end when the gates open)
    const all = series(db, { metric, campaign: opt.campaign, from: C.historyStart, to: asOf, granularity: 'day', asOf });
    const lastDay = all.points.reduce((m, x) => (x.value && x.period > m ? x.period : m), '');
    const notes = [];
    const one = (label, from, to) => {
      let end = to && to < asOf ? to : asOf;
      if (lastDay && end > lastDay && from <= lastDay) { notes.push(`${label} ends on ${lastDay}, the last day with any ${metric.replace(/_/g, ' ')}, not ${end}.`); end = lastDay; }
      const sr = series(db, { metric, campaign: opt.campaign, from, to: end, granularity: 'day', asOf }); const days = sr.points.length; const nz = sr.points.filter((x) => x.value).length;
      return { from, to: end, calendar_days: days, days_with_activity: nz, total: sr.total, per_calendar_day: r2(div(sr.total, days), 2), per_active_day: r2(div(sr.total, nz), 2) };
    };
    const a = one('Period A', opt.a_from, opt.a_to), b = one('Period B', opt.b_from, opt.b_to);
    return { as_of: asOf, metric, campaign_filter: opt.campaign || 'all', period_a: a, period_b: b, change_in_total: b.total - a.total, change_per_calendar_day_pct: a.per_calendar_day ? r2((b.per_calendar_day - a.per_calendar_day) / a.per_calendar_day, 4) : null, adjustments: notes, note: 'Averages are over calendar days in each period; a period is cut at the last day the metric had any activity, and nothing after the as-of date is counted. verified_visitors counts distinct people per day.' };
  }

  function budget(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf; const t = targetsAsOf(db, asOf);
    const cm = campaignMetrics(db, { asOf });
    const start = C.historyStart; const evStart = C.eventStartDate || C.defaultAsOf;
    const elapsed = Math.max(0, Math.min(1, div(daysBetween(start, asOf < evStart ? asOf : evStart), daysBetween(start, evStart)) || 0));
    const spent = cm.totals.spend_inr; const approved = t ? t.marketing_budget_inr : null;
    return {
      as_of: asOf, approved_budget_inr: approved, target_version: t ? t.target_version : null, spent_inr: spent, remaining_inr: approved !== null ? approved - spent : null, utilisation: r2(div(spent, approved), 4), campaign_time_elapsed: r2(elapsed, 4), pace_index: r2(div(div(spent, approved), elapsed), 2),
      credits_and_adjustments_inr: C.daily.filter((d) => d.activity_date <= asOf && (d.marketing_spend_inr || 0) < 0).reduce((s, d) => s + d.marketing_spend_inr, 0),
      by_campaign: cm.campaigns.map((r) => ({ campaign_name: r.campaign_name, spend_inr: r.spend_inr, share: r.spend_share, planned_budget_inr: r.planned_budget_inr, variance_inr: r.planned_budget_inr ? r.spend_inr - r.planned_budget_inr : null })),
      note: 'Spend = net posted ledger (debits − credits) by activity date; draft quotes excluded by source. pace_index = budget used ÷ campaign time elapsed (1.0 = on pace).',
    };
  }

  function projection(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf; const evStart = C.eventStartDate;
    const showUp = opt.show_up_assumption ?? 0.69; const walkIn = opt.walk_in_assumption ?? 0.065;
    const f = funnel(db, { asOf }); const t = targetsAsOf(db, asOf);
    if (!evStart || asOf >= evStart) {
      return { as_of: asOf, phase: 'event started/finished — actuals, not projection', registered: f.registered_external_people, verified_visitors: f.verified_external_visitors, visitor_goal: t && t.unique_external_visitors_goal, gap_to_goal: t ? f.verified_external_visitors - t.unique_external_visitors_goal : null };
    }
    const lookback = 14; const from = addDays(asOf, -(lookback - 1));
    const recent = funnel(db, { asOf, from }).registered_external_people; const rate = recent / lookback;
    const daysLeft = Math.max(0, daysBetween(asOf, evStart) - 1);
    const projReg = f.registered_external_people + rate * daysLeft;
    const projVisitors = projReg * showUp * (1 + walkIn);
    return {
      as_of: asOf, event_starts: evStart, days_until_event: daysLeft + 1, registrations_now: f.registered_external_people, registration_run_rate_per_day_14d: r2(rate, 1), projected_registrations_at_event: Math.round(projReg), registration_goal: t && t.registration_goal,
      projected_verified_visitors: Math.round(projVisitors), visitor_goal: t && t.unique_external_visitors_goal, projected_gap_to_visitor_goal: t ? Math.round(projVisitors - t.unique_external_visitors_goal) : null,
      assumptions: { show_up_rate: showUp, walk_in_uplift: walkIn, method: 'linear 14-day registration run-rate; show-up and walk-in rates are editable ASSUMPTIONS (defaults = CampusFest 2025 final outcomes: 68.75% show-up, 125 walk-ins on 1,925 registered visitors)' },
    };
  }

  /** Budget reallocation what-if using a diminishing-returns curve outcome ∝ spend^(1−e). */
  function scenario(db, opt = {}) {
    const C = clean(db); const asOf = opt.asOf || C.defaultAsOf; const e = opt.elasticity ?? 0.25;
    const cm = campaignMetrics(db, { asOf }); const post = cm.totals.verified_visitors > 0; const outKey = post ? 'verified_visitors' : 'confirmed';
    const byId = Object.fromEntries(cm.campaigns.map((r) => [r.campaign_id, r]));
    const delta = {};
    for (const m of opt.moves || []) {
      const amt = Number(m.amount_inr) || 0;
      if (m.from_campaign) { const s = resolveCampaigns(C, m.from_campaign); [...s].forEach((id) => { delta[id] = (delta[id] || 0) - amt; }); }
      if (m.to_campaign) { const s = resolveCampaigns(C, m.to_campaign); [...s].forEach((id) => { delta[id] = (delta[id] || 0) + amt; }); }
    }
    const rows = []; let totBefore = 0, totAfter = 0;
    for (const [id, d] of Object.entries(delta)) {
      const r = byId[id]; const s0 = r.spend_inr; const y0 = r[outKey]; const s1 = Math.max(0, s0 + d);
      const y1 = s0 > 0 ? y0 * Math.pow(s1 / s0, 1 - e) : 0;
      rows.push({ campaign_name: r.campaign_name, spend_before: s0, spend_after: s1, [outKey + '_before']: y0, [outKey + '_after_est']: Math.round(y1), change: Math.round(y1 - y0) });
      totBefore += y0; totAfter += y1;
    }
    return { as_of: asOf, outcome: outKey, elasticity: e, rows, net_change_est: Math.round(totAfter - totBefore), method: `Each campaign's outcome is scaled with spend using outcome ∝ spend^(1−${e}) calibrated on its own actuals to ${asOf}. This is a MODEL ESTIMATE (assumption: diminishing returns elasticity ${e}), not observed data; it ignores audience overlap and timing.` };
  }

  function dataQuality(db) {
    const C = clean(db);
    const total = Object.values(C.dups).reduce((s, v) => s + v, 0);
    const pt = {}; C.people.forEach((p) => { pt[p.person_type] = (pt[p.person_type] || 0) + 1; });
    const ck = {}; C.checkins.forEach((k) => { const key = `${k.result}/${k.verification}`; ck[key] = (ck[key] || 0) + 1; });
    return { duplicate_rows_removed: C.dups, duplicate_rows_removed_total: total, people_by_type: pt, checkins_by_result_verification: ck, negative_spend_rows: C.daily.filter((d) => (d.marketing_spend_inr || 0) < 0).length, source: db.meta && db.meta.source };
  }

  // ---------- generic query over cleaned views ----------
  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayIdx = (d) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay();
  const weekday = (d) => (d && d.length >= 10 ? WD[dayIdx(d)] : null);
  const weekdayNum = (d) => (d && d.length >= 10 ? ((dayIdx(d) + 6) % 7) + 1 : null); // 1 = Monday … 7 = Sunday
  const tsMs = (s) => (s ? Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +(s.slice(11, 13) || 0), +(s.slice(14, 16) || 0), +(s.slice(17, 19) || 0)) : null);
  /** Per-person facts as of a timestamp (registrations, verified visits, interactions), cached on the cleaned db. */
  function personFacts(C, end) {
    C._pf = C._pf || {}; if (C._pf[end]) return C._pf[end];
    const regBy = {}; const visits = {}; const inter = {}; const opt = {};
    for (const r of C.registrations) {
      if (!r.registered_at || r.registered_at > end) continue;
      const o = regBy[r.person_id] || (regBy[r.person_id] = { n: 0, first: null, camp: null, last: null, lastReg: null });
      o.n++; if (!o.first || r.registered_at < o.first) { o.first = r.registered_at; o.camp = r.campaign_id; }
      if (!o.last || r.registered_at >= o.last) { o.last = r.registered_at; o.lastReg = r.registration_id; }
    }
    for (const k of C.checkins) {
      if (!k.occurred_at || k.occurred_at > end || !(k.result === 'admitted' && k.verification === 'verified')) continue;
      const o = visits[k.person_id] || (visits[k.person_id] = { days: new Set(), viaReg: false });
      o.days.add(k.occurred_at.slice(0, 10)); if (k.registration_id) o.viaReg = true;
    }
    for (const i of C.interactions) { if (!i.occurred_at || i.occurred_at > end) continue; inter[i.person_id] = (inter[i.person_id] || 0) + 1; if (i.event_type === 'opted_out') opt[i.person_id] = 1; }
    return (C._pf[end] = { regBy, visits, inter, opt });
  }
  function personRow(C, p, end) {
    const pf = personFacts(C, end); const rg = pf.regBy[p.person_id]; const v = pf.visits[p.person_id];
    const days = v ? [...v.days].sort() : []; const d0 = p.first_seen_at && p.first_seen_at.slice(0, 10);
    return {
      ...p, first_campaign_name: p.first_campaign_id ? campaignName(C, p.first_campaign_id) : null, first_seen_date: d0, first_seen_weekday: weekday(d0),
      registered: rg ? 1 : 0, registrations: rg ? rg.n : 0, first_registered_at: rg ? rg.first : null, registration_campaign_name: rg ? campaignName(C, rg.camp) : null,
      days_to_register: rg && p.first_seen_at ? r2((tsMs(rg.first) - tsMs(p.first_seen_at)) / 86400000, 3) : null,
      latest_status: rg ? latestStatus(C, rg.lastReg, end) : null,
      came: days.length ? 1 : 0, days_attended: days.length, attended_dates: days.join(', ') || null, walk_in: v && !v.viaReg ? 1 : 0,
      interactions: pf.inter[p.person_id] || 0, opted_out: pf.opt[p.person_id] ? 1 : 0,
    };
  }
  const VIEWS = {
    person_funnel: { ts: 'first_seen_at', build: (C, end) => C.people.filter((p) => p.person_type === 'external' && (!p.first_seen_at || p.first_seen_at <= end)).map((p) => personRow(C, p, end)) },
    people: { ts: 'first_seen_at', build: (C, end) => C.people.filter((p) => !p.first_seen_at || p.first_seen_at <= end).map((p) => personRow(C, p, end)) },
    interactions: { ts: 'occurred_at', build: (C, end) => C.interactions.filter((i) => i.occurred_at <= end).map((i) => ({ ...i, campaign_name: campaignName(C, i.campaign_id), person_type: (C.personById[i.person_id] || {}).person_type, date: i.occurred_at.slice(0, 10), week: weekStart(i.occurred_at.slice(0, 10)), weekday: weekday(i.occurred_at) })) },
    registrations: { ts: 'registered_at', build: (C, end) => { const pf = personFacts(C, end); return C.registrations.filter((r) => r.registered_at <= end).map((r) => { const p = C.personById[r.person_id] || {}; return { ...r, campaign_name: campaignName(C, r.campaign_id), person_type: p.person_type, latest_status: latestStatus(C, r.registration_id, end), date: r.registered_at.slice(0, 10), week: weekStart(r.registered_at.slice(0, 10)), weekday: weekday(r.registered_at), weekday_num: weekdayNum(r.registered_at), hour: r.registered_at.slice(11, 13), came: pf.visits[r.person_id] ? 1 : 0, first_campaign_name: p.first_campaign_id ? campaignName(C, p.first_campaign_id) : null, days_since_first_touch: p.first_seen_at ? r2((tsMs(r.registered_at) - tsMs(p.first_seen_at)) / 86400000, 3) : null }; }); } },
    registration_history: { ts: 'effective_at', build: (C, end) => C.reg_history.filter((h) => h.effective_at <= end).map((h) => ({ ...h, campaign_name: campaignName(C, h.campaign_id), person_type: (C.personById[h.person_id] || {}).person_type, date: h.effective_at.slice(0, 10), weekday: weekday(h.effective_at) })) },
    visits: { ts: 'first_scan_at', build: (C, end) => { const seen = {}; const out = []; for (const k of C.checkins) { if (!k.occurred_at || k.occurred_at > end || !(k.result === 'admitted' && k.verification === 'verified')) continue; const p = C.personById[k.person_id]; if (!p || p.person_type !== 'external') continue; const d = k.occurred_at.slice(0, 10); const key = k.person_id + '|' + d; if (seen[key]) { if (k.occurred_at < seen[key].first_scan_at) seen[key].first_scan_at = k.occurred_at; continue; } const v = { person_id: k.person_id, date: d, weekday: weekday(d), first_scan_at: k.occurred_at, hour: k.occurred_at.slice(11, 13), campaign_id: k.campaign_id || null, campaign_name: campaignName(C, k.campaign_id), walk_in: k.registration_id ? 0 : 1 }; seen[key] = v; out.push(v); } out.forEach((v) => { v.hour = v.first_scan_at.slice(11, 13); }); return out; } },
    checkins: { ts: 'occurred_at', build: (C, end) => C.checkins.filter((k) => k.occurred_at <= end).map((k) => ({ ...k, campaign_name: campaignName(C, k.campaign_id), person_type: (C.personById[k.person_id] || {}).person_type, date: k.occurred_at.slice(0, 10), weekday: weekday(k.occurred_at), hour: k.occurred_at.slice(11, 13), verified_admit: k.result === 'admitted' && k.verification === 'verified' ? 1 : 0 })) },
    daily_marketing: { ts: 'activity_date', build: (C, end) => C.daily.filter((d) => d.activity_date <= end.slice(0, 10)).map((d) => ({ ...d, campaign_name: campaignName(C, d.campaign_id), week: weekStart(d.activity_date), month: d.activity_date.slice(0, 7), weekday: weekday(d.activity_date), weekday_num: weekdayNum(d.activity_date) })) },
    campaigns: { build: (C) => C.campaigns.map((c) => ({ ...c })) },
    targets: { build: (C) => C.targets.map((t) => ({ ...t })) },
    tasks: { build: (C, end, db) => (db.tasks || []).map((t) => ({ ...t, campaign_name: t.campaign_id ? campaignName(C, t.campaign_id) : null })) },
  };
  /** Read-only SQL over the same cleaned, as-of-filtered views (AlaSQL). One SELECT/WITH statement; no I/O. */
  function runSql(db, spec = {}) {
    const A = (typeof root !== 'undefined' && root.alasql) || (typeof require !== 'undefined' ? require('alasql') : null);
    if (!A) throw new Error('SQL engine not loaded yet');
    const C = clean(db); const asOf = spec.as_of || C.defaultAsOf; const end = endOf(asOf);
    const sql = String(spec.sql || '').trim().replace(/;+\s*$/, '');
    const bare = sql.replace(/'(?:[^']|'')*'/g, "''");
    if (!/^(select|with)\b/i.test(sql)) throw new Error('Only one read-only SELECT (or WITH … SELECT) statement is allowed.');
    if (/;/.test(bare)) throw new Error('One statement only (no semicolons).');
    if (/\b(insert|update|delete|drop|create|alter|into|attach|detach|require|declare|truncate|exec|execute|reindex)\b/i.test(bare)) throw new Error('Read-only: SELECT statements only.');
    if (/\b(csv|tsv|xlsx|xls|json|txt|html|indexeddb|localstorage|file|ods)\s*\(/i.test(bare) || /[`{}@$?]/.test(bare)) throw new Error('Only the app\'s tables can be queried (no files, URLs, parameters or JavaScript).');
    const used = Object.keys(VIEWS).filter((t) => new RegExp(`\\b${t}\\b`, 'i').test(bare));
    if (!used.length) throw new Error(`Query one of these tables: ${Object.keys(VIEWS).join(', ')}`);
    const sdb = new A.Database();
    used.forEach((t) => { sdb.tables[t] = { data: VIEWS[t].build(C, end, db) }; });
    let rows;
    try { rows = sdb.exec(sql); } catch (e) { throw new Error('SQL error: ' + String(e.message).split('\n')[0] + ' — ' + String(e.message).split('\n').slice(1, 3).join(' ') + '. Tips: avoid keywords as aliases (avg, count, sum, min, max, value); dates are text \'YYYY-MM-DD\'; tables: ' + Object.keys(VIEWS).join(', ') + '; check columns with get_data_dictionary.'); }
    if (!Array.isArray(rows)) rows = [rows];
    const lim = Math.min(Math.max(1, spec.limit || 100), 200);
    const clip = (v) => (typeof v === 'number' ? r2(v, 4) : v);
    const out = rows.slice(0, lim).map((r) => (r && typeof r === 'object' ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, clip(v)])) : r));
    return { as_of: asOf, sql, tables: used, row_count: rows.length, rows: out, truncated: rows.length > lim, note: 'Rows come from the cleaned views: duplicates removed, nothing after the as-of date. person_funnel (people) and visits (one row per visitor per day) hold external people only and count only admitted, verified scans; in other tables filter person_type = \'external\' for KPI counts, and in checkins also verified_admit = 1.' };
  }
  function query(db, spec = {}) {
    const C = clean(db); const asOf = spec.as_of || C.defaultAsOf; const end = endOf(asOf);
    const v = VIEWS[spec.table]; if (!v) throw new Error(`Unknown table ${spec.table}. Tables: ${Object.keys(VIEWS).join(', ')}`);
    let rows = v.build(C, end, db);
    const fields = rows.length ? Object.keys(rows[0]) : [];
    for (const f of spec.filters || []) {
      if (rows.length && !(f.field in rows[0])) throw new Error(`Unknown field ${f.field} in ${spec.table}. Fields: ${fields.join(', ')}`);
      const op = f.op || '='; const val = f.value;
      const cmp = (x) => {
        const xs = x === null || x === undefined ? null : x;
        switch (op) {
          case '=': return String(xs).toLowerCase() === String(val).toLowerCase();
          case '!=': return String(xs).toLowerCase() !== String(val).toLowerCase();
          case '>': return xs !== null && (typeof val === 'number' ? Number(xs) > val : String(xs) > String(val));
          case '>=': return xs !== null && (typeof val === 'number' ? Number(xs) >= val : String(xs) >= String(val));
          case '<': return xs !== null && (typeof val === 'number' ? Number(xs) < val : String(xs) < String(val));
          case '<=': return xs !== null && (typeof val === 'number' ? Number(xs) <= val : String(xs) <= String(val));
          case 'in': return (Array.isArray(val) ? val : String(val).split(',')).map((s) => String(s).trim().toLowerCase()).includes(String(xs).toLowerCase());
          case 'contains': return String(xs || '').toLowerCase().includes(String(val).toLowerCase());
          case 'is_null': return xs === null || xs === '';
          case 'not_null': return !(xs === null || xs === '');
          default: throw new Error(`Unsupported op ${op}`);
        }
      };
      rows = rows.filter((r) => cmp(r[f.field]));
    }
    const measure = spec.measure || 'count'; const mf = spec.measure_field;
    if ((measure !== 'count') && !mf) throw new Error(`measure ${measure} needs measure_field`);
    const agg = (rs) => {
      if (measure === 'count') return rs.length;
      if (measure === 'count_distinct') return new Set(rs.map((r) => r[mf]).filter((x) => x !== null && x !== undefined)).size;
      const nums = rs.map((r) => Number(r[mf])).filter((x) => isFinite(x));
      if (measure === 'sum') return nums.reduce((s, x) => s + x, 0);
      if (measure === 'avg') return nums.length ? r2(nums.reduce((s, x) => s + x, 0) / nums.length, 4) : null;
      if (measure === 'min') return nums.length ? Math.min(...nums) : null;
      if (measure === 'max') return nums.length ? Math.max(...nums) : null;
      if (measure === 'median') { if (!nums.length) return null; const s = nums.slice().sort((a, b) => a - b); const m = Math.floor(s.length / 2); return r2(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2, 4); }
      if (measure === 'rate') { if (!rs.length) return null; const yes = rs.filter((r) => { const x = r[mf]; return x === 1 || x === true || x === '1' || String(x).toLowerCase() === 'true' || String(x).toLowerCase() === 'yes'; }).length; return r2(yes / rs.length, 4); }
      throw new Error(`Unsupported measure ${measure}`);
    };
    const limit = Math.min(spec.limit || 50, 200);
    if (spec.group_by && spec.group_by.length) {
      const gb = Array.isArray(spec.group_by) ? spec.group_by : [spec.group_by];
      gb.forEach((g) => { if (rows.length && !(g in rows[0])) throw new Error(`Unknown group_by field ${g}. Fields: ${fields.join(', ')}`); });
      const groups = {};
      rows.forEach((r) => { const k = gb.map((g) => r[g]).join(' | '); (groups[k] = groups[k] || []).push(r); });
      let out = Object.entries(groups).map(([k, rs]) => ({ group: k, value: agg(rs) }));
      out.sort((a, b) => (spec.sort === 'asc' ? a.value - b.value : spec.sort === 'key' ? (a.group < b.group ? -1 : 1) : b.value - a.value));
      return { table: spec.table, as_of: asOf, group_by: gb, measure, measure_field: mf || null, groups: out.slice(0, limit), group_count: out.length, total: agg(rows), truncated: out.length > limit };
    }
    const result = { table: spec.table, as_of: asOf, measure, measure_field: mf || null, value: agg(rows), matched_rows: rows.length };
    if (spec.return_rows) result.rows = rows.slice(0, Math.min(limit, 25));
    return result;
  }

  const DATA_DICTIONARY = {
    join_keys: 'person_id links people, person_funnel, interactions, registrations, registration_history and checkins; registration_id links registrations, registration_history and checkins; campaign_id links everything to campaigns.',
    derived_fields: {
      person_funnel: 'one row per EXTERNAL person: first_seen_at/date/weekday, first_campaign_name, registered (1/0), registrations, first_registered_at, registration_campaign_name, days_to_register (first touch → first registration, days), latest_status, came (1/0 verified visitor), days_attended (0–2), attended_dates, walk_in (1/0), interactions, opted_out (1/0)',
      visits: 'one row per external visitor per event day (admitted + verified scans only): person_id, date, weekday, first_scan_at, hour, campaign_name, walk_in (1/0). Use it for attendance by day or hour.',
      people: 'same columns as person_funnel but every person_type (external, internal, staff, test)',
      registrations: 'date, week, weekday, weekday_num (1 = Monday), hour, latest_status, came (1/0), first_campaign_name, days_since_first_touch, person_type',
      checkins: 'date, weekday, hour, verified_admit (1/0), person_type',
      daily_marketing: 'week, month, weekday, weekday_num',
      interactions: 'date, week, weekday, person_type',
    },
    tables: {
      campaigns: '7 attendee-acquisition campaigns (id, name, channel, audience, owner, planned dates) + app fields status, planned_budget_inr, notes.',
      daily_marketing: 'Daily anonymous platform counts per campaign (impressions, clicks, reported_reach — not unique, landing_page_sessions, registration_starts) and net spend in INR (credits negative).',
      people: 'Identified people: person_type external/internal/staff/test, first_seen_at, first_touch_source (campaign/walk_in/internal_registration/event_access), first_campaign_id.',
      interactions: 'Identified engagement actions: page_visit, brochure_download, registration_start, event_question_submitted, nurture_email_sent/opened/clicked, opted_out.',
      registrations: 'One row per registration with acquisition campaign and registered_at.',
      registration_history: 'Full-state status versions (interested, confirmed, cancelled, waitlisted); latest version on/before as-of wins.',
      checkins: 'Admission events (admitted/denied/pending, verified/unverified, scanner/manual). Verified external visitors = distinct people with admitted+verified.',
      targets: 'Dated target versions: identified people goal, registration goal, unique external visitor goal, marketing budget.',
      tasks: 'Execution tasks managed in this app (owner, campaign, due date, status, priority, source).',
    },
    not_in_data: ['ticket price / revenue / ROI in money terms', 'demographics (age, gender, college name, city/locality, year of study)', 'sponsor money (that is the separate Sponsor dataset)', 'creative/ad-level or keyword-level performance', 'satisfaction / NPS / feedback', 'unique (de-duplicated) reach across days', 'why someone cancelled or did not show up', 'competitor or weather data', 'venue capacity'],
    definitions: {
      identified_external_people: 'distinct external person_id with first_seen_at ≤ as-of (first-touch campaign attribution)',
      registered_external_people: 'distinct external person_id with registered_at ≤ as-of (acquisition campaign attribution)',
      verified_external_visitors: 'distinct external person_id with admitted+verified check-in ≤ as-of (walk-ins have no campaign)',
      show_up_rate: 'registered people who became verified visitors ÷ registered people',
      cost_per_verified_visitor: 'net spend ÷ verified visitors (campaign level: visitors who registered via that campaign)',
    },
  };

  const api = { SCHEMA, TABLE_LABELS, normalizeWorkbook, toNaiveIST, clean, funnel, overview, campaignMetrics, recommend, diagnose, series, comparePeriods, SERIES_METRICS, budget, projection, scenario, query, runSql, VIEWS, weekday, dataQuality, targetsAsOf, DATA_DICTIONARY, DEFAULT_THRESHOLDS, addDays, daysBetween, weekStart, campaignName, resolveCampaigns, pct, r2 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GCEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
