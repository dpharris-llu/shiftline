# Shiftline architecture

The static page loads app.css and twenty-seven classic scripts in order. JavaScript shares browser scope because existing interactive controls use inline handlers. Serve the entire directory from localhost or HTTPS.

| File | Responsibilities |
| --- | --- |
| index.html | Shell, navigation, modal container and storage error banner |
| app.js | Shared shell, role views, state and modal services, six-week planning and marketplace approvals |
| network.js | Hospital setup, sample roster expansion, persistent identifiers, IndexedDB transactions, migration, administration and derived census |
| clinical.js | Patient intervals, timed assessments, census changes, workload proposals, assignment validation and roster reconciliation |
| staffing.js | Operational requests, role inbox, offer validation, release and arrival transactions |
| breaks.js | Break planning, relief eligibility, interval coverage, handback and exception history |
| command.js | Hospital forecast, interval-specific float candidates and links to staffing requests |
| finance.js | Shared weekly minutes, labor scenarios, agency utilization and incremental offer costs |
| credentials.js | Clinical expiration records, role views, unit eligibility and midnight coverage limits |
| demand.js | Rolling demand projections, scenario editor, six-hour summaries and future gap requests |
| workforce.js | Leave, availability, swap consent and revalidation, projected vacancies and backfill links |
| rotations.js | Anchored recurring rules, six-week draft expansion, protected occurrences and recurrence editors |
| work-limits.js | Hospital policy, combined duty intervals, work-limit decisions, exception evidence and clock-out conflict review |
| publications.js | Draft review, immutable published rosters, version comparisons and local acknowledgments |
| callouts.js | Interval-based call-outs, clinical review links and linked replacement requests |
| daily-schedule.js | Daily roster views, projected staffing intervals, segment editing and planning floats |
| time-clock.js | Attendance controls, local passkey checks, and geographic lookup |
| live-coverage.js | Unit presence and handoff records, actual relief, live headcounts and elapsed vacancies |
| safeguards.js | Per-unit ratio and specialty policies, distinct-RN matching, verified acuity floors and review workflow |
| incident-evidence.js | Projected and live shortage evidence, acuity verification state and exact RN-minute calculations |
| incidents.js | Local incident routing, named owners, deadline monitoring, notifications, acknowledgment and evidence-based closure |
| payroll.js | Punch-based ledger, payable intervals, synthetic earning lines, batch review, export and corrections |
| operations-report.js | Aggregate verified coverage, staffing adjustments, report history and CSV |
| hospital-policy.js | Per-hospital scheduling, pay, clinical, relief and escalation policy settings |
| shift-priority.js | Effective-dated offer order, competing bids, exceptions and decision history |
| california-staffing.js | California unit classification, point-in-time numerical floors and below-minimum warnings |
| about.js | About page and shared navigation entry for all demo roles |
| start.js | Supply scheduling and clock dependencies, restore selected role, open database and report startup failures |

## Operational flow

1. Boot reads the current snapshot or constructs the network from legacy browser data. No employee or patient data is downloaded from a hospital.
2. The hospital picker changes the active site. The staffing date selects a day record. Unvisited days derive from a local sample rotation.
3. A staffing day spans 07:00 through the following 07:00. A gap calculation splits at shift boundaries and the acuity change minute. Adjacent equal shortages merge. Planned unit staffing accounts for float travel, approved leave and reported call-outs. Attendance punches remain a separate stream.
4. Role screens read the same active roster. Request eligibility and recalculation run against the selected hospital. The application does not enforce production permissions.
5. Saving appends local activity, adds durable references and queues a complete network snapshot. A transaction checks the revision before committing. This prototype has no background sync or authoritative payroll clock.

## Regression checklist

