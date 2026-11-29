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

So the plan for Pune moves the money. On a ₹10 lakh budget, I commit to 8,500 people through the gates and aim for 11,900. If none of the new ideas work, the same money spent the 2025 way still gets about 5,400. The gates cap out around 13,300 unique visitors, and that cap is what sets the budget: above about ₹11.4 lakh, a good outcome would mean turning people away.

Turnout is the tool I'd want while running that plan. It shows the funnel against target on any date, ranks where each campaign loses people, and calls scale, fix or cut with a stated rule. It runs the five bets' gates on the numbers the team enters, and tracks the tasks that follow. Its analyst answers questions by computing on the live data, with SQL when the question is unusual, and drafts tasks that only take effect once a person confirms them.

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
| Identified leads | 3,625 (3,500 from campaigns + 125 walk-ins) | 3,600 |
| Net marketing spend | ₹2,74,000 | ₹3,00,000 budget |
| Cost per person through the gates | ₹134 (₹142 per person who came through a campaign) | |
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

Measured in people, the biggest leak is Paid Social's no-shows: 680 registrants × (68.8% − 50.0%) = 128 people who would have come at the blended show-up rate. Next come Paid Social's lead → registration step (88 people) and Creator Partners' no-shows (66).

As a sanity check, the paid numbers behave like real ones. 2025 paid social works out to a CPM of about ₹285 and a CPC of ₹13.5, both inside 2026's Indian Instagram ranges ([upGrowth](https://upgrowth.in/instagram-ads-pricing-india-2026/)).

## Why Pune

