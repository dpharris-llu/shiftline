"""Release 3.11 calendar, recurrence, protected assignments and revision checks."""

from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import sys

from jsonschema import Draft202012Validator, FormatChecker
from playwright.sync_api import expect, sync_playwright


URL = sys.argv[1]
MONDAY = "2026-12-14"
STAFF = 244
REPLACEMENT = 245
SCHEMA = Draft202012Validator(
    json.loads(Path("docs/storage.schema.json").read_text()), format_checker=FormatChecker()
)


def open_app(page):
    page.clock.set_fixed_time(datetime(2026, 12, 14, 12, tzinfo=timezone.utc))
    page.goto(URL)
    page.set_default_timeout(10000)
    page.wait_for_selector("main h1")


def click(page, name):
    page.locator("main, dialog").get_by_role("button", name=name, exact=True).click()


def calendar(page, role=1):
    page.select_option("#persona", str(role))
    page.locator('nav [title="Six-week calendar"]').click()


def workforce_board(page, role, employee=None):
    page.select_option("#persona", str(role))
    if employee is not None:
        page.select_option('[aria-label="Demo employee"]', str(employee))
    page.locator('nav [title="Leave & swaps"]').click()


def saved(page):
    return page.evaluate("async()=>{await writeQueue;return readNetwork()}")


def fill_rule(page, start="11:00", end="15:00"):
    page.fill("[name=anchor]", MONDAY)
    page.fill("[name=cycle]", "2")
    page.fill("[name=a]", start)
    page.fill("[name=b]", end)


def add_rotation(page):
    calendar(page)
    click(page, "Rotation rules")
    click(page, "Add rule")
    page.select_option("[name=i]", str(STAFF))
    page.select_option("[name=u]", "1")
    fill_rule(page)
    page.get_by_label("Wednesday").check()
    click(page, "Save rule")
    expect(page.get_by_text("Rotation rule · Saved", exact=False)).to_be_visible()


def add_unavailability(page):
    workforce_board(page, 4, STAFF)
    click(page, "Recurring availability")
    click(page, "Add rule")
    fill_rule(page, "11:00", "12:00")
    page.get_by_label("Monday", exact=True).uncheck()
    page.get_by_label("Wednesday", exact=True).check()
    page.fill("[name=until]", "2027-01-12")
    click(page, "Save rule")
    expect(page.get_by_text("Recurring availability · Saved", exact=False)).to_be_visible()


def apply_draft(page):
    click(page, "Review rotation draft")
    click(page, "Apply draft")
    expect(page.get_by_text("Rotation draft ·", exact=False)).to_be_visible()


def leave_for_first_occurrence(page):
    workforce_board(page, 4, STAFF)
    click(page, "Availability or leave")
    page.fill("[name=a]", "11:00")
    page.fill("[name=b]", "12:00")
    click(page, "Submit")
    expect(page.get_by_text("Pending", exact=True)).to_be_visible()
    workforce_board(page, 1)
    click(page, "Approve")
    expect(page.locator("dialog").get_by_text("1 RN short · 60 RN-min")).to_be_visible()
    click(page, "Confirm leave")
    expect(page.get_by_text("Approved", exact=True)).to_be_visible()


def complete_swap(page, staffing_date):
    workforce_board(page, 4, STAFF)
    page.fill('[aria-label="Schedule date"]', staffing_date)
    page.locator('[aria-label="Schedule date"]').dispatch_event("change")
    page.evaluate("""i=>{
      D.s.push({i,u:1,a:900,b:1140})
      persist('Synthetic shift for exchange')
    }""", REPLACEMENT)
    click(page, "Swap a shift")
    name = page.evaluate("i=>db.staff[i].n", REPLACEMENT)
    for option in page.locator('[name="target"] option').all():
        if (option.text_content() or "").startswith(name + " · Stepdown · 15:00"):
            page.select_option("[name=target]", option.get_attribute("value"))
            break
    else:
        raise AssertionError("Missing the intended exchange assignment")
    click(page, "Propose swap")
    expect(page.get_by_text("Awaiting consent", exact=True)).to_be_visible()
    workforce_board(page, 4, REPLACEMENT)
    click(page, "Accept")
    expect(page.get_by_text("Pending", exact=True)).to_be_visible()
    workforce_board(page, 1)
    click(page, "Approve")
    expect(page.get_by_text("Approved", exact=True).first).to_be_visible()


