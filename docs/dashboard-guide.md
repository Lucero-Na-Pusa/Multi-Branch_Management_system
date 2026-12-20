# Pila dashboard manual

Follow the [local setup](../frontend/docs/Integration.md#run-the-directory), then open [/app](http://127.0.0.1:3000/app). For a walkthrough use the [demo accounts](../frontend/docs/Integration.md#demo-accounts) in separate browser profiles. Tabs in one profile share a login.

## Customer

1. Under **Appointments**, choose a branch and service. Check the address and select a date in Manila time. If no openings appear, try another operating day.
2. Select a time and review the service, branch and Manila date. Choose **Confirm booking** to reserve it. **Edit** returns to the time choices without reserving a slot. Check My visits for a confirmation before retrying an interrupted booking. If someone else took the slot, select another time.
3. On the scheduled day choose **Check in** before the displayed deadline. Check-in is available on the appointment date in Manila. A visit without a ticket moves to **Missed** after the grace period. Keep the ticket number handy. The number ahead can change as staff serve people. To withdraw before service begins, choose **Cancel visit** and confirm.

Use **Explore** to search by organization, address or service. Select a highlighted calendar date to filter visits and choose **Show all visits** to clear the filter. In **History**, choose **Book again** on a completed, cancelled or missed visit. Pila selects the exact branch offering, even if another branch has a service with the same name. Choose a fresh date and time, then confirm. If the offering is missing or inactive, choose another service in **Explore**.

Booked counts confirmed reservations without tickets. In queue includes waiting and serving tickets. Completed counts finished visits across your history. Cancelled visits remain in the list and contribute to none of these counts.

## Staff

Open **Staff queue** and check the branch name. Search by ticket number or service. Match the ticket and service before choosing **Serve**. Waiting decreases and Serving increases. Choose **Complete** when finished. Only one ticket can be served at a time per branch. **Skip** marks a booked visit missed and leaves the ticket available for **Recall** until midnight in Manila. Recall returns the original number to Waiting. **Cancel** is final.

Use **Add a walk-in** to choose an active service, enter the visitor name and optionally add contact details. Search for the visitor or ticket number to find the new entry.

## Administrator

Choose **Administration → Organization** to rename the current organization or create a new one. The creator becomes its first admin. If you manage several organizations, check **Manage organization** before editing. To delete one, first remove all branches and other members, type the current name and confirm. Deletion also removes its service catalog. Branches with booking or queue history cannot be deleted.

In **Users & staff**, add a verified account by email. Admins can manage the entire organization. Staff need a branch assignment to serve a queue. Promoting staff removes their assignments in that organization. Demoting an admin requires assigning branches before they can serve visitors. **Remove member** revokes access only in this organization. Another admin must change your own role. Reload to update navigation after access changes.

Under **Administration**, add a branch with its address. Choose **Services & hours** to add a service with its price in pesos, duration in minutes and non-overlapping opening hours. In **Users & staff**, assign staff by existing account email. Save each form separately. Reload and reopen Administration to verify changes. Have staff sign in again after assignment changes.

Offerings and assignments count branch records. One person assigned to two branches contributes two assignments.

Under **Administration → Analytics**, review all-time totals by status, branch and service. Use **Refresh analytics** for the latest counts.

### Operations

Under **Administration → Operations**, find the branch and set cancellation lead time (0–10,080 minutes) and check-in grace (0–1,440 minutes). The defaults allow cancellation until the start and check-in up to 30 minutes afterward, capped at the end of the Manila day. Changes apply to existing visits too.

Close a holiday or unavailable date to new appointments. Existing active reservations block closure. Reopen the date to resume regular availability. Staff can still manage walk-ins. Send a branch announcement to verified customers who have a confirmed visit at that branch and opted in to alerts.

## Notifications

Open **Notifications** for your 50 most recent updates. **Mark all as read** applies to the displayed items. Under **Account**, choose booking confirmations, queue reminders or branch alerts. Queue reminders are created when you check in, when a ticket is recalled and when staff begin serving you. Unlinked walk-ins have no account inbox. Notifications also go to email when a sender is configured.

## Account

**Account** shows the signed-in name, email, memberships and staff assignments from the server. The theme preference is shared on this browser. If browser storage is blocked, the change lasts until reload.

Save your name, phone and notification preferences in **Account**. Changing your password signs you out on all devices. **Forgot password?** sends an eligible account a reset link. Open a registration email and choose **Verify email** before signing in.

## Recovery

Use Tab to reach a retry button and Enter to activate it. A failed read can be retried in its section. Visits, times and queues refresh about every three seconds while visible and immediately on return. If sign-in expires, sign in again and verify the last change before repeating it. Sign out on shared devices.
