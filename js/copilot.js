/* Embedded AI Growth Analyst & Copilot.
 * Gemini (via /api/chat) plans and explains; every number comes from tools that run HERE, in the browser,
 * against the current working data (so edits/imports are reflected immediately). Write actions are only
 * proposed by the model and executed after the user clicks Confirm. */
(function () {
  'use strict';
  const E = window.GCEngine, S = window.GCStore;
  const T = { O: 'OBJECT', S: 'STRING', N: 'NUMBER', I: 'INTEGER', B: 'BOOLEAN', A: 'ARRAY' };
  const asOfP = { as_of_date: { type: T.S, description: 'YYYY-MM-DD snapshot (end of day IST). Omit to use the app\'s selected as-of date.' } };
  const campP = { campaign: { type: T.S, description: 'Campaign id (C01) or name; "unattributed" for walk-ins. Omit for all.' } };

  const TOOLS = [
    { name: 'get_overview', description: 'Headline KPIs vs the target version in effect (identified people, registrations, unique verified external visitors, spend vs budget), phase, full funnel and data-quality summary.', parameters: { type: T.O, properties: { ...asOfP } } },
    { name: 'get_funnel', description: 'Full funnel for all campaigns or one campaign: anonymous platform counts, spend, identified leads, engaged, registered, latest status mix, verified visitors, walk-ins, rates and unit costs. Use from_date for a period (flow) view.', parameters: { type: T.O, properties: { ...asOfP, ...campP, from_date: { type: T.S, description: 'Optional window start YYYY-MM-DD' } } } },
    { name: 'get_campaign_metrics', description: 'One row per campaign with spend, leads, registrations, confirmed, verified visitors, conversion rates, CPL / cost per registration / cost per confirmed / cost per verified visitor, shares. Use from_date for period metrics.', parameters: { type: T.O, properties: { ...asOfP, from_date: { type: T.S, description: 'Optional window start YYYY-MM-DD' } } } },
    { name: 'get_trend', description: 'Time series of one metric by day or week.', parameters: { type: T.O, properties: { metric: { type: T.S, enum: E.SERIES_METRICS }, ...campP, from_date: { type: T.S }, to_date: { type: T.S }, granularity: { type: T.S, enum: ['day', 'week'] }, ...asOfP }, required: ['metric'] } },
    { name: 'compare_periods', description: 'Compare one metric between two date ranges (before vs after a change, this week vs last, March vs February): totals, averages per calendar day and per active day, and % change. Use this instead of averaging trend points yourself.', parameters: { type: T.O, properties: { metric: { type: T.S, enum: E.SERIES_METRICS }, period_a_from: { type: T.S }, period_a_to: { type: T.S }, period_b_from: { type: T.S }, period_b_to: { type: T.S }, ...campP, ...asOfP }, required: ['metric', 'period_a_from', 'period_a_to', 'period_b_from', 'period_b_to'] } },
    { name: 'diagnose_performance', description: 'Stage-by-stage conversion per campaign vs blended, bottleneck stage per campaign, week-over-week changes (last 7 vs previous 7 days) and risk flags.', parameters: { type: T.O, properties: { ...asOfP } } },
    { name: 'get_recommendations', description: 'Rule-based SCALE / CHANGE / STOP / HOLD call per campaign with the thresholds used (configured in the app).', parameters: { type: T.O, properties: { ...asOfP } } },
    { name: 'get_budget_status', description: 'Approved budget in effect, spend, remaining, pacing vs time elapsed, credits, per-campaign spend vs planned budget.', parameters: { type: T.O, properties: { ...asOfP } } },
    { name: 'get_projection', description: 'Pre-event projection of registrations and verified visitors from the 14-day run-rate (uses editable show-up assumption); post-event returns actuals.', parameters: { type: T.O, properties: { ...asOfP, show_up_assumption: { type: T.N, description: '0-1, optional override' } } } },
    { name: 'simulate_budget_shift', description: 'What-if: move budget between campaigns; estimates outcome change with a diminishing-returns model calibrated on each campaign\'s actuals. Output is a model estimate, not data.', parameters: { type: T.O, properties: { moves: { type: T.A, items: { type: T.O, properties: { from_campaign: { type: T.S }, to_campaign: { type: T.S }, amount_inr: { type: T.N } }, required: ['amount_inr'] } }, elasticity: { type: T.N, description: 'default 0.25' }, ...asOfP }, required: ['moves'] } },
    { name: 'query_data', description: 'Simple count / distinct / sum / avg / median / min / max / rate with filters and one group-by over the cleaned tables (duplicates removed, as-of filtered). Tables: person_funnel (one row per external person with registered, came, days_attended, attended_dates, days_to_register, latest_status, interactions …), visits (one row per verified visitor per day), people, interactions, registrations (latest_status, weekday, came, days_since_first_touch), registration_history, checkins (verified_admit, date, weekday, hour), daily_marketing (week, month, weekday), campaigns, targets, tasks. measure "rate" = share of rows where measure_field is 1/true. For joins or anything more complex use run_sql.', parameters: { type: T.O, properties: { table: { type: T.S, enum: Object.keys(E.VIEWS) }, filters: { type: T.A, items: { type: T.O, properties: { field: { type: T.S }, op: { type: T.S, enum: ['=', '!=', '>', '>=', '<', '<=', 'in', 'contains', 'is_null', 'not_null'] }, value: { type: T.S, description: 'Comparison value; numbers as digits; for "in" use comma-separated values' } }, required: ['field', 'op'] } }, group_by: { type: T.A, items: { type: T.S } }, measure: { type: T.S, enum: ['count', 'count_distinct', 'sum', 'avg', 'median', 'min', 'max', 'rate'] }, measure_field: { type: T.S }, sort: { type: T.S, enum: ['desc', 'asc', 'key'] }, limit: { type: T.I }, return_rows: { type: T.B, description: 'include up to 25 sample rows' }, ...asOfP }, required: ['table'] } },
    { name: 'run_sql', description: 'Run ONE read-only SQL SELECT (AlaSQL dialect: JOIN, GROUP BY, HAVING, CASE, COUNT(DISTINCT), MEDIAN, subqueries, LIMIT) over the same cleaned, as-of-filtered tables: person_funnel, visits, people, interactions, registrations, registration_history, checkins, daily_marketing, campaigns, targets, tasks. Use it for questions the other tools do not answer directly: weekday or hour patterns, time from first touch to registration, cohorts, cross-table comparisons. Pick the table carefully: questions about people (who registered, who came, on which days, how fast) → person_funnel (one row per external person; attended_dates lists the days they came, e.g. \'2025-04-13\' alone means day 2 only); attendance by day or hour → visits (verified visitors only); checkins is raw scans incl. denied, pending, staff and test, so only use it for scan questions and filter verified_admit = 1 AND person_type = \'external\' when counting visitors. In registrations and interactions filter person_type = \'external\'. Dates are text \'YYYY-MM-DD\', timestamps \'YYYY-MM-DD HH:MM:SS\' (IST). Do not use reserved words such as avg or count as column aliases.', parameters: { type: T.O, properties: { sql: { type: T.S, description: 'A single SELECT statement' }, ...asOfP }, required: ['sql'] } },
    { name: 'calculate', description: 'Exact arithmetic on numbers you already obtained from tools (e.g. "(2200-2050)/2200*100"). Always use this instead of mental math.', parameters: { type: T.O, properties: { expression: { type: T.S } }, required: ['expression'] } },
    { name: 'list_campaigns', description: 'Campaign records: id, name, channel, audience, owner, status, planned budget, planned dates, notes; plus the list of known owners.', parameters: { type: T.O, properties: {} } },
    { name: 'list_tasks', description: 'Execution tasks with owner, campaign, due date, status, priority, overdue flag (relative to the as-of date).', parameters: { type: T.O, properties: { status: { type: T.S, enum: ['todo', 'doing', 'blocked', 'done'] }, owner: { type: T.S }, ...campP, overdue_only: { type: T.B } } } },
    { name: 'propose_task', description: 'Propose a new trackable task. It is NOT created until the user clicks Confirm in the chat. Use after giving a recommendation the user wants to act on.', parameters: { type: T.O, properties: { title: { type: T.S }, description: { type: T.S }, owner_name: { type: T.S }, ...campP, due_date: { type: T.S, description: 'YYYY-MM-DD' }, priority: { type: T.S, enum: ['P1', 'P2', 'P3'] }, rationale: { type: T.S, description: 'data evidence behind the task' } }, required: ['title', 'rationale'] } },
    { name: 'propose_task_update', description: 'Propose changing an existing task (status, owner, due date, priority). Applied only after user confirmation.', parameters: { type: T.O, properties: { task_id: { type: T.S }, status: { type: T.S, enum: ['todo', 'doing', 'blocked', 'done'] }, owner_name: { type: T.S }, due_date: { type: T.S }, priority: { type: T.S, enum: ['P1', 'P2', 'P3'] }, reason: { type: T.S } }, required: ['task_id', 'reason'] } },
    { name: 'propose_campaign_change', description: 'Propose changing a campaign\'s status (active/paused/stopped), planned budget or owner. Applied only after user confirmation.', parameters: { type: T.O, properties: { ...campP, status: { type: T.S, enum: ['active', 'paused', 'stopped'] }, planned_budget_inr: { type: T.N }, owner_name: { type: T.S }, reason: { type: T.S } }, required: ['campaign', 'reason'] } },
    { name: 'get_data_dictionary', description: 'Tables, metric definitions, attribution rules and what the data does NOT contain. Use when unsure whether data can answer a question.', parameters: { type: T.O, properties: {} } },
    { name: 'get_pune_plan', description: 'The Pune 2027 festival plan model, calibrated live on the current per-campaign actuals: floor / commit / stretch attendees with the full funnel (reach, leads, registrations, gates), conversion rates, ₹ per lead / registration / attendee, budget by channel and by bet, leave-one-out bet contributions, venue cap and assumptions. MODEL ESTIMATE, not observed data.', parameters: { type: T.O, properties: { budget_inr: { type: T.N, description: 'optional total marketing budget, default 1000000' }, include_budget_curve: { type: T.B, description: 'add outcomes at ₹2.5L–₹20L and where each case hits the venue cap' } } } },
    { name: 'get_bet_gates', description: 'The five Pune 2027 bets with their test, gate timing, metric, scale / fix / kill rule, early signal, biggest risk, the latest reading the team entered (sample readings are flagged) and the resulting call and next action.', parameters: { type: T.O, properties: {} } },
  ];

  // Gemini rejects OBJECT schemas with no properties: omit parameters for no-argument tools
  TOOLS.forEach((t) => { if (t.parameters && (!t.parameters.properties || !Object.keys(t.parameters.properties).length)) delete t.parameters; });
  const pending = {}; let pseq = 0;
  const asOfOf = (a) => (a && a.as_of_date) || S.asOf();
  function ownerByName(name) { if (!name) return null; const C = S.C; const hit = Object.entries(C.owners).find(([, n]) => n.toLowerCase() === String(name).toLowerCase()) || Object.entries(C.owners).find(([, n]) => n.toLowerCase().includes(String(name).toLowerCase())); return hit ? { owner_id: hit[0], owner_name: hit[1] } : null; }

  let sqlReady = null;
  function loadSql() {
    if (window.alasql) return Promise.resolve();
    if (!sqlReady) sqlReady = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'vendor/alasql.min.js'; sc.onload = () => res(); sc.onerror = () => { sqlReady = null; rej(new Error('Could not load the SQL engine')); }; document.head.appendChild(sc); });
    return sqlReady;
  }
  async function exec(name, a = {}) {
    const db = S.db; const th = S.settings.thresholds;
    switch (name) {
      case 'get_overview': { const o = E.overview(db, { asOf: asOfOf(a) }); return o; }
      case 'get_funnel': return E.funnel(db, { asOf: asOfOf(a), campaign: a.campaign, from: a.from_date });
      case 'get_campaign_metrics': return E.campaignMetrics(db, { asOf: asOfOf(a), from: a.from_date });
      case 'get_trend': { const r = E.series(db, { metric: a.metric, campaign: a.campaign, from: a.from_date, to: a.to_date, granularity: a.granularity, asOf: asOfOf(a) }); const pk = r.points.reduce((m, x) => (!m || x.value > m.value ? x : m), null); r.summary = { periods: r.points.length, mean_per_period: r.points.length ? Math.round((r.total / r.points.length) * 100) / 100 : null, peak: pk }; if (r.points.length > 60) { r.points = r.points.filter((p) => p.value !== 0).slice(-60); r.note = (r.note || '') + ' Zero-value days omitted; showing the last 60 non-zero periods.'; } return r; }
      case 'compare_periods': return E.comparePeriods(db, { metric: a.metric, a_from: a.period_a_from, a_to: a.period_a_to, b_from: a.period_b_from, b_to: a.period_b_to, campaign: a.campaign, asOf: asOfOf(a) });
      case 'diagnose_performance': return E.diagnose(db, { asOf: asOfOf(a), thresholds: th });
      case 'get_recommendations': return E.recommend(db, { asOf: asOfOf(a), thresholds: th });
      case 'get_budget_status': return E.budget(db, { asOf: asOfOf(a) });
      case 'get_projection': return E.projection(db, { asOf: asOfOf(a), show_up_assumption: a.show_up_assumption ?? S.settings.show_up_assumption, walk_in_assumption: S.settings.walk_in_assumption });
      case 'simulate_budget_shift': return E.scenario(db, { asOf: asOfOf(a), moves: a.moves, elasticity: a.elasticity ?? S.settings.elasticity });
      case 'query_data': {
        const filters = (a.filters || []).map((f) => { let v = f.value; if (['>', '>=', '<', '<='].includes(f.op) && v !== undefined && v !== '' && !isNaN(Number(v)) && !/^\d{4}-\d{2}/.test(v)) v = Number(v); return { field: f.field, op: f.op, value: v }; });
        return E.query(db, { table: a.table, filters, group_by: a.group_by, measure: a.measure, measure_field: a.measure_field, sort: a.sort, limit: a.limit, return_rows: a.return_rows, as_of: asOfOf(a) });
      }
      case 'run_sql': { await loadSql(); return E.runSql(db, { sql: a.sql, as_of: asOfOf(a), limit: a.limit }); }
      case 'calculate': return { expression: a.expression, result: calc(a.expression) };
      case 'list_campaigns': return { campaigns: S.C.campaigns.map((c) => ({ campaign_id: c.campaign_id, campaign_name: c.campaign_name, channel: c.channel, target_audience: c.target_audience, owner: c.owner_name, status: c.status || 'active', planned_budget_inr: c.planned_budget_inr ?? null, planned_start: c.planned_start_at, planned_end: c.planned_end_at, notes: c.notes || null })), owners: S.C.owners };
      case 'list_tasks': {
        let ts = (db.tasks || []).slice(); const asOf = S.asOf();
        if (a.status) ts = ts.filter((t) => t.status === a.status);
        if (a.owner) ts = ts.filter((t) => (t.owner_name || '').toLowerCase().includes(String(a.owner).toLowerCase()));
        if (a.campaign) { const set = E.resolveCampaigns(S.C, a.campaign); ts = ts.filter((t) => set.has(t.campaign_id || null)); }
        ts = ts.map((t) => ({ ...t, campaign_name: t.campaign_id ? E.campaignName(S.C, t.campaign_id) : null, overdue: !!(t.due_date && t.status !== 'done' && t.due_date < asOf) }));
        if (a.overdue_only) ts = ts.filter((t) => t.overdue);
        return { as_of: asOf, count: ts.length, tasks: ts.slice(0, 40) };
      }
      case 'propose_task': {
        if (a.campaign) E.resolveCampaigns(S.C, a.campaign); // validate
        const own = a.owner_name ? ownerByName(a.owner_name) : null;
        const id = 'P' + (++pseq); pending[id] = { kind: 'task', args: { ...a, owner_name: own ? own.owner_name : a.owner_name || null } };
        return { status: 'awaiting_user_confirmation', proposal_id: id, note: 'Shown to the user as a card with Confirm / Reject. Do not claim it was created. In your reply, first answer the user\'s question in full with the evidence (for example each scale / change / cut call with its numbers), then add one line asking them to confirm the cards.', owner_matched: own ? own.owner_name : (a.owner_name ? 'no known owner matched; will be stored as typed' : 'unassigned') };
      }
      case 'propose_task_update': {
        const t = (db.tasks || []).find((x) => x.task_id === a.task_id); if (!t) throw new Error('No task with id ' + a.task_id);
        const id = 'P' + (++pseq); pending[id] = { kind: 'task_update', args: a, before: { status: t.status, owner_name: t.owner_name, due_date: t.due_date, priority: t.priority, title: t.title } };
        return { status: 'awaiting_user_confirmation', proposal_id: id };
      }
      case 'propose_campaign_change': {
        const set = E.resolveCampaigns(S.C, a.campaign); const cid = [...set][0]; const c = S.C.campaignById[cid];
        const same = (!a.status || a.status === (c.status || 'active')) && (a.planned_budget_inr === undefined || a.planned_budget_inr === null || Number(a.planned_budget_inr) === Number(c.planned_budget_inr)) && (!a.owner_name || (ownerByName(a.owner_name) || {}).owner_name === c.owner_name);
        if (same) throw new Error(`No change to propose: ${c.campaign_name} is already ${c.status || 'active'} with those settings. To scale a campaign, propose a higher planned_budget_inr or a task instead.`);
        const id = 'P' + (++pseq); pending[id] = { kind: 'campaign', args: { ...a, campaign_id: cid }, before: { status: c.status || 'active', planned_budget_inr: c.planned_budget_inr ?? null, owner: c.owner_name, name: c.campaign_name } };
        return { status: 'awaiting_user_confirmation', proposal_id: id };
      }
      case 'get_data_dictionary': return Object.assign({}, E.DATA_DICTIONARY, { campaigns: S.C.campaigns.map((c) => `${c.campaign_id} ${c.campaign_name}`), date_range: [S.C.historyStart, S.C.defaultAsOf], event: [S.C.ev.event_starts_at, S.C.ev.event_ends_at] });
      case 'get_pune_plan': { if (!window.GCPlan) return { error: 'plan model unavailable' }; const out = window.GCPlan.summary(a.budget_inr || 1000000); if (a.include_budget_curve) out.budget_curve = window.GCPlan.curve(); return out; }
      case 'get_bet_gates': return window.GCPlan ? window.GCPlan.gates(S.db.bet_readings) : { error: 'plan model unavailable' };
      default: throw new Error('Unknown tool ' + name);
    }
  }

  /** Safe arithmetic: numbers, + - * / ^ % ( ) and min/max/round/abs/sqrt. */
  function calc(expr) {
    const src = String(expr).replace(/,/g, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/₹/g, '');
    if (!/^[\d\s.+\-*/%^()a-z]*$/i.test(src)) throw new Error('Only numbers and + - * / ^ % ( ) min max round abs sqrt are allowed');
    const words = (src.match(/[a-z]+/gi) || []).filter((w) => !['min', 'max', 'round', 'abs', 'sqrt'].includes(w.toLowerCase()));
    if (words.length) throw new Error('Unknown identifier: ' + words[0]);
    // eslint-disable-next-line no-new-func
    const v = Function('min', 'max', 'round', 'abs', 'sqrt', '"use strict"; return (' + src.replace(/\^/g, '**') + ');')(Math.min, Math.max, (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, Math.abs, Math.sqrt);
    if (typeof v !== 'number' || !isFinite(v)) throw new Error('Result is not a finite number');
    return Math.round(v * 1e6) / 1e6;
  }

  function systemPrompt() {
    const C = S.C; const asOf = S.asOf(); const t = E.targetsAsOf(S.db, asOf);
    return `You are the analyst inside "Turnout", the growth desk for an attendee-growth campaign (goal: the most unique, verified external people through the festival gates).
Context right now:
- Dataset: ${S.db.meta && S.db.meta.source} — event "${C.ev.event_name}" ${C.ev.event_starts_at} → ${C.ev.event_ends_at} (IST). History ${C.historyStart} → ${C.defaultAsOf}.
- The user's selected as-of date is ${asOf} (end of day IST). Use it unless the user names another date. Target version in effect: ${t ? `${t.target_version} (identified ${t.identified_external_people_goal}, registrations ${t.registration_goal}, unique verified visitors ${t.unique_external_visitors_goal}, budget ₹${t.marketing_budget_inr})` : 'none yet'}.
- Campaigns: ${C.campaigns.map((c) => `${c.campaign_id} ${c.campaign_name} [${c.status || 'active'}, owner ${c.owner_name}]`).join('; ')}.
- Owners: ${Object.values(C.owners).join(', ')}.
- Also in the app: the Pune 2027 festival plan (get_pune_plan, a model calibrated on this data) and its five bet gates with readings the team enters (get_bet_gates). Both are plans and models, not observed data. The Pune bets are not 2025 campaigns: never map them to campaign ids. If a gate reading has sample_reading = true, say it is a simulated sample, not a real result.
Rules:
1. Every number you state must come from a tool result in this conversation. Never estimate from general knowledge. Use 'calculate' for any arithmetic (differences, %, ratios, sums) — do not do mental math. Never work out weekdays, durations, overlaps, sums, averages or % changes in your head from dates, trend points or sample rows: use compare_periods for before/after questions, run_sql or query_data for counts, and calculate for any other arithmetic.
1b. Tool choice: the specific tools (get_overview, get_funnel, get_campaign_metrics, diagnose_performance, get_recommendations, get_budget_status, get_projection) apply the official counting rules, so use them for standard KPIs. "Are we on track?" before the event means get_projection (projected visitors vs the goal, labelled as a projection) plus the pace from get_budget_status. For anything else use run_sql (or query_data for a simple count/group-by). If a query errors, read the error, fix the SQL and retry once or twice before giving up.
2. Data can change at any time (users edit/import data). Re-run tools for each new question instead of reusing old numbers.
3. Separate EVIDENCE (observed data) from ASSUMPTIONS/MODEL ESTIMATES (projection, simulate_budget_shift, get_pune_plan, editable thresholds). Label them explicitly.
4. If the data cannot answer (e.g. demographics, college names, revenue/ticket price, satisfaction, reasons for no-shows, unique reach, creative-level data) say so plainly, name what is missing, and offer the closest answer the data does support. Before saying a field or link is missing, check get_data_dictionary: person_id joins people, interactions, registrations, history and check-ins, and many derived fields already exist. Never invent fields or values. If a result rests on a small sample (under ~30 people or ₹5,000), say the evidence is thin.
5. Attribution: leads = first-touch campaign; registrations = acquisition campaign; visitors = check-in campaign (empty = walk-in). Visitors = distinct external people with admitted+verified check-ins. Reach/impressions are not unique people.
6. When diagnosing, name the stage and the size of the gap vs blended; when recommending, say SCALE / CHANGE / STOP with the threshold and the evidence, plus the trade-off or risk.
7. Actions: you cannot change data directly. When the user asks you to create/assign/update tasks or change a campaign, CALL propose_task / propose_task_update / propose_campaign_change right away (one call per action, with owner, campaign, due date, priority and data-backed rationale) — the Confirm card IS the permission step, so do not ask "shall I proceed?" in text. Still answer the question in full first (the calls, the numbers behind them), then add one line asking the user to review and confirm the cards. Only say something was created/changed if a later [app note] says the user confirmed it. Default due dates to a few days after the as-of date.
8. Voice: write like a sharp growth analyst replying in Slack to a busy PM. First sentence = the answer, with the key number. Then at most 3 short bullets or one compact table of evidence (numbers, dates, which tool). Then, when there is a useful action, one line starting "Next:" with the single action you'd take (skip it for plain lookups; never write "Next: none"). No headings, no bold section titles, no preamble ("Based on the data", "Great question", "Here is"), no emojis, no closing offers ("Let me know", "Would you like"). Use ₹ with Indian digit grouping. Say "people" or "visitors", not "verified external visitors", unless precision matters. Mention the as-of date once when quoting a snapshot.
9. Label anything that is not observed data in plain words, e.g. "(model estimate)" or "(projection, assumes 69% show-up)".`;
  }

  // ---------------- UI ----------------
  let convo = []; let busy = false; let status = { configured: null }; let lastRev = null;
  const $ = (s) => document.querySelector(s);
  function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function md(text) {
    const lines = esc(text).split('\n'); let html = ''; let inList = false; let tbl = [];
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
    const flushTbl = () => { if (!tbl.length) return; html += '<table class="mdt">' + tbl.map((r, i) => '<tr>' + r.replace(/^\||\|$/g, '').split('|').map((c) => (i === 0 ? `<th>${inline(c.trim())}</th>` : `<td>${inline(c.trim())}</td>`)).join('') + '</tr>').join('') + '</table>'; tbl = []; };
    for (const l of lines) {
      if (/^\s*\|.*\|\s*$/.test(l)) { if (inList) { html += '</ul>'; inList = false; } if (!/^[\s|:-]+$/.test(l)) tbl.push(l.trim()); continue; } else flushTbl();
      const m = l.match(/^\s*(?:[-*•]|\d+\.)\s+(.*)$/);
      if (m) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(m[1])}</li>`; continue; }
      if (inList) { html += '</ul>'; inList = false; }
      const h = l.match(/^#{1,4}\s+(.*)$/); if (h) { html += `<div class="mdh">${inline(h[1])}</div>`; continue; }
      if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
    flushTbl(); if (inList) html += '</ul>';
    return html;
  }
  function addMsg(role, html, cls = '') { const d = document.createElement('div'); d.className = `msg ${role} ${cls}`; d.innerHTML = html; $('#cp-log').appendChild(d); $('#cp-log').scrollTop = 1e9; return d; }
  function summarize(result) { const s = JSON.stringify(result); return s.length > 220 ? s.slice(0, 220) + '…' : s; }
  function traceChip(container, name, args, result) {
    const d = document.createElement('details'); d.className = 'trace' + (result && result.error ? ' err' : '');
    d.innerHTML = `<summary>${esc(name)}(${esc(Object.entries(args || {}).map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`).join(', ').slice(0, 110))})</summary><pre>${esc(JSON.stringify(result, null, 1).slice(0, 4000))}</pre>`;
    container.appendChild(d);
  }
  function proposalCard(id, container) {
    const p = pending[id]; if (!p) return;
    const a = p.args; let body = '';
    if (p.kind === 'task') body = `<b>New task</b><br> ${esc(a.title)}<br><span class="muted">Owner:</span> ${esc(a.owner_name || 'unassigned')} · <span class="muted">Campaign:</span> ${esc(a.campaign ? E.campaignName(S.C, [...E.resolveCampaigns(S.C, a.campaign)][0]) : '—')} · <span class="muted">Due:</span> ${esc(a.due_date || '—')} · ${esc(a.priority || 'P2')}<br><span class="muted">Why:</span> ${esc(a.rationale || '')}`;
    if (p.kind === 'task_update') body = `<b>Update task ${esc(a.task_id)}</b> "${esc(p.before.title)}"<br>${['status', 'owner_name', 'due_date', 'priority'].filter((k) => a[k]).map((k) => `${k}: ${esc(p.before[k])} → <b>${esc(a[k])}</b>`).join('<br>')}<br><span class="muted">Why:</span> ${esc(a.reason)}`;
    if (p.kind === 'campaign') body = `<b>Change campaign ${esc(p.before.name)}</b><br>${a.status ? `status: ${esc(p.before.status)} → <b>${esc(a.status)}</b><br>` : ''}${a.planned_budget_inr !== undefined && a.planned_budget_inr !== null ? `planned budget: ${esc(p.before.planned_budget_inr ?? '—')} → <b>₹${esc(a.planned_budget_inr)}</b><br>` : ''}${a.owner_name ? `owner: ${esc(p.before.owner)} → <b>${esc(a.owner_name)}</b><br>` : ''}<span class="muted">Why:</span> ${esc(a.reason)}`;
    const card = document.createElement('div'); card.className = 'pcard'; (container || $('#cp-log')).appendChild(card); card.innerHTML = (`<div class="proposal"><div class="ptitle">Draft · needs your OK</div>${body}<div class="pbtn"><button class="btn primary" data-act="ok">Confirm</button><button class="btn" data-act="no">Reject</button></div></div>`);
    card.querySelector('[data-act=ok]').onclick = () => decide(id, true, card);
    card.querySelector('[data-act=no]').onclick = () => decide(id, false, card);
  }
  function decide(id, ok, card) {
    const p = pending[id]; if (!p) return; delete pending[id];
    let note;
    try {
      if (!ok) note = `User REJECTED proposal ${id}.`;
      else if (p.kind === 'task') { const a = p.args; const own = ownerByName(a.owner_name); const t = S.addTask({ title: a.title, description: [a.description, a.rationale ? 'Evidence: ' + a.rationale : ''].filter(Boolean).join('\n'), owner_name: own ? own.owner_name : a.owner_name || null, campaign_id: a.campaign || null, due_date: a.due_date || null, priority: a.priority || 'P2' }, 'copilot'); note = `User CONFIRMED proposal ${id}: task ${t.task_id} created.`; }
      else if (p.kind === 'task_update') { const a = p.args; const patch = {}; ['status', 'owner_name', 'due_date', 'priority'].forEach((k) => { if (a[k]) patch[k] = a[k]; }); S.updateTask(a.task_id, patch, 'copilot'); note = `User CONFIRMED proposal ${id}: task ${a.task_id} updated.`; }
      else if (p.kind === 'campaign') { const a = p.args; const patch = {}; if (a.status) patch.status = a.status; if (a.planned_budget_inr !== undefined && a.planned_budget_inr !== null) patch.planned_budget_inr = a.planned_budget_inr; if (a.owner_name) { const own = ownerByName(a.owner_name); if (own) Object.assign(patch, own); } S.updateCampaign(a.campaign_id, patch, 'copilot'); note = `User CONFIRMED proposal ${id}: campaign ${a.campaign_id} updated (${JSON.stringify(patch)}).`; }
    } catch (e) { note = `Proposal ${id} failed: ${e.message}`; }
    card.querySelector('.pbtn').innerHTML = `<span class="${ok ? 'ok' : 'muted'} small">${ok ? '✓ Done. ' : 'Rejected. '}${esc(note.replace(/^User (CONFIRMED|REJECTED) proposal P\d+:?\s*/, '').replace(/\.$/, ''))}</span>`;
    convo.push({ role: 'user', parts: [{ text: `[app note] ${note}` }] });
  }

  async function checkStatus() {
    try { const r = await fetch('api/chat', { method: 'GET' }); status = r.ok ? await r.json() : { configured: false, error: `HTTP ${r.status}` }; }
    catch (e) { status = { configured: false, error: 'API not reachable (open the deployed site, not the file).' }; }
    const el = $('#cp-status');
    if (el) el.innerHTML = status.configured ? '<span class="dot ok"></span>Live data · Gemini Flash-Lite · tools run in your browser' : `<span class="dot bad"></span>Offline: ${esc(status.error || 'GEMINI_API_KEY is not set on the server')}`;
  }

  async function ask(text) {
    if (busy || !text.trim()) return; busy = true; $('#cp-send').disabled = true;
    addMsg('user', esc(text));
    const rev = S.db.__rev; let sent = text;
    if (lastRev !== null && rev !== lastRev) sent = `[app note] The working data or settings changed since your last answer (as-of now ${S.asOf()}); earlier tool results may be stale — re-run tools.\n\n${text}`;
    else if (convo.length) sent = `${text}\n\n[app note] Re-run the relevant tools for this question; do not reuse numbers from earlier turns.`;
    lastRev = rev;
    convo.push({ role: 'user', parts: [{ text: sent }] });
    const box = addMsg('bot', '<div class="traces"></div><div class="thinking">Working through the numbers</div>');
    const traces = box.querySelector('.traces'); let drafted = 0; let expanded = false;
    try {
      for (let step = 0; step < 10; step++) {
        let resp, j;
        for (let attempt = 0; attempt < 2; attempt++) {
          resp = await fetch('api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: trimmed(), systemInstruction: systemPrompt(), functionDeclarations: TOOLS }) });
          const raw = await resp.text(); try { j = JSON.parse(raw); } catch { j = { error: resp.status === 504 ? 'The AI request timed out' : `Unexpected server response (HTTP ${resp.status})` }; }
          if (j.attempts && j.attempts.length) console.info('[copilot] model attempts', j.attempts);
          if (resp.ok) break;
          if (![429, 500, 502, 503, 504].includes(resp.status) || attempt === 1) throw new Error(j.error || `HTTP ${resp.status}`);
          const th = box.querySelector('.thinking'); if (th) th.textContent = 'Gemini is busy, retrying';
          await new Promise((r) => setTimeout(r, 2500));
        }
        const th0 = box.querySelector('.thinking'); if (th0) th0.textContent = 'Working through the numbers';
        const content = j.content; if (!content.role) content.role = 'model';
        convo.push(content);
        const calls = (content.parts || []).filter((p) => p.functionCall);
        if (!calls.length) {
          const txt = (content.parts || []).filter((p) => p.text && !p.thought).map((p) => p.text).join('\n').trim();
          if (drafted && !expanded && txt.length < 240 && step < 9) {
            expanded = true;
            convo.push({ role: 'user', parts: [{ text: '[app note] The user can see the draft cards. Now give the full answer to their question in your normal voice: each call (scale / change / cut or similar) with the numbers behind it, then one line asking them to confirm the cards. Do not draft anything new.' }] });
            continue;
          }
          box.querySelector('.thinking').remove();
          const div = document.createElement('div'); div.className = 'answer'; div.innerHTML = md(txt || '(no answer)'); box.appendChild(div);
          const meta = document.createElement('div'); meta.className = 'meta'; const nCalc = traces.querySelectorAll('details').length; meta.textContent = `${nCalc} calculation${nCalc === 1 ? '' : 's'} · as of ${S.asOf()} · ${j.model}`; box.appendChild(meta);
          break;
        }
        const responses = [];
        for (const p of calls) {
          const { name, args, id } = p.functionCall; let result;
          try { result = await exec(name, args || {}); } catch (e) { result = { error: e.message }; }
          traceChip(traces, name, args, result);
          let payload = result; const s = JSON.stringify(result); if (s.length > 14000) payload = { truncated: true, preview: s.slice(0, 14000) };
          const fr = { name, response: { result: payload } }; if (id) fr.id = id;
          responses.push({ functionResponse: fr });
          if (result && result.status === 'awaiting_user_confirmation') { drafted++; proposalCard(result.proposal_id, traces); }
        }
        convo.push({ role: 'user', parts: responses });
        $('#cp-log').scrollTop = 1e9;
        if (step === 9) { box.querySelector('.thinking').textContent = 'Stopped after 10 tool rounds — try a narrower question.'; }
      }
    } catch (e) {
      const th = box.querySelector('.thinking'); if (th) th.remove();
      const d = document.createElement('div'); d.className = 'answer err'; d.textContent = 'Copilot error: ' + e.message; box.appendChild(d);
      // drop the dangling turn so the conversation stays valid
      while (convo.length && convo[convo.length - 1].role !== 'user') convo.pop();
      if (convo.length && convo[convo.length - 1].parts.some((p) => p.functionResponse)) convo.pop();
    } finally { busy = false; $('#cp-send').disabled = false; $('#cp-log').scrollTop = 1e9; }
  }
  function trimmed() {
    // keep the conversation small: last ~24 turns, never starting on a function response
    let c = convo.slice(-24);
    while (c.length && (c[0].role !== 'user' || c[0].parts.some((p) => p.functionResponse))) c = c.slice(1);
    return c;
  }

  const SUGGESTIONS = [
    'Where are we against the goals, and what is the biggest gap?',
    'What should we scale, change or cut? Create tasks for the top two.',
    'Which campaign loses the most people, and at which step?',
    'If we move ₹20,000 from Paid Social to Student Referrals, what happens?',
    'Which colleges sent the most people?',
  ];
  function mount() {
    const el = document.getElementById('copilot');
    el.innerHTML = `<div class="cp-head"><div><div class="h">Analyst</div><div class="s" id="cp-status">checking the connection…</div></div><div><button class="btn ghost small" id="cp-new" title="Start a new conversation">New thread</button><button class="btn ghost small" id="cp-close" title="Close (Esc)">✕</button></div></div>
      <div id="cp-log"><div class="msg bot intro"><p>Ask anything about the campaign. I answer from the live numbers in this app, as of the date in the header. Every figure comes from a calculation you can open (the <span class="mono" style="color:var(--accent)">ƒ</span> lines), and I'll say so when the data can't answer.</p><p class="muted small">I can also draft tasks and campaign changes. Nothing is saved until you confirm.</p><div class="sugg">${SUGGESTIONS.map((q) => `<button class="chip-q">${esc(q)}</button>`).join('')}</div></div></div>
      <form id="cp-form"><textarea id="cp-in" rows="2" placeholder="e.g. Which campaign should we cut first, and what happens to turnout?"></textarea><button class="btn primary" id="cp-send">Send</button></form>`;
    el.querySelectorAll('.sugg .chip-q').forEach((b) => { b.onclick = () => ask(b.textContent); });
    $('#cp-form').onsubmit = (e) => { e.preventDefault(); const v = $('#cp-in').value; $('#cp-in').value = ''; ask(v); };
    $('#cp-in').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#cp-form').requestSubmit(); } });
    $('#cp-close').onclick = () => document.body.classList.remove('cp-open');
    $('#cp-new').onclick = () => { convo = []; lastRev = null; $('#cp-log').querySelectorAll('.msg:not(.intro)').forEach((m) => m.remove()); };
    checkStatus();
    setTimeout(() => { loadSql().catch(() => {}); }, 4000);
  }
  window.GCCopilot = { mount, ask, exec, TOOLS, calc, systemPrompt, open: (q) => { document.body.classList.add('cp-open'); if (q) ask(q); } };
})();
