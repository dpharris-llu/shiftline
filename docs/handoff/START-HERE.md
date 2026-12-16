# Shiftline handoff

Remote https://github.com/dpharris-llu/shiftline
Demo https://dpharris-llu.github.io/shiftline/

## Project files

- [Release 3.9 source](https://github.com/dpharris-llu/shiftline/tree/8fdc3827acd9609844b6df3267bceda8a973a8ac)
- Executive overview · [PDF](Shiftline-Overview.pdf) · [Word](Shiftline-Overview.docx)
- Original requirements · [PDF](Nursing-GFR.pdf) · [Word](Nursing-GFR.docx)
- Detailed requirements · [PDF](Nursing-GFR-Detailed.pdf) · [Word](Nursing-GFR-Detailed.docx)
- [Acceptance test workbook](Staffing-Tests.xlsx)
- [Release 3.10 draft](draft/workforce.js)

No account permissions, device passkeys or personal browser records are included.

Read AGENTS.md, README.md, docs/architecture.md and docs/data-model.md. Use a static HTTP server from the project root. See docs/architecture.md for browser tests. Preserve the GitHub Pages demo and use only synthetic data. Role switching is simulated. Data lives in browser IndexedDB (shiftline-network, data/current, schema 4). The forecast is scenario-based. Projected staffing is distinct from verified live coverage. No hospital acceptance or production readiness is claimed.

Use Nursing-GFR-Detailed (draft 2.0) and Staffing-Tests.xlsx as the requirements and acceptance baseline. Nursing-GFR is the original shorter draft. Shiftline-Overview describes 3.9. Record a traceability matrix in docs for GFR 01–14 and their clauses, release, code, tests, evidence, gaps and acceptance status. Matrix still pending. Keep data dictionary, schema, fixture, compatibility notes and tests current with each change.

## Next work

3.10 started only in draft/workforce.js. This draft is stored separately from the running app and has not been functionally tested. Review it before reuse. Connect UI navigation, leave-aware coverage, roster eligibility, approvals, offers, relief, forecasts and availability preferences. Validate simultaneous changes, overtime and stale consent. Document Hospital.workforce, update schema and example, and test reload. T02.2 requires leave approved after a proposed swap to block the exchange, preserve both assignments and leave approval, and display the resulting vacancy. Test a successful exchange too. Do not assume full GFR 02 compliance.

## Proposed roadmap after 3.10

- 3.11 recurring schedules, rotations and preferences
- 3.12 work limits, fatigue, compliance and exceptions
- 3.13 approvals, publishing and version history
- 3.14 call-outs and replacements
- 3.15 live presence and accepted responsibility
- 3.16 skill mix, minimum ratios and stale acuity safeguards
- 3.17 escalation, notifications and exceptions
- 3.18 worked time and payroll reconciliation
- 3.19 reporting and original GFR acceptance tests
- 4.0 shared database, identity, authorization and integration foundations alongside the demo

No hardware build. Provide mobile-readable summaries in chat. Confirm organizational permissions before moving repository ownership or publishing work materials.
