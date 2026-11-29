# CampusFest Growth Center: RISA Labs Growth APM assignment

**Candidate:** Nachiket Mendki, IDD Bio-Chemical Engineering, IIT (BHU) Varanasi
**Challenge chosen:** A, Attendee Growth (maximise people who actually attend). **City:** Pune.

| Deliverable | Where |
|---|---|
| 3-slide strategy (PDF) | Submitted separately as a PDF; the live deck was built in Claude Slides |
| Working product (dashboard + campaign/task manager + AI copilot) | **Live app: <https://risa-growth-center-five.vercel.app>** · code: <https://github.com/nachiketmendki7-dotcom/risa-growth-center> |
| README (this file) | Research, assumptions, calculations, data sources, prioritisation, setup, tools, limitations |

---

## 1. Decisions in one minute

* **Challenge A (attendee growth).** The attendee dataset contains spend, budget, person-level registrations, status history and verified check-ins. That lets the product answer the questions a growth team actually acts on: cost per *verified* attendee, show-up rate, and where to move budget. It also maps directly to the JD (funnels, experiments, conversion).
* **Pune.**
  * It is a Tier-1 city: Pune was upgraded to HRA class "X" (the Tier-1 band) on the basis of Census 2011, effective 2015 ([Deccan Herald](https://www.deccanherald.com/india/central-staff-get-more-allowance-2131635), [GConnect/MoF order](https://www.gconnect.in/orders-in-brief/allowance-orders-in-brief/30-hra-for-ahmadabad-and-pune.html)).
  * It is one of India's densest student cities: SPPU lists 705 affiliated colleges ([SPPU](https://beta.unipune.ac.in/university_files/about_university.htm)), with total enrolment of about 6.65 lakh ([Collegedunia](https://www.collegedunia.com/university/25732-amity-university-patna)).
  * It has a large second audience: an IT/ITES workforce of about 5.5 lakh ([KPMG, Jun 2026](https://assets.kpmg.com/content/dam/kpmgsites/in/pdf/2026/06/pune-a-strong-growth-frontier-for-global-capability-centers-in-india.pdf)).
  * Demand for fests is proven: COEP's MindSpark '26 drew 32,000+ visitors and 9,000+ registrations ([Punekar News](https://www.punekarnews.in/?p=246897)).
  * There is a venue at the right scale: Mahalakshmi Lawns on Nagar Road is listed for 300–15,000 guests ([VenueLook](https://www.venuelook.com/musical-concert-venues-in-pune/locality/nagar-road)).
* **Target:** commit to **8,500** unique verified external attendees (base case), aim for **11,900 ≈ 12,000** (stretch). The floor is **5,400**, if none of the new bets work. The venue ceiling is **~13,300** unique visitors.

## 2. What the 2025 data says (sourced facts, computed by the app's engine)

The engine applies the dataset's own rules:

* Duplicate import rows are counted once (26 found: 2 daily-marketing rows, 4 status versions, 20 check-ins).
* For each registration, the latest status version on or before the selected date wins.
* A visitor is a distinct **external** person with an **admitted + verified** check-in. Staff, internal and test people, denied check-ins and pending/unverified records are excluded.
* Nothing that happens after the selected as-of date is counted ("no leakage").

Every snapshot was cross-checked against an independent pandas implementation (`tools/test-engine.cjs` freezes the results).

| Metric (as of 20 Apr 2025) | Value | Target (revised plan) |
|---|---:|---:|
| Identified external people | 3,625 | 3,600 (100.7%) |
| Registered external people | 2,800 | 3,200 (87.5%) |
| Unique verified external visitors | **2,050** (1,925 registered + 125 walk-ins) | 2,200 (93.2%) |
| Net marketing spend | ₹2,74,000 | ₹3,00,000 budget |
| Cost per verified visitor | ₹134 | |
| Show-up (registered → verified visit) | 68.75% (875 registered no-shows) | |
| Visitors by day | 12 Apr: 1,430 · 13 Apr: 1,345 · both days: 725 | |

| Campaign | Spend | Leads | Registered | Verified visitors | Lead→Reg | Show-up | ₹/visitor | Rule call |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| College Partnerships | 31,000 | 500 | 450 | 385 | 90% | 85.6% | 81 | SCALE |
| Student Referrals | 19,000 | 410 | 350 | 275 | 85% | 78.6% | 69 | SCALE |
| Organic Search | 14,000 | 290 | 250 | 195 | 86% | 78.0% | 72 | SCALE |
| Community Groups | 16,000 | 250 | 200 | 165 | 80% | 82.5% | 97 | SCALE |
| Campus Ambassadors | 42,000 | 600 | 520 | 390 | 87% | 75.0% | 108 | HOLD |
| Paid Social | 93,000 | 960 | 680 | 340 | 71% | 50.0% | 274 | STOP / CUT |
| Creator Partners | 59,000 | 490 | 350 | 175 | 71% | 50.0% | 337 | STOP / CUT |

**Insight that drives the strategy:**

* Paid social and creators took 55% of spend (₹1.52L of ₹2.74L) but produced 25% of verified visitors (515 of 2,050), with half their registrants never showing up.
* The cheapest, highest-quality channels were small: referrals (₹69 per attendee) and college partnerships (₹81, with 86% show-up).
* Sanity check of the paid numbers against public benchmarks: 2025 paid social implied a CPM of ₹285 and a CPC of ₹13.5. Both sit inside the 2026 Indian Instagram ranges of ₹45–400 CPM and ₹4–55 CPC ([upGrowth](https://upgrowth.in/instagram-ads-pricing-india-2026/)).

## 3. Slide 1 model: how high can we aim? (calculations)

**Audience sizing (assumptions marked)**

| Segment | Size | How derived | Priority |
|---|---:|---|---|
| Pune college students (UG/PG) | ~4.0L | SPPU enrolment of 6.65L × ~60% in Pune district (**assumption**); deemed and private universities not added (conservative) | P1 |
| Young IT/ITES professionals (≤27) | ~2.5L | 5.5L IT/ITES workforce × ~45% young (**assumption**) | P2 |
| Outstation students (Mumbai, Nashik) | large | Reached only through inter-college competitions | P3 |
| Under-18 junior college | n/a | Excluded deliberately (safety, parental consent) | — |

**Channel funnel model (in `js/plan.js`, calibrated live on the app's data):**

For each channel *c* with 2025 spend *s₀*, leads *l₀*, registrations *r₀* and verified visitors *a₀*:

```
cost_per_lead(c, budget b) = (s₀/l₀) × max(b/s₀, 1)^E × (1 − efficiency_gain_c)     E = 0.25 base, 0.15 stretch (assumption)
leads = b / cost_per_lead
registrations = leads × min((r₀/l₀) × (1 + lr_gain_c), 0.95)
attendees     = registrations × min((a₀/r₀) × (1 + showup_gain_c), 0.90)
referred registrations = k × (all other registrations)                            k₂₀₂₅ = 350/2,450 = 0.143
total attendees = Σ attendees × (1 + 125/1,925 walk-in ratio)
```

* **Budget:** ₹10L of marketing, 3.65× 2025's ₹2.74L (an assumption about a "major" fest with a limited budget). At 3.65× spend, leads cost 3.65^0.25 = **1.38×** more than in 2025.
* **Floor (5,413):** the same ₹10L spent in the 2025 channel mix. Result: 9,242 leads → 7,393 registrations → 5,083 + 330 walk-ins, at ₹185 per attendee.
* **Base (8,470):** ₹10L allocated to the five bets and core channels.
  * Allocation: squads ₹3.0L, referral rewards ₹1.5L, show-up engine ₹0.6L, paid ₹1.2L, micro-creators ₹0.2L, after-office ₹1.0L, ambassadors ₹1.2L, community ₹0.6L, organic ₹0.4L, test reserve ₹0.3L.
  * Bet assumptions: squads −20% cost per lead, k = 0.35, show-up +8% relative (cap 90%), retargeting-only paid +10% lead→reg and +20% show-up.
  * Result: 11,279 leads → 9,562 registrations → 7,954 + 516 walk-ins = **8,470**, at ₹118 per attendee and 83.2% show-up.
* **Stretch (11,889):** squads −30% cost per lead, k = 0.50, E = 0.15. Result: 15,593 leads → 13,288 registrations → **11,889**, at ₹84 per attendee.
* **Reach:** unique reach = leads ÷ 6% (**assumption**: 2025 reports only daily, non-unique reach). That gives 1.88L in the base (29% of the 6.5L addressable) and 2.60L in the stretch (40%).
* **Capacity:** 9,000 per day at the gates (assumption) × 2 days ÷ 1.35 days per visitor (2025: 2,775 visitor-days ÷ 2,050 visitors) = **13,297 unique**. The stretch stays under it.
* **Sensitivity:** with E between 0.15 and 0.35, the floor ranges from 6,161 to 4,756. With the referral k between 0.25 and 0.45, the base case moves between 7,830 and 9,110 (±640). Stretch needs ~3% of Pune's college students to attend. For comparison, MindSpark alone draws 32k visitors.

## 4. Slide 2: prioritisation framework and bet contributions

**Score = Impact × Confidence ÷ Effort.**

* **Impact** = leave-one-out uplift. Each bet is removed in turn and its ₹ returned to the 2025 mix, so the number is the *incremental* value over the obvious alternative use of the money.
* **Confidence (1–3)** = how strongly the 2025 data supports the mechanism.
* **Effort (1–3)** = team-weeks and coordination load.

| # | Bet | Budget | Impact (LOO) | C | E | Score | Call |
|---|---|---:|---:|---:|---:|---:|---|
| 1 | Squad Captains + inter-college league | ₹3.0L | +1,789 | 3 | 3 | 1,789 | Double down |
| 2 | Bring-your-squad referral loop | ₹1.5L | +526 | 2 | 1 | 1,052 | Double down |
| 3 | Show-up engine (reminders, commitment, waitlist release) | ₹0.6L | +182 | 2 | 1 | 364 | Do (cheap insurance) |
| 4 | Paid social → retargeting only, micro-creators | ₹1.4L | +52, and frees ₹4.1L vs the 2025 mix | 2 | 1 | 104 | Cut to 14% of budget |
| 5 | After-office passes for IT professionals | ₹1.0L (₹25k gated pilot first) | +182 | 1 | 2 | 91 | Test, gated |

Squads and referrals together contribute 2,315 of 2,731 attendees of LOO uplift (85%). The LOO uplifts sum to less than the 3,057 gap between floor and base because the bets reinforce each other: referrals compound on squad registrations.

**Rejected:**

* Broad paid awareness and macro-influencers (₹274–337 per attendee in 2025)
* A celebrity headliner bought as a marketing lever (only if sponsor-funded)
* Buses for outstation students
* Hoardings (no attribution)
* Under-18 students

## 5. Slide 3: thresholds (identical to the app defaults)

The same rule is coded in `js/engine.js` (`recommend`) and editable on the **Decide** page:

* **SCALE:** cost per outcome ≤ 0.75× blended **and** quality ≥ blended.
* **STOP:** ≥ 1.75× blended **and** quality < blended.
* **CHANGE:** ≥ 1.2× blended, or a funnel stage converting < 0.85× blended (the "bottleneck" test on **Diagnose**).
* No call is made below ₹5,000 spend or 30 leads.

Before the event, the cost metric is ₹ per confirmed registration and quality is lead→registration. After check-ins exist, the cost metric is ₹ per verified visitor and quality is show-up rate. Per-bet early signals and thresholds are on slide 3.

## 6. The product: Growth Center

**Live:** <https://risa-growth-center-five.vercel.app> · **Stack:** a static single-page app (vanilla JS, Chart.js, SheetJS) plus one Vercel serverless function that proxies Gemini. No build step.

| Requirement | Where in the app |
|---|---|
| **1. Measure** | **Overview**: KPI cards vs the target version in effect, identified funnel, anonymous platform funnel, daily/weekly momentum, spend vs budget and pace, projection (pre-event) or outcome (post-event). The **as-of date** in the header re-computes everything as of the end of that day in IST. |
| **2. Diagnose** | **Campaigns**: sortable KPI table, cost per visitor vs blended, per-campaign detail. **Diagnose**: stage-conversion heatmap vs blended with the bottleneck per campaign, flags (budget overrun, cancellations, waitlist, opt-outs, duplicates, spend after a pause), week-over-week changes. |
| **3. Support decisions** | **Decide**: SCALE / CHANGE / STOP per campaign with the evidence and editable thresholds, budget pacing, a reallocation what-if (diminishing-returns model, labelled as an estimate), editable projection assumptions. **Pune 2027 plan**: the slide 1–2 model, live and re-calibrated on current data. |
| **4. Manage execution** | **Tasks & campaigns**: Kanban (to do / doing / blocked / done) with owner, campaign, due date, priority and overdue flag (judged against the as-of date); campaign manager (status, owner, planned budget, dates, notes, new campaigns); an activity log of every change. **Data**: edit any cell, add or delete rows, import a changed `.xlsx`, export `.xlsx` or JSON, reset to the original. Every change persists (IndexedDB) and immediately updates all analytics and the copilot. |
| **5. AI copilot** | Right-hand drawer, described below. |

### Copilot design (grounded, not decorative)

* **Gemini handles reasoning and language; the browser does the math.** The model gets 18 function tools that run in the browser against the current working data:
  * `get_overview`, `get_funnel`, `get_campaign_metrics`, `get_trend`, `diagnose_performance`, `get_recommendations`, `get_budget_status`, `get_projection`
  * `simulate_budget_shift`, `get_pune_plan`
  * `query_data` (filters, group-by, count, distinct, sum, avg, min, max over cleaned tables, for unfamiliar questions), `calculate` (exact arithmetic)
  * `list_campaigns`, `list_tasks`, `get_data_dictionary`
  * `propose_task`, `propose_task_update`, `propose_campaign_change`

  Because the tools run on the live data, edits and imports are reflected immediately and nothing is hard-coded.
* **Traceable:** every tool call appears as an expandable "🔎" chip showing its arguments and the result JSON.
* **Evidence vs assumptions:** the system prompt requires that every number come from a tool call and that model estimates (projection, what-if, Pune plan) be labelled as such. Tool outputs carry their own assumption notes.
* **Honest uncertainty:** `get_data_dictionary` lists what the data does *not* contain: demographics or college names, revenue or ticket price, satisfaction, reasons for no-shows, unique reach, creative-level data. The copilot is told to say so and offer the closest supported answer.
* **Execution with confirmation:** the model can only *propose* tasks, task updates or campaign changes. A Confirm / Reject card appears; only on Confirm does the app write the change (logged as `copilot`). The model is then told what the user decided.
* **Follow-ups:** the conversation history, including tool results and Gemini thought signatures, is kept, so follow-up questions work. If the data or settings change between turns, the next message carries an app note telling the model that earlier tool results are stale, so it re-runs tools.
* **Key safety:** the API key lives only in Vercel env vars, and the browser talks to `/api/chat`. The function uses `gemini-3.1-flash-lite` first: in live testing on the free tier it answered tool-calling turns in a few seconds, while full Flash queued for 30 s+. It falls back through other Flash models on 404, 429, 5xx or a 25-second per-model timeout, and the browser retries once on a timeout.

### Demo workflow (≈3 minutes)

1. **Copilot →** "What should we scale, change or stop? Then create tasks for the top two actions." It calls `get_recommendations` and `diagnose_performance`, explains (Paid Social at 1.92× blended cost per visitor with 50% show-up → STOP; College Partnerships at 0.57× → SCALE), and proposes two tasks. Click **Confirm**, then see them on **Tasks & campaigns** and in the activity log.
2. Follow-up: "Why is Paid Social's show-up so much worse than College Partnerships?" (stage comparison, evidence vs assumption).
3. "Which colleges sent the most attendees?" → the copilot explains the data has no college field and offers campaign-level attribution instead.
4. **Change the data:** go to **Data**, open Daily Marketing, add a ₹10,000 row for Student Referrals, then ask "What is Student Referrals' cost per verified visitor now?" (₹69.09 → ₹105.45).
5. Set the **as-of date to 2025-03-20** and ask "Are we on track for the visitor goal?" The answer is a projection labelled as an assumption: ~1,887 projected vs 2,200.

### Reference answers for testing (original data, as of 2025-04-20 unless stated)

| Question | Answer |
|---|---|
| Unique verified external visitors / goal | 2,050 / 2,200 (−150) |
| Registered external people | 2,800 (latest status: 2,500 confirmed, 29 interested, 88 waitlisted, 183 cancelled) |
| Cost per verified visitor (blended / Paid Social / Student Referrals) | ₹133.66 / ₹273.53 / ₹69.09 |
| Visitors on both days | 725 (1,430 + 1,345 − 2,050) |
| Walk-ins (verified, no registration) | 125 |
| Denied / pending check-in records | 50 / 30 |
| People who opted out | 229 |
| Spend and target version as of 2025-03-14 vs 2025-03-15 | ₹1,89,575 both days; target switches from "launch plan" to "revised plan" on 15 Mar |
| As of 2025-03-20: registrations, spend, pace | 1,778 registrations; ₹2,12,000 (70.7% of budget at 73.6% of time, pace 0.96) |
| What-if: move ₹20k from Paid Social to Referrals (model) | Paid −56, Referrals +197 → **+140 visitors (estimate)** |

### Live test log (29 Nov 2026, deployed app, Gemini free tier)

| Test | Result |
|---|---|
| "What should we scale, change or stop? Then create tasks for the top two actions." | Called `get_recommendations` and `get_campaign_metrics`; named Paid Social (1.92× blended, 50% show-up) and Creator Partners (2.37×) as STOP; raised two confirm cards with owners (Arjun Verma, Nisha Rao), due dates and evidence. Confirming created the task on the board and in the log. |
| Follow-up: "Why is Paid Social's show-up so much worse than College Partnerships?" | Called `diagnose_performance` plus two `get_funnel` calls; registered→visit 50.0% vs 85.6% (0.73× blended), and lead→reg 70.8% vs 90.0%. |
| "Which colleges sent the most attendees?" | Said the data has no college field; offered verified visitors by campaign instead (correct counts). |
| Changed data: +₹10,000 row for Student Referrals, then asked for its cost per visitor | Re-ran tools: ₹105.45 (was ₹69.09); total spend ₹2,84,000 vs ₹3,00,000 budget. |
| As-of 2025-03-20: "Are we on track for the visitor goal?" | Projection 1,887 vs 2,200 (gap −313); flagged waitlisted and 'interested' registrations and the Creator Partners inefficiency. |

## 7. Setup

**Deploy (as used):**

1. Fork or clone this repo and import it at <https://vercel.com/new> with Framework = *Other*. No build command is needed.
2. Add the environment variable `GEMINI_API_KEY` (free key from <https://aistudio.google.com/apikey>). Optionally add `GEMINI_MODEL` to pin a model.
3. Deploy. The static files are served as-is, and `api/chat.js` becomes the serverless function.

**Local:** run `npx vercel dev` (needs the env var). Alternatively, serve the folder with any static server to use everything except the copilot.

**Tests:** `node tools/test-engine.cjs` checks snapshots, duplicates, target switching, attribution, query, plan numbers and that edits flow through.

**Rebuild the seed** from the original workbook: `npm i xlsx@0.18.5 && node tools/build-seed.cjs data/Attendee_Dataset.xlsx data/seed.json`. This uses the same normaliser as the in-app upload.

## 8. Tools used, and what was reused, modified or verified

* **Claude (Anthropic, Claude Pro plan)** as my AI pair-programmer and analyst. It drafted code, the model and the deck. I specified the approach, reviewed the outputs, and verified the numbers with independent pandas code.
* **Google Gemini API** (free tier via Google AI Studio) powers the in-app copilot.
* **Vercel** (Hobby) for hosting, **GitHub** for code.
* Libraries, vendored unmodified: **Chart.js 4** (MIT) and **SheetJS Community 0.18.5** (Apache-2.0), with licences in `/vendor`.
* Verification: **pandas** (independent recomputation of all snapshot metrics) and **Playwright + headless Chrome** (UI smoke tests, a copilot tool-loop test against a mocked model, the confirm flow, persistence after reload).
* The deck was made in **Claude Slides** and exported to PDF.

## 9. Known limitations

* **Persistence is per browser** (IndexedDB), so it is not a shared multi-user database. Teams can share state through Export/Import JSON or `.xlsx`. The next step would be Supabase with auth and row-level permissions.
* **Copilot availability depends on the Gemini free tier** (rate limits per project). On quota errors it falls back across models and then reports the error rather than inventing an answer. The `/api/chat` endpoint has no auth (size limits only), so it is acceptable for a demo, not for production.
* **An LLM can still choose a sub-optimal tool or phrase things imperfectly.** Numbers always come from tools, and the tool trace is visible for audit.
* **Attribution** follows the source definitions: first touch for leads, acquisition campaign for registrations, check-in campaign for visitors. Multi-touch attribution isn't modelled, and anonymous reach is not unique.
* **The what-if and the Pune plan are models.** The elasticity, audience shares, reach→lead rate, after-office conversion rates, gate capacity and ₹10L budget are stated assumptions, not observed data.
* **The data editor** checks types and duplicate keys but not full referential integrity: a row with an unknown campaign id is accepted and shown under its id.
* **The "overdue" clock** is the as-of date, so the historical 2025 data behaves like a simulation. With live data it would be "today".
