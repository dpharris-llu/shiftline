# Ambulatory clinics in Shiftline

The first ambulatory module should help the clinic lead answer three questions. Which sessions are running? Is each required role covered? If someone calls out, what can the team cover safely and what needs to change?

Use Shiftline's existing roster, availability, credential checks, staffing offers, coverage confirmation, and escalation workflows. Add clinic sessions and separate coverage requirements for responsibilities such as rooming, triage, and procedure support. Configure requirements by site, specialty, session, workload, and role. The hospital determines which activities each role may perform.

## Worked example · Primary care morning session

This example uses synthetic data and illustrative thresholds. It describes a proposed workflow.

The morning clinic runs from 08:00 to 12:00. Between 08:00 and 10:00, its local plan calls for **two qualified medical assistants for rooming** and **one qualified RN for triage**. The appointment template predicts a larger arrival block from 08:00 to 09:00.

| Time | Event | Expected Shiftline behavior |
| --- | --- | --- |
| 07:30 | One rooming medical assistant calls out. | Show one projected rooming gap starting at 08:00. Send the clinic lead and staffing coordinator an action item with the start time. Triage remains visible on its own line. |
| 08:00 | The first rooming assistant and triage RN have confirmed their responsibilities. | Start recording the rooming shortage. Show one of two required rooming positions covered and one of one triage position covered. |
| 08:25 | An eligible float accepts the offer. | Record the offer acceptance. Check that the originating clinic will retain its required coverage. Keep the rooming gap open until the float is available and the clinic confirms the assignment. |
| 08:40 | The float arrives and the receiving lead confirms rooming responsibility. | Close the live gap. Retain **40 uncovered rooming MA-minutes** from 08:00 to 08:40 and **zero uncovered triage RN-minutes**. |
| After the session | The manager reviews the call-out and impact. | Show time to replacement, role coverage, and aggregate rooming wait or visit-delay measures if an approved source supplies them. |

If a qualified float cannot be arranged, the clinic lead follows the approved contingency plan, which can include resequencing appointments, shifting approved work between teams, or escalating to the ambulatory operations manager. The app records the decision and who made it. Role-specific deficits stay visible when a change to the schedule is still pending.

## Other scenarios for future examples

- **Infusion center.** Staff appointment blocks using chair availability, expected treatment windows, and competency requirements. Validate coverage for breaks and overlapping treatment starts using the clinic's approved rules.
- **Procedure or endoscopy clinic.** Represent preparation, procedure support, and recovery as separate responsibilities. Show shortages when cases run late or recovery overlaps the next session.
- **Multi-site specialty clinic.** Coordinate split staffing between offices, account for travel and site competency, and reserve coverage for in-basket or phone triage while appointments run.

## First build and review criteria

1. **Clinic session board.** Show session hours, aggregate booked visits by time block, and required, scheduled, and confirmed coverage by role. Include activity away from rooming, such as triage or procedure support. Start with one synthetic primary care clinic.
2. **Role-specific call-out and replacement.** Route a gap to a named owner. Match scope and competency requirements, protect coverage at the sending clinic, and count a float only after the receiving lead confirms the responsibility. Keep warning thresholds and response deadlines configurable.
3. **Session summary.** Export affected session, role, uncovered minutes, replacement time, source and verification status, and any approved aggregate delay measures. The example passes when it records exactly 40 rooming MA-minutes and zero triage RN-minutes. Test that an ineligible replacement is rejected, an acceptable float cannot be counted at both clinics, and unverified demand is visible.

For the prototype, use synthetic appointment counts and visit types. For a hospital pilot, confirm which aggregate appointment or session data Epic can supply, the time intervals and effective status needed, and who owns the approved staffing policy. Keep patient names and diagnoses in Epic. Clinic leads should validate role requirements, delegation, float competency, and escalation before operational use.

See the [report catalog](../reports-catalog.md), [rules and settings](../rules-and-settings.md), and [alerts and warnings](../alerts-and-warnings.md) for reusable design requirements.
