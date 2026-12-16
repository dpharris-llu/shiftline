# Shiftline architecture

The static page loads app.css and ten classic scripts in order. JavaScript shares browser scope because existing interactive controls use inline handlers. Serve the entire directory from localhost or HTTPS.

| File | Responsibilities |
| --- | --- |
| index.html | Shell, navigation, modal container and storage error banner |
| app.js | Role views, scheduling, approval, float and clock workflows, credential checks, geographic lookup and interval calculations |
| network.js | Hospital setup, sample roster expansion, persistent identifiers, IndexedDB transactions, migration, administration and derived census |
| clinical.js | Patient intervals, timed assessments, census changes, workload proposals, assignment validation and roster reconciliation |
| staffing.js | Operational requests, role inbox, offer validation, release and arrival transactions |
| breaks.js | Break planning, relief eligibility, interval coverage, handback and exception history |
| command.js | Hospital forecast, interval-specific float candidates and links to staffing requests |
| finance.js | Shared weekly minutes, labor scenarios, agency utilization and incremental offer costs |
| credentials.js | Clinical expiration records, role views, unit eligibility and midnight coverage limits |
| demand.js | Rolling demand projections, scenario editor, six-hour summaries and future gap requests |
| start.js | Restore selected role, open database, report startup failures |

## Operational flow

1. Boot reads the current snapshot or constructs the network from legacy browser data. No employee or patient data is downloaded from a hospital.
2. The hospital picker changes the active site. The staffing date selects a day record. Unvisited days derive from a local sample rotation.
3. A staffing day spans 07:00 through the following 07:00. A gap calculation splits at shift boundaries and the acuity change minute. Adjacent equal shortages merge. Float travel and actual attendance punches do not count toward planned unit staffing.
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
