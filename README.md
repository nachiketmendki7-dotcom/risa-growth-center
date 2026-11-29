# Turnout

Turnout is the growth desk I built for the RISA Labs APM (Growth) assignment, Challenge A: get as many people as possible to actually show up at a college festival. It runs on the CampusFest 2025 attendee data, and the strategy deck applies the same numbers to a Pune festival in February 2027.

Nachiket Mendki · IDD Bio-Chemical Engineering, IIT (BHU) Varanasi

| | |
|---|---|
| Live app | <https://risa-growth-center-five.vercel.app> |
| Strategy (3 slides) | `Nachiket_Mendki_RISA_Growth_APM_Strategy.pdf`, submitted with this |
| Code | this repository |

## The short version

The 2025 data says one thing loudly. Paid social and creator partners took 55% of the marketing budget and brought 25% of the people who walked through the gates, and half of their registrants never turned up. Meanwhile, college clubs and student referrals delivered people at ₹69–81 each, with show-up of 79–86%, on tiny budgets.

So the plan for Pune moves the money. On a ₹10 lakh budget, I commit to 8,500 verified attendees and aim for 12,000. If none of the new ideas work, the same money spent the 2025 way still gets about 5,400. The venue caps out around 13,300 unique visitors.

Turnout is the tool I'd want while running that plan. It shows the funnel against target on any date, flags the step where each campaign loses people, and calls scale, fix or cut with a stated rule. It also tracks the tasks that follow from those calls. Its analyst answers questions by calculating on the live data rather than from memory, and it drafts tasks that only take effect once a person confirms them.

## What the 2025 data says

I counted the way the dataset's notes ask:

- Duplicate import rows are counted once. There are 26: 2 daily-marketing rows, 4 status versions and 20 check-ins.
- A registration's status is its latest version on or before the chosen date.
- A visitor is an *external* person with an *admitted and verified* check-in. Staff, internal and test people are excluded, and so are denied or pending scans.
- Nothing after the chosen date leaks in.

I checked every snapshot against a separate pandas script, and `tools/test-engine.cjs` locks those numbers in.

