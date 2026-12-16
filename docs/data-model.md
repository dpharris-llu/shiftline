# Shiftline data dictionary

**Schema 4 · release 3.9** · [JSON Schema](storage.schema.json) · [Complete synthetic example](example.json) · [Code map](architecture.md)

## Storage and migration

IndexedDB database `shiftline-network`, database version 1, object store `data`, key `current` holds one structured clone. Its root fields are `schema` (integer 4), `revision` (increasing integer) and `sites` (ordered array of three Hospital objects). Writes use a single transaction, checking the previous revision. A stale tab or write error displays an unsaved warning. Reload the authoritative tab before editing further. An unavailable database allows a session-only demonstration. There is no server synchronization, access enforcement or recovery from clearing the browser profile.

When no current record exists, boot reads `localStorage["shiftline.demo.3"]` into Valley. It retains the previous document untouched, assigns employee IDs, maps prior requests to the first RN and changes transit from 3 to 8. Five new units and night assignments are appended to each existing day. Previous dates, punches, original float pieces and profile credentials remain. Missing requests default to an empty list. Missing anchor defaults to the local day. The other two hospitals start with sample data. Subsequent launches read IndexedDB first.

For recovery, export the current IndexedDB record using browser developer tools before attempting repairs. On an isolated browser profile running the previous release, restore the saved legacy JSON under its original key and reload. This only recovers pre-migration data. Never clear a live profile as a migration step. Reset hospital replaces the selected hospital in the new model. It does not erase legacy storage or passkeys held by the device.

Preferences use localStorage keys beginning with `shiftline.demo.3.` followed by `role` (0–5), `site` (0–2), `compact` or `night` (boolean text). The active employee selection, filters and selected date live in memory. Changing hospitals resets the selected employee to the first local nurse. Browser storage is shared by pages on the same origin. Only use fictional data.

## Relationships

```mermaid
flowchart LR
  Network -->|sites| Hospital
  Hospital --> Units
  Hospital --> Staff
  Hospital -->|d| Days
  Hospital --> Requests
  Hospital --> StaffingRequests
  StaffingRequests --> StaffingEvents
  Segments -. caseId .-> StaffingRequests
  Hospital --> Audit
  Days --> Segments
  Days --> Events
  Days --> Acuity
  Days -->|optional care| PatientIntervals
  PatientIntervals -->|rn| Staff
  Acuity -->|derived| Census
  Requests -->|employeeId| Staff
  Segments -->|employeeId| Staff
  Events -->|employeeId| Staff
  Segments -->|unitId| Units
  Segments -. requestId .-> Requests
```

### Hospital

Each site contains string id (H1, H2 or H3), name, units, poolStart (integer base offset of the generated staff block), and optional points (1–10, default 4). Each of eight units has id, name, department and costCenter, all strings. Only display names, departments and cost centers are editable. The order is fixed. The array index determines rules and skills. The audit array receives a new object per logged edit with string id, at (UTC ISO instant), actor (display name and role), role (integer 0–5), date (selected staffing date) and message. Imported legacy messages have no matching audit object.

| Field | Type | Purpose |
| --- | --- | --- |
| staff | Nurse[] | Ordered roster shared by all dates. Keep positions stable for generated rotations. Each employee has a permanent id. |
| d | Object keyed by YYYY-MM-DD | Each value is one Day. Dates follow the browser’s local calendar. |
| requests | Request[] | Newest submissions first. Missing in earlier data, initialized to an empty list. |
| anchor | YYYY-MM-DD | Initial day for the sample rotation. Defaults to the current local date on first use or upgrade. |
| log | string[] | Newest activity first. Includes display identity, selected schedule date and message. No reliable event timestamps or tamper protection. |

`readDay(d)` computes a sample for an unsaved date without writing 42 days. `day()` materializes the selected date in memory. A later save persists it. Blank dates are therefore **sample rosters**, not confirmed empty schedules. The anchor keeps the original float exercise. Other days vary the first RN’s rotation and coverage. Saved dates take precedence over generated data.

### Identifiers and time

| Code | Meaning |
| --- | --- |
| i | Zero-based index in staff. Cached UI slot resolved from employeeId at load. |
| u | Clinical slots 0–7 within the hospital. Slot 8 is Transit on planned segments only. |
| a, b | Start inclusive and end exclusive, integer minutes after local midnight. A staffing day runs from 420 (07:00) through 1860 (07:00 next day). Require a < b. |
| t | Punch minute on the containing date. A closing punch may occur at 1860. |
| role | 0 Central Staffing Coordinator, 1 Nurse Manager, 2 Charge Nurse, 3 House Supervisor, 4 Staff Nurse, 5 Nursing Executive. |

