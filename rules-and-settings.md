# Shiftline rules and settings

Shiftline has two sets of rules. **System rules** protect assignment, coverage, payroll, and audit records after implementation. **Hospital policies** reflect how a facility operates and may be changed by authorized users.

## Set 1. System rules that stay fixed

These rules have no settings toggle. A change to one of them is a system design change that needs review, testing, and a plan for existing records.

| Rule | What Shiftline must preserve |
| --- | --- |
| Time and overlap | Every interval includes its start and excludes its end. A shift ending at 11:00 can be followed by one beginning at 11:00. An assignment has positive duration, and the same nurse cannot be counted twice for simultaneous clinical work. Preserve the original timestamp and time-zone context when determining elapsed time. |
| Eligibility and staffing minimums | Check the applicable unit qualification, credentials, availability and binding minimums before committing an assignment. Apply the highest applicable minimum. A patient designated for dedicated care has an exclusive qualified nurse. One nurse cannot fill multiple simultaneous specialty positions. |
| Acuity review | Show whether demand is verified, stale, or unverified. Keep the last verified minimum until a new verification supports a change. Record refused adjustments that would fall below a binding requirement. |
| Roster and absence records | A partial pickup fills only the approved interval. A swap requires both nurses’ consent and a final eligibility check. Leave or call-out removes only the affected coverage interval and preserves the original assignment and earlier worked time. Publish changes as new roster versions and retain prior versions and responses. |
| Confirmed clinical coverage | Keep scheduled work, physical presence, accepted care, and paid time as distinct records. Live credit requires qualified presence and accepted responsibility. Travel earns zero direct care credit. Actual relief stays in effect through documented handback. Hospitals may choose an approved way to provide the required evidence. |
| Coverage reporting | Count uncovered RN-minutes where the shortage occurs. Cap covered minutes at demand in each interval so later surplus cannot offset earlier shortages. Report unverified time separately. A percentage with zero verified required minutes is unavailable. |
| Payroll integrity | Hold incomplete or conflicting time for review. Preserve source punches and reviewed corrections. Use stable export line IDs, retry only rejected lines, and correct an accepted allocation through linked reversal and replacement records. |
| Access and audit | Enforce role and facility scope in production and protect sensitive data. Record policy and approval changes with actor, timestamp, and revision. Keep the policy version used for a published roster, accepted payroll batch, or saved report so its original result can be reproduced. The current demo simulates roles and stores records in the browser. |

## Set 2. Hospital policies that can change

Every alert threshold is a configurable policy requirement. See [Alerts and warnings](alerts-and-warnings.md) for implemented controls and pending settings.

The settings below belong to the hospital. In the demo, switch to **Central Staffing Coordinator** or **Nurse Manager**, then open **Hospital policies**. Some settings belong to a unit or an individual workflow. Values shown are demo defaults. **Pending** marks a policy that still needs an in-app setting.

The target behavior is to scope settings by hospital or unit, record who changed them, and apply new versions from an effective date. Previously finalized records keep the values used at the time. The demo has local revisions and preserves selected decisions, with effective dating for general policy changes still pending.