- Load the previous schema fixture, reload and verify requests, shifts, activity and punches.
- Confirm 750 default employees, 24 units and census totals of 164, 168 and 168 on an unmodified date.
- Add 19:00–07:00 and verify the next calendar date in the saved end field. Reject an overlapping 23:00–03:00 assignment.
- Switch hospitals and return. Verify no assignment moved between sites.
- Submit an employee pickup, approve it and inspect the same employee’s schedule. Test withdrawal and a stale opening.
- Simulate the original same-day float, confirm transit is uncredited and fill interim relief.
- Verify mobile passkey, denied-location and review flows. Confirm neither coordinates nor private keys appear in storage.
- Check the saved snapshot and fixture against [schema 4](storage.schema.json). The schema validates record shapes. Application tests cover interval and reference consistency.

## Run the browser regression

From the repository root, start the local server described in the README. In a Python environment with Playwright, Chromium and jsonschema available, run `python tests/network.py http://127.0.0.1:3000/`. The test uses isolated browser contexts for the fresh dataset and legacy fixture.

## Clinical regression

Run `python tests/clinical.py http://127.0.0.1:3000/` against the same local server. It checks assignment capacity, dedicated-care conflicts, proposal approval, reload, timed admission, transfer, discharge, drag and drop, early release, mobile width and schema validation. The optional `--fixture` switch regenerates the synthetic example from an isolated test browser.

## Staffing regression

Run `python tests/staffing.py http://127.0.0.1:3000/` against a local server. The isolated test checks the fresh schema, cross-role routing, stale source coverage, transit, delayed arrival, partial return, alternate employees, decline, missed arrival and mobile layout. Use `--fixture` to regenerate the example from a delayed float. The clinical test can independently generate a patient-focused example.

Run `python tests/breaks.py http://127.0.0.1:3000/` for projected relief, handoff, interruptions, missed meals, uncovered minutes and persistence. Use `--fixture` to regenerate a break-focused example.

Run `python tests/command.py http://127.0.0.1:3105/` with a local server on port 3105 to check the command center, request persistence, overnight bounds and mobile width.

Release 3.6 adds rankCoverage and showRanking in staffing.js. Run `python tests/ranking.py http://127.0.0.1:3106/` with the app served on port 3106 to verify eligibility, overtime ordering, alternate selection, schema compatibility and reload.

Run `python tests/finance.py http://127.0.0.1:3107/` against a local server to verify weekly totals, overtime boundaries, agency use, rate scenarios, mobile width, offer comparisons and persistence.

Run `python tests/credentials.py http://127.0.0.1:3108/` with the app served on port 3108 to check missing credentials, shift risks, offer exclusion, midnight expiration, reload and schema compatibility.

Run `python tests/demand.py http://127.0.0.1:3109/` to verify scenario math, midnight boundaries, clinical separation, future requests, mobile layout, storage and schema compatibility.


## Workforce regression

Run `python tests/workforce.py http://127.0.0.1:3000/` against the same server. The browser test covers late leave after both nurses consent, stale-tab writes, preservation of original assignments, visible vacancies and backfill, a successful cross-date swap, changed assignment IDs, additional overtime, availability and preference handling, overnight boundaries, relief eligibility, competing bids, reload, mobile width and schema validation.

Swap approval changes both assignment owners and writes the disposition into one revision-checked network snapshot. Each slot captures the original assignment ID, employee, unit, staffing date and minutes. Editing or trading an assignment replaces its ID, which invalidates earlier consent. If another tab has already saved a newer revision, the write aborts. Workforce and marketplace decisions reload the authoritative snapshot into the stale view and display the storage warning.


## Rotation regression

Run `python tests/rotations.py http://127.0.0.1:3000/` against the same server. It uses a fixed synthetic staffing date to verify anchored recurrence, end dates and overnight shifts, availability and preference integration, visible vacancies, read-only review, repeat application, protected leave and relief assignments, completed exchanges, manual overrides, concurrent draft saves, reload, schema compatibility and mobile width. Applying a rotation draft saves a single revision-checked planning snapshot for the site.


## Work limits regression