Role names and navigation are hardcoded in `roles`. Role 4 selects a roster identity. Role selection changes demo controls. It does not authorize access. Use local wall time. For example 23:00 to 03:00 is [1380,1620). A 07:00 end means the next day. A 07:00 start means the selected day. No timezone offset or daylight-saving adjustment is stored.

### Common durable references

Each Segment, Punch and Request has string id, employeeId and unitId. The transit sentinel is TRANSIT. IDs are assigned at creation or first save. During hydration employeeId resolves the cached i of segments and punches. unitId resolves u. A Segment and Request also have start and end, and a Punch has at, in local YYYY-MM-DDTHH:mm format. Save derives these strings from the staffing date and minute fields. The values are wall times, separate from audit instants. A manual replacement creates a new segment record.

### Nurse

| Field | Type | Meaning |
| --- | --- | --- |
| id | string | Permanent site-prefixed seed identifier or random identifier for a newly added employee |
| kind | enum | Full-time, Part-time, Per diem, Traveler or Float pool |
| n | string | Display name, up to 32 characters from the editor |
| skills | integer[] | One or more qualified clinical unit codes. The first is a fallback punch location when there is no planned clinical unit. |
| demoKey | optional object | id contains WebAuthn credential ID bytes and pk contains the public key in SPKI format. Both are JSON arrays of integers 0–255. |

Profiles have no separate license, credential expiry, FTE or pay data. Never reorder staff or unit codes without migrating every reference, including embedded float originals.

### Day and scheduled segments

Each Day has three required arrays and an optional care map. `s` contains planned segments. `acu` contains eight unit workload tuples in unit-code order. `events` contains simulated punches. These streams serve different purposes. Punches do not automatically change scheduled coverage.

| Segment field | Type | Meaning |
| --- | --- | --- |
| i, u, a, b | integers | Nurse, unit, start and end as defined above |
| group | optional integer | Millisecond timestamp generated by Date.now() for a float. All pieces of the move share it. |
| original | optional Segment | Snapshot of the original assignment on each float piece. Cancellation restores one copy. |
| requestId | optional string | ID of the approved request that created this segment. Manual editing replaces a segment and can remove this link. Floating retains the original link inside original. |

One nurse can have adjacent assignments but cannot occupy overlapping intervals. Float example for RN 0: Telemetry [420,660), Transit [660,675), Stepdown [675,1140). A return float adds another travel interval and any remaining origin coverage. Transit counts toward scheduled hours and neither clinical unit. A group ID is local to the date and is not a durable transaction ID.

### Acuity and coverage

Each `acu[u]` is an ordered four-integer tuple. For example, `[13,4,4,660]` for Stepdown.

| Position | Field | Validation and interpretation |
| --- | --- | --- |
| 0 | Census | 0–100 patients |
| 1 | High-acuity count | 0 through census |
| 2 | Minimum RN floor | 0–100 |
| 3 | Change minute | 420–1860. Stepdown’s high workload starts here. Telemetry and Med-Surg high workload ends here. |

For each minute, add one point per high-acuity patient during the applicable window to census. Divide by the hospital points setting, round up and apply the minimum floor. Subtract scheduled clinical segments and retain only positive deficits. `gaps()` merges consecutive minutes with the same deficit into transient records `{u,a,b,n}`, where n is missing RNs. The marketplace adds d for the date. There is no persisted vacancy table. Total uncovered RN-minutes equal the sum of n × (b − a). Coverage percentages cap available capacity at demand in each minute.

This synthetic rule is not a validated clinical model. The following patient interval rules take precedence for units with individual plans.

### Requests and decisions

| Field | Type | Meaning |
| --- | --- | --- |
| id | string | 32 random bytes encoded as unpadded base64url |
| d | YYYY-MM-DD | Target day |
| u, a, b | integers | Clinical unit and requested interval |
| pickup | boolean | True requires an open gap throughout. False allows a self-scheduled proposal above demand. |
| note | string | Optional user text represented as an empty string when omitted, up to 150 characters |
| status | enum | Pending, Approved, Declined or Withdrawn |
| by | optional string | Display identity captured when resolved |
| reason | optional string | Decline explanation or empty on other decisions |

