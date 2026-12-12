# Daily Time Sheet & Approval

## Features
- One daily time sheet per employee per date.
- Multiple work rows with start/end time, work details, assignment, client and mandatory Billable/Non-billable classification.
- Server-calculated row duration, total hours, billable hours and non-billable hours.
- Late-coming, early-coming and extra-working estimates (based on a 09:00 start and an 8-hour total-work baseline).
- Separate Daily Time Approval screen for Admin/Partner and Employee accounts explicitly granted `daily-overtime-approval` Read + Update permissions.
- Approval/rejection with remarks and approved early/extra hours; approval queue refreshes every five seconds.
- A user cannot approve their own time sheet.

## Permissions
- Employee: `daily-time-sheet` Read + Create.
- HR approver (usually an Employee login): `daily-overtime-approval` Read + Update.
- Admin: all access.

## API
- `GET /api/workflows/daily-time-sheet-options`
- `GET /api/workflows/daily-time-sheets?view=mine&date=YYYY-MM-DD`
- `POST /api/workflows/daily-time-sheets`
- `GET /api/workflows/daily-time-sheets?view=approvals&status=ALL&date=YYYY-MM-DD`
- `POST /api/workflows/daily-time-sheets/:id/review`

The Daily Time Sheet uses the `DailyTimeSheet` MongoDB collection. Existing Daily Planning records and the older OvertimeRequest collection are retained; this update does not delete them.
