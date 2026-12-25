# Shiftline handoff

Remote https://github.com/dpharris-llu/shiftline
Demo https://dpharris-llu.github.io/shiftline/

## Project files

- [Rules and settings](../../rules-and-settings.md)
- [Capabilities by stakeholder](../../shifting-features.md)
- [Report catalog](../../reports-catalog.md)
- [Ambulatory clinic example and module scope](../ambulatory-clinics.md)
- [California staffing ratios and outpatient applicability](../california-staffing.md)
- [Alerts and warnings](../../alerts-and-warnings.md)

- [Release 3.9 source](https://github.com/dpharris-llu/shiftline/tree/8fdc3827acd9609844b6df3267bceda8a973a8ac)
- Executive overview · [PDF](Shiftline-Overview.pdf) · [Word](Shiftline-Overview.docx)
- Original requirements · [PDF](Nursing-GFR.pdf) · [Word](Nursing-GFR.docx)
- Detailed requirements · [PDF](Nursing-GFR-Detailed.pdf) · [Word](Nursing-GFR-Detailed.docx)
- [Acceptance test workbook](Staffing-Tests.xlsx)
- [Archived Release 3.10 draft](draft/workforce.js)

No account permissions, device passkeys or personal browser records are included.

Read AGENTS.md, README.md, docs/architecture.md and docs/data-model.md. Use a static HTTP server from the project root. See docs/architecture.md for browser tests. Preserve the GitHub Pages demo and use only synthetic data. Role switching is simulated. Data lives in browser IndexedDB (shiftline-network, data/current, schema 4). The forecast is scenario-based. Projected staffing is distinct from verified live coverage. No hospital acceptance or production readiness is claimed.

Use Nursing-GFR-Detailed (draft 2.0) and Staffing-Tests.xlsx as the requirements and acceptance baseline. Nursing-GFR is the original shorter draft. Shiftline-Overview describes 3.9. See the [traceability matrix](../traceability.md) for GFR 01–14, test evidence and acceptance gaps. Keep data dictionary, schema, fixture, compatibility notes and tests current with each change.

## Release 3.10

The active workflow is in `workforce.js`. The archived draft remains available for reference. The [README walkthrough](../../README.md#try-release-310-leave-and-shift-swaps) covers late leave and a successful exchange. See the [data dictionary](../data-model.md#leave-availability-and-exchanges-release-310) for defaults, eligibility, projected vacancies and consent. Run the [workforce browser regression](../architecture.md#workforce-regression) before changing these workflows.

## Release 3.11

The six-week calendar can apply anchored rotation drafts while preserving manual assignments and protected occurrences. Staff can add recurring preferences and unavailability. See the [README walkthrough](../../README.md#try-release-311-rotations-and-recurring-availability) and [rotation regression](../architecture.md#rotation-regression).

## Release 3.12

A Nurse Manager can enable synthetic work limits in Labor costs and record an exception reason for additional work. Use the [walkthrough](../../README.md#try-release-312-work-limits) and [browser regression](../architecture.md#work-limits-regression) for the combined-work and minimum-rest acceptance cases.

## Releases 3.13 and 3.14

Roster publication freezes reviewed assignments by staffing date and tracks acknowledgment of changes. Call-outs create linked replacement requests while preserving the original assignment and attendance records. See the [publication walkthrough](../../README.md#try-release-313-roster-publication), [call-out walkthrough](../../README.md#try-release-314-call-outs-and-replacements), and [browser regression](../architecture.md#publication-and-call-out-regression).

## Release 3.15

Live coverage distinguishes projected staffing, physical unit check-in and accepted care. Daily scheduling and time clock code now use separate modules. See the [walkthrough](../../README.md#try-release-315-live-coverage), [script map](../architecture.md), and [browser regression](../architecture.md#live-coverage-regression).

## Release 3.16

Staffing safeguards add optional synthetic patient limits, specialty matching and verified acuity floors. See the [walkthrough](../../README.md#try-release-316-skill-mix-and-stale-acuity) and [browser regression](../architecture.md#staffing-safeguards-regression).

## Release 3.17

Incidents track projected and live shortages, acuity review and operational exceptions with a named owner, response deadline and local escalation history. See the [walkthrough](../../README.md#try-release-317-incidents-and-escalation) and [browser regression](../architecture.md#incident-regression).

## Releases 3.18 and 3.19

Payroll reconciliation provides a synthetic punch-based ledger, cost-center allocations, a 40-hour premium rule, CSV batches, line acknowledgment, rejected-line retry and linked corrections. Operations reports show verified coverage, unverified time, worked versus planned minutes, base cost variance and missed relief. A report can be saved as it was known at run time. Staffing adjustment decisions retain the request, rule, actor and time. See the [payroll walkthrough](../../README.md#try-release-318-worked-time-and-payroll), [report walkthrough](../../README.md#try-release-319-operations-reports) and [acceptance regression](../architecture.md#payroll-and-reporting-regression).

## Roadmap after 3.19

Release 4.0 covers shared database, identity, authorization and integration foundations alongside the demo. The [traceability matrix](../traceability.md) lists remaining hospital acceptance, approved policy and source integration work.

No hardware build. Provide mobile-readable summaries in chat. Confirm organizational permissions before moving repository ownership or publishing work materials.
