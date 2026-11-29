// Regression tests: engine numbers were cross-checked against an independent pandas implementation.
// Run: node tools/test-engine.cjs
const E = require('../js/engine.js'); const P = require('../js/plan.js'); const db = require('../data/seed.json');
let fail = 0; const eq = (name, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp); if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${JSON.stringify(got)}${ok ? '' : ' expected ' + JSON.stringify(exp)}`); };
const snap = (d) => { const f = E.funnel(db, { asOf: d }); return [f.spend_inr, f.identified_external_people, f.registered_external_people, f.latest_registration_status.confirmed, f.latest_registration_status.cancelled, f.verified_external_visitors]; };
eq('snapshot 2025-01-31', snap('2025-01-31'), [10950, 211, 96, 55, 5, 0]);
eq('snapshot 2025-03-14', snap('2025-03-14'), [189575, 2329, 1506, 1255, 106, 0]);
eq('snapshot 2025-04-12 (day 1)', snap('2025-04-12'), [276500, 3580, 2800, 2500, 183, 1430]);
eq('final 2025-04-20', snap('2025-04-20'), [274000, 3625, 2800, 2500, 183, 2050]);
eq('target version switches on 15 Mar', [E.targetsAsOf(db, '2025-03-14').target_version, E.targetsAsOf(db, '2025-03-15').target_version], ['Attendee launch plan', 'Attendee revised plan']);
eq('duplicates ignored', E.dataQuality(db).duplicate_rows_removed_total, 26);
const cm = E.campaignMetrics(db, {}); eq('Paid Social cost/visitor', cm.campaigns.find((r) => r.campaign_id === 'C02').cost_per_verified_visitor, 273.53);
eq('walk-ins', E.funnel(db, {}).walk_in_visitors_no_registration, 125);
eq('query distinct visitors on both days', E.query(db, { table: 'checkins', filters: [{ field: 'result', op: '=', value: 'admitted' }, { field: 'verification', op: '=', value: 'verified' }, { field: 'person_type', op: '=', value: 'external' }], group_by: ['date'], measure: 'count_distinct', measure_field: 'person_id', sort: 'key' }).groups.map((g) => g.value), [1430, 1345]);
const s = P.summary(1000000, db); eq('plan floor/base/stretch', [s.floor_2025_playbook.verified_attendees, s.base_case_with_bets.verified_attendees, s.stretch_upside.verified_attendees], [5413, 8470, 11889]);
// changed data must flow through
const db2 = JSON.parse(JSON.stringify(db)); db2.daily.push({ activity_id: 'AD-TEST', activity_date: '2025-04-01', campaign_id: 'C05', marketing_spend_inr: 10000, impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0 }); db2.__rev = 99;
eq('edit flows into spend', E.funnel(db2, { campaign: 'C05' }).spend_inr, 29000);
// person-level views and SQL (cross-checked with pandas: 2,800 registered, 1,925 came, 725 both days, 620 day 2 only, mean 6.955 days to register)
const sq = (sql) => E.runSql(db, { sql }).rows;
eq('SQL: registered and came', sq("SELECT COUNT(*) AS regs, SUM(came) AS came FROM person_funnel WHERE registered = 1")[0], { regs: 2800, came: 1925 });
eq('SQL: days attended split', sq('SELECT days_attended AS d, COUNT(*) AS n FROM person_funnel GROUP BY days_attended ORDER BY d').map((r) => r.n), [1575, 1325, 725]);
eq('SQL: came on day 2 only', sq("SELECT COUNT(*) AS n FROM person_funnel WHERE attended_dates = '2025-04-13'")[0].n, 620);
eq('SQL: mean days first touch to registration', Math.round(sq('SELECT AVG(days_to_register) AS a FROM person_funnel WHERE registered = 1')[0].a * 100) / 100, 6.96);
eq('SQL: busiest registration weekday', sq("SELECT weekday, COUNT(*) AS n FROM registrations WHERE person_type = 'external' GROUP BY weekday ORDER BY n DESC")[0], { weekday: 'Saturday', n: 441 });
eq('SQL: as-of filter applies', sq('SELECT COUNT(*) AS n FROM person_funnel')[0].n, 3625);
eq('SQL as of 31 Jan', E.runSql(db, { sql: 'SELECT COUNT(*) AS n FROM person_funnel', as_of: '2025-01-31' }).rows[0].n, 211);
let blocked = 0; ['DROP TABLE people', "SELECT * FROM CSV('x')", 'SELECT 1; DELETE FROM tasks', 'SELECT * INTO XLSX("a") FROM people'].forEach((q) => { try { E.runSql(db, { sql: q }); } catch (e) { blocked++; } });
eq('SQL: writes, files and multiple statements blocked', blocked, 4);
eq('query_data rate: show-up of registrants', E.query(db, { table: 'person_funnel', filters: [{ field: 'registered', op: '=', value: '1' }], measure: 'rate', measure_field: 'came' }).value, 0.6875);
eq('SQL visits view: per day and day-2-only', [sq('SELECT date, COUNT(*) AS n FROM visits GROUP BY date ORDER BY date').map((r) => r.n), sq("SELECT COUNT(*) AS n FROM visits WHERE date = '2025-04-13' AND person_id NOT IN (SELECT person_id FROM visits WHERE date = '2025-04-12')")[0].n], [[1430, 1345], 620]);
const cp = E.comparePeriods(db, { metric: 'new_registrations', a_from: '2025-03-01', a_to: '2025-03-14', b_from: '2025-03-15', b_to: '2025-03-31' }); eq('compare periods: registrations before/after 15 Mar', [cp.period_a.total, cp.period_b.total, cp.period_a.per_calendar_day, cp.period_b.per_calendar_day, cp.change_per_calendar_day_pct], [392, 831, 28, 48.88, 0.7457]);
const cp2 = E.comparePeriods(db, { metric: 'new_registrations', a_from: '2025-01-15', a_to: '2025-03-14', b_from: '2025-03-15', b_to: '2025-04-20' }); eq('compare periods: window cut at the last registration day', [cp2.period_b.to, cp2.period_b.per_calendar_day], ['2025-04-10', 47.93]);
console.log(fail ? `${fail} FAILED` : 'ALL PASS'); process.exit(fail ? 1 : 0);
