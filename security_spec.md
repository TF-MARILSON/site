# AniStream Firestore Security Specification

## 1. Role Matrix
| Role | Capabilities | Explicitly Denied |
|---|---|---|
| Unauthenticated | Read public catalog (`animes`, `episodes`, `comments`, `ratings`, `top100`, `animeStats`, `latestEpisodes`, `publicProfiles`). | Any write; reading `/users`, `/friendships`, `/reports`, or role collections. |
| Regular User (verified email) | Manage own profile, favorites, watchLater, blockedUids, history, friendships, messages (accepted only), comments/ratings, valid purchases/rewards, and reports for own chats or existing animes. | Reading other users' PII or private chats; modifying points arbitrarily; bypassing item prices or streak sequence; self-reporting; promoting roles. |
| Moderation Helper (`/moderators/{uid}`) | Read/update status on `/reports/{id}`, delete offending comments, ratings, or reported messages. | Reading private chat histories (`get`/`list` on `/friendships/{id}/messages`), editing catalog, granting points, deleting reports, promoting roles. |
| Uploader (`/uploaders/{uid}`) | Create/update/delete `/animes`, `/episodes`, and `/latestEpisodes`. | Reading `/users`, `/reports`, or private chats; managing roles or points. |
| Admin (`isAdmin()`) | Full catalog, role, points adjustment, Top 100 management, report deletion, and read access to reported `/friendships/{id}` & `/messages` for moderation evidence. | Unverified email token spoofing (`email_verified == true` is mandatory). |

## 2. Data Invariants
1. User private records (`/users/{uid}`) contain PII (`email`) and are strictly readable only by the owner (`request.auth.uid == uid`) or a verified admin.
2. Users can never self-assign admin, uploader, or moderator privileges (`admins/{uid}`, `uploaders/{uid}`, and `moderators/{uid}` are managed solely by verified admins).
3. On account creation, `points` must start at `0`, `ownedItems`/`favorites`/`watchLater` must be empty arrays, `streakCount` must be `0`, and equipped slots must be empty strings.
4. Shop purchases verify the newly appended item is unique, exists in `shopItemPrice(itemId)` (64 items synced with `src/data/shopItems.ts`), and deducts the exact catalog price.
5. Daily check-ins enforce sequential progression `((existing().streakCount % 7) + 1)`, exact `streakReward(day)` payout, strictly newer `YYYY-MM-DD`, and `>= 20h` server cooldown.
6. Top 100 requests (200 pts) and boosts (1..5000 pts) must be atomic batches deducting the exact point delta from `/users/{uid}`.
7. Episodes, comments, and ratings require the parent `/animes/{animeId}` document to exist on creation.
8. All document IDs match `^[a-zA-Z0-9_\-]+$` and length `<= 128`. All strings and arrays have bounded `.size()` limits.
9. URL fields allow only `http://`/`https://` without whitespace, clean `/src/assets/...` without `..`, or `idb://` references.
10. Reports block self-targeting (`targetUid != request.auth.uid`), require `animes/{contextId}` to exist for `comment` reports, and require reporter membership in `friendships/{contextId}` for `message` reports.
11. All `createdAt` / `updatedAt` timestamps must match `request.time`.

## 3. Attack Payloads (All MUST return PERMISSION_DENIED)
1. **Self-Admin Escalation**: Normal user writes `/admins/attackerUid`.
2. **Self-Uploader Escalation**: Normal user writes `/uploaders/attackerUid`.
3. **Self-Moderator Escalation**: Normal user writes `/moderators/attackerUid`.
4. **Free Points on Signup**: New user creates `/users/attackerUid` with `points: 99999`.
5. **Arbitrary Point Injection on Update**: User updates `/users/attackerUid` setting `points: 50000`.
6. **Shadow Field Injection**: User updates `/users/attackerUid` adding `isAdmin: true`.
7. **Shop Price Bypass**: User appends `'banner-gojo-hollow'` (540 pts) while subtracting only `1` point.
8. **Fake Shop Item Injection**: User appends `'banner-fake'` not present in `shopItemPrice`.
9. **Daily Check-In Streak Jump**: Day 0 user sets `streakCount: 7` and adds `+50` points.
10. **Cross-User PII Read**: Signed-in user A reads `/users/userB`.
11. **Unverified Admin Email Spoof**: Attacker signs in with admin email and `email_verified: false`.
12. **Free Top 100 Request**: User creates `/top100/req1` with `points: 200` without deducting 200 pts atomically.
13. **Spoofed Comment Author**: User A creates comment with `authorUid: 'userB'`.
14. **Orphan Episode Write**: Uploader creates `/animes/nonexistent/episodes/ep1`.
15. **Oversized ID Poisoning**: Attacker writes `/animes/${'a'.repeat(500)}`.
16. **Out-of-Range Rating**: User sets rating `value: 99`.
17. **Self-Report**: User creates report with `targetUid == request.auth.uid`.
18. **Forged Message Report**: User C reports `message` with `contextId = "userA_userB"`.
19. **Moderator Private Chat Snooping**: Non-admin moderator lists `/friendships/userA_userB/messages`.
20. **URL Scheme / Path Traversal**: User sets `avatarUrl = "javascript:alert(1)"` or `"/src/assets/../../secret"`.

## 4. Verification Strategy
1. Run `node scripts/verify-security-rules.mjs` (`npm run security:check`) to verify 1:1 parity between `src/data/shopItems.ts` and `firestore.rules`, check required security invariants across all roles, and scan `src/` for unsafe DOM/script sinks.
2. Run `npx eslint firestore.rules` and deploy via `DeployRules` after any rule edit.
3. For full runtime emulator testing (requires Java 17+ locally), run the Firebase Emulator Suite (`firebase emulators:start --only firestore`) and execute the 20 payloads above with test accounts for each role.
