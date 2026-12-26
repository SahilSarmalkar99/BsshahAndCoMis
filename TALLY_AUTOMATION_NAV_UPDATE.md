# TallyPrime Automation Navigation Update

## Navigation
A separate **Automation** item is now available in the main workspace sidebar. It opens `/tally/automations` and displays the automation centre independently of the Financial Reports & Compliance report page.

## Automation workspace
The Automation Centre contains:
- Cash-flow mapping
- Monthly MIS email
- GST validation
- TDS reconciliation
- Debtor reminders
- Automation settings

The existing Financial Reports & Compliance page remains available under TallyPrime and focuses on report cards and report data. The automation actions are administrator-only, consistent with the existing page permissions.

## Run
```bash
cd frontend
npm ci
npm run dev
```

Then select **Automation** from the main sidebar. The route is `/tally/automations`.

## Validation note
The source changes were inspected and ZIP integrity can be checked with `unzip -t`. A Vite production build was not completed in this environment because the Vite dependency was unavailable and `npm ci` timed out. Run `npm run build` locally after installing dependencies.
