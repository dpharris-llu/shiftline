# Shiftline

[Start here for the project handoff, specifications, acceptance tests and roadmap](docs/handoff/START-HERE.md)

[Rules and settings](rules-and-settings.md) · [Capabilities by stakeholder](shifting-features.md) · [Report catalog](reports-catalog.md) · [Alerts and warnings](alerts-and-warnings.md)

[Data dictionary and relationships](docs/data-model.md) · [JSON Schema](docs/storage.schema.json) · [Example dataset](docs/example.json)
Shiftline is a browser-based nursing scheduling prototype. It shows how partial shifts, patient acuity and travel time affect planned RN coverage across Telemetry, Stepdown and Med-Surg.

**Use synthetic data only.** The sample staffing model is for demonstration. It has not been validated for patient care, staffing compliance or payroll.

## Project status

[Open the interactive demo](https://dpharris-llu.github.io/shiftline/) on GitHub Pages. The workspace includes Release 3.19 and uses browser schema 4. [Architecture](docs/architecture.md) · [Migration and data dictionary](docs/data-model.md)

## Try Release 3.17 incidents and escalation

1. As **Charge Nurse**, open **Live coverage**, choose a unit with an active RN gap and select **Track live gap**. Track a specialty gap from the same board. For future shortages use **Hospital command center → Track projected gap**. For stale acuity use **Staffing safeguards → Track acuity review**. Use **Incidents → Report exception** for a separate operational concern.
2. Open **Incidents**, review the evidence and owner, and choose **Acknowledge incident**. Use **Record action** to document a follow-up and an optional estimated arrival. Use **Request coverage** to open a linked staffing request.
3. Select **Report delivery failure** to exercise backup routing. The same incident keeps the failed attempt, named recipient and escalation history. With the demo open, the browser escalates unresolved incidents automatically when the response deadline passes.
4. Confirm care coverage on the **Live coverage** board or verify fresh acuity, then select **Resolve incident** and record the evidence. The record retains the uncovered RN-minutes through resolution.

Notifications are simulated in the browser. Urgent incidents start with the Charge Nurse and a 15-minute deadline. Routine incidents start with Central Staffing and a 60-minute deadline. Live shortages also send a local notice to the House Supervisor. Deadlines use the browser clock. Clinical observations and estimated arrivals use Board time on the staffing date.

## Try Release 3.16 skill mix and stale acuity

1. As **Nurse Manager**, open **Staffing safeguards → Configure unit policy**. Choose a synthetic patient limit per RN, a review interval and specialty positions. As a practical demo, set Telemetry to three shared patients per RN, a 60-minute interval, and one position each for telemetry interpretation and critical care.
2. From **Credentials**, edit Maya Chen’s specialties and assign both of those competencies. With 16 Telemetry patients, schedule six qualified RNs for the interval. If Maya is the only nurse with either specialty, one required position remains unfilled even when all six RN slots are covered. The **Hospital command center** can open a specialty-specific staffing request from that gap.
3. As **Charge Nurse**, set **Board time** to 07:00 in **Staffing safeguards** and verify the current acuity. Change the synthetic census to a lower value and move Board time to 08:00. The Clinical and Live coverage boards flag stale acuity, and the projected requirement retains the verified six-RN floor. Review current inputs and record a new verification to change the floor.

Unit policies are optional in this demo. They apply to distinct direct-RN specialty positions within total staffing, and dedicated patients retain an exclusive RN. The review history records who verified the floor and why. The demo uses local synthetic assessments and policy values.

## Try Release 3.15 live coverage

1. Open **Live coverage** as a Staff Nurse or Charge Nurse. Choose a unit and record an assigned nurse’s **check-in at 15:00**. The checked-in count increases. Confirmed care coverage stays open.
2. As Charge Nurse, choose **Accept care responsibility**, select that nurse, set **15:15**, and confirm the handoff. The confirmed count increases at 15:15. Set **Gap history from** to 15:00 to review the preceding uncovered minutes. Required and projected counts stay visible alongside live counts.
3. For an operational float, record the destination check-in from **Staffing requests** before confirming the receiving handoff. For example, record 11:15 check-in and 11:22 care acceptance. The seven minutes are visible as time on the unit awaiting confirmed care.
4. Record **End care responsibility** for handback or **Record departure** when leaving the unit. The demo uses explicit local unit records. Time clock punches and roster acknowledgments remain available in their own views.

## Try Release 3.13 roster publication

1. As **Nurse Manager**, open **Published roster** for a staffing date. Choose **Review draft** to inspect assignments, vacancies and pending decisions. Approve the draft, then choose **Publish roster**. Set the acknowledgment deadline. If the roster has outstanding items, enter a synthetic follow-up plan for Central Staffing.
2. As **Staff Nurse**, select an assigned employee and open **Published roster → Review changes → Acknowledge changes**. Change that nurse’s shift through the manager’s **Schedule** view, then approve and publish again. In **Published roster**, compare the exact removed and added hours and select the first version to see its original assignment.
3. As **Central Staffing Coordinator**, open the roster response queue to see overdue acknowledgments or declines. **Retry acknowledgment** records a local reminder and gives the employee a new deadline.

Publication captures a hospital’s entire 07:00–07:00 staffing day. Acknowledgments confirm receipt of the schedule. Delivery and reminders take place inside the demo browser.

## Try Release 3.14 call-outs and replacements

1. On the initial Valley date, use **Acuity** to set a Telemetry floor of five if you want to reproduce a one-RN afternoon gap. As Nurse Manager, publish that date. Use **Staff Nurse** and choose Maya Chen. With synthetic attendance, a 07:00 clock-in and 15:00 clock-out record eight worked hours.
2. As Maya or a staffing lead, open **Call-outs → Report call-out**. Choose Maya’s Telemetry assignment and report **15:00–19:00**. The original assignment, published version and recorded punches remain available. The call-out removes only those four hours from projected coverage and opens a linked replacement request.
3. As Charge Nurse, review the local call-out alert and patient assignments. As Central Staffing, use **Staffing requests → Choose nurse** to send a ranked offer. The replacement nurse accepts and the receiving charge nurse confirms actual care acceptance. Confirming at 15:15 leaves 15:00–15:15 visible as unfilled.

An expected return is informational. Unit coverage changes at the recorded absence and confirmed replacement boundaries.

## Try Release 3.12 work limits

1. As **Nurse Manager**, open **Labor costs → Configure work limits**. Enable the synthetic policy. Its defaults require 10 hours of rest, cap continuous duty at 16 hours and require manager review for additional time over 8 hours per staffing date or 40 hours per staffing week.
2. On a fresh date, choose an available float RN such as Parker Davis (H1-RN245). Add a **07:00–15:00 Telemetry** assignment. As that employee, request **15:00–19:00 Stepdown** coverage through the marketplace. Return as Nurse Manager and open **Approvals**. The request should show **240 min require manager approval**, from 8 to 12 hours. Enter a synthetic reason and confirm.
3. To test rest separately, add a **14:00–22:00** shift for an otherwise available float RN. Try adding a next-day shift starting at **07:59**. The policy blocks the proposal at 599 minutes of rest. Change the start to **08:00** for 600 minutes.
4. For a rotation draft, open an affected date to see shifts skipped by work limits. For an operational offer requiring an exception, use **Nurse Manager → Staffing requests** to review and send the offer.

The policy starts paused for existing and fresh browser data. It applies to one hospital. The workday starts at 07:00 and the workweek starts Monday. Cost estimates use the existing illustrative weekly premium above 40 hours. Time punches still record what happened. A clock-out overrun that conflicts with the next assignment appears in operations views for staffing review.

## Try Release 3.11 rotations and recurring availability

1. As **Nurse Manager** or **Central Staffing Coordinator**, open **Six-week calendar → Rotation rules → Add rule**. Choose a nurse and unit, a Monday anchor, the number of weeks in the cycle, and which days in the selected cycle week to work. Enter the hours and save. Add another rule for a different set of hours or cycle week.
2. Choose **Review rotation draft**. Open a date to inspect additions, removals, skipped shifts and vacancies in affected units. **Apply draft** updates the planning roster for the selected six weeks. For example, choose a float RN with no existing assignment for the desired hours and try a weekday Stepdown afternoon rotation.
3. As **Staff Nurse**, open **Leave & swaps → Recurring availability** to add **Unavailable** or **Preferred** periods. Unavailability affects new work. Preferred minutes help rank eligible offers. An optional last staffing date ends either rule.
4. Edit a rotation and review the same six weeks again. Manual and sample shifts take priority. Assignments linked to approved leave, break duties, staffing work or pending exchanges are preserved. Manual changes and completed exchanges suppress the original occurrence for that date.

## Try Release 3.10 leave and shift swaps

1. Select **Staff Nurse**, choose James Wilson on the initial staffing date and open **Leave & swaps**. Choose **Swap a shift** and select Aisha Patel’s Telemetry shift. On a fresh roster these shifts are the same length.
2. Switch **Demo employee** to Aisha, reopen **Leave & swaps** and select **Accept**. Switch to **Nurse Manager** and **Approve** to exchange the assignments.
3. To try late leave on a fresh roster, keep the accepted swap pending. As James, submit **Availability or leave → PTO** from 08:00 to 09:00 on the selected staffing date. As Nurse Manager, review the projected Telemetry gap and confirm the leave. Then attempt to approve the swap. Both assignments remain on the roster and the swap shows **Blocked**.
4. As **Central Staffing Coordinator**, open **Leave & swaps** to review the vacancy and request backfill. The schedule, marketplace, command center and demand forecast use the leave-adjusted coverage.

**Unavailable** periods block new work without reducing already scheduled coverage. **Preferred** periods help rank otherwise comparable offers. Swaps recheck qualifications, overlaps, relief, pending offers, projected vacancies and additional weekly overtime before committing. The overtime check uses a 40-hour Monday–Sunday demonstration threshold. See the [requirements traceability matrix](docs/traceability.md) for acceptance coverage.

## Try Release 3.9 demand forecast

Select **House Supervisor → Demand forecast**. Choose a unit and a 24-, 48- or 72-hour horizon. Compare **Baseline** with **Sample surge**. Add an assumption to model anticipated admissions, discharges or workload changes in **Plan**. Expand a six-hour block for exact transitions. Open a projected gap to request one RN for its staffing date.

This is scenario planning with synthetic inputs. Assumptions reset at 07:00 each day and never modify clinical records. The model has no live admissions feed or trained prediction engine.

## Try Release 3.8 clinical credentials

Choose **Nurse Manager → Credentials**. Search by name or ID, or filter for renewals due in 30 days. Clear the RN date for a scheduled nurse and save. Select **Shift risks** to find the affected assignment. Check the command center for reduced coverage. Restore a future date to renew. Use **Edit competencies** to manage qualified units. Staff nurses can review their own records.

All credentials and policies are fictional. Sample defaults are for demonstration only. No external license verification occurs.

## Try Release 3.7 labor costs

Choose **House Supervisor → Labor costs**. Pick a date to inspect its Monday–Sunday week. Change illustrative hourly rates and compare the weekly totals. In **Staffing requests**, open **Choose nurse** to compare the added cost of eligible pickups and transfers. Rate edits reset on reload. Traveler hours represent agency use.

Shiftline is ready for synthetic workflow demonstrations. Production use requires shared transactional storage, enforced identity and permissions, validated clinical and payroll rules, integration with hospital systems, privacy review and operational testing.

## Try Release 3.6 staffing recommendations

As **House Supervisor**, open **Staffing requests**, choose **Request RN** and submit a sample request. Select **Choose nurse** to compare the top three recommendations. Select a card or use the full ranked list. Change travel time to recheck eligibility. Expand **How rankings work** or **Unavailable** to inspect the decision. **Send offer** records your choice locally. The nurse must still accept and the receiving unit must confirm arrival.

## Try Release 3.5 hospital command center

Choose **Daniel Reyes · House Supervisor** and open **Hospital command center**. Select a board time and look ahead two, four or eight hours, or through the end of the staffing day. Red means short at board time, amber signals a later shortage and green means covered throughout. Expand a unit’s float list or review its gaps to request an RN. Requests stay local and do not fill a gap until arrival is confirmed.

## Try Release 3.4 break management

1. Choose **Elena Brooks · Charge Nurse**. In **Patient assignments**, balance Telemetry workloads and apply the proposal.
2. Open **Break management**, choose **Generate plan**, review relief assignments and save. Use **Add break** for a custom interval.
3. Pick a covered slot and choose **Start**. Confirm the synthetic handoff. In **Patient assignments**, compare the roster during the break and at its end.
4. Use **Interrupt**, record a reason and confirm handback. **Resume** schedules the remaining minutes. Or mark a planned meal **Missed** and open **Review**.
5. Switch to **Staff Nurse** to see the selected employee’s own breaks and relief duties.

The demo treats qualified employees without a conflicting assignment as possible relief. Confirm availability separately. Planning rules are illustrative. Coverage projections use planned times until handback is recorded. Breaks do not create punches or payroll transactions.

## Try Release 3.3 staffing requests

Stay in one browser tab at Valley Medical Center. Use the upper-left picker to act for different people. These are simulated in-app notifications. No messages go to real nurses.

1. As **Charge Nurse**, select **Request RN**. Request Stepdown coverage from 11:00 to 15:00 and select a priority and reason.
2. As **Central Staffing Coordinator**, choose **Open inbox →**, then **Choose nurse**. Select an available RN such as Owen Cruz on a fresh roster. Send the offer.
3. Switch to **Staff Nurse**. Set **Demo employee** to the person offered the shift, open the inbox and accept. A declined offer goes back to staffing.
4. As **Charge Nurse** for Stepdown, confirm arrival and handoff. Enter 11:15 to simulate a delay. The first 15 minutes of the request receive no coverage from this RN. Inspect the schedule and history.

### Try a float with a sending-unit handoff

On Valley’s initial demo date, use **Add shift** to assign Rosa Diaz to Telemetry from 11:00 to 15:00. Request Stepdown coverage for **11:15–14:45**. Choose Maya Chen with 15 minutes of travel each way. Maya needs relief on Telemetry from 11:00 through 15:00. If she has assigned patients during that interval, reassign them on the patient board before release.

After Maya accepts, use **Review release** as the Telemetry charge nurse, then **Confirm arrival** as the Stepdown charge nurse. The same charge nurse persona simulates both unit representatives. During transit Maya contributes to neither unit. The schedule assumes return at 15:00. New requests and offers are separate from employee marketplace approvals. The existing **Float nurse** control remains a direct planning shortcut for the original demo.

The dashboard shows the most recent visible update and the number of requests requiring action. The hospital inbox spans all dates. The date picker sets the date for new requests. Request-owned roster pieces are locked. The demo does not support editing a confirmed handoff, verifying a return, sending external alerts or automatically escalating urgent issues. Use fictional data only.

## Try Release 3.2 patient assignments

1. Choose **Elena Brooks — Charge Nurse**. Open **Patient assignments** on the dashboard. Start with Valley Medical Center, Telemetry, 07:00 on a fresh demo day.
2. Select **Balance workload**. Review the proposed nurse assignments and any unassigned cases. **Apply plan** saves the reviewed proposal. The initial 16 patients fit five RNs in this example.
3. Select a patient. Choose four points and **Dedicated RN**. Choose **Unassigned** if the current nurse has other patients. Save and review the revised RN requirement. Balance again to see unmet needs. A dedicated patient must be the nurse’s only case.
4. Drag a patient between nurses or tap the patient to change the responsible nurse. Drag to Unassigned to release a case. Incompatible assignments are blocked.
5. Set **Board time** to 11:00. Admit a synthetic patient or select an existing patient and choose **Transfer or discharge**. A transfer requires a new assignment at the destination. Set the time back to 10:59 to inspect earlier coverage.
6. Review the dashboard and staffing schedule. A scheduled RN count alone cannot ensure every patient has a qualified assignment. Recheck the plan at each handoff.

Nurse managers and charge nurses can edit. Central staffing, supervisors and executives can review. The model uses unit eligibility and illustrative points only. It has no real patient records, clinical orders, validated ratios, specialty verification or actual handoff confirmation. Patient plans apply within one staffing day. Do not use this demonstration for care decisions.

## Try a night shift

1. As Central Staffing Coordinator, use the hospital picker in the toolbar. **Hospital network** lists all three hospitals, eight units each, their departments, cost centers and local float pools. Edit a unit or change the synthetic workload divisor here.
2. At Valley, choose **Add shift**. On a fresh date, choose Rosa Diaz, Telemetry and the 19:00–07:00 night pattern. Save. The following morning is marked +1. Select the assignment to edit it. Use 23:00–03:00 for an overnight partial.
3. Switch to Staff Nurse and use **Demo employee** to choose Rosa. Check her itinerary on the same staffing date. Time punches after midnight up to 07:00 belong to that date.
4. Use **Patient census** to inspect the initial census and any saved changes. The default counts total 500 across the network. These are simulated census entries, not longitudinal clinical records.

The initial population is 750 RNs across three hospitals. Existing user-added nurses migrate as well. Employment categories are full-time, part-time, per diem, traveler and float pool. Staff, requests and float moves are scoped to one hospital. The 07:00 day boundary requires splitting any assignment that extends beyond the following 07:00. The demo uses wall-clock minutes without DST pay adjustments.

## Navigate the demo

Each role opens on a dashboard for the selected day. Use the sidebar on desktop or the bottom tabs and **More** on mobile. Use the sidebar control for extra schedule space and the sun or moon button to change the theme. These preferences stay in your browser.

Coverage percentages measure scheduled RN-minutes against required RN-minutes, capped at demand each minute. Extra staff at one time cannot offset a gap at another. The staff nurse dashboard shows personal shifts and the latest punch.

## Run the demo locally

Download the full repository, open a terminal there and run the following command with Python 3.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Open [Shiftline on localhost](http://127.0.0.1:3000/index.html). No database, package installation or time clock hardware is required.

## Try a same-day float

Start on a fresh demo date. Stepdown needs an extra RN from 11:00 to 19:00. Telemetry can release Maya Chen only if another nurse covers the first four hours.

1. Select **Add shift**. Assign an available, qualified RN to Telemetry from 11:00 to 15:00 and save.
2. Select **Float nurse**. Choose Maya Chen, select Stepdown and keep the 11:00 departure, 11:15 arrival and 19:00 end.
3. Review the projected shortage on both units. Check the simulated approval box and select **Confirm float**.
4. Look for **15 RN-min short** on Stepdown. Maya is in transit and contributes to neither unit during those minutes.
5. Select **Fill Stepdown gap** and save the suggested 11:00–11:15 pickup. Both units should now show **Covered**.

To test the release check, try the float before adding the Telemetry pickup on another fresh date. The demo should block the move because it would increase the sending unit’s shortage.

## Explore the other views

| View | What to try |
| --- | --- |
| Schedule | Select a shift to change its times. Overlapping assignments are blocked. |
| Acuity | Change the census, high-acuity count, workload window or minimum RN floor. |
| Nurses | Add a fictional RN and select the units they can cover. |
| Time clock | Simulate clock-in, transfer, meal and clock-out events. Punches remain separate from planned coverage. |
| Activity | Review changes across demo dates. |

The example covers the **07:00–07:00 staffing day**. Before individual assessments, each patient contributes one workload point. During the higher workload window, each high-acuity patient adds one extra point. The demo divides the total by the hospital setting (default four), rounds up and applies the unit minimum. It calculates shortages minute by minute. One missing RN for 15 minutes equals 15 RN-minutes.

## Where changes are saved

Shiftline stores operational data in IndexedDB and preferences in localStorage. On first load, it imports the previous localStorage dataset into Valley, preserving the original as a backup. Changes stay in the current browser profile for the site where you made them. Local files, localhost and GitHub Pages have separate storage. Changes do not sync across devices or get committed to GitHub.

Clearing site data or closing a private browsing session can erase changes. **Reset hospital** replaces only the current hospital in IndexedDB. The legacy backup remains until site data is cleared. If storage is unavailable, changes last only for the current session.

## Switch roles

Use the top-left name and role picker. The selection persists in this browser. All six views use the same local roster. These are simulated workflows without authentication or security enforcement.

- **Central Staffing Coordinator** manages shifts, floats and demo data.
- **Nurse Manager** opens Schedule with Telemetry selected and can edit nurse profiles.
- **Charge Nurse** can update acuity and can review the schedule.
- **House Supervisor** reviews shortages and opens unit schedules to coordinate coverage.
- **Staff Nurse** selects a demo employee and sees that nurse’s itinerary and personal time clock.
- **Nursing Executive** reviews projected shortages and activity.

## Mobile clock-in

Select **Staff Nurse → Time clock → Clock in** on the HTTPS site. Clock in automatically starts a one-time location reading and requests your registered passkey. On first use, choose **Create demo passkey**. Your phone can still prompt for consent or user verification. **Refresh location** takes another reading. The device selects its verification method. Shiftline receives no biometric data. Confirm the punch or use **Save for review** when a check is unavailable. Review is a local flag only.

The page displays estimated accuracy and retains only check outcomes with the punch. It does not store coordinates or test a campus boundary. Credential IDs and public keys are saved locally. Resetting a hospital clears its active credential references, but any passkeys already saved by your password manager must be removed there separately.

This is a client-side demonstration on a shared GitHub Pages origin. Only use demo credentials. Local checks cannot establish employee identity or provide trusted attendance records.

### Location display

Coordinates, estimated accuracy and place appear only in the clock-in dialog. The browser uses [2024 Census California place boundaries](https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_06_place_500k.zip) and falls back to the nearest [U.S. Census Gazetteer place](https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2024_Gazetteer/2024_Gaz_place_national.zip) within approximately 25 km. Nearby names can differ from the actual municipality. Both JSON files load without sending coordinates. Serve them beside index.html over HTTP on localhost or HTTPS for place names.

## Six-week scheduling walkthrough

Use the same browser profile and tab for the entire walkthrough. These roles share local demo data. Independent devices do not exchange requests.

1. Choose **Maya Chen — Staff Nurse** and open **Shift marketplace** from the dashboard. Openings are calculated from 24-hour staffing gaps. By default, only intervals Maya can work in full are shown. Clear that filter to browse partial opportunities.
2. Find an 11:00–19:00 Stepdown opening, choose **Request pickup**, change the end to 15:00 and submit. Pending requests do not change staffing. **My requests** allows withdrawal.
3. Switch to **Priya Shah — Nurse Manager** or **Jordan Mitchell — Central Staffing Coordinator**. Open **Approvals**. Review the impact and approve, or decline with a reason. Approval rechecks competency, overlaps and remaining pickup demand.
4. Choose **View schedule**. The daily roster now includes the approved pickup. The remaining 15:00–19:00 gap is available in the marketplace.
5. Switch back to Staff Nurse and open **Six-week calendar**. Select a free day and use **Request shift** to propose your own hours, including hours above projected demand. The approver sees how much of the request exceeds demand.

The manager calendar filters by unit or nurse. Select a date to inspect assignments and edit the daily roster. The starting day retains the original float example. New sample dates vary Maya’s availability and coverage. Existing saved dates are preserved. Approval updates the demo roster immediately. There is no separate publication step or labor-rule validation.

## Try Release 3.18 worked time and payroll

In **Time clock**, record a synthetic clock-in, unit transfers, a meal and clock-out. Choose **Transit** as the transfer destination to begin paid travel. Transfer to the receiving unit to end it. A meal with recorded relief and handback is unpaid under the demo policy. A meal without that evidence stays payable and is flagged for review.

Open **Payroll reconciliation**, select the employee and date, and compare scheduled, elapsed, direct and payable minutes. A coordinator or manager can approve a closed tour with a note or record a missing clock-out with a reason. Download the pending CSV, then use the local receiver controls to accept or reject lines. Correct and retry a rejected line individually. For accepted time, a reallocation creates a linked reversal and replacement. The export uses synthetic cost centers and a separate premium line for worked minutes above 40 hours in a staffing week.

## Try Release 3.19 operations reports

Open **Operations reports**, choose a unit and shift, and check verified and unverified elapsed minutes. The report caps credited staffing at demand in each interval. Verified zero demand and unverified demand have separate explanations. The report also compares approved base worked cost and modeled planned cost for the elapsed scope and counts recorded missed relief.

Save an **as-known snapshot** and choose it from the report history to review the original totals after source changes. Download an aggregate CSV without employee or patient identifiers. A nurse manager or charge nurse can record a timed staffing request. A request below the computed requirement is kept in history with the binding RN count, actor and time. Approved increases apply through their expiry and appear on the staffing dashboard.
