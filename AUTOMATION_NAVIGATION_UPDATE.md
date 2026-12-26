# Automation Navigation Update

## Navigation changes
- Removed the Compliance Automation Centre and its workflow detail panel from **TallyPrime → Financial Reports & Compliance**. That page now contains only financial report selection, date/search filters, report data, and exports.
- Converted **Automation** into an expandable top-level sidebar section.
- Added dedicated submenu entries for Cash-flow mapping, Monthly MIS email, GST validation, TDS reconciliation, Debtor reminders, and Automation settings.
- Each submenu entry opens the Automation Centre with the selected workflow preselected using the `workflow` query parameter.
- The submenu is designed to accept additional automation entries in the future.

## Verify
1. Start the frontend and sign in as an administrator.
2. Open **TallyPrime → Financial Reports & Compliance**. Confirm that the automation centre and workflow action panel are no longer present.
3. Expand **Automation** in the main sidebar.
4. Select each submenu item and confirm that the corresponding workflow panel is selected.
5. Confirm report cards and report table remain available on Financial Reports & Compliance.

The update changes frontend navigation and presentation only; it does not change the underlying compliance API behaviour.