| As of 20 Apr 2025 | Actual | Revised goal |
|---|---:|---:|
| People through the gates | 2,050 (1,925 registered + 125 walk-ins) | 2,200 |
| Registered | 2,800 | 3,200 |
| Identified leads | 3,625 | 3,600 |
| Net marketing spend | ₹2,74,000 | ₹3,00,000 budget |
| Cost per person through the gates | ₹134 | |
| Registrants who turned up | 68.75% (875 didn't) | |

| Campaign | Spend | Leads | Registered | Came | Show-up | ₹ per person | Call |
|---|---:|---:|---:|---:|---:|---:|---|
| College Partnerships | 31,000 | 500 | 450 | 385 | 86% | 81 | Scale |
| Student Referrals | 19,000 | 410 | 350 | 275 | 79% | 69 | Scale |
| Organic Search | 14,000 | 290 | 250 | 195 | 78% | 72 | Scale |
| Community Groups | 16,000 | 250 | 200 | 165 | 83% | 97 | Scale |
| Campus Ambassadors | 42,000 | 600 | 520 | 390 | 75% | 108 | Hold |
| Paid Social | 93,000 | 960 | 680 | 340 | 50% | 274 | Cut |
| Creator Partners | 59,000 | 490 | 350 | 175 | 50% | 337 | Cut |

As a sanity check, the paid numbers behave like real ones. 2025 paid social works out to a CPM of about ₹285 and a CPC of ₹13.5, both inside 2026's Indian Instagram ranges ([upGrowth](https://upgrowth.in/instagram-ads-pricing-india-2026/)).

## Why Pune

- **It's Tier-1.** Pune moved into HRA class X, the Tier-1 band, after Census 2011, effective 2015 ([Deccan Herald](https://www.deccanherald.com/india/central-staff-get-more-allowance-2131635)).
- **It's full of students.** SPPU lists 705 affiliated colleges ([SPPU](https://beta.unipune.ac.in/university_files/about_university.htm)), with about 6.65 lakh students enrolled ([Collegedunia](https://www.collegedunia.com/university/25732-amity-university-patna)).
- **It has a second audience** that most college fests ignore: an IT and ITES workforce of about 5.5 lakh ([KPMG, Jun 2026](https://assets.kpmg.com/content/dam/kpmgsites/in/pdf/2026/06/pune-a-strong-growth-frontier-for-global-capability-centers-in-india.pdf)).
- **Demand is already there.** COEP's MindSpark drew more than 32,000 visitors in October 2026 ([Punekar News](https://www.punekarnews.in/?p=246897)).
- **The venue exists.** Mahalakshmi Lawns on Nagar Road is listed for up to 15,000 guests ([VenueLook](https://www.venuelook.com/musical-concert-venues-in-pune/locality/nagar-road)).

## The model, with the arithmetic

It lives in `js/plan.js` and runs on the *Pune 2027 plan* page. It reads its rates from whatever data is loaded, so it recalibrates if the data changes. For each channel, with 2025 spend *s₀*, leads *l₀*, registrations *r₀* and visitors *a₀*:

```
cost per lead at budget b = (s₀ / l₀) × max(b / s₀, 1)^E × (1 − efficiency gain)    E = 0.25 commit, 0.15 stretch
leads         = b / cost per lead
registrations = leads × min(r₀/l₀ × (1 + gain), 0.95)
attendees     = registrations × min(a₀/r₀ × (1 + gain), 0.90)
referred registrations = k × all other registrations                              k in 2025 = 350 / 2,450 = 0.143
total = attendees × (1 + 125 / 1,925 walk-ins)
```

The budget is 3.65 times 2025's, so in the commit case every lead costs 3.65^0.25 = 1.38 times more than it did in 2025. Growth isn't free.

| Case | What changes | Leads | Registered | Through the gates | ₹ a head |
|---|---|---:|---:|---:|---:|
| Floor | ₹10L spent in 2025's channel mix | 9,242 | 7,393 | 5,413 | 185 |
| Commit | ₹10L across the five bets plus core channels | 11,279 | 9,562 | 8,470 | 118 |
| Stretch | Bets hit their upside: k 0.50, squads −30% cost per lead, E 0.15 | 15,593 | 13,288 | 11,889 | 84 |

The commit splits the ₹10L like this:

| Squad captains | Plus-one rewards | Turn-up engine | Paid, warm only | After-office | Core channels | Test reserve |
|---:|---:|---:|---:|---:|---:|---:|
| ₹3.0L | ₹1.5L | ₹0.6L | ₹1.2L + ₹0.2L micro-creators | ₹1.0L | ₹2.2L | ₹0.3L |

Core channels are ambassadors ₹1.2L, community ₹0.6L and organic ₹0.4L.

Where each input comes from:

| Input | Value | Source |
|---|---|---|
| Lead → registration and show-up by channel | 71–90%, 50–86% | 2025 data |
| Walk-ins per registered visitor | 0.065 | 2025 data |
| Days per visitor (for capacity) | 1.35 | 2025 data (2,775 visitor-days ÷ 2,050) |
| Students in Pune district | ~4.0L | Assumption: 60% of SPPU's 6.65L |
| IT staff aged 27 or under | ~2.5L | Assumption: 45% of 5.5L |
| Reach → lead | 6% | Assumption; 2025 only reports non-unique daily reach |
| After-office conversion | 75% lead → reg, 70% show-up | Assumption, priced like Community Groups |
| Gate capacity | 9,000 a day | Assumption |
| Budget | ₹10L | Assumption |

On sensitivity: moving E between 0.15 and 0.35 moves the floor between 6,161 and 4,756. Moving the referral ratio between 0.25 and 0.45 moves the commit between 7,830 and 9,110. Even the stretch needs only about 3% of Pune's students.

## The five bets, and how I ranked them

Score = Impact × Confidence ÷ Effort. Impact is leave-one-out: I take a bet out, put its money back into the 2025 mix, and measure what's lost. That makes it the value over the obvious alternative use of the money. Confidence (1–3) is how well the 2025 data backs the mechanism, and Effort (1–3) is team-weeks.

| # | Bet | Budget | Impact | C | E | Score | Call |
|---|---|---:|---:|---:|---:|---:|---|
| 1 | Squad captains in 150 college clubs: group passes of 4–6 and an inter-college league | ₹3.0L | +1,789 | 3 | 3 | 1,789 | Double down |
| 2 | Plus-one passes: a pass that only works with a friend who also registers | ₹1.5L | +526 | 2 | 1 | 1,052 | Double down |
| 3 | Turn-up engine: WhatsApp nudges at D-7/D-1/D-0, calendar hold, automatic waitlist release | ₹0.6L | +182 | 2 | 1 | 364 | Do, it's cheap |
| 4 | Paid social, retargeting only (plus micro-creators) | ₹1.4L | +52, and it frees ₹4.1L | 2 | 1 | 104 | Shrink |
| 5 | After-office passes for IT parks, sold through company clubs | ₹1.0L (₹25k pilot first) | +182 | 1 | 2 | 91 | Test behind a gate |

Squad captains and plus-one passes carry 85% of the uplift (2,315 of 2,731). The individual impacts add up to less than the 3,057 gap between floor and commit because the bets feed each other: plus-one passes ride on the registrations that squads create.

What I'm not doing, and why:

- **Broad paid awareness and macro-influencers:** ₹274–337 a head in 2025.
- **A headliner bought as marketing:** only if a sponsor pays for it.
- **Buses for outstation students.**
- **Hoardings:** there's no way to measure them.
- **Under-18s:** safety and parental consent.

## How I'll know what's working

The app runs one rule: scale at 0.75× the blended cost or less, fix at 1.2× or more, cut at 1.75× or more. Before the event, cost means ₹ per confirmed registration and quality means lead → registration. After check-ins exist, they become ₹ per person through the gates and show-up. Scale needs quality at or above blended; cut needs quality below it. No call is made before ₹5,000 of spend or 30 leads. The thresholds are editable on Decide, and the analyst reads the same settings.

Each bet also gets its own gate:

| Bet | Test | Gate | Scale | Fix | Kill |
|---|---|---|---|---|---|
| Squad captains | 10-club pilot | W2 | ≥ 15 registrations per captain → 150 clubs | 10–15: swap the perk | < 10 by W3 → money to plus-one |
| Plus-one passes | A/B on the reward | W3 | ≥ 0.20 referrals per registrant → add a 5-friend tier | 0.15–0.20: cash vs status | < 0.15, or referred show-up < 65% |
| Turn-up engine | 10% holdout group | D-7 | ≥ +5 points show-up | +2–5: change timing or channel | < +2, or opt-outs > 3% |
| Paid, warm only | 2-week cells | every 2 weeks | ≤ 0.75× blended → +20% | 1.2–1.75×: new creative | ≥ 1.75× for 2 weeks → money to squads |
| After-office | ₹25k with 3 companies | W5 | ≤ ₹130 per confirmed → release ₹75k | ₹130–200: bulk company passes | > ₹200 → money to squads |

## The product

| Page | What it's for |
|---|---|
| Overview | *The read*: three sentences rewritten from the live numbers, each with an *Ask why* that opens the analyst on that question. Also goals vs actuals, the people funnel, daily or weekly momentum, and a projection to gate day (before the event) or the final outcome (after). |
| Campaigns | Every campaign with inline bars for spend, show-up and cost per person, plus the call. Click a row to see why it got that call, its status mix, open tasks and weekly trend. |
| Diagnose | Conversion at each funnel step, per campaign, against blended. Weak steps are shaded, alongside flags and the last 7 days vs the 7 before. |
| Decide | The scale / fix / cut rule with its evidence and editable thresholds, budget pace, and a what-if for moving money (clearly labelled as a model). |
| Tasks & campaigns | A board with owners, due dates, priority and overdue flags; campaign status, owner and planned budget; and a log of every change. |
| Data | Edit any cell, add or delete rows, import a changed workbook, export, or reset to the original. Every edit is saved in the browser (IndexedDB) and recomputes every page and the analyst immediately. |
| Pune 2027 plan | The deck's model, live and recalibrated on the loaded data. |

There's a date picker in the header. Every number on every page is recomputed as of the end of that day, IST, so the app also works as a replay of the 2025 campaign.

### The analyst

Gemini plans and writes the answers, but it never does the maths. It gets 18 tools that run in the browser against the current data:

- funnel, campaign metrics, trend, diagnosis, recommendations, budget, projection
- a what-if model
- a flexible `query_data` for filters, group-by, count, distinct, sum and average, for questions the other tools don't cover
- `calculate` for exact arithmetic
- campaigns, tasks, a data dictionary, and the Pune plan

Because the tools read the live data, an edit or an import shows up in the next answer. Every tool call is visible in the thread as an expandable `ƒ` line with its inputs and result.

It's instructed to:
- answer the way an analyst would on Slack, with the answer and number first, at most three pieces of evidence, then one next step
- label projections and model estimates as such
- re-run tools whenever the data has changed since the last turn
- say plainly when the data can't answer something. The data dictionary lists what's missing: colleges, demographics, revenue, satisfaction, reasons for no-shows, unique reach.

It can't change anything itself. It drafts tasks, task updates or campaign changes as cards, and nothing is saved until someone clicks Confirm. The model is then told what was decided.

The Gemini key stays on the server (`api/chat.js` on Vercel). The function uses Gemini 3.1 Flash-Lite first, because in testing on the free tier it answered tool-calling turns in seconds while full Flash queued for more than 30 seconds. It falls back through other Flash models on errors, rate limits or a 25-second timeout.

### Try it in three minutes

1. Open the analyst (Ctrl K) and ask: *What should we scale, change or cut? Create tasks for the top two.* It pulls the recommendations and metrics, names Paid Social (1.92× blended, 50% show-up) and Creator Partners (2.37×), and drafts two tasks with owners and dates. Confirm one and it appears on the board and in the log.
2. Follow up: *Why is Paid Social's show-up so much worse than College Partnerships?*
3. Ask something the data can't answer: *Which colleges sent the most people?* It says there's no college field and offers the campaign breakdown instead.
4. Change the data: on Data → Daily Marketing, add a ₹10,000 row for Student Referrals, then ask for Student Referrals' cost per person. It goes from ₹69.09 to ₹105.45.
5. Set the date to 20 Mar 2025 and ask whether we're on track. The projection is 1,887 against 2,200, marked as a projection.

### Answers to check it against (original data, as of 20 Apr 2025 unless noted)

| Question | Answer |
|---|---|
| People through the gates vs goal | 2,050 vs 2,200 (−150) |
| Registered, and their latest status | 2,800: 2,500 confirmed, 29 interested, 88 waitlisted, 183 cancelled |
| Cost per person: blended / Paid Social / Student Referrals | ₹133.66 / ₹273.53 / ₹69.09 |
| Came on both days | 725 (1,430 + 1,345 − 2,050) |
| Walk-ins | 125 |
| Denied / pending check-ins | 50 / 30 |
| People who opted out | 229 |
| Spend on 14 and 15 Mar | ₹1,89,575 both days; the goal switches to the revised plan on 15 Mar |
| On 20 Mar | 1,778 registered, ₹2,12,000 spent (71% of budget at 74% of the time) |
| What-if: ₹20k from Paid Social to Referrals | −56 and +197, net +140 (model) |

### What I saw when I tested it live (29 Nov 2026, Gemini free tier)

| Question | What happened |
|---|---|
| Scale, change or cut, with tasks | Called recommendations and campaign metrics, named both cuts with evidence, and drafted two tasks (Arjun Verma, Nisha Rao). Confirming one put it on the board. |
| Why Paid Social's show-up is worse | Called diagnose plus two funnel lookups: 50.0% vs 85.6% registered → came (0.73× blended), and 70.8% vs 90.0% lead → registered. |
| Which colleges sent the most | Said the data has no college field, and gave the per-campaign counts instead. |
| After adding ₹10,000 to Referrals | Re-ran the tools: ₹105.45 per person, total spend ₹2,84,000 against the ₹3,00,000 budget. |
| On track, as of 20 Mar? | Projection of 1,887 vs 2,200 (−313). It flagged the stuck registrations and Creator Partners' cost. |

## Run it yourself

1. Import this repo into Vercel with the framework set to *Other*. No build step is needed.
2. Set `GEMINI_API_KEY` (a free key from <https://aistudio.google.com/apikey>). `GEMINI_MODEL` optionally pins a model.
3. Deploy.

Locally, `npx vercel dev` runs everything. Any static server runs everything except the analyst.

- **Tests:** `node tools/test-engine.cjs` covers snapshots, duplicates, the goal switch, attribution, `query_data`, the plan totals, and edits flowing through.
- **Rebuilding the seed:** `npm i xlsx@0.18.5 && node tools/build-seed.cjs data/Attendee_Dataset.xlsx data/seed.json` uses the same parser as the in-app import.

## What I used

- **Claude** (Anthropic, Pro plan) as my pair-programmer and analyst. It drafted code, the model and the slides. I set the approach, reviewed everything, and checked the numbers with my own pandas script.
- **Gemini** (Google AI Studio, free tier) powers the analyst.
- **Vercel** (Hobby) and **GitHub** host it.
- **Vendored, unmodified:**
  - Chart.js 4 (MIT)
  - SheetJS Community 0.18.5 (Apache-2.0)
  - the Geist, Geist Mono and Instrument Serif fonts (SIL OFL)

  Licences are in `/vendor` and `/fonts`.
- **Playwright with headless Chrome** for UI tests, including an analyst test against a mocked model.
- The deck was built in Claude Slides and exported to PDF.

## What isn't good enough yet

- **Saved work is per browser** (IndexedDB), not shared between people. Teams can pass state around with the JSON or `.xlsx` export. The next step is Supabase with sign-in.
- **The analyst depends on Gemini's free tier.** If several people use it at once, it can answer "busy, retrying". `/api/chat` has size limits but no authentication, which is fine for a demo and not for production.
- **A language model can still pick a clumsy tool or word something badly.** The numbers always come from tools, and the `ƒ` lines show exactly which ones.
- **Attribution follows the dataset's definitions.** Leads go to the first touch, registrations to the acquiring campaign, visitors to the check-in campaign. There's no multi-touch model, and reach isn't unique.
- **The what-if and the Pune plan are models.** Every assumption is listed above, and none of them is observed data.
- **The data editor checks types and duplicate keys,** but not every cross-table reference.
- **"Overdue" is judged against the chosen date,** so replaying 2025 behaves like a simulation. With live data it would be today.
