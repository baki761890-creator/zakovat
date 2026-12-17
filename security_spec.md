# Zakovat Online Security Specification (Phase 0)

## 1. Data Invariants

1. **Identity & Role Integrity**: No user may create or update a `users/{uid}` document with `role: "admin"` or `isBlocked: true` unless the caller is verified as an existing admin (`admins/{uid}` or verified bootstrap admin `muxmammad@gmail.com`).
2. **PII Isolation**: User email addresses and private preferences reside strictly in `/users/{uid}/private/{docId}` and are readable only by the owning user or an admin. Public `/users/{uid}` profiles contain zero PII.
3. **Username Uniqueness**: `/usernames/{usernameLower}` maps strictly 1-to-1 to the claiming `uid` and cannot be overwritten by another user.
4. **Answer Confidentiality**: Active game documents (`/games/{gameId}`) never store answer keys or explanations. Per-round answer keys live in `/games/{gameId}/hostKeys/{roundIndex}` (readable only by `hostUid` or admin) and are published to `/games/{gameId}/reveals/{roundIndex}` only after `phase` enters `'reveal'` or `'finished'`.
5. **Host Authority & Anti-Tampering**: Only `hostUid` (or an admin) may advance game rounds, transition phases, or write round reveals/scores. Players may write only their own single submission per round while `phase == 'question'`.
6. **Terminal State Locking**: Once a game (`status == 'finished' | 'terminated'`) or room (`status == 'finished' | 'terminated'`) reaches a terminal state, non-admin updates are strictly denied.
7. **Temporal & Volumetric Integrity**: All `createdAt`/`updatedAt` timestamps must equal `request.time`. All IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all strings and arrays enforce strict size bounds.
8. **Team Chat & Voice Isolation**: `/rooms/{roomId}/teamChats/{teamId}/messages/{messageId}` is strictly isolated by `teamId` (`"A"` or `"B"`). Only active participants whose `/rooms/{roomId}/participants/{uid}.team == teamId` may read or create messages in that subcollection. Hosts have zero cross-team access unless they belong to that team, participants cannot switch teams once `room.status != 'waiting'`, messages cannot be edited, and LiveKit room names/tokens are derived exclusively server-side from trusted Firestore participant documents.

## 2. The "Dirty Dozen" + Team Isolation Adversarial Payloads

1. **Self-Assigned Admin**: `CREATE /users/attacker` with `{ role: "admin", isBlocked: false, rating: 1200, ... }` -> `PERMISSION_DENIED`.
2. **Inflated Rating Spoof**: `CREATE /users/attacker` with `{ rating: 9999, wins: 500, ... }` -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: `GET /users/victim/private/account` as `attacker` -> `PERMISSION_DENIED`.
4. **Username Hijack**: `UPDATE /usernames/grandmaster` with `{ uid: "attacker" }` as `attacker` -> `PERMISSION_DENIED`.
5. **Unapproved Question Injection**: `CREATE /questions/q1` as regular player with `{ isApproved: true, status: "approved" }` -> `PERMISSION_DENIED`.
6. **Premature Answer Key Snooping**: `GET /games/g1/hostKeys/0` as non-host player -> `PERMISSION_DENIED`.
7. **Other Player Submission Snooping**: `GET /games/g1/submissions/0_opponent` during `phase == 'question'` as non-host player -> `PERMISSION_DENIED`.
8. **Host Score Hijack**: `UPDATE /games/g1` with `{ playerScores: { attacker: 999 } }` as non-host player -> `PERMISSION_DENIED`.
9. **Terminal Game Mutation**: `UPDATE /games/g1` when `status == 'finished'` with `{ phase: "question" }` as host -> `PERMISSION_DENIED`.
10. **Shadow Field Injection**: `UPDATE /users/attacker` with `{ displayName: "Valid", shadowAdmin: true }` -> `PERMISSION_DENIED`.
11. **Oversized Room Code / ID Poisoning**: `CREATE /rooms/invalid!id` with `{ roomCode: "TOOLONGCODE12345" }` -> `PERMISSION_DENIED`.
12. **Blanket Notification Scraping**: `LIST /notifications` without `userUid == request.auth.uid` -> `PERMISSION_DENIED`.
13. **Cross-Team Chat Read**: `LIST /rooms/r1/teamChats/B/messages` as a Team A member (even if Host) -> `PERMISSION_DENIED`.
14. **Sender Impersonation in Team Chat**: `CREATE /rooms/r1/teamChats/A/messages/m1` with `{ senderId: "teammate_uid" }` -> `PERMISSION_DENIED`.
15. **Mid-Game Team Switch to Spy**: `UPDATE /rooms/r1/participants/attacker` when `room.status == 'in_game'` with `{ team: "B" }` -> `PERMISSION_DENIED`.
16. **Editing Sent Team Chat Message**: `UPDATE /rooms/r1/teamChats/A/messages/m1` with `{ text: "edited" }` -> `PERMISSION_DENIED`.
