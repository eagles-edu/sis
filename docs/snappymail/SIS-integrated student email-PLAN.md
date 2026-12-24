# SIS-integrated student email

## Summary

Provision one school mailbox for each eligible student at cutover and for future student creates/imports. Keep one SIS student/profile, let students open SnappyMail from the Student Portal, and use the SIS email as the source of truth for student-directed notifications.

## Implementation Changes

- Link one mailbox-service record to the existing SIS student. Queue mailbox provisioning in the same transaction as profile creation/import, then process it through secured middleware on the mail host. Retry failures without blocking or duplicating the SIS profile.
- Run a one-time cutover for current eligible students. Use `lowercase eaglesId@eagles.vn` for each school mailbox; personal email changes must never rename that mailbox.
- Add a 36px EagleMail button beside the student name in both portals. Show the student's `eaglesId@eagles.vn` address on the button, keep it disabled until the mailbox is active, and open SnappyMail through SIS single sign-on in a new tab. In the Parent Portal, the button opens the selected linked child's mailbox so the parent can supervise the child's first email experience; it does not create a separate parent mailbox.
- Use SIS-to-SnappyMail single sign-on (SSO) from the portal. Secure the trusted identity handoff and restrict SnappyMail access to the trusted proxy. SnappyMail’s documented proxy-auth method also requires Dovecot master-user configuration. [SnappyMail Proxy Auth setup](https://github.com/the-djmaze/snappymail/blob/master/plugins/proxy-auth/README.md)
- Make `Student.email` the canonical address for student-directed notifications, assignments, and reminders. Bind the SIS email input to it and synchronize `StudentProfile.studentEmail` for compatibility. Until a personal address is entered, use the student’s `eaglesId@eagles.vn` mailbox as the delivery fallback.
- Resolve the latest canonical SIS email for future sends and unsent queued messages. Keep past delivery history unchanged and associate engagement with the SIS student ID. Keep parent/guardian recipients on their own fields.
- Synchronize the SIS password to mailbox authentication when the plaintext password is available during account creation/import or a later SIS password change/reset. Encrypt queued passwords and clear them after processing.

## Test Plan

- Verify cutover, single create, bulk import, idempotent retries, and profile retention when mailbox provisioning fails.
- Verify SIS email updates change student-directed future and queued sends, preserve sent history, and leave parent-directed routing unchanged.
- Verify student and linked-parent SSO identity matching, unlinked-child denial, password synchronization, button readiness, new-tab behavior, and authenticated desktop/mobile layout.
- Verify dev and test cannot provision against the production mail host.

## Assumptions

- Cutover includes students with an active enrollment and no end date in the current school year.
- Existing students keep their current SIS passwords at cutover and use SSO; direct SnappyMail password login becomes available after a later SIS password change/reset. New students can use either SSO or their synchronized SIS password.
