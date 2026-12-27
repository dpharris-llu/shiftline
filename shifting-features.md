# Shiftline capabilities by stakeholder

This guide describes the browser demo through Releases 3.18 and 3.19 and the hospital policy settings in this branch. Role switching simulates access. Use synthetic data. See [Rules and settings](rules-and-settings.md) for fixed system rules, configurable hospital policies, and settings still pending.

## Staff nurses, float pool and per-diem nurses

- **My schedule and roster notices** show assigned shifts, published changes, and acknowledgment status. Nurses can acknowledge or decline changes.
- **Availability, leave, and swaps** let nurses record dated or recurring availability and preferences, request leave, propose swaps, and respond to swap requests.
- **Shift marketplace** lets nurses find open intervals, request part or all of a shift, withdraw pending requests, and respond to staffing offers.
- **Time clock and live coverage** let nurses record demo punches and unit presence. Local passkey and location checks support the demonstration.
- **Break management** shows scheduled relief, handoffs, interruptions and handback.

## Charge nurses

- **Patient assignments** shows unit census, workload, dedicated assignments, and unassigned patients. Charge nurses can record synthetic admissions, transfers, assessments, and discharges, review a proposed assignment plan, and apply changes.
- **Staffing safeguards and live coverage** let charge nurses verify the acuity floor, record care acceptance and release, and compare required, projected, checked-in, and confirmed staffing.
- **Break management** supports requesting or arranging qualified relief and recording interruptions and handback.
- **Call-outs and incidents** support reporting affected intervals, reviewing uncovered time, requesting replacement coverage, and recording escalation actions.
- **Operations reports** shows coverage measures and lets a charge nurse submit a timed staffing adjustment for manager review.

## Nurse managers

- **Schedule and rotations** support reviewing six-week drafts, applying repeating patterns, filling gaps, and preserving protected assignments.
- **Approvals** supports decisions on pickups, leave, swaps and work-limit exceptions, with eligibility and conflict checks.
- **Roster publication** saves reviewed versions, tracks changes and acknowledgments, and routes outstanding items for Central Staffing follow-up.
- **Hospital policies, credentials, and staffing safeguards** provide configuration of supported policies, unit staffing requirements and work limits, and review of credential risks.
- **Operations reports and payroll reconciliation** let managers review trends and staffing adjustments, save aggregate reports, review worked time, and approve synthetic payroll batches.

## Central Staffing coordinators

- **Schedule and command center** show staffing by hospital, unit, date and interval, including projected gaps, forecasts, and available staff.
- **Staffing requests** support vacancy intake, candidate ranking, qualified pickups, float offers, sending-unit checks, travel and receiving-unit handoff.
- **Call-outs and roster follow-up** support replacement coverage, unresolved acknowledgment review, and local response tracking.
- **Hospital network and policies** support unit settings, credential requirements, cost centers, and supported hospital policy changes.
- **Payroll reconciliation** supports reviewing worked intervals, recording an audited missing clock-out, approving synthetic batches and handling export exceptions.

## House supervisors

- **Hospital overview, command center, and live coverage** show demand, projected coverage, unit presence, confirmed care, and active shortages across units.
- **Staffing requests and incidents** support escalation response, recording follow-up and estimated arrival, and monitoring whether shortages have resolved.
- **Labor costs, operations reports, and payroll reconciliation** provide modeled labor, aggregate coverage, and read-only payroll review.

## Nursing executives

- **Hospital overview and operations reports** show uncovered RN-hours, verified coverage, float utilization, missed relief, and estimated base cost variance for the selected scope.
- **Labor costs** provides weekly labor projections, illustrative overtime and agency utilization.
- **Report history and CSV export** support viewing saved as-known results and exporting aggregates without employee or patient identifiers.
- **Incidents** surfaces cases routed to executive review when configured escalation steps are reached.

## Payroll and finance

- The demo payroll workflow reconciles synthetic punches, transfers, meals and paid time by unit and cost center. It produces base, premium and travel entries, exports CSV, tracks acceptance and rejection, retries corrected lines, and supports linked reversals and replacements.
- A dedicated payroll analyst is an intended stakeholder. The demo exposes approval and correction to the coordinator and manager roles. External payroll exchange and hospital-approved earning rules require integration and policy validation.

## Policy owners and affected stakeholders

| Stakeholder | How they use or influence Shiftline |
| --- | --- |
| **Nursing practice and clinical informatics** | Own unit staffing standards, skill-mix requirements, acuity mapping, and verification policy. The demo supports sample settings and synthetic validation cases. |
| **HR, credentialing and labor relations** | Own employment and qualification sources, bidding and eligibility rules, rest and work limits, and labor agreement interpretation. The demo uses a local directory and synthetic credential records. |
| **Hospital finance and payroll leadership** | Own rate, earning-code, differential, travel, cost-center and payroll correction rules. |
| **IT, privacy and compliance** | Own identity, source interfaces, access enforcement, retention, downtime procedures, and acceptance evidence for go-live. |
| **Patients** | Benefit through continuity of care and visibility into staffing gaps. They have no direct access to the system. |

See the [handoff](docs/handoff/START-HERE.md), [requirements traceability matrix](docs/traceability.md), and [detailed requirements](docs/handoff/Nursing-GFR-Detailed.pdf) for implementation evidence and unresolved acceptance work.
