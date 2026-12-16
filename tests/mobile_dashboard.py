"""Keep the staffing dashboard's key controls reachable on a narrow phone."""
from pathlib import Path
import shutil
import sys

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    phone = browser.new_page(
        viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True
    )
    phone.goto(sys.argv[1])
    expect(phone.get_by_role("heading", name="Staffing command center")).to_be_visible()
    actions = phone.locator(".staffing-dashboard-heading")
    add = actions.get_by_role("button", name="Add shift", exact=False)
    float_nurse = actions.get_by_role("button", name="Float nurse", exact=False)
    for width in (320, 375, 390, 430):
        phone.set_viewport_size({"width": width, "height": 844})
        assert phone.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert phone.locator("#dock span").evaluate_all("""labels=>labels.every(label=>
            label.getBoundingClientRect().height<=parseFloat(getComputedStyle(label).lineHeight)||
            label.getBoundingClientRect().height<20)""")
        expect(actions.get_by_role("button", name="Hospital network")).to_be_hidden()
        assert actions.get_by_label("Schedule date").bounding_box()["width"] < width * 0.9
        assert float_nurse.bounding_box()["y"] == add.bounding_box()["y"]
        assert float_nurse.bounding_box()["height"] >= 44
        assert add.bounding_box()["height"] >= 44
        assert phone.get_by_role("button", name="Navigation", exact=True).bounding_box()["height"] >= 44

    phone.set_viewport_size({"width": 390, "height": 844})
    if len(sys.argv) > 2:
        phone.screenshot(path=Path(sys.argv[2]))
    phone.locator('#dock button[title="Hospital command center"]').click()
    expect(phone.get_by_role("heading", name="Hospital command center")).to_be_visible()
    phone.locator('#dock button[title="Dashboard"]').click()
    add.click()
    expect(phone.get_by_role("dialog")).to_be_visible()
    phone.keyboard.press("Escape")
    float_nurse.click()
    expect(phone.get_by_role("dialog")).to_be_visible()
    phone.keyboard.press("Escape")

    phone.locator("#dock").get_by_role("button", name="More").click()
    phone.locator("nav").get_by_role("button", name="Hospital network").click()
    expect(phone.get_by_role("heading", name="Hospital network", exact=True).first).to_be_visible()

    desktop = browser.new_page(viewport={"width": 1360, "height": 900})
    desktop.goto(sys.argv[1])
    expect(desktop.locator(".staffing-dashboard-heading").get_by_role("button", name="Hospital network")).to_be_visible()
    expect(desktop.locator(".dashboard-command-link")).to_be_visible()
    browser.close()
    print("Mobile staffing controls passed at 320, 375, 390, and 430 pixels; desktop actions passed")
