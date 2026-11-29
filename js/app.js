/* Turnout UI. Every number on screen comes from GCEngine over GCStore.db, recomputed as of the selected date. */
(function () {
  'use strict';
  const E = window.GCEngine, S = window.GCStore, P = window.GCPlan;
  const $ = (s, el = document) => el.querySelector(s); const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => (n === null || n === undefined || !isFinite(n) ? '–' : (n < 0 ? '−₹' : '₹') + Math.abs(Math.round(n)).toLocaleString('en-IN'));
  const num = (n) => (n === null || n === undefined || !isFinite(n) ? '–' : Math.round(n).toLocaleString('en-IN'));
  const pct = (x, d = 1) => (x === null || x === undefined || !isFinite(x) ? '–' : (x * 100).toFixed(d) + '%');
  const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Math.round(n)).toLocaleString('en-IN');
  const fmtDate = (d) => { if (!d) return '–'; const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return `${+d.slice(8, 10)} ${m[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`; };
  const short = (d) => fmtDate(d).replace(/ \d{4}$/, '');
  const charts = [];
  const INK = '#141414', ACC = '#E0502A', MUTED = '#75716A', LINE = '#EFECE5';
  if (window.Chart) {
    Chart.defaults.font.family = 'Geist, system-ui, sans-serif'; Chart.defaults.font.size = 11.5; Chart.defaults.color = MUTED; Chart.defaults.borderColor = LINE;
    Chart.defaults.plugins.legend.display = false; Chart.defaults.plugins.tooltip.backgroundColor = INK; Chart.defaults.plugins.tooltip.padding = 9; Chart.defaults.plugins.tooltip.cornerRadius = 6;
    Chart.defaults.elements.bar.borderRadius = 2;
  }
  function chart(el, cfg) { if (!el || !window.Chart) return null; const c = new Chart(el, cfg); charts.push(c); return c; }
  function toast(msg) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
  const decKey = (d) => (d.startsWith('STOP') ? 'STOP' : d.startsWith('INSUFF') ? 'INS' : d);
  const decLabel = (d) => (d.startsWith('STOP') ? 'Cut' : d.startsWith('INSUFF') ? 'Too early' : d.charAt(0) + d.slice(1).toLowerCase());
  const chip = (d) => `<span class="chip ${decKey(d)}">${esc(decLabel(d))}</span>`;
  const ask = (q, label = 'Ask why') => `<button class="ask" data-ask="${esc(q)}">${esc(label)} →</button>`;
  const ibar = (v, max, txt, cls = '') => `<div class="ib"><span>${txt}</span><span class="bar ${cls}"><i style="width:${Math.max(2, Math.min(100, (v / (max || 1)) * 100))}%"></i></span></div>`;
  const yMoney = { position: 'right', beginAtZero: true, grid: { display: false }, border: { display: false }, ticks: { callback: (v) => (v < 0 ? '−₹' : '₹') + (Math.abs(v) >= 1000 ? Math.abs(v) / 1000 + 'k' : Math.abs(v)) } };
  const PAGES = { overview: 'Overview', campaigns: 'Campaigns', diagnose: 'Diagnose', decide: 'Decide', execute: 'Tasks & campaigns', data: 'Data', plan: 'Pune 2027 plan' };
  let page = 'overview'; let campSort = { k: 'spend_inr', d: -1 }; let dataState = { table: 'daily', q: '', p: 0 }; let selectedCamp = 'C02'; const moves = [{ from: 'C02', to: 'C05', amt: 20000 }];

  function render() {
    charts.splice(0).forEach((c) => c.destroy());
    const asOf = S.asOf(); const C = S.C;
    $('#asof').value = asOf; $('#asof').min = C.historyStart; $('#asof').max = C.defaultAsOf;
    const ov = E.overview(S.db, { asOf });
    $('#page-title').textContent = PAGES[page];
    const ev = C.ev; const evd = ev.event_starts_at ? `${+ev.event_starts_at.slice(8, 10)}–${short(ev.event_ends_at.slice(0, 10))}` : '';
    $('#page-meta').textContent = `${ov.event} · gates ${evd} · ${ov.phase} · as of end of ${fmtDate(asOf)} IST`;
    $$('nav.side a').forEach((a) => a.classList.toggle('active', a.dataset.page === page));
    const el = $('#page');
    try { el.innerHTML = ({ overview: pOverview, campaigns: pCampaigns, diagnose: pDiagnose, decide: pDecide, execute: pExecute, data: pData, plan: pPlan })[page](asOf); }
    catch (e) { console.error(e); el.innerHTML = `<div class="card bad">Couldn't render this page: ${esc(e.message)}</div>`; return; }
    ({ overview: aOverview, campaigns: aCampaigns, diagnose: () => {}, decide: aDecide, execute: aExecute, data: aData, plan: aPlan })[page](asOf);
    $$('[data-ask]').forEach((b) => { b.onclick = () => window.GCCopilot.open(b.dataset.ask); });
  }

  // ---------------- the written read ----------------
  function brief(asOf) {
    const C = S.C; const f = E.funnel(S.db, { asOf }); const t = E.targetsAsOf(S.db, asOf); const rec = E.recommend(S.db, { asOf, thresholds: S.settings.thresholds });
    const cm = E.campaignMetrics(S.db, { asOf }); const items = [];
    const post = f.verified_external_visitors > 0;
    if (!f.identified_external_people) return [{ html: `Nothing has happened yet on ${fmtDate(asOf)}. The first campaign activity is on ${fmtDate(C.historyStart)}.`, q: 'What should the first two weeks of the campaign focus on?' }];
    if (post) {
      const g = t ? f.verified_external_visitors - t.unique_external_visitors_goal : null;
      items.push({ html: `<em>${num(f.verified_external_visitors)}</em> people came through the gates${t ? `, ${g < 0 ? `${num(-g)} short of` : `${num(g)} above`} the ${num(t.unique_external_visitors_goal)} goal` : ''}.`, q: `Why did we ${g < 0 ? 'miss' : 'beat'} the visitor goal, and which funnel stage lost the most people?` });
    } else {
      const pr = E.projection(S.db, { asOf, show_up_assumption: S.settings.show_up_assumption, walk_in_assumption: S.settings.walk_in_assumption });
      items.push({ html: `At this pace we land near <em>${num(pr.projected_verified_visitors)}</em> visitors${pr.visitor_goal ? `, ${pr.projected_gap_to_visitor_goal < 0 ? `${num(-pr.projected_gap_to_visitor_goal)} short of` : `${num(pr.projected_gap_to_visitor_goal)} above`} the goal of ${num(pr.visitor_goal)}` : ''}, with ${pr.days_until_event} days to go.`, q: 'Are we on track for the visitor goal? What is the gap and what should we do in the time left?' });
    }
    const cuts = rec.recommendations.filter((r) => r.decision.startsWith('STOP'));
    if (cuts.length) {
      const rows = cm.campaigns.filter((r) => cuts.some((c) => c.campaign_id === r.campaign_id));
      const ss = rows.reduce((a, r) => a + r.spend_inr, 0) / (cm.totals.spend_inr || 1);
      const denom = post ? cm.totals.verified_visitors : cm.campaigns.reduce((a, r) => a + r.confirmed, 0);
      const vs = rows.reduce((a, r) => a + (post ? r.verified_visitors : r.confirmed), 0) / (denom || 1);
      items.push({ html: `${esc(rows.map((r) => r.campaign_name).join(' and '))} took <em>${Math.round(ss * 100)}%</em> of the spend and brought ${Math.round(vs * 100)}% of the ${post ? 'crowd' : 'confirmed registrations'}.`, q: `Should we cut ${rows.map((r) => r.campaign_name).join(' and ')}? Show the evidence and where the money should go instead.` });
    } else {
      const best = rec.recommendations.filter((r) => r.decision === 'SCALE').sort((a, b) => a.efficiency_vs_blended - b.efficiency_vs_blended)[0];
      if (best) items.push({ html: `${esc(best.campaign_name)} is the cheapest source, at <em>${inr(best.efficiency_value_inr)}</em> per ${post ? 'person' : 'confirmed registration'} (${best.efficiency_vs_blended}× blended).`, q: `How much more can we put into ${best.campaign_name} before it stops being efficient?` });
    }
    const st = f.latest_registration_status;
    if (post) {
      const noShow = f.registered_external_people - f.verified_visitors_with_registration;
      items.push({ html: `<em>${num(noShow)}</em> registered people never turned up. ${num(st.cancelled)} had cancelled and ${num(st.waitlisted)} were still waitlisted on gate day.`, q: 'How many extra visitors would a 10-point lift in show-up have produced, and which campaigns leak the most?' });
    } else {
      items.push({ html: `<em>${num(st.waitlisted + st.interested)}</em> registrations are stuck: ${num(st.waitlisted)} waitlisted, ${num(st.interested)} still only “interested”. They're the cheapest people left to win.`, q: 'Which campaigns have the most stuck registrations, and what should we do this week to convert them?' });
    }
    return items;
  }

  // ---------------- Overview ----------------
  function pOverview(asOf) {
    const ov = E.overview(S.db, { asOf }); const f = ov.funnel; const k = ov.kpis; const t = ov.targets_in_effect; const b = E.budget(S.db, { asOf });
    const pr = E.projection(S.db, { asOf, show_up_assumption: S.settings.show_up_assumption, walk_in_assumption: S.settings.walk_in_assumption });
    const items = brief(asOf); const st = f.latest_registration_status;
    const cell = (label, v, goal, att, fmt, extra) => { const cls = att === null || att === undefined ? '' : att >= 1 ? 'good' : att < 0.9 ? 'bad' : ''; return `<div class="k"><div class="lbl">${label}</div><div class="v">${fmt(v)}</div><div class="c">${goal ? `<b>${pct(att)}</b> of the ${fmt(goal)} goal` : 'no goal set yet'}${extra ? ` · ${extra}` : ''}</div><div class="meter ${cls}"><i style="width:${Math.min(100, (att || 0) * 100)}%"></i></div></div>`; };
    const stages = [['Identified', f.identified_external_people], ['Engaged', f.engaged_external_people], ['Registered', f.registered_external_people], ['Confirmed now', st.confirmed], ['Through the gates', f.verified_external_visitors]];
    const max = stages[0][1] || 1;
    return `<div class="card flush brief"><div class="bside"><div class="lbl" style="margin:0">The read</div><div class="big-serif">${short(asOf)}</div><div class="small muted">${esc(ov.phase.charAt(0).toUpperCase() + ov.phase.slice(1))}. Rewritten from the live numbers every time the data or date changes.</div></div>
      <ol>${items.map((i) => `<li><p>${i.html}</p>${ask(i.q)}</li>`).join('')}</ol></div>
    <div class="card flush mt"><div class="kpis">
      ${cell('Through the gates', k.unique_verified_external_visitors.actual, k.unique_verified_external_visitors.goal, k.unique_verified_external_visitors.attainment, num, `${num(f.walk_in_visitors_no_registration)} walk-ins`)}
      ${cell('Registered', k.registered_external_people.actual, k.registered_external_people.goal, k.registered_external_people.attainment, num)}
      ${cell('Identified leads', k.identified_external_people.actual, k.identified_external_people.goal, k.identified_external_people.attainment, num)}
      ${cell('Net spend', k.marketing_spend_inr.actual, k.marketing_spend_inr.budget, k.marketing_spend_inr.utilisation, inr, `pace ${b.pace_index ?? '–'}`)}
    </div><div class="minis">
      <div><b>${inr(f.unit_costs_inr.cost_per_verified_visitor)}</b>per person through the gates</div>
      <div><b>${pct(f.rates.show_up_rate_registered)}</b>of registrants turned up</div>
      <div><b>${pct(f.rates.lead_to_registration)}</b>of leads registered</div>
      <div><b>${num(st.confirmed)}</b>confirmed · ${num(st.cancelled)} cancelled · ${num(st.waitlisted)} waitlisted</div>
    </div></div>
    <div class="grid g12 mt">
      <div class="card"><div class="lbl">People funnel <span class="r muted">distinct people · step conversion</span></div>
        <div class="fun">${stages.map(([l, v], i) => `<div class="fr ${i === stages.length - 1 ? 'last' : ''}"><span>${l}</span><span class="tr"><i style="width:${(v / max) * 100}%"></i></span><span class="v">${num(v)}</span><span class="p">${i ? pct(v / (stages[i - 1][1] || 1), 0) : ''}</span></div>`).join('')}</div>
        <div class="note">Platform counts are events, not people: ${num(f.anonymous_platform_counts.impressions)} impressions, ${num(f.anonymous_platform_counts.clicks)} clicks, ${num(f.anonymous_platform_counts.landing_page_sessions)} landing sessions, ${num(f.anonymous_platform_counts.registration_starts_anonymous)} form starts. Summed daily reach (${num(f.anonymous_platform_counts.reported_reach_summed_not_unique)}) counts the same person on several days.</div></div>
      <div class="card"><div class="lbl">Momentum <span class="legend" style="margin-left:8px"><span><i style="background:${INK}"></i>new leads</span><span><i style="background:${ACC}"></i>new registrations</span><span><i style="background:#E4DFD5;height:8px"></i>spend</span></span><span class="r"><select id="trend-gran"><option value="day">daily</option><option value="week">weekly</option></select></span></div><div class="chart-box"><canvas id="ch-trend"></canvas></div></div>
    </div>
    <div class="grid g2 mt">
      <div class="card"><div class="lbl">${pr.projected_verified_visitors !== undefined ? 'Where this lands' : 'How it ended'}</div>
        ${pr.projected_verified_visitors !== undefined ? `<table class="t compact"><tr><td>Registered so far</td><td class="n">${num(pr.registrations_now)}</td></tr><tr><td>Registrations a day, last 14 days</td><td class="n">${pr.registration_run_rate_per_day_14d}</td></tr><tr><td>Registered by gate day (goal ${num(pr.registration_goal)})</td><td class="n"><b>${num(pr.projected_registrations_at_event)}</b></td></tr><tr><td>Through the gates (goal ${num(pr.visitor_goal)})</td><td class="n"><b>${num(pr.projected_verified_visitors)}</b></td></tr><tr><td>Gap to goal</td><td class="n ${pr.projected_gap_to_visitor_goal < 0 ? 'bad' : 'ok'}">${signed(pr.projected_gap_to_visitor_goal)}</td></tr></table><div class="note assume">A projection, not data: straight-line run-rate, ${pct(S.settings.show_up_assumption, 0)} show-up and ${pct(S.settings.walk_in_assumption)} walk-ins (2025's outcomes, editable on Decide).</div>`
          : `<table class="t compact"><tr><td>Through the gates</td><td class="n"><b>${num(pr.verified_visitors)}</b></td></tr><tr><td>Goal (${esc(t ? t.target_version : '–')})</td><td class="n">${num(pr.visitor_goal)}</td></tr><tr><td>Gap</td><td class="n ${pr.gap_to_goal < 0 ? 'bad' : 'ok'}">${signed(pr.gap_to_goal)}</td></tr>${Object.entries(f.verified_visitors_by_day).map(([d, v]) => `<tr><td>${fmtDate(d)}</td><td class="n">${num(v)}</td></tr>`).join('')}<tr><td>Came on both days</td><td class="n">${num(Object.values(f.verified_visitors_by_day).reduce((a, x) => a + x, 0) - f.verified_external_visitors)}</td></tr></table>`}
      </div>
      <div class="card"><div class="lbl">Targets and counting rules</div>
        <table class="t compact">${S.C.targets.map((x) => `<tr><td>${esc(x.target_version)} ${t && x.target_version === t.target_version ? '<span class="chip SCALE">in effect</span>' : ''}<div class="small muted">from ${fmtDate(x.effective_at.slice(0, 10))}</div></td><td class="n small">${num(x.unique_external_visitors_goal)} visitors<br>${num(x.registration_goal)} registrations</td><td class="n small">${num(x.identified_external_people_goal)} leads<br>${inr(x.marketing_budget_inr)}</td></tr>`).join('')}</table>
        <div class="note">A visitor is an external person with an admitted and verified check-in. Left out: ${num(f.checkins_denied)} denied scans, ${num(f.checkins_pending_or_unverified)} pending or unverified, and ${num(f.non_external_admitted_excluded)} staff, internal or test people. ${num(ov.data_quality.duplicate_rows_removed_total)} duplicate import rows are counted once, and nothing after ${fmtDate(asOf)} leaks into this view.</div>
      </div>
    </div>`;
  }
  function aOverview(asOf) {
    const draw = (gran) => {
      const reg = E.series(S.db, { asOf, metric: 'new_registrations', granularity: gran }); const leads = E.series(S.db, { asOf, metric: 'new_identified_leads', granularity: gran }); const sp = E.series(S.db, { asOf, metric: 'spend_inr', granularity: gran });
      return chart($('#ch-trend'), { data: { labels: reg.points.map((p) => short(p.period)), datasets: [{ type: 'line', label: 'New leads', data: leads.points.map((p) => p.value), borderColor: INK, borderWidth: 1.5, pointRadius: 0, tension: .3, yAxisID: 'y' }, { type: 'line', label: 'New registrations', data: reg.points.map((p) => p.value), borderColor: ACC, borderWidth: 1.8, pointRadius: 0, tension: .3, yAxisID: 'y' }, { type: 'bar', label: 'Spend ₹', data: sp.points.map((p) => p.value), backgroundColor: '#E4DFD5', yAxisID: 'y1' }] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, grid: { color: LINE }, border: { display: false } }, y1: yMoney, x: { grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0 } } } } });
    };
    let c = draw('day'); $('#trend-gran').onchange = (e) => { c.destroy(); c = draw(e.target.value); };
  }

  // ---------------- Campaigns ----------------
  function pCampaigns(asOf) {
    const cm = E.campaignMetrics(S.db, { asOf }); const rec = E.recommend(S.db, { asOf, thresholds: S.settings.thresholds }); const recBy = Object.fromEntries(rec.recommendations.map((r) => [r.campaign_id, r]));
    const rows = cm.campaigns.slice().sort((a, b) => { const x = a[campSort.k], y = b[campSort.k]; return (typeof x === 'string' ? String(x).localeCompare(y) : (x ?? -1e18) - (y ?? -1e18)) * campSort.d; });
    const mx = (k) => Math.max(...cm.campaigns.map((r) => r[k] || 0));
    const effKey = rec.efficiency_metric === 'cost_per_verified_visitor' ? 'cost_per_verified_visitor' : 'cost_per_confirmed';
    const th = (k, l, n) => `<th class="s ${n ? 'n' : ''}" data-k="${k}">${l}${campSort.k === k ? (campSort.d > 0 ? ' ↑' : ' ↓') : ''}</th>`;
    const sel = cm.campaigns.find((r) => r.campaign_id === selectedCamp) || cm.campaigns[0];
    return `<div class="card flush"><div class="tbl-wrap"><table class="t" id="camp-t"><tr>${th('campaign_name', 'Campaign')}${th('status', 'Status')}${th('spend_inr', 'Spend', 1)}${th('identified_leads', 'Leads', 1)}${th('registered', 'Registered', 1)}${th('verified_visitors', 'Came', 1)}${th('lead_to_registration', 'Lead → reg', 1)}${th('show_up_rate', 'Show-up', 1)}${th(effKey, effKey === 'cost_per_verified_visitor' ? '₹ per person' : '₹ per confirmed', 1)}<th>Call</th></tr>
      ${rows.map((r) => `<tr class="click ${r.campaign_id === sel.campaign_id ? 'sel' : ''}" data-id="${esc(r.campaign_id)}"><td><span style="font-weight:500">${esc(r.campaign_name)}</span><div class="small muted">${esc(r.owner)}</div></td><td><span class="chip st-${esc(r.status)}">${esc(r.status)}</span></td><td class="n">${ibar(r.spend_inr, mx('spend_inr'), inr(r.spend_inr))}</td><td class="n">${num(r.identified_leads)}</td><td class="n">${num(r.registered)}</td><td class="n">${num(r.verified_visitors)}</td><td class="n">${pct(r.lead_to_registration, 0)}</td><td class="n">${ibar(r.show_up_rate || 0, 1, pct(r.show_up_rate, 0), 'cool')}</td><td class="n">${ibar(r[effKey] || 0, mx(effKey), inr(r[effKey]), (r[effKey] || 0) > rec.blended_efficiency_inr ? 'hot' : '')}</td><td>${chip(recBy[r.campaign_id].decision)}</td></tr>`).join('')}
      ${(() => { const cl = cm.campaigns.reduce((a, r) => a + r.identified_leads, 0); const cv = cm.campaigns.reduce((a, r) => a + r.verified_visitors, 0); const wl = cm.totals.identified_leads - cl; const wv = cm.unattributed_walk_in_visitors;
        return `<tr class="tot"><td>All campaigns</td><td></td><td class="n">${inr(cm.totals.spend_inr)}</td><td class="n">${num(cl)}</td><td class="n">${num(cm.totals.registered)}</td><td class="n">${num(cv)}</td><td class="n">${pct(cl ? cm.totals.registered / cl : null, 0)}</td><td class="n">${pct(cm.totals.show_up_rate, 0)}</td><td class="n">${inr(rec.blended_efficiency_inr)}</td><td></td></tr>`
        + (wl || wv ? `<tr class="sub"><td class="muted">Walk-ins, no campaign</td><td></td><td></td><td class="n muted">${num(wl)}</td><td class="n muted">–</td><td class="n muted">${num(wv)}</td><td></td><td></td><td></td><td></td></tr><tr class="sub"><td>Festival total</td><td></td><td class="n">${inr(cm.totals.spend_inr)}</td><td class="n">${num(cm.totals.identified_leads)}</td><td class="n">${num(cm.totals.registered)}</td><td class="n">${num(cm.totals.verified_visitors)}</td><td class="n">${pct(cm.totals.lead_to_registration, 0)}</td><td class="n">${pct(cm.totals.show_up_rate, 0)}</td><td class="n">${inr(cm.totals.cost_per_verified_visitor)}</td><td></td></tr>` : ''); })()}</table></div>
      <div class="note" style="margin:0;padding:12px 20px">Leads are credited to the first campaign that touched them, registrations to the campaign that acquired them, and "Came" to the campaign people registered through. The blended ${inr(rec.blended_efficiency_inr)} is spend over the ${num(cm.totals.verified_visitors - cm.unattributed_walk_in_visitors)} people who came through a campaign, the fair line for judging campaigns${cm.unattributed_walk_in_visitors ? `; counting the ${num(cm.unattributed_walk_in_visitors)} walk-ins too, the festival paid ${inr(cm.totals.cost_per_verified_visitor)} a head` : ''}. Orange bars are above the blended line. The calls follow the rule on Decide.</div></div>
      <div class="grid g21 mt"><div class="card">${campDetail(sel, recBy[sel.campaign_id], asOf)}</div>
      <div class="card"><div class="lbl">${esc(sel.campaign_name)} by week <span class="legend r"><span><i style="background:${ACC}"></i>registrations</span><span><i style="background:#E4DFD5;height:8px"></i>spend</span></span></div><div class="chart-box short"><canvas id="ch-camp"></canvas></div></div></div>`;
  }
  function campDetail(r, rec, asOf) {
    const c = S.C.campaignById[r.campaign_id]; const tasks = (S.db.tasks || []).filter((t) => t.campaign_id === r.campaign_id && t.status !== 'done');
    return `<div class="row" style="align-items:center;gap:14px"><div class="big-serif" style="font-size:34px">${esc(r.campaign_name)}</div>${chip(rec.decision)}</div>
      <p class="prose small" style="margin:8px 0 12px">${esc(c.target_audience)}. <span class="muted">Aim: ${esc((c.objective || '').charAt(0).toLowerCase() + (c.objective || '').slice(1))}.</span></p>
      <table class="t compact"><tr><td class="muted" style="width:130px">Why this call</td><td>${esc(rec.reason)}</td></tr><tr><td class="muted">Status mix</td><td>${num(r.confirmed)} confirmed · ${num(r.cancelled)} cancelled · ${num(r.waitlisted)} waitlisted · ${num(r.interested)} interested</td></tr><tr><td class="muted">Opted out</td><td>${num(r.opted_out)} people</td></tr><tr><td class="muted">Planned budget</td><td>${r.planned_budget_inr ? inr(r.planned_budget_inr) : '<span class="muted">not set</span>'}</td></tr><tr><td class="muted">Open tasks</td><td>${tasks.map((t) => esc(t.title)).join('<br>') || '<span class="muted">none</span>'}</td></tr></table>
      <div class="row mt"><button class="btn small" data-edit-camp="${esc(r.campaign_id)}">Edit campaign</button><button class="btn small" data-new-task="${esc(r.campaign_id)}">New task</button><span class="sp"></span>${ask(`Diagnose ${r.campaign_name} as of ${asOf}: where does it lose people compared with the blended funnel, and what should we change?`, 'Diagnose with the analyst')}</div>`;
  }
  function aCampaigns(asOf) {
    $$('#camp-t th.s').forEach((th) => { th.onclick = () => { const k = th.dataset.k; campSort = { k, d: campSort.k === k ? -campSort.d : -1 }; render(); }; });
    $$('#camp-t tr[data-id]').forEach((tr) => { tr.onclick = () => { selectedCamp = tr.dataset.id; render(); }; });
    const id = S.C.campaignById[selectedCamp] ? selectedCamp : S.C.campaigns[0].campaign_id;
    const reg = E.series(S.db, { asOf, metric: 'new_registrations', campaign: id, granularity: 'week' }); const sp = E.series(S.db, { asOf, metric: 'spend_inr', campaign: id, granularity: 'week' });
    chart($('#ch-camp'), { data: { labels: reg.points.map((p) => short(p.period)), datasets: [{ type: 'line', data: reg.points.map((p) => p.value), borderColor: ACC, borderWidth: 1.8, pointRadius: 0, tension: .3, yAxisID: 'y' }, { type: 'bar', data: sp.points.map((p) => p.value), backgroundColor: '#E4DFD5', yAxisID: 'y1' }] }, options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, grid: { color: LINE }, border: { display: false } }, y1: yMoney, x: { grid: { display: false }, ticks: { maxRotation: 0, maxTicksLimit: 7 } } } } });
    bindCampTaskButtons();
  }
  function bindCampTaskButtons() {
    $$('[data-edit-camp]').forEach((b) => { b.onclick = () => campaignModal(b.dataset.editCamp); });
    $$('[data-new-task]').forEach((b) => { b.onclick = () => taskModal(null, { campaign_id: b.dataset.newTask || null, due_date: E.addDays(S.asOf(), 3) }); });
  }

  // ---------------- Diagnose ----------------
  function pDiagnose(asOf) {
    const d = E.diagnose(S.db, { asOf, thresholds: S.settings.thresholds }); const stages = Object.keys(d.blended_stage_conversion);
    const names = { click_to_session: 'Click → session', session_to_form_start: 'Session → form start', lead_to_registration: 'Lead → registered', registration_to_confirmed: 'Registered → confirmed', registered_to_verified_visit: 'Registered → came' };
    const bg = (r) => (r === null ? 'transparent' : r < S.settings.thresholds.weak_stage_ratio ? '#F9DCD3' : r < 0.97 ? '#FBF1E1' : r > 1.08 ? '#E6F2EB' : 'transparent');
    const sev = { high: 'STOP', medium: 'CHANGE', low: 'HOLD', info: 'HOLD' };
    return `<div class="card flush"><div class="tbl-wrap"><table class="t heat"><tr><th>Campaign</th>${stages.map((s) => `<th class="n">${names[s] || esc(s)}</th>`).join('')}<th>Weakest step</th></tr>
      <tr class="tot" style="border-top:0"><td>Blended</td>${stages.map((s) => `<td class="c">${pct(d.blended_stage_conversion[s])}</td>`).join('')}<td></td></tr>
      ${d.stage_matrix.map((m) => `<tr><td>${esc(m.campaign_name)}</td>${stages.map((s) => `<td class="c" style="background:${bg(m[s + '_vs_blended'])}">${pct(m[s])}<small>${m[s + '_vs_blended'] ?? '–'}×</small></td>`).join('')}<td>${m.bottleneck ? `<span style="font-weight:500">${names[m.bottleneck.stage] || esc(m.bottleneck.stage)}</span><div class="small muted">${pct(m.bottleneck.value)} vs ${pct(m.bottleneck.blended)}</div>` : '<span class="muted small">nothing below the line</span>'}</td></tr>`).join('')}</table></div>
      <div class="note" style="margin:0;padding:12px 20px">Each cell is the campaign's conversion at that step, with its ratio to the blended rate underneath. Red means below ${S.settings.thresholds.weak_stage_ratio}× blended. The first two steps count anonymous events, not people; the last stays empty until check-ins exist.</div></div>
      <div class="grid g2 mt"><div class="card"><div class="lbl">Where we lose the most people <span class="r">${ask(`Of the leaks and flags as of ${asOf}, which one should we fix first, and what would fixing it be worth in people?`, 'Rank these with the analyst')}</span></div>${d.biggest_leaks_people.length ? `<table class="t compact"><tr><th>Campaign</th><th>Step</th><th class="n">Rate vs blended</th><th class="n">People lost</th></tr>${d.biggest_leaks_people.slice(0, 5).map((l) => `<tr><td>${esc(l.campaign_name)}</td><td>${names[l.stage] || esc(l.stage)}</td><td class="n">${pct(l.campaign_rate)} <span class="muted small">vs ${pct(l.blended_rate)}</span></td><td class="n"><b>${num(l.people_lost)}</b></td></tr>`).join('')}</table><div class="note">People lost = the step's input × the gap to the blended rate: how many more would have moved on if the campaign converted like the rest.</div>` : '<div class="empty">No campaign is below the blended rate at a people step.</div>'}
      ${d.flags.length ? `<div class="lbl" style="margin-top:18px">Also flagged</div><table class="t compact">${d.flags.map((f) => `<tr><td style="width:92px"><span class="chip ${sev[f.severity]}">${esc(f.severity)}</span></td><td>${esc(f.flag)}</td></tr>`).join('')}</table>` : ''}</div>
      <div class="card"><div class="lbl">${d.week_over_week_note ? `Last 7 days with spend, to ${fmtDate(d.week_over_week_end)}` : 'Last 7 days'} vs the 7 before</div><table class="t compact"><tr><th>Campaign</th><th class="n">Leads</th><th class="n">Registered</th><th class="n">Spend</th></tr>${d.week_over_week.map((w) => `<tr><td>${esc(w.campaign_name)}</td>${['leads', 'registrations', 'spend_inr'].map((k) => `<td class="n">${k === 'spend_inr' ? inr(w[k][0]) : num(w[k][0])} <span class="small ${w[k][2] < 0 ? 'bad' : w[k][2] > 0 ? 'ok' : 'muted'}">${w[k][2] === null ? 'new' : (w[k][2] > 0 ? '+' : '') + pct(w[k][2], 0)}</span></td>`).join('')}</tr>`).join('')}</table><div class="note">${esc(d.week_over_week[0] ? d.week_over_week[0].window.replace('vs', 'compared with') : '')}${d.week_over_week_note ? ' · ' + esc(d.week_over_week_note) : ''}</div></div></div>`;
  }

  // ---------------- Decide ----------------
  function pDecide(asOf) {
    const th = S.settings.thresholds; const rec = E.recommend(S.db, { asOf, thresholds: th }); const b = E.budget(S.db, { asOf }); const sc = E.scenario(S.db, { asOf, moves: moves.map((m) => ({ from_campaign: m.from, to_campaign: m.to, amount_inr: m.amt })), elasticity: S.settings.elasticity });
    const opts = (v) => S.C.campaigns.map((c) => `<option value="${esc(c.campaign_id)}" ${c.campaign_id === v ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('');
    const metric = rec.efficiency_metric === 'cost_per_verified_visitor' ? 'rupees per person through the gates' : 'rupees per confirmed registration';
    const sorted = rec.recommendations.slice().sort((a, b2) => (a.efficiency_vs_blended ?? 99) - (b2.efficiency_vs_blended ?? 99));
    return `<div class="card flush"><div style="padding:18px 20px 8px"><div class="lbl" style="margin-bottom:8px">Scale, change or cut <span class="r muted">${esc(rec.phase)}</span></div>
      <p class="prose" style="margin:0">Every campaign is judged on <b>${metric}</b> against the blended <b>${inr(rec.blended_efficiency_inr)}</b>${rec.efficiency_metric === 'cost_per_verified_visitor' ? ' (all spend over the people who came through a campaign; walk-ins have no campaign)' : ''}, and on ${rec.quality_metric === 'show_up_rate' ? 'show-up' : 'lead → registration'} against the blended ${pct(rec.blended_quality)}. Cheapest first.</p></div>
      <div class="tbl-wrap"><table class="t"><tr><th>Campaign</th><th>Call</th><th class="n">${rec.efficiency_metric === 'cost_per_verified_visitor' ? '₹ / person' : '₹ / confirmed'}</th><th class="n">vs blended</th><th>Evidence</th><th></th></tr>
      ${sorted.map((r) => `<tr><td><span style="font-weight:500">${esc(r.campaign_name)}</span><div class="small muted">${esc(r.status)}</div></td><td>${chip(r.decision)}</td><td class="n">${inr(r.efficiency_value_inr)}</td><td class="n">${r.efficiency_vs_blended ?? '–'}×</td><td class="small muted" style="max-width:440px">${esc(r.reason)}</td><td style="white-space:nowrap;text-align:right"><button class="btn small" data-rec-task="${esc(r.campaign_id)}">Make it a task</button>${r.decision.startsWith('STOP') && r.status === 'active' ? ` <button class="btn small danger" data-pause="${esc(r.campaign_id)}">Pause</button>` : ''}</td></tr>`).join('')}</table></div>
      <div class="row small" style="padding:12px 20px;border-top:1px solid var(--line2)"><span class="mono muted" style="font-size:10.5px;text-transform:uppercase;letter-spacing:.06em">Rule</span> scale at ≤ <input type="number" step="0.05" data-th="scale_cost_ratio" value="${th.scale_cost_ratio}">× · change at ≥ <input type="number" step="0.05" data-th="change_cost_ratio" value="${th.change_cost_ratio}">× · cut at ≥ <input type="number" step="0.05" data-th="stop_cost_ratio" value="${th.stop_cost_ratio}">× · weak step &lt; <input type="number" step="0.05" data-th="weak_stage_ratio" value="${th.weak_stage_ratio}">× · no call under ₹<input type="number" step="1000" data-th="min_spend_inr" value="${th.min_spend_inr}"> <button class="btn small ghost" id="th-reset">Reset</button></div></div>
    <div class="grid g2 mt">
      <div class="card"><div class="lbl">Budget pace <span class="r muted">${esc(b.target_version || '')}</span></div>
        <div class="row" style="gap:36px;margin-bottom:14px"><div><div class="big-serif">${inr(b.spent_inr)}</div><div class="small muted">spent of ${inr(b.approved_budget_inr)} (${pct(b.utilisation, 0)})</div></div><div><div class="big-serif">${b.pace_index ?? '–'}</div><div class="small muted">pace: share of budget used ÷ share of time used (${pct(b.campaign_time_elapsed, 0)})</div></div></div>
        <table class="t compact"><tr><th>Campaign</th><th class="n">Spend</th><th class="n">Share</th><th class="n">Planned</th><th class="n">Over / under</th></tr>${b.by_campaign.map((r) => `<tr><td>${esc(r.campaign_name)}</td><td class="n">${inr(r.spend_inr)}</td><td class="n">${pct(r.share, 0)}</td><td class="n">${r.planned_budget_inr ? inr(r.planned_budget_inr) : '–'}</td><td class="n ${r.variance_inr > 0 ? 'bad' : ''}">${r.variance_inr === null ? '–' : inr(r.variance_inr)}</td></tr>`).join('')}</table>
        <div class="note">Vendor credits and ledger adjustments so far: ${inr(b.credits_and_adjustments_inr)}. Planned budgets per campaign are set on Tasks &amp; campaigns.</div></div>
      <div class="card"><div class="lbl">What if we move money <span class="r muted">model, not data</span></div>
        <div>${moves.map((m, i) => `<div class="row" style="margin-bottom:8px">Move ₹<input type="number" step="1000" data-mi="${i}" data-mf="amt" value="${m.amt}"> from <select data-mi="${i}" data-mf="from">${opts(m.from)}</select> to <select data-mi="${i}" data-mf="to">${opts(m.to)}</select> <button class="btn small ghost" data-mdel="${i}" title="Remove this move">✕</button></div>`).join('')}</div>
        <div class="row"><button class="btn small" id="m-add">Add a move</button><span class="small muted">diminishing returns, e = <input type="number" step="0.05" min="0" max="0.9" id="elast" value="${S.settings.elasticity}"></span></div>
        <table class="t compact mt"><tr><th>Campaign</th><th class="n">Spend</th><th class="n">${sc.outcome === 'verified_visitors' ? 'People' : 'Confirmed'} now</th><th class="n">After</th><th class="n">Change</th></tr>${sc.rows.map((r) => `<tr><td>${esc(r.campaign_name)}</td><td class="n small">${inr(r.spend_before)} → ${inr(r.spend_after)}</td><td class="n">${num(r[sc.outcome + '_before'])}</td><td class="n">${num(r[sc.outcome + '_after_est'])}</td><td class="n ${r.change < 0 ? 'bad' : 'ok'}">${signed(r.change)}</td></tr>`).join('')}<tr class="tot"><td>Net</td><td></td><td></td><td></td><td class="n ${sc.net_change_est < 0 ? 'bad' : 'ok'}">${signed(sc.net_change_est)}</td></tr></table>
        <div class="note assume">Each campaign's outcome scales with spend^(1 − ${sc.elasticity}), calibrated on its own actuals. Audience overlap and timing are ignored.</div>
        <div class="row mt"><button class="btn small" id="m-task">Turn this into a task</button></div></div>
    </div>
    <div class="card mt"><div class="lbl">Projection assumptions</div><div class="row small">Show-up <input type="number" step="0.01" min="0" max="1" id="as-show" value="${S.settings.show_up_assumption}"> Walk-in uplift <input type="number" step="0.005" min="0" max="1" id="as-walk" value="${S.settings.walk_in_assumption}"> <span class="muted">Defaults are CampusFest 2025's final outcomes. Overview and the analyst use these before gate day.</span></div></div>`;
  }
  function aDecide(asOf) {
    $$('[data-th]').forEach((i) => { i.onchange = () => { S.setSetting('thresholds', Object.assign({}, S.settings.thresholds, { [i.dataset.th]: Number(i.value) })); }; });
    $('#th-reset').onclick = () => S.setSetting('thresholds', Object.assign({}, E.DEFAULT_THRESHOLDS));
    $$('[data-rec-task]').forEach((b) => { b.onclick = () => { const r = E.recommend(S.db, { asOf, thresholds: S.settings.thresholds }).recommendations.find((x) => x.campaign_id === b.dataset.recTask); const c = S.C.campaignById[r.campaign_id]; const verb = r.decision.startsWith('STOP') ? 'Cut' : r.decision === 'SCALE' ? 'Scale' : r.decision === 'CHANGE' ? 'Fix' : 'Review'; taskModal(null, { title: `${verb} ${r.campaign_name}`, campaign_id: r.campaign_id, owner_name: c.owner_name, priority: ['Cut', 'Scale'].includes(verb) ? 'P1' : 'P2', description: `Call on ${asOf}: ${r.reason}`, source: 'recommendation', due_date: E.addDays(asOf, 3) }); }; });
    $$('[data-pause]').forEach((b) => { b.onclick = () => { if (confirm('Pause this campaign? The change is logged.')) { S.updateCampaign(b.dataset.pause, { status: 'paused' }); toast('Campaign paused'); } }; });
    $$('[data-mi]').forEach((i) => { i.onchange = () => { const m = moves[+i.dataset.mi]; m[i.dataset.mf] = i.dataset.mf === 'amt' ? Number(i.value) : i.value; render(); }; });
    $$('[data-mdel]').forEach((b) => { b.onclick = () => { moves.splice(+b.dataset.mdel, 1); render(); }; });
    $('#m-add').onclick = () => { moves.push({ from: 'C03', to: 'C04', amt: 10000 }); render(); };
    $('#elast').onchange = (e) => S.setSetting('elasticity', Number(e.target.value));
    $('#as-show').onchange = (e) => S.setSetting('show_up_assumption', Number(e.target.value));
    $('#as-walk').onchange = (e) => S.setSetting('walk_in_assumption', Number(e.target.value));
    $('#m-task').onclick = () => { const sc = E.scenario(S.db, { asOf, moves: moves.map((m) => ({ from_campaign: m.from, to_campaign: m.to, amount_inr: m.amt })), elasticity: S.settings.elasticity }); taskModal(null, { title: 'Move budget: ' + moves.map((m) => `₹${Number(m.amt).toLocaleString('en-IN')} from ${E.campaignName(S.C, m.from)} to ${E.campaignName(S.C, m.to)}`).join('; '), priority: 'P1', description: `What-if on ${asOf} (model, e = ${sc.elasticity}): net ${signed(sc.net_change_est)} ${sc.outcome === 'verified_visitors' ? 'people' : 'confirmed registrations'}.`, source: 'recommendation', due_date: E.addDays(asOf, 2) }); };
  }

  // ---------------- Execute ----------------
  function pExecute(asOf) {
    const tasks = S.db.tasks || []; const cols = [['todo', 'To do'], ['doing', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']];
    const owners = [...new Set(tasks.map((t) => t.owner_name).filter(Boolean))];
    const f = S._taskFilter || { owner: '', camp: '' };
    const vis = tasks.filter((t) => (!f.owner || t.owner_name === f.owner) && (!f.camp || t.campaign_id === f.camp));
    const card = (t) => { const over = t.due_date && t.status !== 'done' && t.due_date < asOf; return `<div class="task ${over ? 'over' : ''}"><div class="tt">${esc(t.title)}</div><div class="meta"><span class="mono">${esc(t.priority || 'P2')}</span>${t.campaign_id ? `<span>${esc(E.campaignName(S.C, t.campaign_id))}</span>` : ''}<span>${esc(t.owner_name || 'unassigned')}</span><span class="${over ? 'bad' : ''}">${t.due_date ? short(t.due_date) : 'no date'}${over ? ', overdue' : ''}</span><span class="tag ${esc(t.source)}">${esc(t.source === 'copilot' ? 'analyst' : t.source)}</span></div><div class="row" style="margin-top:8px"><select data-tstatus="${esc(t.task_id)}">${cols.map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn small ghost" data-tedit="${esc(t.task_id)}">Edit</button></div></div>`; };
    return `<div class="row mb"><select id="tf-owner"><option value="">Everyone</option>${owners.map((o) => `<option ${f.owner === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select><select id="tf-camp"><option value="">All campaigns</option>${S.C.campaigns.map((c) => `<option value="${esc(c.campaign_id)}" ${f.camp === c.campaign_id ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('')}</select><span class="small muted">${vis.length} of ${tasks.length} tasks. Overdue is judged against ${fmtDate(asOf)}.</span><span class="sp"></span>${ask(`Which tasks are overdue or blocked as of ${asOf}, and which of them matter most for turnout?`, 'Triage with the analyst')}<button class="btn primary small" data-new-task="">New task</button></div>
      <div class="kanban">${cols.map(([k, l]) => `<div class="col"><h4><span>${l}</span><span>${vis.filter((t) => t.status === k).length}</span></h4>${vis.filter((t) => t.status === k).map(card).join('') || '<div class="empty">Nothing here</div>'}</div>`).join('')}</div>
    <div class="card flush mt"><div class="row" style="padding:16px 20px 8px"><div class="lbl" style="margin:0">Campaigns</div><span class="sp"></span><button class="btn small" id="new-camp">New campaign</button></div>
      <div class="tbl-wrap"><table class="t"><tr><th>ID</th><th>Campaign</th><th>Channel</th><th>Owner</th><th>Status</th><th class="n">Planned</th><th class="n">Spent</th><th>Window</th><th></th></tr>
      ${E.campaignMetrics(S.db, { asOf }).campaigns.map((r) => { const c = S.C.campaignById[r.campaign_id]; return `<tr><td class="mono small muted">${esc(c.campaign_id)}</td><td><span style="font-weight:500">${esc(c.campaign_name)}</span>${c.notes ? `<div class="small muted">${esc(c.notes)}</div>` : ''}</td><td class="small">${esc(c.channel)}</td><td>${esc(c.owner_name)}</td><td><select data-cstatus="${esc(c.campaign_id)}">${['active', 'paused', 'stopped', 'planned'].map((s) => `<option ${(c.status || 'active') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td><td class="n">${c.planned_budget_inr ? inr(c.planned_budget_inr) : '–'}</td><td class="n ${c.planned_budget_inr && r.spend_inr > c.planned_budget_inr ? 'bad' : ''}">${inr(r.spend_inr)}</td><td class="small muted">${short((c.planned_start_at || '').slice(0, 10))} → ${short((c.planned_end_at || '').slice(0, 10))}</td><td><button class="btn small ghost" data-edit-camp="${esc(c.campaign_id)}">Edit</button></td></tr>`; }).join('')}</table></div></div>
    <div class="card mt"><div class="lbl">Change log <span class="r muted">every edit, by you or the analyst</span></div><div class="tbl-wrap" style="max-height:300px"><table class="t compact">${(S.db.log || []).slice(0, 80).map((l) => `<tr><td class="small muted mono" style="white-space:nowrap">${esc(new Date(l.ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td><td><span class="tag ${esc(l.actor)}">${esc(l.actor === 'copilot' ? 'analyst' : l.actor)}</span></td><td class="small"><span class="mono muted">${esc(l.action)}</span> ${esc(l.detail)}</td></tr>`).join('')}</table></div></div>`;
  }
  function aExecute() {
    $$('[data-tstatus]').forEach((s) => { s.onchange = () => { S.updateTask(s.dataset.tstatus, { status: s.value }); toast('Task updated'); }; });
    $$('[data-tedit]').forEach((b) => { b.onclick = () => taskModal(b.dataset.tedit); });
    $$('[data-cstatus]').forEach((s) => { s.onchange = () => { S.updateCampaign(s.dataset.cstatus, { status: s.value }); toast('Status saved'); }; });
    $('#tf-owner').onchange = (e) => { S._taskFilter = Object.assign({}, S._taskFilter, { owner: e.target.value }); render(); };
    $('#tf-camp').onchange = (e) => { S._taskFilter = Object.assign({}, S._taskFilter, { camp: e.target.value }); render(); };
    $('#new-camp').onclick = () => campaignModal(null);
    bindCampTaskButtons();
  }

  function modal(html, onSave) {
    const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.innerHTML = `<div class="modal">${html}<div class="row mt"><span class="sp"></span><button class="btn" data-x>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`;
    document.body.appendChild(bg); bg.querySelector('[data-x]').onclick = () => bg.remove(); bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
    bg.querySelector('[data-s]').onclick = () => { try { if (onSave(bg) !== false) bg.remove(); } catch (e) { alert(e.message); } };
    const first = bg.querySelector('input,textarea'); if (first) first.focus();
    return bg;
  }
  function taskModal(id, preset = {}) {
    const t = id ? S.db.tasks.find((x) => x.task_id === id) : Object.assign({ status: 'todo', priority: 'P2' }, preset);
    const owners = [...new Set(Object.values(S.C.owners))];
    const bg = modal(`<h3>${id ? 'Edit task' : 'New task'}</h3><div class="form">
      <label>Title</label><input id="f-title" value="${esc(t.title || '')}">
      <label>Notes</label><textarea id="f-desc">${esc(t.description || '')}</textarea>
      <label>Owner</label><input id="f-owner" list="owners" value="${esc(t.owner_name || '')}"><datalist id="owners">${owners.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>
      <label>Campaign</label><select id="f-camp"><option value="">None</option>${S.C.campaigns.map((c) => `<option value="${esc(c.campaign_id)}" ${t.campaign_id === c.campaign_id ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('')}</select>
      <label>Due</label><input type="date" id="f-due" value="${esc(t.due_date || '')}">
      <label>Priority</label><select id="f-pri">${['P1', 'P2', 'P3'].map((p) => `<option ${t.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <label>Status</label><select id="f-st">${[['todo', 'To do'], ['doing', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']].map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${id ? '<div class="row mt"><button class="btn small danger" id="f-del">Delete task</button></div>' : ''}`, (bg) => {
      const v = { title: $('#f-title', bg).value.trim(), description: $('#f-desc', bg).value, owner_name: $('#f-owner', bg).value.trim() || null, campaign_id: $('#f-camp', bg).value || null, due_date: $('#f-due', bg).value || null, priority: $('#f-pri', bg).value, status: $('#f-st', bg).value };
      if (!v.title) throw new Error('Give the task a title');
      if (id) S.updateTask(id, v); else S.addTask(Object.assign(v, { source: preset.source || 'manual' }));
      toast(id ? 'Task saved' : 'Task created');
    });
    if (id) $('#f-del', bg).onclick = () => { if (confirm('Delete this task?')) { S.deleteTask(id); bg.remove(); } };
  }
  function campaignModal(id) {
    const c = id ? S.C.campaignById[id] : { status: 'active', channel: '', planned_start_at: S.asOf() + ' 09:00:00', planned_end_at: (S.C.ev.event_ends_at || '') };
    modal(`<h3>${id ? esc(c.campaign_name) : 'New campaign'}</h3><div class="form">
      <label>Name</label><input id="c-name" value="${esc(c.campaign_name || '')}">
      <label>Channel</label><input id="c-ch" value="${esc(c.channel || '')}" placeholder="referrals, college_partners…">
      <label>Audience</label><input id="c-aud" value="${esc(c.target_audience || '')}">
      <label>Objective</label><input id="c-obj" value="${esc(c.objective || '')}">
      <label>Owner</label><select id="c-own">${Object.entries(S.C.owners).map(([oid, n]) => `<option value="${esc(oid)}" ${c.owner_id === oid ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <label>Status</label><select id="c-st">${['active', 'paused', 'stopped', 'planned'].map((s) => `<option ${(c.status || 'active') === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <label>Planned budget ₹</label><input type="number" id="c-bud" value="${c.planned_budget_inr ?? ''}">
      <label>Starts</label><input type="date" id="c-s" value="${esc((c.planned_start_at || '').slice(0, 10))}">
      <label>Ends</label><input type="date" id="c-e" value="${esc((c.planned_end_at || '').slice(0, 10))}">
      <label>Notes</label><textarea id="c-notes">${esc(c.notes || '')}</textarea></div>`, (bg) => {
      const v = { campaign_name: $('#c-name', bg).value.trim(), channel: $('#c-ch', bg).value.trim(), target_audience: $('#c-aud', bg).value, objective: $('#c-obj', bg).value, owner_id: $('#c-own', bg).value, status: $('#c-st', bg).value, planned_budget_inr: $('#c-bud', bg).value, planned_start_at: $('#c-s', bg).value ? $('#c-s', bg).value + ' 09:00:00' : null, planned_end_at: $('#c-e', bg).value ? $('#c-e', bg).value + ' 20:00:00' : null, notes: $('#c-notes', bg).value || null };
      if (!v.campaign_name) throw new Error('Give the campaign a name');
      if (id) { const patch = {}; Object.entries(v).forEach(([k, x]) => { const old = k === 'planned_budget_inr' ? (c[k] ?? '') : c[k]; if (String(old ?? '') !== String(x ?? '')) patch[k] = x; }); if (Object.keys(patch).length) S.updateCampaign(id, patch); }
      else { v.planned_budget_inr = v.planned_budget_inr ? Number(v.planned_budget_inr) : null; S.addCampaign(v); }
      toast('Campaign saved');
    });
  }

  // ---------------- Data ----------------
  function pData() {
    const tbls = ['daily', 'campaigns', 'targets', 'people', 'interactions', 'registrations', 'reg_history', 'checkins', 'event'];
    const t = dataState.table; const rows = S.db[t] || []; const sc = E.SCHEMA[t]; const fields = sc.fields;
    const q = dataState.q.toLowerCase(); const idxRows = rows.map((r, i) => [r, i]).filter(([r]) => !q || fields.some((f) => String(r[f] ?? '').toLowerCase().includes(q)));
    const per = 25; const pages = Math.max(1, Math.ceil(idxRows.length / per)); dataState.p = Math.min(dataState.p, pages - 1); const slice = idxRows.slice(dataState.p * per, dataState.p * per + per);
    const dq = E.dataQuality(S.db);
    return `<div class="row mb"><span class="small muted">Working copy of <b style="color:var(--ink);font-weight:500">${esc(S.db.meta && S.db.meta.source)}</b>. Edits save in this browser, and every page and the analyst recompute straight away.</span><span class="sp"></span>
      <label class="btn small">Import .xlsx<input type="file" id="imp-x" accept=".xlsx,.xls" hidden></label><label class="btn small">Import JSON<input type="file" id="imp-j" accept=".json" hidden></label><button class="btn small" id="exp-x">Export .xlsx</button><button class="btn small" id="exp-j">Export JSON</button><a class="btn small" href="data/Attendee_Dataset.xlsx" download>Original workbook</a><button class="btn small danger" id="reset">Reset to original</button></div>
      <div class="card flush"><div class="row" style="padding:14px 16px"><select id="d-tbl">${tbls.map((x) => `<option value="${x}" ${x === t ? 'selected' : ''}>${esc(E.TABLE_LABELS[x])} · ${num((S.db[x] || []).length)}</option>`).join('')}</select><input id="d-q" placeholder="Filter rows…" value="${esc(dataState.q)}"><span class="small muted mono">${num(idxRows.length)} rows · page ${dataState.p + 1} of ${pages}</span><button class="btn small" id="d-prev" title="Previous page">←</button><button class="btn small" id="d-next" title="Next page">→</button><span class="sp"></span><button class="btn small primary" id="d-add">Add row</button></div>
      <div class="tbl-wrap"><table class="t compact" id="d-t"><tr>${fields.map((f) => `<th>${esc(f)}${sc.key === f ? ' (key)' : ''}</th>`).join('')}<th></th></tr>
      ${slice.map(([r, i]) => `<tr data-i="${i}">${fields.map((f) => `<td class="editable small" data-f="${esc(f)}">${esc(r[f] ?? '')}</td>`).join('')}<td><button class="btn small ghost danger" data-del="${i}" title="Delete row">✕</button></td></tr>`).join('')}</table></div>
      <div class="note" style="margin:0;padding:12px 16px">Click a cell to edit; Enter saves, Esc cancels. Timestamps are IST wall-clock (YYYY-MM-DD HH:MM:SS). Spend is whole rupees; negative values are vendor credits. Duplicate IDs stay in the data, as in the source, and are counted once.</div></div>
      <div class="grid g2 mt"><div class="card"><div class="lbl">Data hygiene</div><table class="t compact">${Object.entries(dq.duplicate_rows_removed).map(([k, v]) => `<tr><td>${esc(E.TABLE_LABELS[k])}</td><td class="n">${num((S.db[k] || []).length)} rows</td><td class="n ${v ? 'bad' : 'muted'}">${v ? v + ' duplicate IDs ignored' : 'clean'}</td></tr>`).join('')}<tr><td>People by type</td><td colspan="2" class="small">${esc(Object.entries(dq.people_by_type).map(([k, v]) => `${k} ${v}`).join(' · '))}</td></tr><tr><td>Check-ins</td><td colspan="2" class="small">${esc(Object.entries(dq.checkins_by_result_verification).map(([k, v]) => `${k} ${v}`).join(' · '))}</td></tr><tr><td>Credit rows</td><td colspan="2">${dq.negative_spend_rows}</td></tr></table></div>
      <div class="card"><div class="lbl">Definitions and blind spots</div><table class="t compact">${Object.entries(E.DATA_DICTIONARY.definitions).map(([k, v]) => `<tr><td class="mono small">${esc(k)}</td><td class="small">${esc(v)}</td></tr>`).join('')}</table><p class="small muted" style="margin:12px 0 0"><b style="color:var(--ink);font-weight:500">The data can't tell you:</b> ${esc(E.DATA_DICTIONARY.not_in_data.join('; '))}.</p></div></div>`;
  }
  function aData() {
    const t = dataState.table; const sc = E.SCHEMA[t];
    $('#d-tbl').onchange = (e) => { dataState = { table: e.target.value, q: '', p: 0 }; render(); };
    let deb; $('#d-q').oninput = (e) => { clearTimeout(deb); deb = setTimeout(() => { dataState.q = e.target.value; dataState.p = 0; render(); $('#d-q').focus(); $('#d-q').setSelectionRange(9999, 9999); }, 300); };
    $('#d-prev').onclick = () => { dataState.p = Math.max(0, dataState.p - 1); render(); };
    $('#d-next').onclick = () => { dataState.p++; render(); };
    $$('#d-t td.editable').forEach((td) => {
      td.onclick = () => {
        if (td.querySelector('input')) return; const i = +td.parentElement.dataset.i; const f = td.dataset.f; const row = S.db[t][i]; const old = row[f] ?? '';
        td.innerHTML = `<input class="cell-in" value="${esc(old)}">`; const inp = td.querySelector('input'); inp.focus(); inp.select();
        const commit = () => { const v = inp.value; if (String(v) === String(old)) { render(); return; } try { if (sc.key === f && S.db[t].some((r, j) => j !== i && r[f] === v)) throw new Error('That ID already exists'); S.updateRow(t, sc.key && f !== sc.key ? sc.key : null, sc.key && f !== sc.key ? row[sc.key] : null, f, v, i); toast('Saved. Everything recomputed.'); } catch (e) { alert(e.message); render(); } };
        inp.onkeydown = (e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') render(); }; inp.onblur = commit;
      };
    });
    $$('[data-del]').forEach((b) => { b.onclick = () => { const i = +b.dataset.del; const row = S.db[t][i]; if (confirm('Delete this row?')) { S.deleteRow(t, null, sc.key ? row[sc.key] : null, i); toast('Row deleted'); } }; });
    $('#d-add').onclick = () => {
      const tmpl = { daily: { activity_date: S.asOf(), campaign_id: 'C01', impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0, marketing_spend_inr: 0, platform: 'manual entry' } }[t] || {};
      modal(`<h3>New row in ${esc(E.TABLE_LABELS[t])}</h3><div class="form">${sc.fields.map((f) => `<label class="mono">${esc(f)}</label><input data-af="${esc(f)}" value="${esc(tmpl[f] ?? '')}" placeholder="${sc.key === f ? 'blank = new ID' : sc.ts.includes(f) ? 'YYYY-MM-DD HH:MM:SS' : sc.dates.includes(f) ? 'YYYY-MM-DD' : ''}">`).join('')}</div>`, (bg) => { const row = {}; $$('[data-af]', bg).forEach((i) => { row[i.dataset.af] = i.value; }); S.addRow(t, row); toast('Row added. Everything recomputed.'); });
    };
    $('#imp-x').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const r = await S.importWorkbookFile(f); toast('Imported ' + f.name + (r.missing.length ? ' (missing: ' + r.missing.join(', ') + ')' : '')); } catch (err) { alert('Import failed: ' + err.message); } };
    $('#imp-j').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { await S.importJSONFile(f); toast('Imported'); } catch (err) { alert('Import failed: ' + err.message); } };
    $('#exp-x').onclick = () => S.exportXLSX(); $('#exp-j').onclick = () => S.exportJSON();
    $('#reset').onclick = async () => { if (confirm('Restore the original CampusFest 2025 data? Data edits are discarded; tasks are kept.')) { await S.resetToOriginal(true); toast('Original data restored'); } };
  }

  // ---------------- Plan ----------------
  let planBudget = 1000000;
  function pPlan() {
    const s = P.summary(planBudget, S.db); const b = s.base_case_with_bets, st = s.stretch_upside, fl = s.floor_2025_playbook, a25 = s.actual_2025;
    const cv = P.curve(S.db); const gs = P.gates(S.db.bet_readings);
    const chRows = Object.keys(b.channels);
    const L = (x) => (x >= 1e5 ? (Math.round(x / 1e4) / 10).toLocaleString('en-IN') + 'L' : num(x));
    const gchip = (c) => `<span class="chip ${({ SCALE: 'SCALE', FIX: 'CHANGE', KILL: 'STOP', HOLD: 'HOLD', WAITING: 'INS' })[c]}">${esc(c === 'WAITING' ? 'Waiting' : c.charAt(0) + c.slice(1).toLowerCase())}</span>`;
    return `<div class="card flush"><div class="plan-hero">
      <div><div class="lbl">Floor</div><div class="big-serif">${num(fl.verified_attendees)}</div><div class="small muted">The 2025 playbook with the same money and mix. ${inr(fl.cost_per_attendee_inr)} a head.</div></div>
      <div class="hl"><div class="lbl">Commit</div><div class="big-serif">${num(b.verified_attendees)}</div><div class="small muted">Five bets at conservative settings. ${inr(b.cost_per_attendee_inr)} a head, ${esc(b.show_up)} show-up.</div></div>
      <div><div class="lbl">Stretch</div><div class="big-serif">${num(st.verified_attendees)}</div><div class="small muted">If the bets hit their upside. ${inr(st.cost_per_attendee_inr)} a head.</div></div>
      <div><div class="lbl">Ceiling</div><div class="big-serif">${num(s.venue_unique_capacity)}</div><div class="small muted">9,000 a day at the gates over two days, 1.35 days per visitor.</div></div></div>
      <div class="row" style="padding:12px 20px;border-top:1px solid var(--line2)"><span class="small muted">Marketing budget ₹</span><input type="number" id="pl-bud" step="50000" value="${planBudget}"><span class="small muted">Every bet scales with it. A model calibrated on the live data, not an observed outcome.</span><span class="sp"></span>${ask('Walk me through the Pune 2027 plan: what drives the gap between the commit and the stretch, and which assumption is the riskiest?', 'Challenge this plan')}</div></div>

      <div class="grid g2 mt"><div class="card flush"><div class="lbl" style="padding:16px 20px 0">The funnel <span class="r muted">2025 actual → Pune commit → stretch</span></div>
      <table class="t compact"><tr><th>Stage</th><th class="n">2025</th><th class="n">Commit</th><th class="n">Stretch</th></tr>
      <tr><td>Reach <span class="muted small">daily reach, summed</span></td><td class="n">${L(a25.reach_summed_daily)}</td><td class="n">${L(b.reach_summed_daily)}</td><td class="n">${L(st.reach_summed_daily)}</td></tr>
      <tr><td class="muted small" style="padding-left:22px">→ lead</td><td class="n muted small">${pct(a25.rates.reach_to_lead, 2)}</td><td class="n muted small">${pct(b.rates.reach_to_lead, 2)}</td><td class="n muted small">${pct(st.rates.reach_to_lead, 2)}</td></tr>
      <tr><td>Identified leads</td><td class="n">${num(a25.campaign_leads)}</td><td class="n">${num(b.identified_leads)}</td><td class="n">${num(st.identified_leads)}</td></tr>
      <tr><td class="muted small" style="padding-left:22px">→ registered</td><td class="n muted small">${pct(a25.rates.lead_to_registration, 0)}</td><td class="n muted small">${pct(b.rates.lead_to_registration, 0)}</td><td class="n muted small">${pct(st.rates.lead_to_registration, 0)}</td></tr>
      <tr><td>Registered</td><td class="n">${num(a25.registrations)}</td><td class="n">${num(b.registrations)}</td><td class="n">${num(st.registrations)}</td></tr>
      <tr><td class="muted small" style="padding-left:22px">→ through the gates, incl. walk-ins</td><td class="n muted small">${pct(a25.rates.gates_per_registration, 0)}</td><td class="n muted small">${pct(b.rates.gates_per_registration, 0)}</td><td class="n muted small">${pct(st.rates.gates_per_registration, 0)}</td></tr>
      <tr class="tot"><td>Through the gates</td><td class="n">${num(a25.through_the_gates)}</td><td class="n">${num(b.verified_attendees)}</td><td class="n">${num(st.verified_attendees)}</td></tr>
      <tr><td>₹ per lead · registration · person</td><td class="n small">${a25.unit_costs_inr.per_lead} · ${a25.unit_costs_inr.per_registration} · <b>${a25.unit_costs_inr.per_attendee}</b></td><td class="n small">${b.unit_costs_inr.per_lead} · ${b.unit_costs_inr.per_registration} · <b>${b.unit_costs_inr.per_attendee}</b></td><td class="n small">${st.unit_costs_inr.per_lead} · ${st.unit_costs_inr.per_registration} · <b>${st.unit_costs_inr.per_attendee}</b></td></tr></table>
      <div class="note" style="margin:0;padding:12px 20px">Reach is counted the way the 2025 data counts it, daily reach added up, so one person seen on five days counts five times. Each channel keeps its own 2025 reach-to-lead rate; the commit converts slightly better because the money moves to channels that did.</div></div>
      <div class="card"><div class="lbl">How far the money goes <span class="legend r"><span><i style="background:${ACC}"></i>commit</span><span><i style="background:${INK}"></i>stretch</span><span><i style="background:#B9B3A8"></i>floor</span></span></div><div class="chart-box"><canvas id="ch-curve"></canvas></div>
      <div class="note">Dashed line: the gate cap of ${num(cv.venue_unique_capacity)} people. The stretch case reaches it at about ${cv.budget_where_stretch_hits_cap_inr ? '₹' + (Math.round(cv.budget_where_stretch_hits_cap_inr / 1e4) / 10) + ' lakh' : 'n/a'}, so a budget much above ₹10 lakh would mean turning people away on a good day. Going from ₹10 to ₹12.5 lakh buys people at ${inr((cv.points.find((x) => x.budget_inr === 1250000) || {}).commit_marginal_cost_per_extra_attendee)} each, against ${inr(b.cost_per_attendee_inr)} on average.</div></div></div>

      <div class="card flush mt"><div class="lbl" style="padding:16px 20px 0">Bet gates <span class="r muted">enter the pilot number and the rule makes the call</span></div><div class="tbl-wrap"><table class="t compact" id="gate-t"><tr><th>Bet</th><th>Test · gate</th><th>Metric and rule</th><th>Early signal</th><th class="n" style="width:110px">Reading</th><th>Call</th><th>What we do</th><th></th></tr>
      ${gs.gates.map((g) => `<tr><td><b>${esc(g.bet)}</b><div class="small muted">Risk: ${esc(g.biggest_risk)}</div></td><td class="small">${esc(g.test)}<div class="muted">${esc(g.gate)}</div></td><td class="small">${esc(g.metric)}<div class="muted">${esc(g.rule)}</div></td><td class="small">${esc(g.early_signal)}</td><td class="n"><input type="number" step="any" class="gate-in" data-gate="${esc(g.id)}" value="${g.reading ?? ''}" placeholder="–">${g.sample_reading ? '<div class="small muted">sample</div>' : ''}</td><td>${gchip(g.call)}</td><td class="small">${esc(g.next_action)}</td><td>${g.call !== 'WAITING' ? `<button class="btn small" data-gate-task="${esc(g.id)}">Make it a task</button>` : ''}</td></tr>`).join('')}</table></div>
      <div class="note" style="margin:0;padding:12px 20px">Pre-filled readings are simulated samples that show each path (scale, fix, kill). Type the real pilot number to replace one; it is saved and logged, and the analyst reads the same gates.</div></div>

      <div class="grid g2 mt"><div class="card flush"><div class="lbl" style="padding:16px 20px 0">By channel <span class="r muted">commit, then stretch</span></div><table class="t compact"><tr><th>Channel</th><th class="n">Budget</th><th class="n">Leads</th><th class="n">Registered</th><th class="n">Came</th><th class="n">Stretch</th></tr>${chRows.map((k) => `<tr><td>${esc(k)}</td><td class="n">${inr(b.channels[k].budget_inr)}</td><td class="n">${num(b.channels[k].leads)}</td><td class="n">${num(b.channels[k].registrations)}</td><td class="n">${num(b.channels[k].attendees)}</td><td class="n muted">${num(st.channels[k] && st.channels[k].attendees)}</td></tr>`).join('')}<tr><td class="muted">Walk-ins, at the 2025 ratio</td><td></td><td></td><td></td><td class="n muted">${num(b.walk_ins)}</td><td class="n muted">${num(st.walk_ins)}</td></tr><tr class="tot"><td>Total</td><td class="n">${inr(s.budget_inr)}</td><td class="n">${num(b.identified_leads)}</td><td class="n">${num(b.registrations)}</td><td class="n">${num(b.verified_attendees)}</td><td class="n">${num(st.verified_attendees)}</td></tr></table><div class="note" style="margin:0;padding:12px 20px">The budget column leaves out the ₹60k turn-up engine and the test reserve, which buy no leads of their own.</div></div>
      <div class="card flush"><div class="lbl" style="padding:16px 20px 0">What each bet adds <span class="r muted">vs the same ₹ in the 2025 mix</span></div><table class="t compact"><tr><th>Bet</th><th class="n">Budget</th><th class="n">Adds</th><th class="n">Per ₹1L</th></tr>${s.bet_contribution_leave_one_out.map((x) => `<tr><td>${esc(x.bet.replace(/^B\d /, ''))}</td><td class="n">${inr(x.budget_inr)}</td><td class="n">+${num(x.incremental_attendees_vs_2025_playbook)}</td><td class="n">${num(x.per_lakh)}</td></tr>`).join('')}</table>
      <div class="note assume" style="margin:14px 20px 18px">${s.assumptions.map((a) => esc(a)).join('. ')}.</div></div></div>
      <div class="card flush mt"><div class="lbl" style="padding:16px 20px 0">Calibration, read from the current data</div><table class="t compact"><tr><th>Channel</th><th class="n">Spend</th><th class="n">Reach, summed</th><th class="n">Leads</th><th class="n">Registered</th><th class="n">Came</th><th class="n">Lead → reg</th><th class="n">Show-up</th></tr>${Object.entries(s.calibration_from_current_data.channels).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${inr(v.spend)}</td><td class="n">${num(v.reach)}</td><td class="n">${num(v.leads)}</td><td class="n">${num(v.registrations)}</td><td class="n">${num(v.verified_visitors)}</td><td class="n">${pct(v.lead_to_reg, 0)}</td><td class="n">${pct(v.show_up, 0)}</td></tr>`).join('')}</table><div class="note" style="margin:0;padding:12px 20px">Referrals per other registration: ${s.calibration_from_current_data.referral_k}. Walk-ins per registered visitor: ${s.calibration_from_current_data.walk_in_ratio}. Edit the data and the plan re-calibrates.</div></div>`;
  }
  function aPlan() {
    $('#pl-bud').onchange = (e) => { planBudget = Math.max(100000, Number(e.target.value) || 1000000); render(); };
    const cv = P.curve(S.db); const cap = cv.venue_unique_capacity;
    chart($('#ch-curve'), { type: 'line', data: { labels: cv.points.map((x) => '₹' + x.budget_inr / 1e5 + 'L'), datasets: [
      { label: 'Commit', data: cv.points.map((x) => x.commit), borderColor: ACC, borderWidth: 2, pointRadius: 2.5, pointBackgroundColor: ACC, tension: .25 },
      { label: 'Stretch', data: cv.points.map((x) => x.stretch), borderColor: INK, borderWidth: 1.5, pointRadius: 2, pointBackgroundColor: INK, tension: .25 },
      { label: 'Floor', data: cv.points.map((x) => x.floor), borderColor: '#B9B3A8', borderWidth: 1.5, pointRadius: 0, tension: .25 },
      { label: 'Gate cap', data: cv.points.map(() => cap), borderColor: MUTED, borderWidth: 1, borderDash: [5, 4], pointRadius: 0 } ] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${num(c.parsed.y)}` } } }, scales: { y: { beginAtZero: true, grid: { color: LINE }, border: { display: false }, ticks: { callback: (v) => num(v) } }, x: { grid: { display: false } } } } });
    $$('.gate-in').forEach((inp) => { inp.onchange = () => { try { S.setBetReading(inp.dataset.gate, inp.value); toast('Reading saved'); } catch (e) { toast(e.message); } }; });
    $$('[data-gate-task]').forEach((btn) => { btn.onclick = () => { const g = P.gates(S.db.bet_readings).gates.find((x) => x.id === btn.dataset.gateTask); taskModal(null, { title: `${g.bet}: ${g.next_action}`, description: `Gate ${g.gate}: ${g.metric} = ${g.reading} → ${g.call.toLowerCase()} (${g.rule}).`, priority: g.call === 'KILL' || g.call === 'SCALE' ? 'P1' : 'P2', due_date: E.addDays(S.asOf(), 3), source: 'gate' }); }; });
  }

  // ---------------- boot ----------------
  function route() { const h = (location.hash || '#overview').slice(1); page = PAGES[h] ? h : 'overview'; render(); window.scrollTo(0, 0); }
  async function boot() {
    try { await S.init(); } catch (e) { $('#page').innerHTML = `<div class="card bad">Couldn't load the data: ${esc(e.message)}</div>`; return; }
    window.GCCopilot.mount();
    S.on((why) => { if (why === 'saved') { $('#savestate').innerHTML = `${S.persistent ? 'Saved in this browser' : 'Not saved: storage blocked'}<br>${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`; return; } render(); });
    $('#asof').onchange = (e) => { if (e.target.value) S.setSetting('asOf', e.target.value); };
    $('#asof-latest').onclick = () => S.setSetting('asOf', null);
    const openCp = () => { document.body.classList.add('cp-open'); setTimeout(() => { const i = document.getElementById('cp-in'); if (i) i.focus(); }, 30); };
    $('#open-cp').onclick = openCp; $('#cp-fab').onclick = openCp;
    document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (document.body.classList.contains('cp-open')) document.body.classList.remove('cp-open'); else openCp(); } if (e.key === 'Escape' && !document.querySelector('.modal-bg')) document.body.classList.remove('cp-open'); });
    window.addEventListener('hashchange', route);
    $('#savestate').textContent = S.persistent ? 'Saved in this browser' : 'Not saved: storage blocked';
    route();
  }
  boot();
})();