- **It's Tier-1.** Pune moved into HRA class X, the Tier-1 band, after Census 2011, effective 2015 ([Deccan Herald](https://www.deccanherald.com/india/central-staff-get-more-allowance-2131635)).
- **It's dense with colleges.** AISHE 2023-24 counts 517 colleges in Pune district, the third most of any district in India ([Free Press Journal](https://www.freepressjournal.in/analysis/the-aishe-report-institutional-network-of-higher-education)). Pune district also took 49,616 engineering first-years in 2026-27, 27.3% of Maharashtra's, per the state CET Cell ([Free Press Journal](https://www.freepressjournal.in/pune/pune-leads-maharashtra-in-engineering-admissions-for-ay-2026-27-sppu-records-64822-admissions)). SPPU alone enrols more than 6.65 lakh students across 700-plus colleges ([Collegedunia](https://collegedunia.com/university/25732-savitribai-phule-pune-university-sppu-pune)).
- **It has a second audience** that most college fests ignore: an IT and ITES workforce of about 5.5 lakh ([KPMG, Jun 2026](https://assets.kpmg.com/content/dam/kpmgsites/in/pdf/2026/06/pune-a-strong-growth-frontier-for-global-capability-centers-in-india.pdf)), roughly half of it under 30.
- **Demand is already there.** COEP's MindSpark drew more than 32,000 visitors in October 2026 ([Punekar News](https://www.punekarnews.in/?p=246897)), and the Pune Startup Fest has drawn more than 21,000 ([Free Press Journal](https://www.freepressjournal.in/pune/8th-edition-of-pune-startup-fest-to-be-held-at-coep-on-jan-17-18)).
- **The venue exists.** Mahalakshmi Lawns on Nagar Road is listed for up to 15,000 guests ([VenueLook](https://www.venuelook.com/musical-concert-venues-in-pune/locality/nagar-road)).

## Who we're for

| Segment | Size | Why |
|---|---:|---|
| Pune college students | ~4.0 lakh | The core. Clubs gave 2025's best show-up (86%) at ₹81 a head. Size assumes 60% of SPPU's 6.65L are in Pune district; the 49,616 engineering first-years alone imply about 2 lakh engineering students. |
| IT staff under 30 | ~2.7 lakh | New, so it's tested before it's funded. About half of Pune's 5.5L IT staff, going by the FY25 age mix at TCS (47.7% of India staff under 30, [Mint](https://www.magzter.com/es/stories/newspaper/Mint-Mumbai/AGE-CATCHES-UP-WITH-INFOSYS-TCS-AS-AUTOMATION-ENTERS-WORKFORCE)) and Infosys (52% at or under 30, [The Wire](https://m.thewire.in/article/economy/young-workforce-is-rapidly-declining-for-top-tech-companies-report)). |
| Outstation students | – | Contests only. No buses: they can't be measured back to a seat. |
| Under-18s | – | Excluded, for consent and safety. |

The commit is 1.3% of that 6.7 lakh pool; the stretch is 1.8%.

## The model, with the arithmetic

It lives in `js/plan.js` and runs on the *Pune 2027 plan* page. It reads every rate from whatever data is loaded, so it recalibrates if the data changes. For each channel, with 2025 spend *s₀*, reach *R₀*, leads *l₀*, registrations *r₀* and visitors *a₀*:

```
cost per lead at budget b = (s₀ / l₀) × max(b / s₀, 1)^E × (1 − efficiency gain)    E = 0.25 commit, 0.15 stretch
leads         = b / cost per lead
reach         = leads × R₀ / l₀                                                   the channel's own 2025 reach per lead
registrations = leads × min(r₀/l₀ × (1 + gain), 0.95)
attendees     = registrations × min(a₀/r₀ × (1 + gain), 0.90)
referred registrations = k × all other registrations                              k in 2025 = 350 / 2,450 = 0.143
total = attendees × (1 + 125 / 1,925 walk-ins)
```

The budget is 3.65 times 2025's, so in the commit case every lead costs 3.65^0.25 = 1.38 times more than it did in 2025. Growth isn't free.

**Reach.** The data only reports daily reach, so the same person seen on five days counts five times. I keep that definition rather than invent a unique-reach number: 2025 turned 6.66 lakh of summed daily reach into 3,500 campaign leads (0.53%), and each channel keeps its own 2025 rate.

| | 2025 actual | Floor | Commit | Stretch |
|---|---:|---:|---:|---:|
| Reach, daily summed | 6.7L | 17.6L | 18.9L | 25.5L |
| → lead | 0.53% | 0.53% | 0.60% | 0.61% |
| Identified leads | 3,500 | 9,242 | 11,279 | 15,593 |
| → registered | 80% | 80% | 85% | 85% |
| Registered | 2,800 | 7,393 | 9,562 | 13,288 |
| → through the gates, incl. walk-ins | 73% | 73% | 89% | 90% |
| **Through the gates** | **2,050** | **5,413** | **8,470** | **11,889** |
| ₹ per lead · registration · person | 78 · 98 · 134 | 108 · 135 · 185 | 89 · 105 · 118 | 64 · 75 · 84 |

The floor is ₹10L spent in 2025's channel mix. The commit is the five bets at conservative settings. The stretch is the bets at their upside: squads cut cost per lead by 30%, referrals reach 0.50 per registration, and the scale penalty drops to 0.15.

**Why ₹10 lakh.** The gates take about 9,000 people a day for two days, and 2025's visitors came on 1.35 days each (2,775 visitor-days ÷ 2,050 people), so the cap is 13,300 unique people. Running the model across budgets:

| Budget | Floor | Commit | Stretch | Each extra person in the commit costs |
|---:|---:|---:|---:|---:|
| ₹5L | 3,219 | 4,971 | 6,552 | ₹118 |
| ₹7.5L | 4,363 | 6,815 | 9,302 | ₹136 |
| **₹10L** | **5,413** | **8,470** | **11,889** | **₹151** |
| ₹12.5L | 6,399 | 10,021 | 14,377 | ₹161 |
| ₹15L | 7,337 | 11,496 | 16,791 | ₹169 |

The stretch case hits the gate cap at about ₹11.4L. ₹10L is the most I'd spend without planning to turn people away on a good day.

The commit splits the ₹10L like this:

| Squad captains | Plus-one rewards | Turn-up engine | Paid, warm only | After-office | Core channels | Test reserve |
|---:|---:|---:|---:|---:|---:|---:|
| ₹3.0L | ₹1.5L | ₹0.6L | ₹1.2L + ₹0.2L micro-creators | ₹1.0L | ₹2.2L | ₹0.3L |

Core channels are ambassadors ₹1.2L, community ₹0.6L and organic ₹0.4L.

Where each input comes from:

| Input | Value | Source |
|---|---|---|
| Lead → registration and show-up by channel | 71–90%, 50–86% | 2025 data |
| Reach per lead by channel | 0.35–0.84% of summed daily reach | 2025 data |
| Walk-ins per registered visitor | 0.065 | 2025 data |
| Days per visitor (for capacity) | 1.35 | 2025 data (2,775 visitor-days ÷ 2,050) |
| Students in Pune district | ~4.0L | Assumption: 60% of SPPU's 6.65L |
| IT staff under 30 | ~2.7L | ~49% of 5.5L, from TCS and Infosys FY25 age mix |
| After-office conversion | 75% lead → reg, 70% show-up | Assumption, priced like Community Groups |
| Gate capacity | 9,000 a day | Assumption: 60% of the venue's listed 15,000 |
| Budget | ₹10L | Choice, set by the gate cap (above) |

On sensitivity: moving E between 0.15 and 0.35 moves the floor between 6,161 and 4,756. Moving the referral ratio between 0.25 and 0.45 moves the commit between 7,830 and 9,110.

## The five bets, and how I ranked them

Score = Impact × Confidence ÷ Effort. Impact is leave-one-out: I take a bet out, put its money back into the 2025 mix, and measure what's lost. That makes it the value over the obvious alternative use of the money, and it stops overlapping bets from being counted twice. Confidence (1–3) is how well the 2025 data backs the mechanism, and Effort (1–3) is team-weeks.

| # | Bet | Budget, people, timing | Impact | C | E | Score | Test · KPIs | Call |
|---|---|---|---:|---:|---:|---:|---|---|
| 1 | Squad captains in 150 college clubs: group passes of 4–6 and an inter-college league | ₹3.0L · 2 people + captains · pilot W1–2, roll-out W3–10 | +1,789 | 3 | 3 | 1,789 | 10-club pilot · registrations per captain, squad size, show-up | Double down |
| 2 | Plus-one passes: a pass that only works with a friend who also registers | ₹1.5L · 1 PM + 1 dev · live W2 | +526 | 2 | 1 | 1,052 | A/B on the reward · referrals per registrant, referred show-up | Double down |
| 3 | Turn-up engine: WhatsApp nudges at D-7/D-1/D-0, calendar hold, automatic waitlist release | ₹0.6L · 1 owner · W6–10 | +182 | 2 | 1 | 364 | 10% holdout · show-up lift, confirm clicks, opt-outs | Do, it's cheap |
| 4 | Paid social, warm audiences only (plus micro-creators) | ₹1.4L · 1 person · 2-week cells | +52, and it frees ₹4.1L | 2 | 1 | 104 | 2-week cells · ₹ per confirmed vs blended, lead → registration | Shrink |
| 5 | After-office passes for IT parks, sold through company clubs | ₹1.0L, ₹25k pilot first · 1 person · W3–10 | +182 | 1 | 2 | 91 | ₹25k with 3 companies · ₹ per confirmed, RSVPs, show-up | Test behind a gate |

Squad captains and plus-one passes carry 85% of the uplift (2,315 of 2,731). The individual impacts add up to less than the 3,057 gap between floor and commit because the bets feed each other: plus-one passes ride on the registrations that squads create, the turn-up engine multiplies every channel, and retargeting needs the warm audiences the others build.

What I'm not doing, and why:

- **Broad paid awareness and macro-influencers:** ₹274–337 a head in 2025.
- **A headliner bought as marketing:** only if a sponsor pays for it.
- **Buses for outstation students:** no way to tie the spend to a seat.
- **Hoardings:** there's no way to measure them.
- **Under-18s:** safety and parental consent.

## How I'll know what's working

The app runs one rule on every campaign: scale at 0.75× the blended cost or less, fix at 1.2× or more, cut at 1.75× or more. Before the event, cost means ₹ per confirmed registration and quality means lead → registration. After check-ins exist, they become ₹ per person through the gates and show-up. Scale needs quality at or above blended; cut needs quality below it. No call is made before ₹5,000 of spend or 30 leads. The thresholds are editable on Decide, and the analyst reads the same settings.

Each bet also gets its own gate, and the gates run in the app (Pune 2027 plan → Bet gates):

| Bet | Critical variable · biggest risk | Early signal | Gate | Scale | Fix | Kill |
|---|---|---|---|---|---|---|
| Squad captains | Registrations per captain · captains go quiet after launch week | W1 captain sign-ups; squads of 4+ within 7 days | W2, 10-club pilot | ≥ 15 → all 150 clubs and the league | 10–15: swap the perk | < 10 by W3 → ₹3L to plus-one |
| Plus-one passes | Referrals per registrant · friends sign up but don't come | Share-link clicks per registrant in 48 hours | W3, reward A/B | ≥ 0.20 → add a 5-friend tier | 0.15–0.20: cash vs status reward | < 0.15, or referred show-up < 65% → squads |
| Turn-up engine | Show-up lift vs holdout · nudges annoy, opt-outs rise | WhatsApp opt-ins; D-7 confirm clicks | D-7, 10% holdout | ≥ +5 points → everyone, plus a D-0 call | +2 to +5: change time or channel | < +2, or opt-outs > 3% → stop sends |
| Paid, warm only | ₹ per confirmed vs blended · warm pools are small, so costs climb | Cost per lead and form starts in a cell's first 3 days | every 2 weeks | ≤ 0.75× → +20% to the cell | 1.2–1.75×: new creative | ≥ 1.75× two weeks running → squads |
| After-office | ₹ per confirmed · weekday evenings clash with work | Company-club RSVPs in week 1 | W5, ₹25k pilot | ≤ ₹130 → release ₹75k | ₹130–200: bulk company passes | > ₹200 → money to squads |

Cadence: a 10-minute stand-up on Decide each day, money moved weekly, and each gate read against a pilot or a holdout so the number shows cause, not just a trend.

## The product

| Page | What it's for |
|---|---|
| Overview | *The read*: three sentences rewritten from the live numbers, each with an *Ask why* that opens the analyst on that question. Also goals vs actuals, the people funnel, daily or weekly momentum, and a projection to gate day (before the event) or the final outcome (after). |
| Campaigns | Every campaign with inline bars for spend, show-up and cost per person, plus the call. The totals separate campaign people from walk-ins, so ₹142 (per person who came through a campaign) and ₹134 (all in) both add up. Click a row to see why it got its call, its status mix, open tasks and weekly trend. |
| Diagnose | Conversion at each funnel step, per campaign, against blended, with weak steps shaded. *Where we lose the most people* ranks the leaks in people, and the week-on-week view compares the last 7 days with spend once campaigns have stopped. |
| Decide | The scale / fix / cut rule with its evidence and editable thresholds, budget pace, and a what-if for moving money (clearly labelled as a model). |
| Tasks & campaigns | A board with owners, due dates, priority and overdue flags; campaign status, owner and planned budget; and a log of every change. |
| Data | Edit any cell, add or delete rows, import a changed workbook, export, or reset to the original. Every edit is saved in the browser (IndexedDB) and recomputes every page and the analyst immediately. |
| Pune 2027 plan | The deck's model, live: the funnel against 2025, the spend curve with the gate cap, the five bet gates (type a reading, the rule makes the call, one click makes it a task), spend by channel, what each bet adds, and the calibration it read from the data. |

There's a date picker in the header. Every number on every page is recomputed as of the end of that day, IST, so the app also works as a replay of the 2025 campaign.

### The analyst

Gemini plans and writes the answers, but it never does the maths. It gets 21 tools that run in the browser against the current data:

- funnel, campaign metrics, trend, period comparison, diagnosis, recommendations, budget, projection
- a what-if model, the Pune plan and the bet gates
- `query_data` for quick counts, sums, medians and rates with filters and a group-by
- `run_sql`, one read-only SQL query ([AlaSQL](https://github.com/AlaSQL/alasql)) over the same cleaned, as-of-filtered tables, for questions nothing else covers: weekday patterns, time from first touch to registration, who came on which day, cohorts
- `calculate` for exact arithmetic
- campaigns, tasks and a data dictionary that lists the join keys, derived fields and what the data doesn't contain

The SQL sees cleaned views rather than raw rows. `person_funnel` has one row per external person with their funnel flags (registered, came, days attended, days to register, latest status), and `visits` has one row per verified visitor per day. The raw check-ins are still there for scan questions. Only a single `SELECT` runs; writes, files, URLs and JavaScript are refused.

Because the tools read the live data, an edit or an import shows up in the next answer. Every tool call is visible in the thread as an expandable `ƒ` line with its inputs and result.

It's instructed to:
- answer the way an analyst would on Slack: the answer and number first, at most three pieces of evidence, and a next step when there is one
- never add, average or compare numbers in its head, and never work out weekdays or durations from dates; the tools do that
- label projections, model estimates and simulated gate readings as such, and say when the evidence is thin
- re-run tools whenever the data has changed since the last turn
- say plainly when the data can't answer something, after checking the data dictionary

It can't change anything itself. It drafts tasks, task updates or campaign changes as cards, and nothing is saved until someone clicks Confirm. The model is then told what was decided.

The Gemini key stays on the server (`api/chat.js` on Vercel). The function uses Gemini 3.1 Flash-Lite first, because in testing on the free tier it answered tool-calling turns in seconds while full Flash queued for more than 30 seconds. It falls back through other Flash models on errors, rate limits or a 25-second timeout.

### Try it in three minutes

1. Open the analyst (Ctrl K) and ask: *What should we scale, change or cut? Create tasks for the top two.* It pulls the recommendations and metrics, names Paid Social (1.92× blended, 50% show-up) and Creator Partners (2.37×) for cuts, and drafts tasks with owners and dates. Confirm one and it appears on the board and in the log.
2. Follow up: *Why is Paid Social's show-up so much worse than College Partnerships?*
3. Ask something unusual: *How many people came only on the second day?* (620, from `person_funnel`) or *Did registrations speed up after 15 March?*
4. Ask something the data can't answer: *Which colleges sent the most people?* It says there's no college field.
5. Change the data: on Data → Daily Marketing, add a ₹10,000 row for Student Referrals, then ask for Student Referrals' cost per person. It goes from ₹69.09 to ₹105.45.
6. On the Pune 2027 plan page, type a reading into a bet gate, then ask *Which Pune bets passed their gates?*

### Answers to check it against (original data, as of 20 Apr 2025 unless noted)

| Question | Answer |
|---|---|
| People through the gates vs goal | 2,050 vs 2,200 (−150) |
| Registered, and their latest status | 2,800: 2,500 confirmed, 29 interested, 88 waitlisted, 183 cancelled |
| Cost per person: blended / Paid Social / Student Referrals | ₹133.66 all in (₹142.34 per campaign visitor) / ₹273.53 / ₹69.09 |
| Came on both days / only day 1 / only day 2 | 725 / 705 / 620 |
| Walk-ins | 125 |
| Denied / pending check-ins | 50 / 30 |
| People who opted out | 229 |
| Busiest registration weekday | Saturday, 441 |
| Mean days from first touch to registration | 6.96 (median 7.04) |
| Registrations a day, 1–14 Mar vs 15–31 Mar | 28.0 vs 48.9 (+75%) |
| Busiest gate hour | 11:00, 456 visitors |
| Paid Social cancellations vs everyone else | 8.82% (60 of 680) vs 5.80% (123 of 2,120) |
| Spend on 14 and 15 Mar | ₹1,89,575 both days; the goal switches to the revised plan on 15 Mar |
| On 20 Mar | 1,778 registered, ₹2,12,000 spent (71% of budget at 74% of the time) |
| What-if: ₹20k from Paid Social to Referrals | −56 and +197, net +140 (model) |

### What I saw when I tested it live (29 Nov 2026, Gemini free tier)

I ran these on the deployed site with a fresh thread for each question. Two answers were wrong the first time; I fixed the cause and re-ran them.

| Question | What happened |
|---|---|
| Which weekday brought the most registrations? | Before the SQL tool existed, it guessed from the three busiest dates. Now it runs SQL over registrations: Saturday, 441. |
| How many people came only on the second day? | First try queried raw check-ins and got 643, because unverified scans were counted. I added the `visits` view and told it which table answers which kind of question. Now it uses `person_funnel`: 620, which is right. |
| Average days from first touch to registration, and the fastest campaign | Before: it said the data couldn't link the two timestamps, which was false. Now: 6.96 days on average; Creator Partners fastest at 6.62. |
| Did registrations speed up after 15 March? | First try averaged trend points in its head and said +84% (the true figure for 1–31 March is +75%). Now it calls `compare_periods`, which also stops the second period at the last day with registrations: 25.5 a day before vs 47.9 after. |
| Paid Social cancellations vs everyone else | 8.82% vs 5.80%. |
| What revenue did the festival make? Which colleges sent the most people? | Said the data has neither, and why. |
| Which Pune bets passed their gates? | Squad captains scale, plus-one fix, paid kill, two waiting; it said the readings were simulated samples. |
| If College Partnerships had Paid Social's show-up, how many fewer would have come? | Pulled the metrics, then `calculate(385 − 450 × 0.5)`: 160. |
| Scale, change or cut, with tasks | Drafted the cards, but the first replies only said "review the cards". Now a thin reply after drafts triggers one more round, and the answer reads: scale Student Referrals (₹69) and College Partnerships (₹81) against the ₹142 blended; stop Paid Social (₹274) and Creator Partners (₹337), both above 1.75× with 50% show-up. Confirming a card created "Stop Paid Social" for Arjun Verma on the board. |
| Which campaign loses the most people, and where? | `diagnose_performance`: Paid Social, 128 people at registered → came, then 88 at lead → registered; Creator Partners 66 and 42. |
| Follow-up: why Paid Social's show-up is worse | 50.0% vs 85.6%, a 35.6-point gap; it said the reasons for no-shows aren't in the data. |
| After adding ₹10,000 to Referrals | Re-ran the tools: ₹105 a head against a new blended ₹148, still a scale call at 0.71×. |
| Are we on track, as of 20 March 2025? | First answer skipped the projection. Now: 1,778 registered, projected 1,887 through the gates against 2,200 (−313, a projection at 69% show-up), ₹2,12,000 spent. |

## Run it yourself

1. Import this repo into Vercel with the framework set to *Other*. No build step is needed.
2. Set `GEMINI_API_KEY` (a free key from <https://aistudio.google.com/apikey>). `GEMINI_MODEL` optionally pins a model.
3. Deploy.

Locally, `npx vercel dev` runs everything. Any static server runs everything except the analyst.

- **Tests:** `npm i && node tools/test-engine.cjs` covers snapshots, duplicates, the goal switch, attribution, `query_data`, the SQL views and their guards, period comparisons, the plan totals, and edits flowing through. Every expected number was cross-checked with pandas.
- **Rebuilding the seed:** `npm i xlsx@0.18.5 && node tools/build-seed.cjs data/Attendee_Dataset.xlsx data/seed.json` uses the same parser as the in-app import.

## What I used

- **Claude** (Anthropic, Pro plan) as my pair-programmer and analyst. It drafted code, the model and the slides. I set the approach, reviewed everything, and checked the numbers with my own pandas script.
- **Gemini** (Google AI Studio, free tier) powers the analyst.
- **Vercel** (Hobby) and **GitHub** host it.
- **Vendored, unmodified:**
  - Chart.js 4 (MIT)
  - SheetJS Community 0.18.5 (Apache-2.0)
  - AlaSQL 4.23 (MIT), loaded only when the analyst first runs SQL
  - the Geist, Geist Mono and Instrument Serif fonts (SIL OFL)

  Licences are in `/vendor` and `/fonts`.
- **Playwright with headless Chrome** for UI tests, including an analyst test against a mocked model.
- The deck was built in Claude Slides and exported to PDF.

## What isn't good enough yet

- **Saved work is per browser** (IndexedDB), not shared between people. Teams can pass state around with the JSON or `.xlsx` export. The next step is Supabase with sign-in.
- **The analyst depends on Gemini's free tier.** If several people use it at once, it can answer "busy, retrying". `/api/chat` has size limits but no authentication, which is fine for a demo and not for production.
- **A language model can still pick the wrong table or word something badly.** The views, the table guidance and the dictionary make that rarer, the numbers always come from tools, and the `ƒ` lines show exactly which query produced them, so a wrong answer can be caught.
- **Attribution follows the dataset's definitions.** Leads go to the first touch, registrations to the acquiring campaign, visitors to the check-in campaign. There's no multi-touch model, and reach isn't unique.
- **The what-if, the Pune plan and the gate readings are models or samples.** Every assumption is listed above, none of them is observed data, and the pre-filled gate readings are simulated to show each path.
- **The data editor checks types and duplicate keys,** but not every cross-table reference.
- **"Overdue" is judged against the chosen date,** so replaying 2025 behaves like a simulation. With live data it would be today.