def generation_and_preservation(page):
    open_app(page)
    initial = saved(page)
    SCHEMA.validate(initial)
    assert "rotations" not in initial["sites"][0]
    add_rotation(page)
    add_unavailability(page)
    calendar(page)
    click(page, "Review rotation draft")
    expect(page.locator("dialog").get_by_text("4 added · 0 removed · 2 skipped", exact=True)).to_be_visible()
    wednesday = page.locator("dialog details").filter(has_text="Dec 16, 2026")
    wednesday.locator("summary").click()
    expect(wednesday.get_by_text("Recorded unavailability conflicts", exact=False)).to_be_visible()
    expect(wednesday.get_by_text("Stepdown · 15:00–19:00 · 1 RN short", exact=True)).to_be_visible()
    assert page.evaluate("Object.values(db.d).every(day=>day.s.every(x=>!x.rotationId))")
    click(page, "Apply draft")
    expect(page.get_by_text("Rotation draft · 4 added", exact=False)).to_be_visible()
    before = saved(page)
    SCHEMA.validate(before)
    h = before["sites"][0]
    generated = {d: next(s["id"] for s in day["s"] if s.get("rotationId"))
                 for d, day in h["d"].items() if any(s.get("rotationId") for s in day["s"])}
    assert list(generated) == [MONDAY, "2026-12-28", "2027-01-11", "2027-01-13"]

    click(page, "Review rotation draft")
    expect(page.locator("dialog").get_by_role("button", name="Apply draft")).to_be_disabled()
    page.keyboard.press("Escape")
    leave_for_first_occurrence(page)

    page.evaluate("""d=>{
      const day=readDay(d),x=day.s.find(s=>s.rotationId)
      day.breaks=[newBreak(x,'Rest',690,15)]
      persist('Synthetic break on a generated assignment')
    }""", "2026-12-28")
    complete_swap(page, "2027-01-11")

    calendar(page)
    click(page, "Today")
    click(page, "Rotation rules")
    click(page, "Edit rule")
    fill_rule(page, "10:00", "14:00")
    click(page, "Save rule")
    expect(page.get_by_text("Rotation rule · Saved", exact=False)).to_be_visible()
    apply_draft(page)
    after = saved(page)
    SCHEMA.validate(after)
    h = after["sites"][0]
    assert all(any(s["id"] == generated[d] and (s["a"], s["b"]) == (660, 900)
                   for s in h["d"][d]["s"]) for d in [MONDAY, "2026-12-28"])
    changed = next(s for s in h["d"]["2027-01-13"]["s"] if s.get("rotationId"))
    assert (changed["a"], changed["b"]) == (600, 840) and changed["id"] != generated["2027-01-13"]
    exchanged = h["d"]["2027-01-11"]
    assert exchanged["rotationOverrides"] == [h["rotations"][0]["id"]]
    assert not any(s.get("rotationId") for s in exchanged["s"])
    assert [(s["i"],s["a"],s["b"]) for s in exchanged["s"] if s["i"] in (STAFF, REPLACEMENT)] == [
        (REPLACEMENT, 660, 900), (STAFF, 900, 1140)]
    assert [r["state"] for r in h["workforce"]] == ["Approved", "Approved"]
    assert page.evaluate("gaps(1,readDay('2026-12-14').s,readDay('2026-12-14')).some(g=>g.a===660&&g.b===720)")
    page.reload()
    page.wait_for_selector("main h1")
    restored = saved(page)
    SCHEMA.validate(restored)
    assert restored["sites"][0]["d"]["2027-01-11"] == exchanged
    assert restored["sites"][0]["recurringAvailability"] == h["recurringAvailability"]
    calendar(page)
    page.set_viewport_size({"width": 375, "height": 820})
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")


def preferences_and_manual_override(page):
    open_app(page)
    workforce_board(page, 4, STAFF)
    click(page, "Recurring availability")
    click(page, "Add rule")
    page.select_option("[name=kind]", "Preferred")
    fill_rule(page, "12:00", "14:00")
    click(page, "Save rule")
    expect(page.get_by_text("Recurring availability · Saved", exact=False)).to_be_visible()
    click(page, "Availability or leave")
    page.select_option("[name=kind]", "Preferred")
    page.fill("[name=a]", "13:00")
    page.fill("[name=b]", "15:00")
    click(page, "Submit")
    expect(page.get_by_text("Approved", exact=True)).to_be_visible()
    assert page.evaluate("preferredMinutes(db.staff[244].id,date,660,900)") == 180
    assert page.evaluate("preferredMinutes(db.staff[244].id,plus(date,7),660,900)") == 0
    assert page.evaluate("preferredMinutes(db.staff[244].id,plus(date,14),660,900)") == 120
    assert page.evaluate("rankCoverage({d:date,u:1,a:660,b:900},15).choices.find(r=>r.i===244).preferred") == 180

    add_rotation(page)
    click(page, "Rotation rules")
    click(page, "Edit rule")
    fill_rule(page, "23:00", "03:00")
    click(page, "Save rule")
    expect(page.get_by_text("Rotation rule · Saved", exact=False)).to_be_visible()
    apply_draft(page)
    overnight = next(s for s in saved(page)["sites"][0]["d"][MONDAY]["s"] if s.get("rotationId"))
    assert (overnight["start"],overnight["end"]) == ("2026-12-14T23:00", "2026-12-15T03:00")
    page.evaluate("()=>{go(0);edit(D.s.findIndex(x=>x.rotationId))}")
    click(page, "Remove shift")
    calendar(page)
    click(page, "Review rotation draft")
    expect(page.locator("dialog").get_by_role("button", name="Apply draft")).to_be_disabled()
    page.keyboard.press("Escape")
    h = saved(page)["sites"][0]
    assert h["d"][MONDAY]["rotationOverrides"] == [h["rotations"][0]["id"]]
    assert not any(s.get("rotationId") for s in h["d"][MONDAY]["s"])


def stale_draft(page, context):
    open_app(page)
    add_rotation(page)
    saved(page)
    stale = context.new_page()
    open_app(stale)
    calendar(stale)
    click(stale, "Review rotation draft")

    click(page, "Rotation rules")
    click(page, "Edit rule")
    click(page, "Remove rule")
    click(page, "Remove rule")
    expect(page.get_by_text("Rotation rule · Removed", exact=False)).to_be_visible()
    click(stale, "Apply draft")
    expect(stale.locator("#storageError")).to_be_visible()
    winning = saved(stale)["sites"][0]
    SCHEMA.validate(saved(stale))
    assert winning["rotations"] == []
    assert all(not any(s.get("rotationId") for s in day["s"]) for day in winning["d"].values())


SCHEMA.validate(json.loads(Path("docs/example.json").read_text()))
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for test in [generation_and_preservation, preferences_and_manual_override, stale_draft]:
        with browser.new_context(timezone_id="UTC") as context:
            errors = []
            context.on("weberror", lambda error: errors.append(str(error.error)))
            page = context.new_page()
            if test is stale_draft:
                test(page, context)
            else:
                test(page)
            assert not errors, errors
            print(test.__name__, "passed", flush=True)
