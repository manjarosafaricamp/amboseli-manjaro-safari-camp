# Security Specification — Manjaro Wildlife Eco Camp

## 1. Data Invariants
1. **Owner Sovereignty**: Only the verified primary camp owner (`manjarowildlife@gmail.com` with `email_verified == true`) or an active `OWNER` staff document may invite, modify roles/permissions of, suspend, or remove staff accounts.
2. **No Self-Escalation**: Non-owner users can never create or update their own `/staff/{uid}` document with an arbitrary role; self-registration on `/staff/{uid}` strictly requires referencing an active `/staffInvites/{inviteId}` whose verified email, role, and permissions match identically.
3. **PII Isolation**: Guest booking enquiries (`/enquiries/{enquiryId}`) contain PII (`guestName`, `email`, `telephone`) and are strictly unreadable (`get`, `list`), un-updatable, and un-deletable by the public or non-booking staff.
4. **Public Create Integrity**: Unauthenticated booking enquiry creation is locked to `status == 'new'`, empty `internalNotes`, valid YYYY-MM-DD dates, bounded strings, and server timestamps (`request.time`).
5. **Suspension Revocation**: Setting a staff member's `status` to `'suspended'` immediately revokes all administrative read/write access across every protected collection.
6. **Document ID Hardening**: Every single-document operation enforces `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
7. **Draft Isolation**: Saved CMS drafts in `/siteDrafts/{sectionId}` and hidden `/wildlife/{wildlifeId}` entries (`published == false`) are strictly isolated from unauthenticated visitors until explicitly published.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Privilege Escalation on Staff Create**: Signed-in non-owner tries `setDoc(doc(db, 'staff', myUid), { role: 'OWNER', status: 'active', ... })` without a matching `staffInvites` document.
2. **Email Spoofing Admin Bypass**: Token with `email: 'manjarowildlife@gmail.com'` and `email_verified: false` attempts to write `/siteContent/hero`.
3. **PII Scraping on Enquiries**: Public or `GALLERY_MANAGER` user attempts `getDocs(collection(db, 'enquiries'))` or `getDoc(doc(db, 'enquiries', 'enq1'))`.
4. **Shadow Field Injection on Enquiry**: Public guest submits `/enquiries/e1` with extra key `isApproved: true` or `status: 'confirmed'`.
5. **Timestamp Spoofing on Enquiry**: Public guest submits `/enquiries/e1` with backdated `createdAt`.
6. **ID Poisoning**: Attacker writes to `/enquiries/../../../bad_id` or 500-char document ID.
7. **Suspended Staff Write**: Suspended `WEBSITE_ADMIN` attempts to update `/accommodations/suite1`.
8. **Cross-Role Unauthorized Write**: `GALLERY_MANAGER` (without `canManageBookings`) attempts to update `/enquiries/enq1`.
9. **Staff Self-Unsuspend**: Suspended staff tries `updateDoc(doc(db, 'staff', myUid), { status: 'active' })`.
10. **Unverified Staff Invite Claim**: Signed-in user with `email_verified: false` tries to read `/staffInvites` or claim an invite.
11. **Oversized String Exhaustion**: Public guest submits 50,000-character `specialRequests` payload to `/enquiries`.
12. **Unpublished Draft Leak**: Unauthenticated visitor attempts `getDoc(doc(db, 'accommodations', 'draft_suite'))` where `published: false` or `getDoc(doc(db, 'siteDrafts', 'hero'))`.
