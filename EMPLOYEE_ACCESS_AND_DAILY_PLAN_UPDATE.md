# Employee Access and Daily Planning updates

## Employee master creates login automatically
- Admin creates an Employee master record with a login email and initial password.
- Backend creates a linked EMPLOYEE login account (`User.employeeId`) automatically.
- The new account appears in Employee Access for section permission assignment.
- If the email already belongs to an existing login account, the Employee record is linked to that account rather than creating a duplicate. The existing account role and password are preserved unless a new password is explicitly supplied.
- Employee master edits synchronize name/email to the linked login. An optional password can reset the login password.

## Manage Employee Access modal
- Header remains fixed.
- The form/permissions area has one main scroll region.
- Footer remains visible at the bottom.
- Permission labels and controls are larger and responsive.

## Daily Planning Sheet
- Admin creates a plan for their own linked Employee master record, not on behalf of another employee.
- The employee selector was removed from the Admin's daily-plan form.
- Department is read from the logged-in user's linked Employee master record.
- Admin can continue to view/filter team daily plans.
