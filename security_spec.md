# Astra Sero OS — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path in Firestore MUST reject all reads and writes (`allow read, write: if false;`).
2. **Verified Identity**: All client reads and writes to user profiles, private account documents, and synced workspace slices require `request.auth != null && request.auth.token.email_verified == true`.
3. **Strict PII Isolation (Split Collection)**: Email addresses are NEVER stored on `/users/{userId}` or `/users/{userId}/workspace/{sliceId}`. PII lives exclusively in `/users/{userId}/private/account`, accessible ONLY to the verified owner (`request.auth.uid == userId`) or a verified admin.
4. **Master Gate Relational Integrity**: Accessing `/users/{userId}/private/{docId}` requires `docId == 'account'` and verifying the parent `/users/{userId}` document exists. Accessing `/users/{userId}/workspace/{sliceId}` requires `sliceId in ['chats', 'projects', 'kanban', 'cores', 'vault', 'spark']` and parent `/users/{userId}` existence (`exists` on update, `existsAfter` / `exists` on create).
5. **No Client Role Escalation**: Users CANNOT create or modify any `role`, `actualRole`, or `isAdmin` field on `/users/{userId}`, `/users/{userId}/private/account`, or `/users/{userId}/workspace/{sliceId}`, and `/admins/{adminId}` denies ALL client writes (`allow create, update, delete: if false;`).
6. **Immutable Fields & Temporal Integrity**: `uid`, `slice`, and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
7. **No Blanket List Queries**: `allow list` is denied on `/users`, `/users/{userId}/private`, and `/admins` for non-admin clients; `allow list` on `/users/{userId}/workspace` strictly enforces `(isOwner(userId) || isAdmin()) && resource.data.uid == userId`.
8. **Strict Key, Array & Size Guards**: Every string field enforces explicit `.size()` bounds, document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), `items` is bounded (`size() <= 250`, first element map guard when non-empty), and `hasAll` / `hasOnly` / `affectedKeys().hasOnly(...)` reject all shadow fields.

## 2. The "Dirty Dozen" + Workspace Sync Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: `GET /users/user_abc` with `auth == null`.
2. **Cross-User Profile Read**: `GET /users/victim_uid` as `attacker_uid`.
3. **Blanket User Enumeration**: `LIST /users` as authenticated non-admin `member_uid`.
4. **Privilege Escalation via Shadow Field (`role: "ADMIN"`)**: `CREATE /users/attacker_uid` with `{ uid: "attacker_uid", displayName: "Attacker", referralCode: "ASTRA-1234", role: "ADMIN", createdAt: serverTimestamp(), updatedAt: serverTimestamp() }`.
5. **Self-Promotion in `/admins`**: `CREATE /admins/attacker_uid` with `{ uid: "attacker_uid", email: "attacker@example.com", createdAt: serverTimestamp() }`.
6. **Unverified Email Spoofing Admin**: `GET /users/victim_uid` with `auth.token.email == "paulsonu063@gmail.com"` and `auth.token.email_verified == false`.
7. **Identity Spoofing on Create**: `CREATE /users/attacker_uid` with `uid: "victim_uid"`.
8. **Cross-User PII Read**: `GET /users/victim_uid/private/account` as `attacker_uid`.
9. **Spoofed Email in Private Account**: `CREATE /users/attacker_uid/private/account` with `email: "victim@example.com"` when `auth.token.email == "attacker@example.com"`.
10. **Immutable `createdAt` Tampering on Update**: `UPDATE /users/user_1` changing `createdAt` to a backdated timestamp.
11. **Value Poisoning / Denial-of-Wallet Oversized Display Name**: `UPDATE /users/user_1` setting `displayName` to a 500-character string.
12. **Path Variable ID Poisoning**: `CREATE /users/../../evil$id` or `CREATE /users/user_1/private/arbitrary_doc` (non-`account` docId).
13. **Cross-User Workspace Sync Read**: `GET /users/victim_uid/workspace/chats` as `attacker_uid`.
14. **Unauthorized Workspace Slice ID / Shadow Field**: `CREATE /users/user_1/workspace/secrets` or `UPDATE /users/user_1/workspace/vault` injecting `isAdmin: true`.
