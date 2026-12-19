# Pila dashboard manual

Follow the [local setup](../frontend/docs/Integration.md#run-the-directory), then open [/app](http://127.0.0.1:3000/app). For a walkthrough use the [demo accounts](../frontend/docs/Integration.md#demo-accounts) in separate browser profiles. Tabs in one profile share a login.

## Customer

1. Under **Appointments**, choose a branch and service. Check the address and select a date in Manila time. If no openings appear, try another operating day.
2. **Selecting a time immediately reserves it.** Check My visits for a confirmation before retrying an interrupted booking. If someone else took the slot, select another time.
3. On the scheduled day choose **Check in**. Keep the ticket number handy. The number ahead can change as staff serve people. To withdraw before service begins, choose **Cancel visit** and confirm.

Booked counts confirmed reservations without tickets. In queue includes waiting and serving tickets. Completed counts finished visits across your history. Cancelled visits remain in the list and contribute to none of these counts.

## Staff

Open **Staff queue** and check the branch name. Match the ticket and service before choosing **Serve**. Waiting decreases and Serving increases. Choose **Complete** when finished. Only one ticket can be served at a time per branch. **Skip** and **Cancel** both cancel the associated booking. Use these actions only when intended.

## Administrator

Under **Administration**, add a branch with its address. In that branch, add a service with its price in pesos and duration in minutes. Add non-overlapping opening hours and assign staff by existing account email. Save each form separately. Reload and reopen Administration to verify changes. Have staff sign in again after assignment changes.

Offerings and assignments count branch records. One person assigned to two branches contributes two assignments.

## Recovery

Use Tab to reach a retry button and Enter to activate it. A failed read can be retried in its section. Visits, times and queues refresh about every three seconds while visible and immediately on return. If sign-in expires, sign in again and verify the last change before repeating it. Sign out on shared devices.