| Policy | Demo default or behavior | Where to change it |
| --- | --- | --- |
| Staffing calendar | The staffing day runs 07:00 to 07:00 in browser-local time. The staffing week starts Monday for work limits, projected labor, and payroll premium. | **Hospital policies → Edit scheduling → Staffing week starts**. **Pending:** staffing-day start, facility time zone, clock-change handling, and the separate planning-calendar and rotation week anchor. |
| Rotations and availability | Six-week planning view with dated rotation rules. Staff can specify dated or recurring availability. | **Six-week calendar → Rotation rules** and **Leave & swaps → Availability**. **Pending:** planning horizon. |
| Credential requirements | RN and BLS by default, with ACLS for designated units. Credential dates are evaluated at local day boundaries. | **Hospital network → Edit unit → Required credentials** and **Credentials → Edit credentials**. Edit nurse competencies and specialties in **Credentials**. **Pending:** exact intraday expiration and hospital-specific credential sources. |
| Work limits and rest | The work-limit policy starts paused. Sample limits are 10 hours minimum rest, 16 hours maximum continuous duty, seven consecutive staffing dates, and manager approval above 8 daily or 40 weekly hours. Swaps have a separate 40-hour weekly threshold when the policy is paused. | As **Nurse Manager**, open **Hospital policies → Work limits** or **Labor costs → Configure work limits**. Change the fallback swap threshold in **Hospital policies → Edit scheduling**. |
| Workload model and acuity | Four workload points per RN, with one base point per patient and one additional high-acuity point in the configured window. | **Hospital policies → Edit clinical workload**, **Hospital network → Edit unit → High-acuity workload window**, and **Acuity → Edit demand**. Record individual patient scores in **Patient assignments**. **Pending:** selection and versioning of a hospital-approved acuity instrument. |
| Staffing floors, ratios, and skill mix | Units can use a minimum RN count, maximum shared patient ratio, and specialty seat counts. The review interval determines when verified acuity becomes stale. | **Acuity → Edit demand** and **Staffing safeguards → Configure unit policy**. Verify the current floor in **Staffing safeguards → Verify acuity**. Request a timed increase in **Operations reports → Request staffing adjustment**. |
| California unit classification | Unmapped by default. The applicable single-ratio state floor is applied in addition to local staffing policies. | **Staffing safeguards → Map California unit type**. See [California staffing](docs/california-staffing.md) for mixed units and outpatient review. |
| Float travel and candidate ranking | Travel defaults to 15 minutes each way. Candidate ranking considers overtime, handoffs, day length, float pool, pickup versus transfer, preferences, and weekly hours. | **Hospital policies → Edit scheduling**. Override the travel estimate for an individual offer in **Staffing requests**. |
| Break and meal schedules | Sample rest breaks are 15 minutes and the sample meal is 30 minutes. Tour thresholds and target timing determine which breaks are generated. | **Hospital policies → Edit relief and meals**. Set rule type, tour threshold, offset, and duration. Record actual relief in **Break management**. |
| Approval routing and acknowledgment | The default roster response window is 24 hours. The demo uses manager review for swaps and urgent routing for call-out replacement. | **Hospital policies → Edit scheduling → Default roster response** or change a specific deadline in **Roster publication**. **Pending:** configurable approver delegation and call-out replacement routing. |
| Incident routing | Routine response is 60 minutes and urgent response is 15 minutes. The defaults route to Central Staffing or the Charge Nurse, then the House Supervisor and Nursing Executive. | **Hospital policies → Edit incident routing** changes deadlines, owners, backups, and the copy recipient for new incidents. |
| Rates, premiums, and cost centers | Sample hourly rates are USD 60 full-time and part-time, 72 per diem, 115 traveler, and 68 float pool. The default weekly premium is 50% above 40 paid hours. Travel is paid to a separate cost center. Meals are unpaid when recorded relief covers the full meal. | **Hospital policies → Edit pay rules** for rates, thresholds, meal treatment, and travel pay. **Hospital network → Edit unit** for unit cost centers. **Labor costs → Model hourly rates** is a temporary planning scenario. |
| Report shift boundaries | The day shift ends at 19:00 by default. | **Hospital policies → Edit scheduling → Report day shift ends**. Select unit, shift, and snapshot in **Operations reports**. |
| Coverage evidence, access, and retention | The demo uses manual unit check-in and care acceptance, simulated roles, browser-local storage, and simulated delivery. | Record demo events in **Live coverage** and **Staffing requests**. **Pending:** approved presence and handoff evidence sources, role-to-user and facility assignments, retention periods, and external delivery settings. |

See the [data dictionary](docs/data-model.md) for storage and compatibility and the [detailed requirements](docs/handoff/Nursing-GFR-Detailed.pdf) for hospital policy owners and acceptance cases.

## Shift assignment priority

As Nurse Manager, choose **Hospital policies → Edit shift priority**. Select a date, clause, enforcement mode, group order and tie-breaker. Set each nurse’s seniority date, qualified home unit and weekly target under **Nurses → Edit**. The sample policy starts off.

An active policy replaces the usual cost and staffing comparisons for ordering. Existing eligibility checks still apply. Transfers and travelers have dedicated groups. Other candidates fall into additional overtime if the shift adds overtime under the payroll threshold or hospital work limits. Next, a home-unit nurse below their target at the start of the comparison qualifies for the home group. Others use employment type. The target is a preference, not an hours cap. Each nurse belongs to one group. Reordering groups changes their precedence.

Within a group use seniority or fewer combined weekly duty minutes first, followed by the other criterion and finally employee ID. Missing dates sort last on date comparisons. The staffing week includes past and future rostered work. A decline removes the nurse from further offers for that request while priority is active.

**Follow order** requires the highest-ranked available candidate. With multiple marketplace slots, a bid must rank within the remaining capacity throughout the requested interval. **Manager may override** requires a separate reason for an out-of-order award. This never bypasses a clinical or work-limit block. Open **Why this order?** to inspect the ranking. Offer decisions appear under History and pickup decisions under Approvals. Self-scheduling, direct roster edits and shift swaps are outside this policy.
