# Security Specification — AUTHENIX AI

## 1. Data Invariants
1. A `User` document at `/users/{userId}` can only be read by `userId` or a verified Admin. Users cannot self-assign `role: 'admin'` on creation or elevate `role` on update.
2. A `Scan` document at `/scans/{scanId}` must belong to the authenticated creator (`userId == request.auth.uid`) with a valid 64-character lowercase hex SHA-256 hash and server-enforced timestamps (`request.time`). Once `status == 'completed'`, non-admins cannot mutate the scan outcome.
3. An `AnalysisResult` at `/analysisResults/{resultId}` cannot exist without a valid parent `Scan` at `/scans/{scanId}` belonging to the same user (`Master Gate`).
4. A `Conversation` under `/users/{userId}/conversations/{conversationId}` and its `messages` subcollection can only be read or written by the verified owner `userId` (or Admin for read/audit), with `relatedScanIds` strictly bounded to `<= 10` items.
5. An `AuditLog` at `/auditLogs/{logId}` is append-only (`update` and `delete` forbidden) and requires `userId == request.auth.uid` and `timestamp == request.time`.
6. No unauthenticated or unverified-email writes are permitted on standard collections.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: `PERMISSION_DENIED`)
1. **Privilege Escalation on Signup**: `POST /users/{uid}` with `{ role: "admin", ... }`.
2. **Role Tampering on Update**: `PATCH /users/{uid}` changing `role` from `"user"` to `"admin"`.
3. **Shadow Ghost Field Injection**: `POST /scans/{scanId}` with extra undocumented field `{ isOfficiallyCertified: true }`.
4. **Identity Spoofing on Scan Creation**: `POST /scans/{scanId}` setting `userId: "other_user_uid"`.
5. **Client Timestamp Forgery**: `POST /scans/{scanId}` with custom backdated `createdAt` instead of `request.time`.
6. **SHA-256 Hash Tampering After Completion**: `PATCH /scans/{scanId}` modifying `sha256` or `riskScore` after `status == 'completed'`.
7. **Orphaned AnalysisResult Write**: `POST /analysisResults/{resultId}` referencing a non-existent `scanId`.
8. **Cross-User AnalysisResult Hijack**: `POST /analysisResults/{resultId}` referencing another user's `scanId`.
9. **ID Poisoning / Path Exhaustion**: `POST /scans/invalid$id..with..slashes` or >128 char ID.
10. **PII Blanket Read**: Authenticated User B attempting `GET /users/{userA_uid}`.
11. **Unbounded Array Exhaustion**: `POST /users/{uid}/conversations/{cid}` with 15 `relatedScanIds`.
12. **Audit Log Erasure / Mutation**: User attempting `DELETE /auditLogs/{logId}` or `PATCH /auditLogs/{logId}`.
