# AVE STORE — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Any unmatched path is denied (`allow read, write: if false;`).
2. **Admin Identity**: Admin privileges are strictly granted to verified email `cormunid@gmail.com` (`request.auth.token.email_verified == true`) or UIDs present in `/admins/{uid}`. Client claims are never trusted.
3. **PII Isolation**: `/orders` and `/feedback` contain email/contact PII and can NEVER be read or listed by unauthenticated users or non-owners. Public order status lookup uses the zero-PII split collection `/orderTracking/{invoiceCode}` with exact `get` only (no public `list`).
4. **Payment Integrity**: Only admins may create, toggle (`ready` <-> `maintenance`), edit, or delete `/paymentMethods`.
5. **Testimonial Moderation & Invoice Verification**: Public visitors can only read/list testimonials where `status == 'approved'`. Newly submitted testimonials must enter as `status == 'pending'`, and `isVerified: true` is only permitted if `verifiedInvoice` matches an existing `/orderTracking/{invoiceCode}` document.
6. **Temporal & Immutable Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `createdAt`, `userId`, and `invoiceCode` are immutable after creation.
7. **Strict Key & Size Bounds**: Every document write validates `hasAll` and `hasOnly` (no shadow fields), string `.size()` limits, numeric ranges, and `isValidId()` on single-document path IDs.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Order Create**: Payload includes extra key `isPaid: true` -> MUST DENY.
2. **Email Spoofing (Unverified Admin Email)**: Token has `email: "cormunid@gmail.com"` with `email_verified: false` attempting payment toggle -> MUST DENY.
3. **PII Blanket List on Orders**: Non-admin authenticated user listing `/orders` without `userId == uid` -> MUST DENY.
4. **PII Get on Another User's Feedback**: Authenticated user B reading `/feedback/{id}` owned by user A -> MUST DENY.
5. **Public List Scrape on OrderTracking**: Unauthenticated visitor attempting `list` on `/orderTracking` -> MUST DENY.
6. **Self-Approved Testimonial**: Visitor creating testimonial with `status: "approved"` -> MUST DENY.
7. **Fake Verified Badge on Testimonial**: Visitor creating testimonial with `isVerified: true` and nonexistent `verifiedInvoice: "AVE-FAKE99"` -> MUST DENY.
8. **ID Poisoning**: Creating document with 200-char or symbol-injected path ID `../../admins/x` -> MUST DENY.
9. **Client Timestamp Forgery**: Creating order with `createdAt` in the past instead of `request.time` -> MUST DENY.
10. **Identity Spoofing on Create**: Signed-in user A creating feedback with `userId: "userB"` -> MUST DENY.
11. **Value Poisoning on Payment Update**: Admin updating `paymentMethods` with `status: "hacked"` or 500-char `maintenanceNote` -> MUST DENY.
12. **Privilege Escalation**: Regular user creating `/admins/{ownUid}` -> MUST DENY.
