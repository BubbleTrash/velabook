# VelaBook Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner vs Client Separation**: Only verified admins (`Sizemore.Adam@gmail.com` or UIDs in `/admins/{uid}`) may mutate `/businessConfig`, `/services`, `/products`, `/deals`, `/blockedTimes`, or `/admins`.
2. **PII Isolation**: `/users/{userId}`, `/appointments/{appointmentId}`, `/orders/{orderId}`, and `/notifications/{notificationId}` are strictly scoped to the document owner (`clientId`/`uid`/`recipientId == request.auth.uid`) or verified admin. Public slot availability uses `/bookedSlots/{slotId}` which stores zero PII (`dateStr`, `startTime`, `durationMinutes`, `active`).
3. **Atomic Slot Synchronization**: Creating a client appointment in `/appointments/{appointmentId}` requires an atomic matching `/bookedSlots/{appointmentId}` document (`existsAfter`) so double-bookings cannot occur via orphaned writes.
4. **Terminal State Locking**: Once an appointment reaches `completed` or `cancelled`, or an order reaches `completed` or `cancelled`, clients cannot revert or modify it.
5. **No Self-Assigned Privileges or Loyalty Spoofing**: Users creating `/users/{uid}` must initialize `loyaltyPoints == 0`, `visitCount == 0`, `totalSpentCents == 0`, and `notes == ''`, and can only update `['displayName', 'phone', 'updatedAt']`.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time` (`serverTimestamp()`).
7. **Strict Keys & Volumetric Guards**: Every collection enforces `keys().hasAll(...)`, `keys().hasOnly(...)`, `isValidId(...)`, string `.size()` limits, numeric bounds, and bounded arrays.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Appointment Create**: Client A creates `/appointments/apt_1` with `clientId: "victim_uid"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection on User Create**: Client A creates `/users/{uid}` with ghost field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **Loyalty Points Tampering on User Update**: Client A updates `/users/{uid}` setting `loyaltyPoints: 99999`. Expected: `PERMISSION_DENIED`.
4. **Self-Assigned Admin Escalation**: Client A writes `/admins/{uid}` with `role: "owner"`. Expected: `PERMISSION_DENIED`.
5. **Unverified Email Admin Spoofing**: Unverified token with admin email attempts write to `/services/svc_1`. Expected: `PERMISSION_DENIED`.
6. **PII Blanket Read on Users**: Client A attempts `get` on `/users/client_b`. Expected: `PERMISSION_DENIED`.
7. **Terminal State Reversal**: Client A updates a `completed` appointment back to `accepted`. Expected: `PERMISSION_DENIED`.
8. **Price Tampering on Appointment Update**: Client A updates `finalPriceCents: 0` during reschedule. Expected: `PERMISSION_DENIED`.
9. **Orphaned Appointment Without BookedSlot**: Client A creates `/appointments/apt_orphan` without atomic `/bookedSlots/apt_orphan`. Expected: `PERMISSION_DENIED`.
10. **ID Poisoning**: Client A creates document with a 200-char ID containing `$` and spaces. Expected: `PERMISSION_DENIED`.
11. **Backdated Timestamp Forgery**: Client A submits a hardcoded `createdAt` timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
12. **Unbounded Array / Value Poisoning on Order**: Client A submits an order with 50 items or non-map element or negative `totalCents: -500`. Expected: `PERMISSION_DENIED`.
