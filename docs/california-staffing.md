# California staffing ratios in Shiftline

Use **Staffing safeguards → Map California unit type** or **Hospital network → Map California unit type**. Select the licensed service classification. Existing units start unmapped. A facility name or unit label alone cannot establish applicability.

Shiftline uses the numerical minimum as a floor in addition to local acuity, skill mix, staffing policy, and any other applicable planning requirements. The demo divides recorded census by the relevant maximum and rounds up at each point in time. It separately caps draft patient assignments to an individual nurse. **Hospital command center** flags projected gaps and **Live coverage** flags shortages in confirmed recorded care. Intervals below the state floor remain visible after coverage is restored.

## General acute care hospital service mapping

The rule source is the operative [22 CCR § 70217, Nursing Service Staff](https://www.law.cornell.edu/regulations/california/Cal-Code-Regs-Tit-22-SS-70217). The [enabling statute, Health and Safety Code § 1276.4](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=1276.4.&lawCode=HSC), and the facility's license determine the applicable framework.

| Unit or service | Rule reference | Shiftline check |
| --- | --- | --- |
| Critical care, including burn and intensive care newborn nursery | § 70217(a)(1) | One licensed nurse per two patients. The newborn nursery category requires RNs. |
| Hospital operating room | § 70217(a)(2) | Manual check for one circulating RN plus one qualified scrub assistant per occupied OR. The demo does not record operating rooms and staff assignments by duty. |
| Active labor only | § 70217(a)(3) | One licensed nurse per two active labor patients. |
| Antepartum patients outside active labor | § 70217(a)(3) | One licensed nurse per four antepartum patients. |
| Postpartum mothers only | § 70217(a)(4) | One licensed nurse per six mothers. |
| Postpartum mother–baby couplets | § 70217(a)(4) | Manual check for one licensed nurse per four couplets, with no more than eight mothers plus infants per nurse. |
| Combined labor, delivery and postpartum | § 70217(a)(5) | Manual review. The specified mixed assignment is one licensed nurse for one active labor patient plus one postpartum mother and infant. Single-category assignments use their respective rules. |
| Pediatrics | § 70217(a)(6) | One licensed nurse per four patients. |
| Postanesthesia recovery (PACU) | § 70217(a)(7) | One licensed nurse per two patients. |
| Basic or comprehensive hospital ED | § 70217(a)(8) | The demo checks for two eligible RN check-ins when its ED census is positive. Manual review covers the 1:4 treatment ratio, 1:2 critical care ratio, 1:1 RN critical trauma ratio, required RN triage, applicable base-radio coverage, and exclusions from ratio credit. |
| Step-down | § 70217(a)(9) | One licensed nurse per three patients. |
| Telemetry | § 70217(a)(10) | One licensed nurse per four patients. |
| Medical/surgical | § 70217(a)(11) | One licensed nurse per five patients. |
| Specialty care | § 70217(a)(12) | One licensed nurse per four patients. |
| Psychiatric unit under this hospital rule | § 70217(a)(13) | One licensed nurse per six patients. Psychiatric technicians may qualify in this category, subject to the applicable composition limit. Other facility types need separate review. |

The demo's directory models RNs only. The regulation permits qualified licensed vocational nurses within scope subject to its composition limit and any RN-specific requirement. Psychiatric technicians may count in the psychiatric-unit category subject to the combined cap. A headcount at or above the calculated floor does not verify individual bedside assignments, role mix, orientation, or regulatory compliance. The design uses direct care evidence for live credit and preserves care gaps instead of averaging across a shift. Use authoritative census and assignment records and confirmed license and service information before operational use.

## Outpatient applicability

| Setting | Rule to verify before setting coverage |
| --- | --- |
| Standalone California primary care clinic | Chapter 1 clinics are a separate license class under [H&S Code § 1200](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=1200.&lawCode=HSC). For licensed medical clinics covered by [22 CCR § 75028](https://www.law.cornell.edu/regulations/california/22-CCR-75028), check the RN responsible for nursing services, the licensed nurse present while nursing services are provided, adequate qualified staff for patient needs, and supervision. The rule provides a department approval pathway for an LVN with RN consultation in specified circumstances. It does not prescribe the acute-hospital census ratio table. |
| Freestanding surgery center | Determine state status under [H&S Code § 1204(b)(1)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=1204.&lawCode=HSC) and applicable exemptions. For a Medicare-certified ASC, [42 CFR § 416.46](https://www.ecfr.gov/current/title-42/chapter-IV/subchapter-B/part-416/subpart-C/section-416.46) requires an RN available for emergency treatment whenever a patient is in the facility. Confirm additional license and accreditation conditions. |
| Outpatient dialysis | [H&S Code § 1204(b)(2)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?sectionNum=1204.&lawCode=HSC) identifies chronic dialysis clinics. Medicare-certified facilities must apply [42 CFR § 494.180(b)](https://www.ecfr.gov/current/title-42/chapter-IV/subchapter-G/part-494/subpart-D/section-494.180), including adequate qualified staffing and RN presence during in-center treatment. |
| Hospital outpatient department | Verify whether the service is furnished under the hospital's license and how it is classified. Hospital ED, operating room, and postanesthesia recovery have service-specific provisions in § 70217. For Medicare-participating hospitals, [42 CFR § 482.54](https://www.ecfr.gov/current/title-42/chapter-IV/subchapter-G/part-482/subpart-D/section-482.54) also requires appropriate personnel based on outpatient service scope and complexity. A hospital-affiliated primary care or specialty clinic needs its own applicability determination. Check the license and any exemption rather than applying a medical/surgical default. |

Outpatient mappings display the applicable review prompts and add no hospital census floor. The [ambulatory clinic design example](ambulatory-clinics.md) describes a future session-based model for rooming, triage, and procedure support.
