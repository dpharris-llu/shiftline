const aboutTab=tabs.length
tabs.push('About Shiftline')
navIcons.push('info')
for(const [, , pages] of roles)pages.push(aboutTab)

function aboutPage(){
  return `<h1 tabindex="-1">About Shiftline</h1>
    <section class="pad next">
      <h2>Nursing workforce management</h2>
      <p>Shiftline brings nurse schedules, staffing requests, unit coverage, and handoffs into one workspace. It helps nurses see their assignments and helps staffing teams identify and respond to coverage gaps.</p>
      <h2>Try the demo</h2>
      <p>Use the role picker to switch between staff nurse, charge nurse, nurse manager, Central Staffing, house supervisor, and nursing executive. Choose a hospital to explore its sample roster and workflows.</p>
      <h2>Demo data and safety</h2>
      <p>Use synthetic data only. Role switching and notifications are simulated. Records are saved in this browser. The demo has not been validated for clinical staffing or payroll decisions.</p>
      <a href="https://github.com/dpharris-llu/shiftline/blob/main/README.md">Read the Shiftline demo guide</a>
    </section>`
}
