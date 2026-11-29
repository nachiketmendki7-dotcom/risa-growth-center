/* UI: pages, charts, management screens. All numbers come from GCEngine over GCStore.db. */
(function () {
  'use strict';
  const E = window.GCEngine, S = window.GCStore, P = window.GCPlan;
  const $ = (s, el = document) => el.querySelector(s); const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => (n === null || n === undefined || !isFinite(n) ? '—' : (n < 0 ? '−₹' : '₹') + Math.abs(Math.round(n)).toLocaleString('en-IN'));
  const num = (n) => (n === null || n === undefined || !isFinite(n) ? '—' : Math.round(n).toLocaleString('en-IN'));
  const pct = (x, d = 1) => (x === null || x === undefined || !isFinite(x) ? '—' : (x * 100).toFixed(d) + '%');
  const charts = [];
  function chart(el, cfg) { if (!el || !window.Chart) return; const c = new Chart(el, cfg); charts.push(c); return c; }
  function toast(msg) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
  function decClass(d) { return d.startsWith('STOP') ? 'STOP' : d.startsWith('INSUFF') ? 'INS' : d; }
  const PAGES = { overview: 'Overview', campaigns: 'Campaigns', diagnose: 'Diagnose', decide: 'Decide', execute: 'Tasks & campaigns', data: 'Data', plan: 'Pune 2027 plan' };
  let page = 'overview'; let campSort = { k: 'spend_inr', d: -1 }; let dataState = { table: 'daily', q: '', p: 0 }; let selectedCamp = null; let moves = [{ from: 'C02', to: 'C05', amt: 20000 }];

  function render() {
    charts.splice(0).forEach((c) => c.destroy());
    const asOf = S.asOf(); const C = S.C;
    $('#asof').value = asOf; $('#asof').min = C.historyStart; $('#asof').max = C.defaultAsOf;
    const ov = E.overview(S.db, { asOf });
    $('#phase-pill').textContent = `${ov.event} · ${ov.phase}`; $('#phase-pill').className = 'pill ' + (ov.phase === 'post-event' ? 'grey' : 'good');
    $('#page-title').textContent = PAGES[page];
    $$('nav.side a').forEach((a) => a.classList.toggle('active', a.dataset.page === page));
    const el = $('#page');
    try { el.innerHTML = ({ overview: pOverview, campaigns: pCampaigns, diagnose: pDiagnose, decide: pDecide, execute: pExecute, data: pData, plan: pPlan })[page](asOf); }
    catch (e) { console.error(e); el.innerHTML = `<div class="card bad">Error rendering page: ${esc(e.message)}</div>`; return; }
    ({ overview: aOverview, campaigns: aCampaigns, diagnose: () => {}, decide: aDecide, execute: aExecute, data: aData, plan: aPlan })[page](asOf);
    $$('[data-ask]').forEach((b) => { b.onclick = () => window.GCCopilot.open(b.dataset.ask); });
  }

  // ---------------- Overview ----------------
  function kpiCard(label, actual, goal, att, fmt, sub) {
    const cls = att === null || att === undefined ? '' : att >= 1 ? 'good' : att >= 0.85 ? 'warn' : 'bad';
    return `<div class="card kpi"><div class="lbl">${label}</div><div class="val">${fmt(actual)}</div><div class="sub">${goal !== null && goal !== undefined ? `goal ${fmt(goal)} · <b>${pct(att)}</b>` : 'no target in effect'}${sub ? ' · ' + sub : ''}</div><div class="bar ${cls}"><i style="width:${Math.min(100, (att || 0) * 100)}%"></i></div></div>`;
  }
  function pOverview(asOf) {
    const ov = E.overview(S.db, { asOf }); const f = ov.funnel; const k = ov.kpis; const t = ov.targets_in_effect; const pr = E.projection(S.db, { asOf, show_up_assumption: S.settings.show_up_assumption, walk_in_assumption: S.settings.walk_in_assumption }); const b = E.budget(S.db, { asOf });
    const st = f.latest_registration_status;
    return `<div class="grid g4">
      ${kpiCard('Unique verified external visitors', k.unique_verified_external_visitors.actual, k.unique_verified_external_visitors.goal, k.unique_verified_external_visitors.attainment, num, `${num(f.walk_in_visitors_no_registration)} walk-ins`)}
      ${kpiCard('Registered external people', k.registered_external_people.actual, k.registered_external_people.goal, k.registered_external_people.attainment, num)}
      ${kpiCard('Identified external people (leads)', k.identified_external_people.actual, k.identified_external_people.goal, k.identified_external_people.attainment, num)}
      ${kpiCard('Marketing spend vs approved budget', k.marketing_spend_inr.actual, k.marketing_spend_inr.budget, k.marketing_spend_inr.utilisation, inr, `pace ${b.pace_index ?? '—'}`)}
    </div>
    <div class="grid g4 mt">
      <div class="card kpi"><div class="lbl">Cost per verified visitor</div><div class="val">${inr(f.unit_costs_inr.cost_per_verified_visitor)}</div><div class="sub">cost / registration ${inr(f.unit_costs_inr.cost_per_registration)} · / lead ${inr(f.unit_costs_inr.cost_per_identified_lead)}</div></div>
      <div class="card kpi"><div class="lbl">Show-up rate (registered → verified visit)</div><div class="val">${pct(f.rates.show_up_rate_registered)}</div><div class="sub">${num(f.verified_visitors_with_registration)} of ${num(f.registered_external_people)} registered</div></div>
      <div class="card kpi"><div class="lbl">Lead → registration</div><div class="val">${pct(f.rates.lead_to_registration)}</div><div class="sub">opt-out ${pct(f.rates.opt_out_rate)} of leads</div></div>
      <div class="card kpi"><div class="lbl">Registration status now</div><div class="val" style="font-size:18px">${num(st.confirmed)} confirmed</div><div class="sub">${num(st.interested)} interested · ${num(st.waitlisted)} waitlisted · ${num(st.cancelled)} cancelled</div></div>
    </div>
    <div class="grid g2 mt">
      <div class="card"><h3>Identified funnel <small>people, as of ${asOf}</small></h3><div class="chart-box"><canvas id="ch-funnel"></canvas></div>
        <div class="note mt">Anonymous platform counts (not people): ${num(f.anonymous_platform_counts.impressions)} impressions → ${num(f.anonymous_platform_counts.clicks)} clicks (CTR ${pct(f.rates.click_through, 2)}) → ${num(f.anonymous_platform_counts.landing_page_sessions)} landing sessions → ${num(f.anonymous_platform_counts.registration_starts_anonymous)} form starts. Summed reported reach ${num(f.anonymous_platform_counts.reported_reach_summed_not_unique)} is <b>not</b> unique people.</div></div>
      <div class="card"><h3>Daily momentum <small><select id="trend-gran"><option value="day">daily</option><option value="week">weekly</option></select></small></h3><div class="chart-box"><canvas id="ch-trend"></canvas></div></div>
    </div>
    <div class="grid g2 mt">
      <div class="card"><h3>${pr.projected_verified_visitors !== undefined ? 'Projection to event day' : 'Outcome vs goal'}</h3>
        ${pr.projected_verified_visitors !== undefined ? `<table class="t"><tr><td>Registrations now</td><td class="n">${num(pr.registrations_now)}</td></tr><tr><td>14-day run-rate / day</td><td class="n">${pr.registration_run_rate_per_day_14d}</td></tr><tr><td>Projected registrations at event (goal ${num(pr.registration_goal)})</td><td class="n"><b>${num(pr.projected_registrations_at_event)}</b></td></tr><tr><td>Projected verified visitors (goal ${num(pr.visitor_goal)})</td><td class="n"><b>${num(pr.projected_verified_visitors)}</b></td></tr><tr><td>Projected gap to visitor goal</td><td class="n ${pr.projected_gap_to_visitor_goal < 0 ? 'bad' : 'ok'}">${num(pr.projected_gap_to_visitor_goal)}</td></tr></table><div class="note mt assume">Assumption: show-up ${pct(S.settings.show_up_assumption)} and walk-in uplift ${pct(S.settings.walk_in_assumption)} (editable on Decide). Linear run-rate — not observed data.</div>`
          : `<table class="t"><tr><td>Verified visitors</td><td class="n"><b>${num(pr.verified_visitors)}</b></td></tr><tr><td>Visitor goal (${esc(t ? t.target_version : '—')})</td><td class="n">${num(pr.visitor_goal)}</td></tr><tr><td>Gap</td><td class="n ${pr.gap_to_goal < 0 ? 'bad' : 'ok'}">${num(pr.gap_to_goal)}</td></tr><tr><td>Visitors by day</td><td class="n">${Object.entries(f.verified_visitors_by_day).map(([d, v]) => `${d}: ${num(v)}`).join('<br>')}</td></tr><tr><td>Visited both days</td><td class="n">${num(Object.values(f.verified_visitors_by_day).reduce((a, b) => a + b, 0) - f.verified_external_visitors)}</td></tr></table>`}
      </div>
      <div class="card"><h3>Targets &amp; data hygiene</h3>
        <table class="t">${S.C.targets.map((x) => `<tr><td>${esc(x.target_version)}${t && x.target_version === t.target_version ? ' <span class="pill good">in effect</span>' : ''}</td><td class="small muted">from ${esc(x.effective_at)}</td><td class="small">leads ${num(x.identified_external_people_goal)} · reg ${num(x.registration_goal)} · visitors ${num(x.unique_external_visitors_goal)} · ${inr(x.marketing_budget_inr)}</td></tr>`).join('')}</table>
        <div class="note mt">Engine rules: duplicate import rows ignored (${num(ov.data_quality.duplicate_rows_removed_total)} found) · latest status version on/before the as-of date · only <b>admitted + verified</b> check-ins of <b>external</b> people count (excluded: ${num(f.checkins_denied)} denied, ${num(f.checkins_pending_or_unverified)} pending/unverified, ${num(f.non_external_admitted_excluded)} internal/staff/test people) · no later outcome leaks into earlier dates.</div>
        <div class="row mt"><button class="btn small" data-ask="Summarise performance as of ${asOf} vs targets and tell me the single biggest risk.">✨ Explain this snapshot</button></div>
      </div>
    </div>`;
  }
  function aOverview(asOf) {
    const f = E.funnel(S.db, { asOf }); const st = f.latest_registration_status;
    chart($('#ch-funnel'), { type: 'bar', data: { labels: ['Identified leads', 'Engaged', 'Registered', 'Confirmed (now)', 'Verified visitors'], datasets: [{ data: [f.identified_external_people, f.engaged_external_people, f.registered_external_people, st.confirmed, f.verified_external_visitors], backgroundColor: ['#0b5fff', '#3d7eff', '#00a389', '#22c39a', '#0f1b2d'] }] }, options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => num(c.raw) } } } } });
    const draw = (gran) => {
      const reg = E.series(S.db, { asOf, metric: 'new_registrations', granularity: gran }); const leads = E.series(S.db, { asOf, metric: 'new_identified_leads', granularity: gran }); const sp = E.series(S.db, { asOf, metric: 'spend_inr', granularity: gran });
      return chart($('#ch-trend'), { data: { labels: reg.points.map((p) => p.period), datasets: [{ type: 'line', label: 'New leads', data: leads.points.map((p) => p.value), borderColor: '#0b5fff', pointRadius: 0, tension: .25, yAxisID: 'y' }, { type: 'line', label: 'New registrations', data: reg.points.map((p) => p.value), borderColor: '#00a389', pointRadius: 0, tension: .25, yAxisID: 'y' }, { type: 'bar', label: 'Spend ₹', data: sp.points.map((p) => p.value), backgroundColor: 'rgba(15,27,45,.15)', yAxisID: 'y1' }] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { beginAtZero: true, title: { display: true, text: 'people' } }, y1: { position: 'right', beginAtZero: true, grid: { display: false }, title: { display: true, text: '₹' } }, x: { ticks: { maxTicksLimit: 10 } } } } });
    };
    let c = draw('day'); $('#trend-gran').onchange = (e) => { c.destroy(); c = draw(e.target.value); };
  }

  // ---------------- Campaigns ----------------
  function pCampaigns(asOf) {
    const cm = E.campaignMetrics(S.db, { asOf }); const rec = E.recommend(S.db, { asOf, thresholds: S.settings.thresholds }); const recBy = Object.fromEntries(rec.recommendations.map((r) => [r.campaign_id, r]));
    const rows = cm.campaigns.slice().sort((a, b) => { const x = a[campSort.k], y = b[campSort.k]; return (typeof x === 'string' ? String(x).localeCompare(y) : (x ?? -1e18) - (y ?? -1e18)) * campSort.d; });
    const cols = [['campaign_name', 'Campaign'], ['status', 'Status'], ['spend_inr', 'Spend', 'n'], ['identified_leads', 'Leads', 'n'], ['registered', 'Registered', 'n'], ['confirmed', 'Confirmed', 'n'], ['verified_visitors', 'Verified visitors', 'n'], ['lead_to_registration', 'Lead→Reg', 'n'], ['show_up_rate', 'Show-up', 'n'], ['cost_per_lead', '₹/lead', 'n'], ['cost_per_registration', '₹/reg', 'n'], ['cost_per_verified_visitor', '₹/visitor', 'n']];
    const fmt = (k, v) => (k.startsWith('cost') || k === 'spend_inr' ? inr(v) : ['lead_to_registration', 'show_up_rate'].includes(k) ? pct(v) : typeof v === 'number' ? num(v) : esc(v));
    const sel = selectedCamp ? cm.campaigns.find((r) => r.campaign_id === selectedCamp) : null;
    return `<div class="card"><h3>Campaign performance <small>cumulative to ${asOf} · click a row for detail · click headers to sort</small></h3><div class="tbl-wrap"><table class="t" id="camp-t"><tr>${cols.map(([k, l, n]) => `<th class="s ${n || ''}" data-k="${k}">${l}${campSort.k === k ? (campSort.d > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}<th>Call</th></tr>
      ${rows.map((r) => `<tr data-id="${esc(r.campaign_id)}" style="cursor:pointer${r.campaign_id === selectedCamp ? ';background:#eef3ff' : ''}">${cols.map(([k, , n]) => `<td class="${n || ''}">${k === 'status' ? `<span class="pill ${r.status === 'active' ? 'good' : r.status === 'paused' ? 'warn' : 'bad'}">${esc(r.status)}</span>` : fmt(k, r[k])}</td>`).join('')}<td><span class="dec ${decClass(recBy[r.campaign_id].decision)}" title="${esc(recBy[r.campaign_id].reason)}">${esc(recBy[r.campaign_id].decision)}</span></td></tr>`).join('')}
      <tr style="font-weight:700"><td>Total (incl. ${num(cm.unattributed_walk_in_visitors)} walk-ins)</td><td></td><td class="n">${inr(cm.totals.spend_inr)}</td><td class="n">${num(cm.totals.identified_leads)}</td><td class="n">${num(cm.totals.registered)}</td><td></td><td class="n">${num(cm.totals.verified_visitors)}</td><td class="n">${pct(cm.totals.lead_to_registration)}</td><td class="n">${pct(cm.totals.show_up_rate)}</td><td></td><td class="n">${inr(cm.totals.cost_per_registration)}</td><td class="n">${inr(cm.totals.cost_per_verified_visitor)}</td><td></td></tr></table></div>
      <div class="note mt">Leads by first-touch campaign; registrations by acquisition campaign; campaign "₹/visitor" = spend ÷ verified visitors who registered via that campaign. Call = rule on the Decide page (${esc(rec.efficiency_metric)} vs blended ${inr(rec.blended_efficiency_inr)}).</div></div>
      <div class="grid g2 mt"><div class="card"><h3>${rec.efficiency_metric === 'cost_per_verified_visitor' ? 'Cost per verified visitor' : 'Cost per confirmed registration'} by campaign <small>line = blended</small></h3><div class="chart-box"><canvas id="ch-cpa"></canvas></div></div>
      <div class="card">${sel ? campDetail(sel, recBy[sel.campaign_id], asOf) : '<h3>Campaign detail</h3><p class="muted">Select a campaign row above.</p>'}</div></div>`;
  }
  function campDetail(r, rec, asOf) {
    const c = S.C.campaignById[r.campaign_id]; const tasks = (S.db.tasks || []).filter((t) => t.campaign_id === r.campaign_id);
    return `<h3>${esc(r.campaign_name)} <small>${esc(c.channel)} · owner ${esc(c.owner_name)}</small></h3><div class="small muted mb">${esc(c.target_audience)} — <i>${esc(c.objective)}</i></div>
      <div class="chart-box" style="height:180px"><canvas id="ch-camp"></canvas></div>
      <table class="t mt"><tr><td>Decision</td><td><span class="dec ${decClass(rec.decision)}">${esc(rec.decision)}</span> <span class="small muted">${esc(rec.reason)}</span></td></tr><tr><td>Cancelled / waitlisted / interested</td><td>${num(r.cancelled)} / ${num(r.waitlisted)} / ${num(r.interested)}</td></tr><tr><td>Opted out</td><td>${num(r.opted_out)}</td></tr><tr><td>Planned budget</td><td>${r.planned_budget_inr ? inr(r.planned_budget_inr) : '<span class="muted">not set</span>'}</td></tr><tr><td>Open tasks</td><td>${tasks.filter((t) => t.status !== 'done').map((t) => esc(t.title)).join('<br>') || '<span class="muted">none</span>'}</td></tr></table>
      <div class="row mt"><button class="btn small" data-edit-camp="${esc(r.campaign_id)}">Edit campaign</button><button class="btn small" data-new-task="${esc(r.campaign_id)}">+ Task</button><button class="btn small" data-ask="Diagnose ${esc(r.campaign_name)} as of ${asOf}: where is its bottleneck, how does it compare with blended, and what should we do?">✨ Diagnose with Copilot</button></div>`;
  }
  function aCampaigns(asOf) {
    $$('#camp-t th.s').forEach((th) => { th.onclick = () => { const k = th.dataset.k; campSort = { k, d: campSort.k === k ? -campSort.d : -1 }; render(); }; });
    $$('#camp-t tr[data-id]').forEach((tr) => { tr.onclick = () => { selectedCamp = tr.dataset.id; render(); }; });
    const rec = E.recommend(S.db, { asOf, thresholds: S.settings.thresholds }); const vals = rec.recommendations.map((r) => r.efficiency_value_inr);
    chart($('#ch-cpa'), { data: { labels: rec.recommendations.map((r) => r.campaign_name), datasets: [{ type: 'bar', label: rec.efficiency_metric, data: vals, backgroundColor: rec.recommendations.map((r) => (r.decision === 'SCALE' ? '#079455' : r.decision.startsWith('STOP') ? '#d92d20' : r.decision === 'CHANGE' ? '#d97706' : '#98a2b3')) }, { type: 'line', label: 'blended', data: vals.map(() => rec.blended_efficiency_inr), borderColor: '#0f1b2d', borderDash: [5, 4], pointRadius: 0 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { callback: (v) => '₹' + v } } } } });
    if (selectedCamp && $('#ch-camp')) {
      const reg = E.series(S.db, { asOf, metric: 'new_registrations', campaign: selectedCamp, granularity: 'week' }); const sp = E.series(S.db, { asOf, metric: 'spend_inr', campaign: selectedCamp, granularity: 'week' });
      chart($('#ch-camp'), { data: { labels: reg.points.map((p) => p.period), datasets: [{ type: 'line', label: 'Registrations / week', data: reg.points.map((p) => p.value), borderColor: '#00a389', yAxisID: 'y' }, { type: 'bar', label: 'Spend ₹ / week', data: sp.points.map((p) => p.value), backgroundColor: 'rgba(11,95,255,.2)', yAxisID: 'y1' }] }, options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true }, y1: { position: 'right', beginAtZero: true, grid: { display: false } } } } });
    }
    bindCampTaskButtons();
  }
  function bindCampTaskButtons() {
    $$('[data-edit-camp]').forEach((b) => { b.onclick = () => campaignModal(b.dataset.editCamp); });
    $$('[data-new-task]').forEach((b) => { b.onclick = () => taskModal(null, { campaign_id: b.dataset.newTask || null }); });
  }

  // ---------------- Diagnose ----------------
  function pDiagnose(asOf) {
    const d = E.diagnose(S.db, { asOf, thresholds: S.settings.thresholds }); const stages = Object.keys(d.blended_stage_conversion);
    const color = (r) => (r === null ? '#fff' : r < S.settings.thresholds.weak_stage_ratio ? '#fde2df' : r < 1 ? '#fff4e5' : r > 1.1 ? '#e3f6ec' : '#f7f9fb');
    const sevCls = { high: 'bad', medium: 'warn', low: 'grey', info: 'grey' };
    return `<div class="card"><h3>Stage conversion vs blended <small>cell = conversion (ratio to blended); red = bottleneck (&lt; ${S.settings.thresholds.weak_stage_ratio}× blended)</small></h3><div class="tbl-wrap"><table class="t heat"><tr><th>Campaign</th>${stages.map((s) => `<th class="n">${esc(s.replace(/_/g, ' '))}</th>`).join('')}<th>Bottleneck</th></tr>
      <tr style="font-weight:700"><td>Blended</td>${stages.map((s) => `<td class="c">${pct(d.blended_stage_conversion[s])}</td>`).join('')}<td></td></tr>
      ${d.stage_matrix.map((m) => `<tr><td>${esc(m.campaign_name)}</td>${stages.map((s) => `<td class="c" style="background:${color(m[s + '_vs_blended'])}">${pct(m[s])}<div class="small muted">${m[s + '_vs_blended'] ?? '—'}×</div></td>`).join('')}<td>${m.bottleneck ? `<b>${esc(m.bottleneck.stage.replace(/_/g, ' '))}</b><div class="small muted">${pct(m.bottleneck.value)} vs ${pct(m.bottleneck.blended)}</div>` : '<span class="muted">none</span>'}</td></tr>`).join('')}</table></div>
      <div class="note mt">First two stages are anonymous event counts (not people). The last stage needs check-ins, so it is blank before the event.</div></div>
      <div class="grid g2 mt"><div class="card"><h3>Flags &amp; risks</h3>${d.flags.length ? d.flags.map((f) => `<div class="row" style="margin-bottom:6px"><span class="pill ${sevCls[f.severity]}">${f.severity}</span><span>${esc(f.flag)}</span></div>`).join('') : '<p class="muted">No flags.</p>'}
        <div class="row mt"><button class="btn small" data-ask="Investigate the flags and bottlenecks as of ${asOf}. Which one matters most for unique verified visitors, and what is the evidence?">✨ Investigate with Copilot</button></div></div>
      <div class="card"><h3>Week over week <small>${esc(d.week_over_week[0] ? d.week_over_week[0].window : '')}</small></h3><table class="t"><tr><th>Campaign</th><th class="n">Leads</th><th class="n">Registrations</th><th class="n">Spend</th></tr>${d.week_over_week.map((w) => `<tr><td>${esc(w.campaign_name)}</td>${['leads', 'registrations', 'spend_inr'].map((k) => `<td class="n">${k === 'spend_inr' ? inr(w[k][0]) : num(w[k][0])} <span class="small ${w[k][2] < 0 ? 'bad' : 'ok'}">${w[k][2] === null ? 'new' : (w[k][2] > 0 ? '+' : '') + pct(w[k][2], 0)}</span></td>`).join('')}</tr>`).join('')}</table></div></div>`;
  }

  // ---------------- Decide ----------------
  function pDecide(asOf) {
    const th = S.settings.thresholds; const rec = E.recommend(S.db, { asOf, thresholds: th }); const b = E.budget(S.db, { asOf }); const sc = E.scenario(S.db, { asOf, moves: moves.map((m) => ({ from_campaign: m.from, to_campaign: m.to, amount_inr: m.amt })), elasticity: S.settings.elasticity });
    const opts = (v) => S.C.campaigns.map((c) => `<option value="${esc(c.campaign_id)}" ${c.campaign_id === v ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('');
    return `<div class="card"><h3>Scale / change / stop <small>${esc(rec.phase)} · efficiency = ${esc(rec.efficiency_metric)} (blended ${inr(rec.blended_efficiency_inr)})</small></h3>
      <div class="tbl-wrap"><table class="t"><tr><th>Campaign</th><th>Call</th><th>Evidence</th><th class="n">Efficiency</th><th class="n">vs blended</th><th>Act</th></tr>
      ${rec.recommendations.map((r) => `<tr><td><b>${esc(r.campaign_name)}</b><div class="small muted">${esc(r.status)}</div></td><td><span class="dec ${decClass(r.decision)}">${esc(r.decision)}</span></td><td class="small">${esc(r.reason)}</td><td class="n">${inr(r.efficiency_value_inr)}</td><td class="n">${r.efficiency_vs_blended ?? '—'}×</td><td style="white-space:nowrap"><button class="btn small" data-rec-task="${esc(r.campaign_id)}">→ Task</button> ${r.decision.startsWith('STOP') && r.status === 'active' ? `<button class="btn small danger" data-pause="${esc(r.campaign_id)}">Pause</button>` : ''}</td></tr>`).join('')}</table></div>
      <div class="note mt">Rule: ${esc(rec.rule)}</div>
      <div class="row mt small"><b>Thresholds</b> scale ≤ <input type="number" step="0.05" data-th="scale_cost_ratio" value="${th.scale_cost_ratio}">× · change ≥ <input type="number" step="0.05" data-th="change_cost_ratio" value="${th.change_cost_ratio}">× · stop ≥ <input type="number" step="0.05" data-th="stop_cost_ratio" value="${th.stop_cost_ratio}">× · weak stage &lt; <input type="number" step="0.05" data-th="weak_stage_ratio" value="${th.weak_stage_ratio}">× · min spend ₹<input type="number" step="1000" data-th="min_spend_inr" value="${th.min_spend_inr}"> <button class="btn small" id="th-reset">Reset</button></div></div>
    <div class="grid g2 mt">
      <div class="card"><h3>Budget pacing <small>${esc(b.target_version || '')}</small></h3><table class="t"><tr><td>Approved budget</td><td class="n">${inr(b.approved_budget_inr)}</td></tr><tr><td>Net spend to ${asOf}</td><td class="n">${inr(b.spent_inr)} (${pct(b.utilisation)})</td></tr><tr><td>Remaining</td><td class="n">${inr(b.remaining_inr)}</td></tr><tr><td>Campaign time elapsed</td><td class="n">${pct(b.campaign_time_elapsed)}</td></tr><tr><td>Pace index (1.0 = on pace)</td><td class="n"><b>${b.pace_index ?? '—'}</b></td></tr><tr><td>Vendor credits / adjustments</td><td class="n">${inr(b.credits_and_adjustments_inr)}</td></tr></table>
        <table class="t mt"><tr><th>Campaign</th><th class="n">Spend</th><th class="n">Share</th><th class="n">Planned</th><th class="n">Variance</th></tr>${b.by_campaign.map((r) => `<tr><td>${esc(r.campaign_name)}</td><td class="n">${inr(r.spend_inr)}</td><td class="n">${pct(r.share)}</td><td class="n">${r.planned_budget_inr ? inr(r.planned_budget_inr) : '—'}</td><td class="n ${r.variance_inr > 0 ? 'bad' : ''}">${r.variance_inr === null ? '—' : inr(r.variance_inr)}</td></tr>`).join('')}</table></div>
      <div class="card"><h3>Reallocation what-if <small>model estimate</small></h3>
        <div id="moves">${moves.map((m, i) => `<div class="row" style="margin-bottom:6px">Move ₹<input type="number" step="1000" data-mi="${i}" data-mf="amt" value="${m.amt}"> from <select data-mi="${i}" data-mf="from">${opts(m.from)}</select> to <select data-mi="${i}" data-mf="to">${opts(m.to)}</select> <button class="btn small ghost" data-mdel="${i}">✕</button></div>`).join('')}</div>
        <div class="row"><button class="btn small" id="m-add">+ Move</button> <span class="small muted">elasticity <input type="number" step="0.05" min="0" max="0.9" id="elast" value="${S.settings.elasticity}"></span></div>
        <table class="t mt"><tr><th>Campaign</th><th class="n">Spend before → after</th><th class="n">${esc(sc.outcome)} before</th><th class="n">after (est.)</th><th class="n">Δ</th></tr>${sc.rows.map((r) => `<tr><td>${esc(r.campaign_name)}</td><td class="n">${inr(r.spend_before)} → ${inr(r.spend_after)}</td><td class="n">${num(r[sc.outcome + '_before'])}</td><td class="n">${num(r[sc.outcome + '_after_est'])}</td><td class="n ${r.change < 0 ? 'bad' : 'ok'}">${r.change > 0 ? '+' : ''}${num(r.change)}</td></tr>`).join('')}<tr style="font-weight:700"><td>Net change</td><td></td><td></td><td></td><td class="n ${sc.net_change_est < 0 ? 'bad' : 'ok'}">${sc.net_change_est > 0 ? '+' : ''}${num(sc.net_change_est)}</td></tr></table>
        <div class="note mt assume">${esc(sc.method)}</div>
        <div class="row mt"><button class="btn small" id="m-task">Create task from this reallocation</button></div></div>
    </div>
    <div class="card mt"><h3>Projection assumptions <small>used by Overview &amp; Copilot pre-event</small></h3><div class="row small">Show-up rate <input type="number" step="0.01" min="0" max="1" id="as-show" value="${S.settings.show_up_assumption}"> Walk-in uplift <input type="number" step="0.005" min="0" max="1" id="as-walk" value="${S.settings.walk_in_assumption}"> <span class="muted">Defaults are CampusFest 2025 final outcomes (benchmarks, labelled as assumptions).</span></div></div>`;
  }
  function aDecide(asOf) {
    $$('[data-th]').forEach((i) => { i.onchange = () => { const th = Object.assign({}, S.settings.thresholds, { [i.dataset.th]: Number(i.value) }); S.setSetting('thresholds', th); }; });
    $('#th-reset').onclick = () => S.setSetting('thresholds', Object.assign({}, E.DEFAULT_THRESHOLDS));
    $$('[data-rec-task]').forEach((b) => { b.onclick = () => { const r = E.recommend(S.db, { asOf, thresholds: S.settings.thresholds }).recommendations.find((x) => x.campaign_id === b.dataset.recTask); const c = S.C.campaignById[r.campaign_id]; taskModal(null, { title: `${r.decision}: ${r.campaign_name}`, campaign_id: r.campaign_id, owner_name: c.owner_name, priority: r.decision.startsWith('STOP') || r.decision === 'SCALE' ? 'P1' : 'P2', description: `Decide-page call as of ${asOf}: ${r.reason}`, source: 'recommendation' }); }; });
    $$('[data-pause]').forEach((b) => { b.onclick = () => { if (confirm('Pause this campaign? (status → paused, logged)')) { S.updateCampaign(b.dataset.pause, { status: 'paused' }); toast('Campaign paused'); } }; });
    $$('[data-mi]').forEach((i) => { i.onchange = () => { const m = moves[+i.dataset.mi]; m[i.dataset.mf] = i.dataset.mf === 'amt' ? Number(i.value) : i.value; render(); }; });
    $$('[data-mdel]').forEach((b) => { b.onclick = () => { moves.splice(+b.dataset.mdel, 1); render(); }; });
    $('#m-add').onclick = () => { moves.push({ from: 'C03', to: 'C04', amt: 10000 }); render(); };
    $('#elast').onchange = (e) => S.setSetting('elasticity', Number(e.target.value));
    $('#as-show').onchange = (e) => S.setSetting('show_up_assumption', Number(e.target.value));
    $('#as-walk').onchange = (e) => S.setSetting('walk_in_assumption', Number(e.target.value));
    $('#m-task').onclick = () => { const sc = E.scenario(S.db, { asOf, moves: moves.map((m) => ({ from_campaign: m.from, to_campaign: m.to, amount_inr: m.amt })), elasticity: S.settings.elasticity }); taskModal(null, { title: 'Reallocate budget: ' + moves.map((m) => `₹${m.amt} ${E.campaignName(S.C, m.from)} → ${E.campaignName(S.C, m.to)}`).join('; '), priority: 'P1', description: `What-if (model estimate, elasticity ${sc.elasticity}): net ${sc.net_change_est >= 0 ? '+' : ''}${sc.net_change_est} ${sc.outcome}.`, source: 'recommendation' }); };
  }

  // ---------------- Execute ----------------
  function pExecute(asOf) {
    const tasks = S.db.tasks || []; const cols = [['todo', 'To do'], ['doing', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']];
    const owners = [...new Set(tasks.map((t) => t.owner_name).filter(Boolean))];
    const f = S._taskFilter || { owner: '', camp: '' };
    const vis = tasks.filter((t) => (!f.owner || t.owner_name === f.owner) && (!f.camp || t.campaign_id === f.camp));
    const card = (t) => { const over = t.due_date && t.status !== 'done' && t.due_date < asOf; return `<div class="task ${over ? 'over' : ''}"><div class="tt">${esc(t.title)}</div><div class="meta"><span class="pill grey">${esc(t.priority || 'P2')}</span>${t.campaign_id ? `<span>📣 ${esc(E.campaignName(S.C, t.campaign_id))}</span>` : ''}<span>👤 ${esc(t.owner_name || 'unassigned')}</span><span class="${over ? 'bad' : ''}">📅 ${esc(t.due_date || '—')}${over ? ' overdue' : ''}</span><span class="tag ${esc(t.source)}">${esc(t.source)}</span></div><div class="row" style="margin-top:6px"><select data-tstatus="${esc(t.task_id)}">${cols.map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn small ghost" data-tedit="${esc(t.task_id)}">Edit</button></div></div>`; };
    return `<div class="card"><div class="row"><h3 style="margin:0">Tasks &amp; action items</h3><span class="sp"></span><select id="tf-owner"><option value="">All owners</option>${owners.map((o) => `<option ${f.owner === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select><select id="tf-camp"><option value="">All campaigns</option>${S.C.campaigns.map((c) => `<option value="${esc(c.campaign_id)}" ${f.camp === c.campaign_id ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('')}</select><button class="btn primary small" data-new-task="">+ New task</button><button class="btn small" data-ask="Which tasks are overdue or blocked as of ${asOf}, and which matter most for verified visitors?">✨ Triage with Copilot</button></div>
      <p class="small muted">Overdue is judged against the as-of date (${asOf}) — the app's simulation clock. ${vis.length} of ${tasks.length} tasks shown.</p>
      <div class="kanban">${cols.map(([k, l]) => `<div class="col"><h4>${l} (${vis.filter((t) => t.status === k).length})</h4>${vis.filter((t) => t.status === k).map(card).join('')}</div>`).join('')}</div></div>
    <div class="card mt"><div class="row"><h3 style="margin:0">Campaign management</h3><span class="sp"></span><button class="btn small" id="new-camp">+ New campaign</button></div>
      <div class="tbl-wrap mt"><table class="t"><tr><th>ID</th><th>Campaign</th><th>Channel</th><th>Owner</th><th>Status</th><th class="n">Planned budget</th><th class="n">Spend to date</th><th>Planned window</th><th></th></tr>
      ${E.campaignMetrics(S.db, { asOf }).campaigns.map((r) => { const c = S.C.campaignById[r.campaign_id]; return `<tr><td>${esc(c.campaign_id)}</td><td><b>${esc(c.campaign_name)}</b><div class="small muted">${esc(c.notes || '')}</div></td><td>${esc(c.channel)}</td><td>${esc(c.owner_name)}</td><td><select data-cstatus="${esc(c.campaign_id)}">${['active', 'paused', 'stopped', 'planned'].map((s) => `<option ${(c.status || 'active') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></td><td class="n">${c.planned_budget_inr ? inr(c.planned_budget_inr) : '—'}</td><td class="n ${c.planned_budget_inr && r.spend_inr > c.planned_budget_inr ? 'bad' : ''}">${inr(r.spend_inr)}</td><td class="small">${esc((c.planned_start_at || '').slice(0, 10))} → ${esc((c.planned_end_at || '').slice(0, 10))}</td><td><button class="btn small ghost" data-edit-camp="${esc(c.campaign_id)}">Edit</button></td></tr>`; }).join('')}</table></div></div>
    <div class="card mt"><h3>Activity log <small>every change by you or the Copilot</small></h3><div class="tbl-wrap" style="max-height:320px"><table class="t">${(S.db.log || []).slice(0, 80).map((l) => `<tr><td class="small muted" style="white-space:nowrap">${esc(new Date(l.ts).toLocaleString())}</td><td><span class="tag ${esc(l.actor)}">${esc(l.actor)}</span></td><td class="small"><b>${esc(l.action)}</b> ${esc(l.detail)}</td></tr>`).join('')}</table></div></div>`;
  }
  function aExecute() {
    $$('[data-tstatus]').forEach((s) => { s.onchange = () => { S.updateTask(s.dataset.tstatus, { status: s.value }); toast('Task updated'); }; });
    $$('[data-tedit]').forEach((b) => { b.onclick = () => taskModal(b.dataset.tedit); });
    $$('[data-cstatus]').forEach((s) => { s.onchange = () => { S.updateCampaign(s.dataset.cstatus, { status: s.value }); toast('Campaign status saved'); }; });
    $('#tf-owner').onchange = (e) => { S._taskFilter = Object.assign({}, S._taskFilter, { owner: e.target.value }); render(); };
    $('#tf-camp').onchange = (e) => { S._taskFilter = Object.assign({}, S._taskFilter, { camp: e.target.value }); render(); };
    $('#new-camp').onclick = () => campaignModal(null);
    bindCampTaskButtons();
  }

  function modal(html, onSave) {
    const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.innerHTML = `<div class="modal">${html}<div class="row mt" style="justify-content:flex-end"><span class="sp"></span><button class="btn" data-x>Cancel</button><button class="btn primary" data-s>Save</button></div></div>`;
    document.body.appendChild(bg); bg.querySelector('[data-x]').onclick = () => bg.remove(); bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
    bg.querySelector('[data-s]').onclick = () => { try { if (onSave(bg) !== false) bg.remove(); } catch (e) { alert(e.message); } };
    const first = bg.querySelector('input,textarea'); if (first) first.focus();
    return bg;
  }
  function taskModal(id, preset = {}) {
    const t = id ? S.db.tasks.find((x) => x.task_id === id) : Object.assign({ status: 'todo', priority: 'P2' }, preset);
    const owners = [...new Set(Object.values(S.C.owners))];
    const bg = modal(`<h3>${id ? 'Edit task ' + esc(id) : 'New task'}</h3><div class="form">
      <label>Title</label><input id="f-title" value="${esc(t.title || '')}">
      <label>Description</label><textarea id="f-desc">${esc(t.description || '')}</textarea>
      <label>Owner</label><input id="f-owner" list="owners" value="${esc(t.owner_name || '')}"><datalist id="owners">${owners.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>
      <label>Campaign</label><select id="f-camp"><option value="">— none —</option>${S.C.campaigns.map((c) => `<option value="${esc(c.campaign_id)}" ${t.campaign_id === c.campaign_id ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('')}</select>
      <label>Due date</label><input type="date" id="f-due" value="${esc(t.due_date || '')}">
      <label>Priority</label><select id="f-pri">${['P1', 'P2', 'P3'].map((p) => `<option ${t.priority === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
      <label>Status</label><select id="f-st">${['todo', 'doing', 'blocked', 'done'].map((p) => `<option ${t.status === p ? 'selected' : ''}>${p}</option>`).join('')}</select></div>
      ${id ? '<div class="row mt"><button class="btn small danger" id="f-del">Delete task</button></div>' : ''}`, (bg) => {
      const v = { title: $('#f-title', bg).value.trim(), description: $('#f-desc', bg).value, owner_name: $('#f-owner', bg).value.trim() || null, campaign_id: $('#f-camp', bg).value || null, due_date: $('#f-due', bg).value || null, priority: $('#f-pri', bg).value, status: $('#f-st', bg).value };
      if (!v.title) throw new Error('Title is required');
      if (id) S.updateTask(id, v); else S.addTask(Object.assign(v, { source: preset.source || 'manual' }));
      toast(id ? 'Task saved' : 'Task created');
    });
    if (id) $('#f-del', bg).onclick = () => { if (confirm('Delete this task?')) { S.deleteTask(id); bg.remove(); } };
  }
  function campaignModal(id) {
    const c = id ? S.C.campaignById[id] : { status: 'active', channel: '', planned_start_at: S.asOf() + ' 09:00:00', planned_end_at: (S.C.ev.event_ends_at || '') };
    modal(`<h3>${id ? 'Edit ' + esc(c.campaign_name) : 'New campaign'}</h3><div class="form">
      <label>Name</label><input id="c-name" value="${esc(c.campaign_name || '')}">
      <label>Channel</label><input id="c-ch" value="${esc(c.channel || '')}" placeholder="e.g. referrals, college_partners">
      <label>Target audience</label><input id="c-aud" value="${esc(c.target_audience || '')}">
      <label>Objective</label><input id="c-obj" value="${esc(c.objective || '')}">
      <label>Owner</label><select id="c-own">${Object.entries(S.C.owners).map(([oid, n]) => `<option value="${esc(oid)}" ${c.owner_id === oid ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <label>Status</label><select id="c-st">${['active', 'paused', 'stopped', 'planned'].map((s) => `<option ${(c.status || 'active') === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <label>Planned budget ₹</label><input type="number" id="c-bud" value="${c.planned_budget_inr ?? ''}">
      <label>Planned start</label><input type="date" id="c-s" value="${esc((c.planned_start_at || '').slice(0, 10))}">
      <label>Planned end</label><input type="date" id="c-e" value="${esc((c.planned_end_at || '').slice(0, 10))}">
      <label>Notes</label><textarea id="c-notes">${esc(c.notes || '')}</textarea></div>`, (bg) => {
      const v = { campaign_name: $('#c-name', bg).value.trim(), channel: $('#c-ch', bg).value.trim(), target_audience: $('#c-aud', bg).value, objective: $('#c-obj', bg).value, owner_id: $('#c-own', bg).value, status: $('#c-st', bg).value, planned_budget_inr: $('#c-bud', bg).value, planned_start_at: $('#c-s', bg).value ? $('#c-s', bg).value + ' 09:00:00' : null, planned_end_at: $('#c-e', bg).value ? $('#c-e', bg).value + ' 20:00:00' : null, notes: $('#c-notes', bg).value || null };
      if (!v.campaign_name) throw new Error('Name is required');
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
    return `<div class="card"><div class="row"><h3 style="margin:0">Working data</h3><span class="small muted">source: ${esc(S.db.meta && S.db.meta.source)}</span><span class="sp"></span>
      <label class="btn small">⬆ Import .xlsx<input type="file" id="imp-x" accept=".xlsx,.xls" hidden></label><label class="btn small">⬆ Import JSON<input type="file" id="imp-j" accept=".json" hidden></label><button class="btn small" id="exp-x">⬇ Export .xlsx</button><button class="btn small" id="exp-j">⬇ Export JSON</button><a class="btn small" href="data/Attendee_Dataset.xlsx" download>⬇ Original workbook</a><button class="btn small danger" id="reset">↺ Reset to original</button></div>
      <p class="small muted">Every edit here is saved in your browser (IndexedDB) and immediately recalculates all analytics and the Copilot's answers. Import a workbook with the same sheet names to swap in changed data. Duplicate IDs are kept as-is (like the source) and de-duplicated by the engine.</p>
      <div class="row"><select id="d-tbl">${tbls.map((x) => `<option value="${x}" ${x === t ? 'selected' : ''}>${esc(E.TABLE_LABELS[x])} (${(S.db[x] || []).length})</option>`).join('')}</select><input id="d-q" placeholder="Search…" value="${esc(dataState.q)}"><span class="small muted">${num(idxRows.length)} rows · page ${dataState.p + 1}/${pages}</span><button class="btn small" id="d-prev">‹</button><button class="btn small" id="d-next">›</button><span class="sp"></span><button class="btn small primary" id="d-add">+ Add row</button></div>
      <div class="tbl-wrap mt"><table class="t" id="d-t"><tr>${fields.map((f) => `<th>${esc(f)}${sc.key === f ? ' 🔑' : ''}</th>`).join('')}<th></th></tr>
      ${slice.map(([r, i]) => `<tr data-i="${i}">${fields.map((f) => `<td class="editable small" data-f="${esc(f)}">${esc(r[f] ?? '')}</td>`).join('')}<td><button class="btn small ghost danger" data-del="${i}">🗑</button></td></tr>`).join('')}</table></div>
      <div class="note mt">Click a cell to edit (Enter to save, Esc to cancel). Timestamps are IST wall-clock "YYYY-MM-DD HH:MM:SS"; spend is whole INR (negative = vendor credit).</div></div>
      <div class="grid g2 mt"><div class="card"><h3>Data quality</h3><table class="t">${Object.entries(dq.duplicate_rows_removed).map(([k, v]) => `<tr><td>${esc(E.TABLE_LABELS[k])}</td><td class="n">${num((S.db[k] || []).length)} rows</td><td class="n ${v ? 'bad' : ''}">${v} duplicate IDs ignored</td></tr>`).join('')}<tr><td>People by type</td><td colspan="2" class="small">${esc(JSON.stringify(dq.people_by_type))}</td></tr><tr><td>Check-ins by result/verification</td><td colspan="2" class="small">${esc(JSON.stringify(dq.checkins_by_result_verification))}</td></tr><tr><td>Negative spend rows (credits)</td><td colspan="2">${dq.negative_spend_rows}</td></tr></table></div>
      <div class="card"><h3>Definitions &amp; limits</h3><table class="t">${Object.entries(E.DATA_DICTIONARY.definitions).map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td class="small">${esc(v)}</td></tr>`).join('')}</table><p class="small"><b>Not in the data:</b> ${esc(E.DATA_DICTIONARY.not_in_data.join('; '))}.</p></div></div>`;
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
        const commit = () => { const v = inp.value; if (String(v) === String(old)) { render(); return; } try { if (sc.key === f && S.db[t].some((r, j) => j !== i && r[f] === v)) throw new Error('That ID already exists'); S.updateRow(t, sc.key && f !== sc.key ? sc.key : null, sc.key && f !== sc.key ? row[sc.key] : null, f, v, i); toast('Saved — analytics updated'); } catch (e) { alert(e.message); render(); } };
        inp.onkeydown = (e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') render(); }; inp.onblur = commit;
      };
    });
    $$('[data-del]').forEach((b) => { b.onclick = () => { const i = +b.dataset.del; const row = S.db[t][i]; if (confirm('Delete this row?')) { S.deleteRow(t, null, sc.key ? row[sc.key] : null, i); toast('Row deleted'); } }; });
    $('#d-add').onclick = () => {
      const tmpl = { daily: { activity_date: S.asOf(), campaign_id: 'C01', impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0, marketing_spend_inr: 0, platform: 'manual entry' } }[t] || {};
      modal(`<h3>Add row · ${esc(E.TABLE_LABELS[t])}</h3><div class="form">${sc.fields.map((f) => `<label>${esc(f)}</label><input data-af="${esc(f)}" value="${esc(tmpl[f] ?? '')}" placeholder="${sc.key === f ? 'auto if blank' : sc.ts.includes(f) ? 'YYYY-MM-DD HH:MM:SS' : sc.dates.includes(f) ? 'YYYY-MM-DD' : ''}">`).join('')}</div>`, (bg) => { const row = {}; $$('[data-af]', bg).forEach((i) => { row[i.dataset.af] = i.value; }); S.addRow(t, row); toast('Row added — analytics updated'); });
    };
    $('#imp-x').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const r = await S.importWorkbookFile(f); toast('Imported ' + f.name + (r.missing.length ? ' (missing: ' + r.missing.join(', ') + ')' : '')); } catch (err) { alert('Import failed: ' + err.message); } };
    $('#imp-j').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { await S.importJSONFile(f); toast('Imported'); } catch (err) { alert('Import failed: ' + err.message); } };
    $('#exp-x').onclick = () => S.exportXLSX(); $('#exp-j').onclick = () => S.exportJSON();
    $('#reset').onclick = async () => { if (confirm('Restore the original CampusFest 2025 dataset? Your data edits are discarded. Keep your tasks?') ) { await S.resetToOriginal(true); toast('Original data restored (tasks kept)'); } };
  }

  // ---------------- Plan ----------------
  let planBudget = 1000000;
  function pPlan() {
    const s = P.summary(planBudget, S.db); const b = s.base_case_with_bets, st = s.stretch_upside, fl = s.floor_2025_playbook;
    const chRows = Object.keys(b.channels);
    return `<div class="card"><h3>Pune 2027 — how high can we aim? <small>MODEL ESTIMATE, calibrated live on this app's per-channel actuals</small></h3>
      <div class="row small mb">Total marketing budget ₹<input type="number" id="pl-bud" step="50000" value="${planBudget}"> <span class="muted">All bet budgets scale proportionally.</span></div>
      <div class="grid g4"><div class="card kpi"><div class="lbl">Floor — 2025 playbook, same ₹</div><div class="val">${num(fl.verified_attendees)}</div><div class="sub">${inr(fl.cost_per_attendee_inr)} / attendee · show-up ${esc(fl.show_up)}</div></div>
      <div class="card kpi"><div class="lbl">Base case — 5 bets, conservative</div><div class="val">${num(b.verified_attendees)}</div><div class="sub">${inr(b.cost_per_attendee_inr)} / attendee · show-up ${esc(b.show_up)}</div></div>
      <div class="card kpi"><div class="lbl">Stretch — bets hit upside</div><div class="val">${num(st.verified_attendees)}</div><div class="sub">${inr(st.cost_per_attendee_inr)} / attendee · show-up ${esc(st.show_up)}</div></div>
      <div class="card kpi"><div class="lbl">Venue ceiling (unique)</div><div class="val">${num(s.venue_unique_capacity)}</div><div class="sub">9,000/day gates × 2 ÷ 1.35 days/visitor</div></div></div>
      <div class="grid g2 mt"><div class="card"><h3>Funnel by channel — base vs stretch</h3><table class="t"><tr><th>Channel</th><th class="n">Budget</th><th class="n">Leads</th><th class="n">Reg.</th><th class="n">Attendees</th><th class="n">Stretch att.</th></tr>${chRows.map((k) => `<tr><td>${esc(k)}</td><td class="n">${inr(b.channels[k].budget_inr)}</td><td class="n">${num(b.channels[k].leads)}</td><td class="n">${num(b.channels[k].registrations)}</td><td class="n">${num(b.channels[k].attendees)}</td><td class="n">${num(st.channels[k] && st.channels[k].attendees)}</td></tr>`).join('')}<tr style="font-weight:700"><td>Total (+ walk-ins ${num(b.walk_ins)} / ${num(st.walk_ins)})</td><td class="n">${inr(s.budget_inr)}</td><td class="n">${num(b.identified_leads)}</td><td class="n">${num(b.registrations)}</td><td class="n">${num(b.verified_attendees)}</td><td class="n">${num(st.verified_attendees)}</td></tr></table></div>
      <div class="card"><h3>Bet contribution <small>leave-one-out vs putting that ₹ into the 2025 mix</small></h3><table class="t"><tr><th>Bet</th><th class="n">Budget</th><th class="n">Incremental attendees</th><th class="n">per ₹1L</th></tr>${s.bet_contribution_leave_one_out.map((x) => `<tr><td>${esc(x.bet)}</td><td class="n">${inr(x.budget_inr)}</td><td class="n">+${num(x.incremental_attendees_vs_2025_playbook)}</td><td class="n">${num(x.per_lakh)}</td></tr>`).join('')}</table>
      <div class="note mt assume"><b>Assumptions</b><ul>${s.assumptions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul></div></div></div>
      <div class="card mt"><h3>Calibration from current data</h3><table class="t"><tr><th>Channel</th><th class="n">Spend</th><th class="n">Leads</th><th class="n">Registrations</th><th class="n">Verified visitors</th><th class="n">Lead→Reg</th><th class="n">Show-up</th></tr>${Object.entries(s.calibration_from_current_data.channels).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${inr(v.spend)}</td><td class="n">${num(v.leads)}</td><td class="n">${num(v.registrations)}</td><td class="n">${num(v.verified_visitors)}</td><td class="n">${pct(v.lead_to_reg)}</td><td class="n">${pct(v.show_up)}</td></tr>`).join('')}</table><p class="small muted">Referral k (referred ÷ other registrations) = ${s.calibration_from_current_data.referral_k}; walk-ins ÷ registered visitors = ${s.calibration_from_current_data.walk_in_ratio}. Edit the data and this plan re-calibrates.</p>
      <div class="row"><button class="btn small" data-ask="Walk me through the Pune 2027 plan model: what drives the gap between base and stretch, and which assumption is the riskiest?">✨ Challenge this plan with Copilot</button></div></div></div>`;
  }
  function aPlan() { $('#pl-bud').onchange = (e) => { planBudget = Math.max(100000, Number(e.target.value) || 1000000); render(); }; }

  // ---------------- boot ----------------
  function route() { const h = (location.hash || '#overview').slice(1); page = PAGES[h] ? h : 'overview'; render(); }
  async function boot() {
    try { await S.init(); } catch (e) { $('#page').innerHTML = `<div class="card bad">Failed to load data: ${esc(e.message)}</div>`; return; }
    window.GCCopilot.mount();
    S.on((why) => { if (why === 'saved') { $('#savestate').textContent = (S.persistent ? 'Saved in this browser · ' : 'Not persisted · ') + new Date().toLocaleTimeString(); return; } render(); });
    $('#asof').onchange = (e) => { if (e.target.value) S.setSetting('asOf', e.target.value); };
    $('#asof-latest').onclick = () => S.setSetting('asOf', null);
    $('#open-cp').onclick = () => document.body.classList.add('cp-open'); $('#cp-fab').onclick = () => document.body.classList.add('cp-open');
    window.addEventListener('hashchange', route);
    $('#savestate').textContent = S.persistent ? 'Saved in this browser' : 'Storage unavailable — not persisted';
    route();
  }
  boot();
})();