Each request links to its requesting employee. Only legacy requests default to employee 0. Submissions check date, qualification, shift overlap and overlapping pending requests. Pending claims reserve no capacity. Only Pending can transition. The staff nurse can withdraw. A manager or coordinator can decline or approve. Approval repeats eligibility checks and rechecks pickup demand minute by minute. An invalid request remains pending for withdrawal or decline. An approval writes a single segment immediately. Decisions are historical even if the schedule changes later.

**Example.** A Stepdown request for 660–900 covers 11:00–15:00. With a deficit of one RN from 660–1140, approval leaves 900–1140 available, or 240 RN-minutes. The same segment drives the calendar, daily board and marketplace. No payroll or clock event is created by approval.

### Punch events

| Field | Type | Meaning |
| --- | --- | --- |
| i, t, u | integers | Nurse, minute and clinical unit |
| type | enum | Clock in, Start meal, End meal, Transfer or Clock out |
| checks | optional object | Clock-in outcomes only. located, verified and review are booleans. Older punches can omit checks. |

Punches append in entry order. For each nurse on a date, times must increase. Clock in opens a work interval. Transfer changes its unit. Start meal pauses accumulated work until End meal. Clock out ends work. Displayed totals stop at the last punch. Review is a local flag, separate from scheduling approvals.

Location received does not prove campus presence. Verification is client-side only. Latitude, longitude, place labels, accuracy, biometric data and private keys are not written to this dataset. The browser loads static Census boundaries from california.json and reference points from places.json for display. Never put real staff, patient or payroll data into free text.

### Patient plans and acuity intervals

Release 3.2 keeps database version 1 and schema 4. Older Day records lack `care`. No eager migration is needed. A missing unit key generates synthetic slots from the original acuity tuple. The first edit, admission, transfer, assignment or applied proposal stores that unit’s full plan in `Day.care`. Keys are string unit slots 0–7. Values are arrays of PatientInterval. An empty array means zero remaining patients. Never substitute the baseline when a key is present but empty.

| Field | Type | Meaning |
| --- | --- | --- |
| id | string | Synthetic case label scoped to the hospital and staffing date. A transfer retains the originating label. Generated slots use the unit ID plus P and a sequence. Admissions use A and a random suffix. |
| a, b | integers | Half-open minute interval within [420,1860). Multiple disjoint intervals can have the same case label. |
| level | integer 0–4 | Zero follows the baseline window. Explicit 1–4 is the current synthetic workload score. |
| extra | boolean | A baseline high-acuity slot earns a second point during its unit window if level is zero. |
| dedicated | boolean | Requires an exclusive nurse. The case consumes one dedicated RN regardless of points. |
| rn | string or null | Hospital employee ID for the scheduled responsible RN. Null indicates an unassigned case. |

For a given unit and minute, use intervals containing the minute. Calculate the larger of the unit floor and the sum of dedicated cases plus the rounded-up quotient of shared points divided by hospital capacity. Recalculate gaps at each interval edge, schedule change and workload window boundary. The minimum is an aggregate estimate. Indivisible workloads can leave patients unassigned even when the count is met. Patient census and dashboard snapshots use the selected board minute, initially 07:00. Board time and unit selection are transient.

Only a nurse scheduled in the unit with the matching unit skill can receive an assignment. A dedicated case cannot share a nurse. A shared load cannot exceed the configured divisor at assignment time. An increase later can leave an overloaded lane that requires review. Proposals place dedicated cases first, then descending scores on the least loaded eligible nurse, preferring continuity on ties. The preview does not write changes. Applying it replaces the current assignments and explicitly shows residual gaps. This heuristic does not guarantee an optimal solution.

Edits split a patient interval at the board time and preserve earlier history. Responsibility ends at the next patient interval or the scheduled RN segment end, whichever comes first. Any remaining interval keeps the assessment and clears rn. A roster change clips invalid links when persisted. Releasing a float never transfers patients automatically. An admission starts at the board minute. A transfer or discharge ends responsibility and removes same-unit future plans for that case. A later cross-unit move blocks the operation. Transfers create an unassigned destination interval with the current score through day end. No patient identities carry over to a new staffing day.

The baseline tuple remains available for the floor and inherited window. Once a plan exists, change census through admissions, transfers and discharges. Later aggregate edits cannot overwrite individual plans in the UI. Assignments are planned, not proof of bedside presence. Only fictional IDs are used. There are no free-text clinical notes.

## Operational staffing requests

Hospital.staffing is an optional array of StaffingRequest records. A missing array reads as empty and is initialized on first submission. It is separate from Hospital.requests, which contains employee scheduling bids. Staffing requests are scoped to the active hospital. They use one RN per request and do not themselves raise unit demand.

