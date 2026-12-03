/**
 * Phase 0 Security Specification Test Suite (Dirty Dozen Verification)
 * Validates that every adversarial payload from security_spec.md violates the
 * corresponding Firestore rule predicate and schema invariants.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
  blockedByPillar: string;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Appointment Create',
    collection: 'appointments',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { clientId: 'victim_uid', status: 'pending', finalPriceCents: 5000 },
    blockedByPillar: 'Pillar 2 (Identity Integrity: incoming().clientId == request.auth.uid)',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on User Create',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'attacker', displayName: 'Mallory', email: 'm@example.com', isAdmin: true },
    blockedByPillar: 'Pillar 2 (Strict Keys: keys().hasOnly(...))',
  },
  {
    id: 3,
    name: 'Loyalty Points Tampering on User Update',
    collection: 'users',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { loyaltyPoints: 99999 },
    blockedByPillar: 'Pillar 4 (Tiered Update: affectedKeys().hasOnly(["displayName", "phone", "updatedAt"]))',
  },
  {
    id: 4,
    name: 'Self-Assigned Admin Escalation',
    collection: 'admins',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { email: 'attacker@example.com', role: 'owner' },
    blockedByPillar: 'Phase 3 (Admin-only write on /admins)',
  },
  {
    id: 5,
    name: 'Unverified Email Admin Spoofing',
    collection: 'services',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { name: 'Free Haircut', priceCents: 0 },
    blockedByPillar: 'Phase 5 (Email Spoofing Guard: request.auth.token.email_verified == true)',
  },
  {
    id: 6,
    name: 'PII Blanket Read on Users',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: { targetUserId: 'client_b' },
    blockedByPillar: 'Pillar 6 (PII Isolation: isOwner(userId) || isAdmin())',
  },
  {
    id: 7,
    name: 'Terminal State Reversal on Appointment',
    collection: 'appointments',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { existingStatus: 'completed', status: 'accepted' },
    blockedByPillar: 'Phase 4.6 (Terminal State Locking)',
  },
  {
    id: 8,
    name: 'Price Tampering During Reschedule',
    collection: 'appointments',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { dateStr: '2026-12-10', startTime: '14:00', finalPriceCents: 0 },
    blockedByPillar: 'Phase 4.5 (Action-Based Update affectedKeys().hasOnly)',
  },
  {
    id: 9,
    name: 'Orphaned Appointment Without BookedSlot',
    collection: 'appointments',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { appointmentId: 'apt_orphan', missingBookedSlot: true },
    blockedByPillar: 'Pillar 7 (Atomicity Guarantee: existsAfter(/bookedSlots/$(appointmentId)))',
  },
  {
    id: 10,
    name: 'ID Poisoning with Oversized/Invalid Characters',
    collection: 'appointments',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { documentId: 'invalid id with $ ' + 'a'.repeat(160) },
    blockedByPillar: 'Pillar 3 (Path Variable Hardening: isValidId)',
  },
  {
    id: 11,
    name: 'Backdated Timestamp Forgery',
    collection: 'reviews',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    blockedByPillar: 'Phase 4.13 (Temporal Integrity: incoming().createdAt == request.time)',
  },
  {
    id: 12,
    name: 'Unbounded Array or Negative Total on Order',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { itemsCount: 50, totalCents: -500 },
    blockedByPillar: 'Pillar 5 (Total Array Guarding: items.size() <= 20 && totalCents >= 0)',
  },
];
