# Shiftline

[Start here for the project handoff, specifications, acceptance tests and roadmap](docs/handoff/START-HERE.md)

[Data dictionary and relationships](docs/data-model.md) · [JSON Schema](docs/storage.schema.json) · [Example dataset](docs/example.json)
Shiftline is a browser-based nursing scheduling prototype. It shows how partial shifts, patient acuity and travel time affect planned RN coverage across Telemetry, Stepdown and Med-Surg.

**Use synthetic data only.** The sample staffing model is for demonstration. It has not been validated for patient care, staffing compliance or payroll.

## Project status

[Open the interactive demo](https://dpharris-llu.github.io/shiftline/) on GitHub Pages. Release 3.9 uses browser schema 4. [Architecture](docs/architecture.md) · [Migration and data dictionary](docs/data-model.md)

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