| Field | Type | Semantics |
| --- | --- | --- |
| id | string | Unique local request identifier. Segment.caseId references it. |
| d | local YYYY-MM-DD | Staffing date within the site |
| u, unitId | integer 0–7, string | Receiving slot and permanent receiving unit identifier |
| a, b | staffing minutes | Requested interval, start inclusive and end exclusive |
| priority | enum | Routine, Urgent or Critical. Used to sort the inbox. |
| reason | enum | Increased acuity, Call-out, Break relief, New admission or Open shift |
| employeeId | string or null | Current offered employee. Cleared on decline or reopening. |
| from, sourceId | nullable unit slot and segment ID | Sending unit and original segment before release. Null for an available RN. The segment may no longer exist after release. |
| travel | integer | Minutes per direction for a float, 1–120. Zero for an available nurse or open request. |
| arrival | optional integer | Confirmed care acceptance minute, within [a,b) |
| state | enum | Open, Offered, Accepted, Arriving, Confirmed, Canceled, Missed |
| history | StaffingEvent[] | Chronological transitions. Each stores state, action text, UTC timestamp at, simulated actor and current nullable employeeId. |

### Transition rules

- Charge nurse, manager, coordinator or house supervisor creates Open. Central staffing or house supervisor selects an eligible nurse to move it to Offered. Offers do not add coverage.
- Only the selected staff nurse accepts or declines. Decline returns to Open. On acceptance, an available nurse moves to Arriving. A nurse assigned elsewhere moves to Accepted pending sending-unit release.
- A charge nurse or manager verifies handoff. The source segment must still match, the worker must retain the destination skill and the origin must have coverage including travel. Existing assigned patients block release. An approved release creates a transit hold and preserves the source segments outside the absence.
- On receiving confirmation, replace the hold with outbound transit, destination coverage from actual acceptance to b and any planned return travel. A late arrival contributes no retroactive coverage. An unscheduled RN gets only the confirmed destination segment. Both finish Confirmed. A projected return is not a verified handoff.
- Leads or staffing can return a pending offer or acceptance to Open or cancel before release. A missed arrival ends in Missed. For a released float the transit hold remains unavailable until the planned return. No destination segment is added. Use a new request to cover residual gaps.
- Segments carrying caseId are locked to the workflow. Terminal records retain history. This simulation cannot correct a completed itinerary. No punches or patient assignments are generated by staffing decisions.

### Notification behavior

Action counts and latest updates are derived at render time. Open routes to coordinators and house supervisors, Offered to the selected employee, Accepted and Arriving to charge nurses and managers. The same charge role represents both units. Staff only see currently linked requests. Executives can review. Dates and priority are displayed, with action items sorted first. No read receipts, external notification service, cross-device sync or authenticated authorization exists. Reason text is stored locally and must be fictional.

## Change history and maintenance

| Revision | Storage impact |
| --- | --- |
| Legacy browser 3.0 | Staff, date records and log. Optional public credential and punch checks may be absent. |
| Legacy browser 3.1 | Additive requests, anchor and optional segment requestId. Existing dates remain intact. No storage key change. |
| 4 · network | IndexedDB migration, stable references, three sites, eight units each, overnight timestamps, employment types, structured audit and configurable divisor. |
| 4 · release 3.2 | Optional Day.care interval map. Existing data loads unchanged. The prior app cannot interpret saved patient plans. Preserve the IndexedDB snapshot before any rollback. |
| 4 · release 3.3 | Optional Hospital.staffing, StaffingEvent history and Segment.caseId. Existing data needs no rewrite. Earlier clients do not enforce segment locks. Preserve the current snapshot before rollback. |
| 4 · release 3.4 | Optional Day.breaks defaults to an empty list. No rewrite or database upgrade. Older clients ignore relief and schedule locks. Reload open tabs before editing. |
| 4 · release 3.5 | Derived command center only. No migration or new stored fields. Default lookahead is four hours with all units visible. |
| 4 · release 3.6 | Temporary recommendation rows only. Schema 4 stays unchanged. No migration. Travel defaults to 15 minutes each way. |
| 4 · release 3.7 | Derived labor report and incremental offer costs. No stored fields or migration. Rate scenarios reset on reload. |
| 4 · release 3.8 | Optional Nurse.clinicalExpiry. Absent records use synthetic defaults. Existing schema 4 data needs no rewrite. Older clients ignore these checks. |
| 4 · release 3.9 | Optional Hospital.projections defaults to an empty array. No migration. Earlier clients ignore scenario inputs. |