Run `python tests/work_limits.py http://127.0.0.1:3000/` against the same server. The suite tests combined duty across units, actual time replacement, manager versus coordinator approval, 07:59 and 08:00 rest boundaries, downstream rest, continuous and consecutive duty checks, rotation skips, swap approval, duration-neutral floats, operational offer approval expiry, overrun review, schema validation and reload.


## Publication and call-out regression

Run `python tests/publication.py http://127.0.0.1:3000/` against the same server. The test covers draft approval, publication with vacancies, immutable history, exact staff changes, acknowledgment, missed deadlines and retry, stale-tab prevention, partial call-outs, preserved punches, declined offers, delayed care acceptance, remaining vacancies and reload.

Publication and staffing records use the same revision-checked IndexedDB snapshot. A report adds the absence and its first replacement request atomically. Projected coverage applies call-outs to the effective roster without changing scheduled segments or the attendance stream. Staffing requests retain their existing acceptance and handoff states.


## Live coverage regression

Run `python tests/live_coverage.py http://127.0.0.1:3000/` against the same server. It checks the 15:00 check-in and 15:15 handoff, a retained 15 RN-minute gap, departure, float travel ending at physical check-in, late patient acceptance, actual break handback, call-out clipping, schema validation, reload and mobile width. The existing time clock and daily schedule suites continue to run through their normal browser entry points after extraction.


## Staffing safeguards regression

Run `python tests/safeguards.py http://127.0.0.1:3000/` against the same server. The scenarios cover full RN headcount with a specialty gap, distinct nurse matching, the shared patient limit, an acuity review expiring at its exact boundary, preservation across staffing dates and reload, explicit recovery, a qualified specialty offer, sending-unit specialty protection, and blocking a planned release with no verified baseline.


## Incident regression

Run `python tests/incidents.py http://127.0.0.1:3000/` against the same server. It verifies 25 uncovered RN-minutes across two deficit levels and a later surplus, acknowledgment and estimated arrival without closure, linked staffing requests, verified resolution, failed delivery and backup routing with a stable incident ID, time-based escalation after acknowledgment, stale acuity verification, reload, schema conformance and mobile width.

## Payroll and reporting regression

Run `python tests/releases_318_319.py http://127.0.0.1:3000/` against the same local server. The test exercises pending CSV, the T14.1 690-minute allocation, T14.2 rejected-line retry, a linked reallocation, weekly premium separation, an audited missing clock-out, verified zero demand, the rejected override and its history, a bounded increase, saved as-known results, aggregate CSV, the T11.1 exact overlap boundary, the T11.2 overnight pickup remainder, reload, mobile width and schema validation. Use `--fixture` to add the two releases’ synthetic records to the existing example. The previous suites remain the evidence for their individual workbook cases.

## Hospital policy regression

Run `python tests/hospital_policy.py http://127.0.0.1:3000/` against the local server. It checks that policy saves affect clinical demand, payroll, scheduling defaults and incident routing, and validates the saved snapshot, isolation by hospital, read-only roles and reload behavior.

## Assignment priority

Load shift-priority.js after hospital-policy.js and before start.js. The shared evaluator consumes the existing credential, workforce and work-limit checks. Staffing compares qualified candidates at offer time. Marketplace approvals compare eligible pending bids only where their intervals overlap. Reranking happens immediately before submission. Offer acceptance and handoff check eligibility again without displacing an existing offer for a later applicant.

Run `node tests/shift_priority.cjs` from the project root for deterministic logic checks. Pass a temporary output filename to capture the synthetic snapshot. With a local server, run `python tests/shift_priority.py http://127.0.0.1:3000/` for browser coverage. Also run the staffing, ranking, workforce, work limits, hospital policy and network regressions.

## California staffing ratio regression

Run `python tests/california_staffing.py http://127.0.0.1:3000/` against the local server. The test verifies the single-ratio catalog, a stricter independent staffing requirement, projected and confirmed shortages, the exact recovery time, outpatient review prompts, the optional ED presence check, and schema and reload behavior.
