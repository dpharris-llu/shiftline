# Shiftline report catalog

Reports are organized by the decision they support. **Export** means the current synthetic demo can download the relevant report. **In app** means the workflow has a board or records that can be reviewed today. **Planned** means the standalone report, its required data, or both are still open.

## Operational day to day

**Primary users:** Charge nurses, Central Staffing, house supervisors, and bedside nurses. **When:** During the shift and at handoff.

| Report | What it shows | Current availability |
| --- | --- | --- |
| Live staffing and coverage | Required, scheduled, checked-in, and confirmed RNs by unit and hour, with open gaps and unverified demand. | In app · Live coverage |
| Shift roster and changes | Current and prior published assignments, changes by employee, acknowledgment status, and overdue responses. | In app · Roster publication |
| Call-outs and replacement queue | Absence windows, uncovered minutes, open offers, accepted replacements, expected arrival, and remaining gaps. | In app · Call-outs and Staffing requests |
| Float and handoff tracker | Sending and receiving unit, release, travel, arrival, accepted care, and return status. | In app · Staffing requests and Live coverage |
| Break and meal relief | Planned break, assigned relief, actual handoff and handback, interruption, and missed relief. | In app · Break management |
| Timekeeping and payroll exceptions | Missing punches, incomplete tours, travel and meal allocations, approved corrections, and rejected export lines. | In app and export · Payroll reconciliation |

## Managerial decision-making

**Primary users:** Nurse managers, Central Staffing leadership, nursing executives, and finance. **When:** Daily staffing review, schedule publication, and weekly or pay-period review.

| Report | What it shows | Current availability |
| --- | --- | --- |
| Next 24–72 hours staffing risk | Expected demand and scheduled coverage by unit, peak gaps, and units needing action. | In app · Demand forecast and command center |
| Schedule readiness | Remaining vacancies, credential or absence conflicts, pending requests, and unresolved issues before publication. | In app · Six-week calendar and Roster publication |
| Coverage options and trade-offs | Qualified pickup and float candidates, source-unit risk, projected hours, handoffs, and estimated added cost. | In app · Staffing requests |
| Labor utilization and cost variance | Scheduled versus accepted worked hours, illustrative overtime and agency use, and base cost variance for the elapsed period. | In app and aggregate export · Labor costs and Operations reports |
| Work-limit exceptions and fatigue exposure | Rest, continuous-duty, consecutive-day, and hours exceptions with approval, reason, and follow-up. | In app · Work limits and approval records. Consolidated trend planned |
| Workforce capacity and credential readiness | Staffing capacity by unit and qualification, upcoming expirations, and shifts exposed to a lapse. | In app · Credentials and calendar. Consolidated capacity report planned |

## Analytical

**Primary users:** Workforce analysts, nursing informatics, finance, and planning teams. **When:** Weekly or monthly analysis and scenario planning.

| Report | What it shows | Current availability |
| --- | --- | --- |
| Coverage and shortage trends | Uncovered RN-hours, verified coverage, unverified time, and recurring shortages by campus, unit, shift, and period. | Unit and shift export available. Multi-period trend planned |
| Demand forecast accuracy | Forecast versus observed census, workload, and required RNs, with error by unit and forecast horizon. | Planned. Requires retained forecasts and verified actuals |
| Staffing scenario comparison | Effect of changes in demand, staffing rules, or candidate supply on projected gaps and cost. | Scenario views in app. Saved side-by-side comparison planned |
| Overtime, agency, and float trends | Worked hours and cost by labor source, overtime concentration, float direction, and changes over time. | Weekly modeled labor view available. Reconciled multi-period trend planned |
| Fill rate and time to fill | Requested and filled intervals, elapsed time to acceptance and arrival, partial fills, and unfilled aging. | Request history in app. Aggregate measures planned |
| Schedule stability and predictability | Changes after publication, acknowledgment delays, late call-outs, and their effect on coverage. | Roster and call-out histories in app. Trend report planned |

## Quality and safety

**Primary users:** Quality and Safety, nursing leadership, charge nurses, and clinical informatics. **When:** Shift review, incident follow-up, and quality committee review.

| Report | What it shows | Current availability |
| --- | --- | --- |
| Staffing shortfalls and skill-mix gaps | Uncovered RN-minutes, duration and severity of gaps, specialty deficits, and affected units. | Shortage export available. Specialty gap review in app |
| Staffing safety incidents and escalation | Event timeline, impact, owner, deadlines, acknowledgments, escalation, and evidence of resolution. | In app · Incidents. Period summary planned |
| Handoff and relief reliability | Delays between arrival and accepted care, missing handoffs, missed relief, and uncovered intervals. | Individual timelines in app. Reliability trend planned |
| Acuity verification and downtime | Stale or unverified demand, retained staffing floor, manual review, downtime roster, and reconciliation after restoration. | Verification history and unverified time available. Downtime reconciliation planned |
| Corrective actions and follow-up | Recurring issue, action taken, accountable owner, due date, and follow-up measurement. | Incident actions in app. Consolidated corrective-action report planned |
| Staffing and nursing-sensitive outcomes | Compare staffing exposure with measures selected by Quality and Safety, such as falls with injury or pressure injuries. Include appropriate denominators and review context before interpreting an association. | Planned. Requires validated quality and clinical data |

## Regulatory and accreditation

**Primary users:** Accreditation, compliance, nursing leadership, credentialing, and authorized survey support staff. **When:** Survey or audit preparation, periodic compliance reviews, and responses to specific requests. The hospital determines applicable requirements, reporting periods, and authoritative sources.

| Report or evidence packet | What it shows | Current availability |
| --- | --- | --- |
| Unit and shift survey tracer | Staffing plan and policy version, demand source, scheduled and confirmed staff, qualifications, deviations, decisions, and corrective action for a selected unit and shift. | Evidence available across demo screens. Linked survey packet planned |
| Applicable staffing requirements and exceptions | Required versus confirmed staffing under the applicable jurisdiction and policy, intervals below the requirement, approved exceptions, and response. | Synthetic staffing comparisons available. Jurisdiction-specific compliance report planned |
| Credential and competency evidence | Licensure, competency, orientation, restrictions, verification source, and validity at the time of assignment. | Demo credential views available. Authoritative HR verification planned |
| Roster, policy, and approval audit | Published roster versions, policy revision and effective date, changes and approvals, actor, timestamp, and reason. | Local versions and audit records available. Consolidated audit export planned |
| Staffing incident and improvement evidence | Selected event timeline, leadership response, corrective action, and follow-up evidence for an audit or survey. | Incident history in app. Survey-ready packet planned |
| Work hours, breaks, and payroll audit | Worked time, relief, premiums, cost-center allocation, corrections, and export acknowledgment for a defined period. | Synthetic payroll ledger and export available. Authoritative labor compliance reporting planned |
| Downtime and business continuity evidence | Approved downtime procedure, fallback roster, outage decision log, restoration checks, and reconciliation sign-off. | Planned |

## Shared report fields

Use hospital, unit, shift or date range, facility time zone, run time, policy version, data source, and verification status. Keep planned staffing, confirmed care coverage, and payable time separate. Aggregate reports exclude employee and patient identifiers. Individual records belong in authorized drill-down views.

See [capabilities by stakeholder](shifting-features.md), [rules and settings](rules-and-settings.md), and [requirements traceability](docs/traceability.md).