For future changes, update this dictionary, the schema and fixture in the same commit. Record defaults, migrations and effects on older data. Verify a fresh load, an upgraded record and a save/reload. A breaking change needs explicit migration and recovery instructions before deployment.

## Breaks and meals (release 3.4)

Each Day may contain a `breaks` array. Records are hospital-local. The staffing day runs from minute 420 to 1860, including the next morning. Intervals include the start and exclude the end.

| Field | Meaning |
| --- | --- |
| id, owner, relief | Unique break ID, scheduled employee ID and temporary employee ID. Null relief flags a gap. |
| u, unitId | Unit index and stable ID. The owner's segment must contain the interval. Travel is excluded. |
| type, minutes | Rest or Meal and intended duration of 1 to 120 minutes. |
| a, b, stop | Planned start, planned end and optional actual handback minute. Absent or null stop uses b for projections. |
| key, parent | Optional automatic planning key from employee, continuous tour start and rule offset. A resumed slot references the interrupted record by parent ID. |
| status | Planned can become Active after handoff, Missed or Canceled. Active ends as Completed or Interrupted after handback. |
| history | Array of actor display name and role, ISO timestamp at, action and reason strings. Automatic generation starts with empty histories and one batch audit entry. Use synthetic reasons only. |

Adjacent pieces, including travel, form a tour. At 4, 6, 8 and 11 hours the planner targets offsets of 105, 240, 390 and 570 minutes respectively. The second slot is a 30-minute meal. Others are 15-minute rests. Generation is per unit, skips existing noncanceled keys, and may omit windows that cannot fit. Review short segments manually. These examples do not represent hospital or legal policy.

The projected roster splits the original segment around the absence and adds a qualified, free relief employee for that interval. Missing relief reduces headcount. Missed and canceled records leave headcount unchanged. Interrupted records use the actual stop and allow a linked slot for remaining minutes. Recorded intervals reserve both employees against conflicting work. The timeline retains scheduled shift hours. Patient assignment views substitute the relief ID on a copy and are read-only during the interval. The original clinical record remains intact. No time clock, location or passkey fields change.

## Hospital command center (release 3.5)

The selected hospital and staffing date supply the roster, patient demand, relief records and staffing requests. Board time starts at 07:00 and is shared with patient views. Lookahead and filtering are transient. The forecast ends at the earlier of the chosen horizon or 07:00 next day. Each unit row contains its index u, effective RN count have, required count need, clipped shortage windows, status and qualified pool. Each window [a,b) has deficit n. RN-hours sum (b − a) × n across windows divided by 60. Units short at board time are excluded from the later-risk count. Filtering does not change totals.

The header counts distinct float pool employees free throughout the window. Each unit lists qualified employees free for its first shortage, or the whole window when covered. Overlapping shifts, travel, relief duty and unresolved staffing offers or assignments exclude candidates. The same person may qualify for several units. These lists cannot establish willingness, attendance or legal eligibility. Request one RN opens the existing staffing form with the clipped times and unit. Only submission creates a staffing record. The executive view is read-only.

## Coverage recommendations (release 3.6)

Opening an offer or changing travel time computes a new list for that hospital and staffing date. The existing candidate check excludes missing unit skills, incompatible shifts, travel outside the source shift, break or relief conflicts, overlapping offers and moves that would leave the source short. Submission checks eligibility again.

Each temporary row has employee index i, projected minutes daily and weekly, minutes ot above 2,400 per Monday–Sunday staffing week, distinct patient count handoffs, booleans pool and transfer, and display text route. Totals use saved days or the same sample days as the calendar. They include travel and valid relief duties. Original shifts retain break minutes. A pickup adds the request duration. A transfer uses existing minutes. Unconfirmed offers on other dates do not count. Handoffs count distinct patient IDs assigned to the source RN during departure through return. Zero recorded assignments may reflect incomplete charting.

Order by lowest ot, then fewest handoffs, shortest projected day, float pool membership first, pickups before transfers, shortest week and finally staff index. Unit qualification is mandatory. The 40-hour indicator is an illustrative workload estimate. It cannot calculate payroll, contractual overtime or fatigue limits. Confirm actual workload and availability before offering. Rankings are never saved. Only the chosen offer uses the existing staffing request and history fields.

## Labor costs (release 3.7)

The weekly report and recommendations share laborMinutes(d), which returns daily and weekly scheduled minutes per staff index using the 3.6 rules above. The selected date determines the Monday–Sunday staffing week. Sample rosters fill unsaved days. All scheduled breaks are modeled as paid. Punches, benefits, differentials and agency contract terms are excluded.

Each employment group and the hospital total accumulate minutes, base dollars, ot minutes and premium dollars. For each employee, base equals weekly hours times the rate. Only hours above 40 receive an additional half rate. Grouping follows the employee calculation. Projected cost equals base plus premium. Agency share equals Traveler minutes divided by all scheduled minutes, or zero for an empty week. Traveler is a proxy for agency labor.

Illustrative hourly USD rates are 60 full-time, 60 part-time, 72 per diem, 115 traveler and 68 float pool. A session-only map keyed by hospital object holds overrides of 1 to 1,000 USD with cent precision. Reset rates removes that hospital's override. Reload clears all overrides. No rate or cost data enters IndexedDB or the audit trail.

Temporary recommendation field cost is the added weekly dollars for a pickup including only new overtime. Transfers add zero hours under this model. For example a two-hour pickup from 39 to 41 hours at $60 adds $120 base and $30 premium. Amounts are rounded for display. Cost has no effect on eligibility or ordering.

## Clinical credentials (release 3.8)

Nurse.clinicalExpiry is separate from device passkeys. Each of RN (license), BLS and ACLS is a local YYYY-MM-DD expiration date or null for missing. All three keys are required when the object exists. New staff start with all three missing. A save replaces the current snapshot and logs actor, date and values in the existing hospital audit. No license numbers, images or verification service are used.

For compatibility, an absent object supplies labeled, unverified sample dates relative to the hospital anchor. RN expires after 730 days and BLS and ACLS after 365. Sample BLS expires one day before the anchor for employee numbers above 220 divisible by 10, otherwise after 21 days for multiples of 17. These defaults are for synthetic demonstrations only.

The skills array records unit competencies. Every unit requires RN and BLS. Original Stepdown, Medical ICU, Surgical ICU, Critical Care and Emergency unit slots also require ACLS, even after renaming. The selected date determines status. Missing or past required dates take priority over expiration within 30 days. Shift risks check scheduled clinical segments through the last working minute. A credential remains valid through midnight exclusive of the next day. A shift ending at midnight needs only the starting date. Travel is excluded.

Managers and central staffing can edit. Staff nurses see themselves. Other roles can review. Role switching is a demo feature. Changes affect projections for all dates, including historical views. The schedule and costs retain original hours. Effective coverage and patient teams exclude ineligible minutes. Assignment, float destination, marketplace, staffing candidate, arrival and relief checks use the requested interval. There is no automatic cancellation or replacement.

## Demand forecast (release 3.9)

Hospital.projections holds synthetic planning assumptions. Each record has a unique id, stable hospital unitId, staffing date d (YYYY-MM-DD), local start minute a (420–1859), kind and integer qty (1–100). Admissions and Discharges count patients. Acuity increase and Acuity decrease adjust total shared workload points. A change applies from a through the rest of that staffing day, ending at 07:00 exclusive. Earlier assumptions on the same date apply at the start of a later window. Edits replace the record by ID. Removal deletes it. These actions use the existing audit and browser persistence. No patient identifiers are stored in assumptions.

The transient view starts in Plan for all units over 72 hours. It uses the selected staffing date and board time, with 24 and 48 hours also available. Baseline uses saved or sample daily data without assumptions. Plan adds the saved changes. Sample surge substitutes a daily illustrative pattern. At 10:00 it admits 10% of each unit’s configured census rounded up, at 13:00 adds that many points and at 15:00 discharges half that count rounded down. No empirical probabilities are implied.

Each admission adds one shared patient and one point. Discharge removes one of each. Shared headcount is floored at zero and shared workload is limited to 1–4 points per remaining patient. A warning indicates clipping. Dedicated cases retain their RN. Required staffing is the larger of the unit floor and dedicated count plus rounded-up shared points divided by hospital capacity. The forecast subtracts eligible coverage separately for each unit, then sums positive deficits. It splits at clinical, acuity, scenario, effective shift, six-hour and staffing-day boundaries. RN-hours short sum deficit times interval minutes divided by 60. Peaks are simultaneous unit totals. Staffing days use local wall-clock minutes without daylight-saving adjustments.

Forecast calculations do not change clinical census or shifts. A submitted request uses the existing staffing workflow and the gap’s own staffing date. Removing a scenario does not cancel requests already submitted.
