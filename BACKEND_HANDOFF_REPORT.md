# Seluna Backend Handoff Report

**For:** the Flutter developer wiring the app to the Seluna API.
**Backend:** `seluna-app-backend` (Express 4, TypeScript, Mongoose 8, MongoDB)
**Date:** 2026-12-05
**Verified against:** a local server (`NODE_ENV=development`) seeded with `npm run seed`. Every JSON example in this file was copied from a real response captured by `scripts/api-smoke-test.sh` (§9). Long arrays are trimmed to their first item, with a `"… N more item(s) omitted"` marker. Tokens and long strings are shortened.

> **Read first**
> 1. The staging server `https://shariful5003.binarybards.online` has **not** been redeployed or seeded yet. That needs someone with server access: deploy this branch, then run `npm run seed` there (§10). Until then the staging API still behaves the old way.
> 2. **No breaking changes to success payloads.** Every existing key is still returned. New keys were added next to them. Some **error status codes** changed (mostly 400 → 404/403/409); §7 lists them all.
> 3. Every error now has a stable `code`. Show `message` only; never concatenate it with `errorMessages[0].message`. Branch on `code`, not on the message text.

---

## 1. Summary of tasks

| § | Task | Status | Notes |
|---|---|---|---|
| 1 | P0: HTML 500 on empty or invalid bodies (`POST /user`, `/auth/*`, `GET /place/photo`, onboarding) | ✅ Done | Root cause: the error handler `console.log`-ed the ZodError. On Node 25 `util.inspect` throws on it, so Express fell back to its HTML page. Logging is now crash-proof, and the handler always answers JSON. All 8 endpoints return 400/404 JSON (verified). |
| 1 | `express.json()`, multer errors, `validateRequest`, `catchAsync` | ✅ Done | Malformed JSON → 400 `INVALID_JSON`. Multer errors → 400/413 `INVALID_FILE`. `req.body` is always an object. `catchAsync` already existed. |
| 1.1 | Invalid / expired JWT → 401; malformed header → 401; bad `:id` → 400 | ✅ Done | 401 `INVALID_TOKEN` / `TOKEN_EXPIRED`. Deleted accounts also get 401. A non-ObjectId `:id` gets 400 `INVALID_ID` on every router except `/place` (Google ids) and `/destination` (slugs). |
| 1.2 | Hide stack traces | ✅ Done | `stack` is never sent in production. In other environments it is sent only when `SHOW_ERROR_STACK=true` (off by default), so local paths don't leak from staging either. |
| 2.1 | One clean login error + machine `code` | ✅ Done | `message` and `errorMessages[0].message` are identical, plus `code` (§8). |
| 2.2 | Unverified → 403 `ACCOUNT_NOT_VERIFIED` + `suggestRoute` | ✅ Done | ⚠️ `suggestRoute` keeps its existing value `"/api/v1/auth/verify-email"` (not `"verify-email"`) because the current interceptor already matches on it. |
| 2.3 | Login returns `{accessToken, refreshToken, user{…}}` | ✅ Done | `role` is kept at the top level too. |
| 2.4 | `POST /auth/refresh-token` | ✅ Done | §5 |
| 2.5 | Profile includes notification settings, one key | ✅ Done | The key is **`notifications_settings`** (the app already reads it). |
| 2.6 | `GET /user/notification-settings` | ✅ Done | Returns all 6 flags with defaults filled in. |
| 2.7 | Onboarding POST (+ PATCH alias) | ✅ Done | POST unchanged. PATCH added. Unknown id → 404, invalid id → 400, < 2 images → 400. |
| 3 | Home feeds (recommended, trending, popular events, recent travellers) | ✅ Done | The feeds blend live trips with the new curated **destinations** collection. Recommended returns 11 items for Demo. Added the `name`, `image`, `travellersCount`, `avatar`, `destination` and `date` keys. |
| 3 | Notifications list / mark read / read-all | ✅ Done | Items gain `body`, `type` (`match|event|message|system`) and `data{}`. Added `PATCH /notification/read-all`. |
| 3 | Deals list / detail | ✅ Done | Adds `partner`, `discount` and `validUntil`. |
| 3 | Plans | ✅ Done | 3 seeded plans (Free / Plus / Premium) with real **Stripe test-mode** price ids. |
| 3 | Subscription + Stripe checkout | ✅ Done | Returns a real `https://checkout.stripe.com/...` test URL. A free plan → 400. |
| 3 | `GET /chat/:id` | ✅ Done | Participant check (404 otherwise). Adds `unreadMessageCount`. |
| 3 | `GET /place/photo` | ⚠️ Partial | The validation crash is fixed (400 JSON). The photo itself can't be served: the configured Google key is refused by **Places API (New)** ("The caller does not have permission"). That's a Google Cloud setting (§10). |
| 3 | `GET /disclaimer` | ✅ Done | Returns the general disclaimer when no `type` is given. 5 pages seeded. |
| 3 | `GET /user/match-users` real candidates | ✅ Done | 5 real candidates for Demo. Friends and blocked users are now excluded. |
| 3 | `GET /chat`, `GET /chat/unread-counts` real data | ✅ Done | 3 chats, 3 unread for Demo. |
| 3 | `GET /user/friends` count + pending requests | ✅ Done | `meta.total` = friends (2). `meta.pendingRequests` = drawer badge (2). |
| 4 | Re-verify earlier audit defects | ⚠️ Partial | The Flutter repo's `.artifacts/BACKEND_API_ISSUES_REPORT.md` (17 items) isn't in this repo. I re-verified the backend's own 21-item audit from `BACKEND_INTEGRATION_SPEC.md` instead (§4). Send me the 17-item file to have it checked item by item. |
| 5 | Rate limit login / resend-otp / forget-password | ✅ Done | 5 requests/min/IP per endpoint (`AUTH_RATE_LIMIT_MAX`). 429 `RATE_LIMITED` with `retryAfterSeconds`. |
| 5 | CORS for `http://localhost:*` | ✅ Done | Every origin is allowed outside production. In production, `CORS_ORIGINS` (comma-separated) applies; if it's empty, every origin is allowed, as before. |
| 5 | `devOtp` outside production | ✅ Done | Returned by register, resend-otp, forget-password and the unverified-login 403. Disabled when `NODE_ENV=production` or `EXPOSE_DEV_OTP=false`. |
| 5 | `GET /health` | ✅ Done | Also at `/api/v1/health`. |
| 5 | `/api/v1` returns JSON | ✅ Done | Now a small JSON index. Unknown paths → 404 JSON. |
| 6 | Seed script `npm run seed` (idempotent, `--reset`, `isSeed`) | ✅ Done | Ran 3× locally with identical counts. Refuses to run in production without `--force`. |
| 6.1–6.10 | Users, relationships, destinations, trips, events, chats, notifications, deals, plans, static content | ✅ Done | Counts in §3. 3 extra travellers (Emma, Priya, Camila) were added so the match deck has 5 un-actioned candidates once friends and blocked users are excluded. |
| 6.3 | "Places" seed | ⚠️ Partial | `/place` is a live Google Places proxy, so seeding it isn't possible. The 12 destinations are seeded into a new **`/destination`** API that also feeds the home cards. `/place/filters` is static config and already worked. |
| 6.11 | Deploy seeded data to the staging DB | ❌ Not done | I have no access to the staging server or database. Run `npm run seed` there after deploying (§10). |
| 8 | This report + curl script | ✅ Done | `scripts/api-smoke-test.sh`: **119 passed, 1 failed** (the failure is Google Places, §9). |

Fixed along the way (found during the work):
- `POST /api/v1/upload/chunk` **crashed the whole Node process** when called without a file. It now requires auth and a multipart `chunk` field, and sanitises file names.
- `GET /files/..%2f.env`-style path traversal is now blocked.
- `PATCH /user/profile` with a JSON body skipped validation, so `role`, `verified` and a **plain-text** `password` could be set. Protected fields are now ignored (verified by the test).
- `POST /user` accepted `verified: true` from the client. The body is now whitelisted.
- Messages could be read and sent in other people's chats. Both are now participant-checked.
- Trip and event multipart forms: `is_public=false` was stored as `true`, and `travel_type=Food,Culture` was rejected. Both now work.
- Google Places search sent an invalid `locationRestriction.circle`. It now sends a rectangle, and Google failures return 502 `UPSTREAM_ERROR` instead of a misleading 400.
- `GET /subscription/details/:id` exposed other users' subscriptions. It is now owner-or-admin only.
- `POST /subscription/demo` (a free paid plan) is disabled in production.

---

## 2. Base URLs, environment and CORS

| | Value |
|---|---|
| REST base | `https://shariful5003.binarybards.online/api/v1` (staging) · `http://localhost:5003/api/v1` (local) |
| Files | `https://shariful5003.binarybards.online/files/<folder>/<file>` |
| Socket.IO | `https://shariful5003.binarybards.online` (default path `/socket.io`) |
| Health | `GET https://shariful5003.binarybards.online/health` |
| Environment | Staging and local run `NODE_ENV=development`, so `devOtp` is on and CORS is open. Production must use `NODE_ENV=production`. |
| CORS for `http://localhost:*` | **Yes**, when `NODE_ENV` is not `production`. |

**Image URLs.** If a value starts with `http`, use it as-is (all seeded images are absolute Unsplash or randomuser.me URLs). Otherwise it's an uploaded file such as `/image/foo-123.png`; prefix it with `<host>/files`, giving `https://shariful5003.binarybards.online/files/image/foo-123.png`.

**Pagination.** Every paginated endpoint accepts `?page=1&limit=10` (`limit` ≤ 100) and returns the same object twice: under `pagination` (old key) and `meta` (new key, sometimes with extras):
```json
"meta": { "page": 1, "limit": 10, "total": 23, "totalPage": 3 }
```
Most lists also accept `sort` (e.g. `-createdAt`, `date`) and `searchTerm`, plus plain equality filters such as `?category=Coffee`. Filters can't override server rules: `?status=deleted` or `?x[$ne]=y` are ignored.

**Envelope.**
```json
{ "success": true, "message": "…", "pagination": {…}, "meta": {…}, "data": … }
{ "success": false, "code": "USER_NOT_FOUND", "message": "…", "errorMessages": [ { "path": "email", "message": "…" } ] }
```

---

## 3. Demo credentials and seeded data

| Name | Email | Password | Notes |
|---|---|---|---|
| Demo Traveler | `demo@seluna.test` | `Demo@12345` | **Main test account.** 3 own trips, member of 2, hosts 2 events, attends 3, 3 chats (3 unread), 9 notifications (5 unread), 2 friends, 2 pending requests, 1 blocked member |
| Maya Rivera, 26 | `maya@seluna.test` | `Demo@12345` | London → Bali. Friend of Demo (mutual match) |
| Ava Laurent, 29 | `ava@seluna.test` | `Demo@12345` | Paris → Lisbon. Friend of Demo |
| Isabella Rossi, 31 | `isabella@seluna.test` | `Demo@12345` | Rome → Santorini. Pending request → Demo |
| Sofia Tanaka, 27 | `sofia@seluna.test` | `Demo@12345` | Tokyo → Kyoto. Pending request → Demo |
| Lina Haddad, 33 | `lina@seluna.test` | `Demo@12345` | Dubai → Cappadocia. **Blocked by Demo** |
| Emma Schmidt, 30 | `emma@seluna.test` | `Demo@12345` | Berlin → Lucerne (extra match candidate) |
| Priya Sharma, 28 | `priya@seluna.test` | `Demo@12345` | Mumbai → Cape Town (extra match candidate) |
| Camila Torres, 25 | `camila@seluna.test` | `Demo@12345` | Mexico City → Barcelona (extra match candidate) |
| Unverified User | `unverified@seluna.test` | `Demo@12345` | `verified:false`: login → 403 `ACCOUNT_NOT_VERIFIED` |
| Seluna Admin | `admin@seluna.test` | `Admin@12345` | role `ADMIN` |

All users are female, have `is_onboarding_completed: true` (except Unverified), a photo, a bio, 3–5 interests, all notification settings `true`, and an active **Free** subscription.

**Seeded documents** (`isSeed: true`, identical on every run):

| users | destinations | trips | events | joinevents | chats | messages | notifications | deals | plans | subscriptions | disclaimers | faqs | friends | matchactions | blocks |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 11 | 12 | 11 | 12 | 20 | 4 | 23 | 9 | 6 | 3 | 10 | 5 | 8 | 4 | 5 | 1 |

The 4th chat is the hidden Demo ↔ Lina chat that holds the block. **What Demo sees:** My Trips 3 (Paris Art Week, Amalfi Coast Road Trip, Barcelona Weekend [private]); joined trips 2 (Bali, Lisbon); Discover trips 8; My events 2 (Rooftop Dinner, Coffee & Co-working); Going 3 (Sunset Yoga, Brunch & Banter, Beach Cleanup); Discover events 7; match deck 5 (Isabella, Sofia, Emma, Priya, Camila).

Commands: `npm run seed` (create/refresh) · `npm run seed -- --reset` (delete seeded data) · `--no-stripe` (placeholder price ids) · `--force` (allow production). **Re-seeding resets the demo accounts' chats, notifications and relationships** to the state above.

---

## 4. API contract

Auth column: **No**, **Yes** (any logged-in user) or a role list. Auth header: `Authorization: Bearer <accessToken>`. Every authenticated endpoint can also return 401 `UNAUTHORIZED` / `INVALID_TOKEN` / `TOKEN_EXPIRED` and 429 `RATE_LIMITED`. Those aren't repeated below.

### 4.1 Auth & registration

#### `POST /user` — register · Auth: No
Body (JSON): `{ "name"?: string, "email": string, "password": string (≥ 8), "contact"?: string }`. Other keys are ignored.
Success `200` (`devOtp` only outside production):
```json
{
  "success": true,
  "message": "User created successfully",
  "data": {
    "email": "qa+1796465105@seluna.test",
    "_id": "6b13e1d10d9bf626a8016e2f",
    "expiresInSeconds": 180,
    "devOtp": 6723
  }
}
```
Errors: 400 `VALIDATION_ERROR` (missing or invalid fields) · 409 `EMAIL_ALREADY_EXISTS` · 403 `ACCOUNT_NOT_VERIFIED` (email exists but isn't verified: a new OTP is sent, same body as unverified login) · 403 `ACCOUNT_DEACTIVATED`.
```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "Email is required",
  "errorMessages": [
    {
      "path": "email",
      "message": "Email is required"
    },
    "… 1 more item(s) omitted"
  ]
}
```
```json
{
  "success": false,
  "code": "EMAIL_ALREADY_EXISTS",
  "message": "Email already exists",
  "errorMessages": [
    {
      "path": "",
      "message": "Email already exists"
    }
  ]
}
```

#### `POST /auth/verify-email` · Auth: No
Body: `{ "email": string, "oneTimeCode": number | "1234" }` (`otp` is accepted as an alias of `oneTimeCode`).
- **After registration**, success `200`. Next step: `POST /user/complete-onboarding/:_id` if `onboardingComplete` is false.
```json
{
  "success": true,
  "message": "Email verify successfully",
  "data": {
    "email": "qa+1796465105@seluna.test",
    "_id": "6b13e1d10d9bf626a8016e2f",
    "onboardingComplete": false
  }
}
```
- **After forget-password** (the account is already verified), `data` is the **reset token** string (valid 5 min, single use):
```json
{
  "success": true,
  "message": "Verification Successful: Please securely store and utilize this code for reset password",
  "data": "ca6dcfdd4c2b0d4b…(reset token)"
}
```
Errors: 400 `VALIDATION_ERROR` · 404 `USER_NOT_FOUND` · 400 `OTP_INVALID` · 400 `OTP_EXPIRED` (OTP lifetime is 180 s).
```json
{
  "success": false,
  "code": "OTP_INVALID",
  "message": "You provided wrong otp",
  "errorMessages": [
    {
      "path": "",
      "message": "You provided wrong otp"
    }
  ]
}
```

#### `POST /auth/resend-otp` · Auth: No · rate-limited
Body: `{ "email": string }`. `purpose` is `verify_email` or `reset_password`.
Success `200`: `{ "data": { "email", "purpose", "expiresInSeconds": 180, "devOtp"? } }`
Errors: 400 `VALIDATION_ERROR` · 404 `USER_NOT_FOUND` · 403 `ACCOUNT_DEACTIVATED` · 429 `OTP_COOLDOWN` (30 s between codes; the body has `retryAfterSeconds`).
```json
{
  "success": false,
  "code": "USER_NOT_FOUND",
  "message": "User doesn't exist!",
  "errorMessages": [
    {
      "path": "",
      "message": "User doesn't exist!"
    }
  ]
}
```

#### `POST /auth/login` · Auth: No · rate-limited
Body: `{ "email": string, "password": string }`
Success `200`:
```json
{
  "success": true,
  "message": "User logged in successfully.",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5…(JWT)",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5…(JWT)",
    "role": "USER",
    "user": {
      "_id": "6b13e017c05f0099969a22b4",
      "name": "Demo Traveler",
      "email": "demo@seluna.test",
      "role": "USER",
      "verified": true,
      "onboardingComplete": true,
      "profileImage": "https://randomuser.me/api/portraits/women/44.jpg"
    }
  }
}
```
Errors: 400 `VALIDATION_ERROR` · 404 `USER_NOT_FOUND` · 400 `INVALID_CREDENTIALS` · 403 `ACCOUNT_NOT_VERIFIED` (only after a correct password; a new OTP is emailed) · 403 `ACCOUNT_DEACTIVATED`.
```json
{
  "success": false,
  "code": "INVALID_CREDENTIALS",
  "message": "Password is incorrect!",
  "errorMessages": [
    {
      "path": "",
      "message": "Password is incorrect!"
    }
  ]
}
```
```json
{
  "success": false,
  "code": "ACCOUNT_NOT_VERIFIED",
  "message": "Account is not verified. Please check your email for verification code.",
  "errorMessages": [
    {
      "path": "",
      "message": "Account is not verified. Please check your email for verification code."
    }
  ],
  "suggestRoute": "/api/v1/auth/verify-email",
  "email": "unverified@seluna.test",
  "devOtp": 9158
}
```

#### `POST /auth/refresh-token` · Auth: No (send the refresh token in the body)
Body: `{ "refreshToken": string }`. Success `200`: same shape as login, with **new** access and refresh tokens.
```json
{
  "success": true,
  "message": "Token refreshed successfully.",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5…(JWT)",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5…(JWT)",
    "role": "USER",
    "user": {
      "_id": "6b13e017c05f0099969a22b4",
      "name": "Demo Traveler",
      "email": "demo@seluna.test",
      "role": "USER",
      "verified": true,
      "onboardingComplete": true,
      "profileImage": "https://randomuser.me/api/portraits/women/44.jpg"
    }
  }
}
```
Errors: 400 `VALIDATION_ERROR` · 401 `INVALID_REFRESH_TOKEN` (expired, malformed, an access token was sent, or the user was deleted): log the user out · 403 `ACCOUNT_NOT_VERIFIED`.
```json
{
  "success": false,
  "code": "INVALID_REFRESH_TOKEN",
  "message": "Refresh token is invalid or expired. Please log in again.",
  "errorMessages": [
    {
      "path": "",
      "message": "Refresh token is invalid or expired. Please log in again."
    }
  ]
}
```

#### `POST /auth/forget-password` · Auth: No · rate-limited
Body: `{ "email": string }`. Success `200`:
```json
{
  "success": true,
  "message": "Please check your email. We have sent you a one-time passcode (OTP).",
  "data": {
    "email": "qa+1796465105@seluna.test",
    "expiresInSeconds": 180,
    "devOtp": 5824
  }
}
```
Errors: 400 `VALIDATION_ERROR` · 404 `USER_NOT_FOUND` · 403 `ACCOUNT_DEACTIVATED`.

#### `POST /auth/reset-password` · Auth: reset token
Header: **`Authorization: <resetToken>`** (raw) **or** `Authorization: Bearer <resetToken>`; alternatively body `resetToken`.
Body: `{ "newPassword": string (≥ 8), "confirmPassword": string }`. Success `200`: `{ "success": true, "message": "Your password has been successfully reset." }`
Errors: 400 `VALIDATION_ERROR` (missing fields or token) · 400 `PASSWORD_MISMATCH` · 400 `RESET_TOKEN_INVALID` (unknown or already used) · 400 `RESET_TOKEN_EXPIRED`.
```json
{
  "success": false,
  "code": "RESET_TOKEN_INVALID",
  "message": "Reset token is invalid. Please request a new code from \"Forgot Password\".",
  "errorMessages": [
    {
      "path": "",
      "message": "Reset token is invalid. Please request a new code from \"Forgot Password\"."
    }
  ]
}
```

#### `POST /auth/change-password` · Auth: Yes
Body: `{ "currentPassword", "newPassword" (≥ 8), "confirmPassword" }` → `200 { "success": true, "message": "Your password has been successfully changed" }`
Errors: 400 `INVALID_CREDENTIALS` (wrong current password) · 400 `PASSWORD_MISMATCH` · 400 `VALIDATION_ERROR` (same as the current password).

#### `POST /user/complete-onboarding/:id` (also `PATCH`) · Auth: No (an optional Bearer token must belong to `:id`)
`multipart/form-data`: `name` (text), `interests` (text: `["food","hiking"]`, `food,hiking` or repeated fields), `gallery` (**2–6 image files**: jpeg, png, webp or heic, ≤ 20 MB each).
Works once, on a **verified** account that hasn't been onboarded. Success `200`: same shape as login (tokens + user):
```json
{
  "success": true,
  "message": "Onboarding completed successfully",
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5…(JWT)",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5…(JWT)",
    "role": "USER",
    "user": {
      "_id": "6b13e1d10d9bf626a8016e2f",
      "name": "QA Bot",
      "email": "qa+1796465105@seluna.test",
      "role": "USER",
      "verified": true,
      "onboardingComplete": true,
      "profileImage": "https://i.ibb.co/z5YHLV9/profile.png"
    }
  }
}
```
Errors: 400 `INVALID_ID` · 404 `USER_NOT_FOUND` · 400 `VALIDATION_ERROR` (missing name or interests, < 2 images) · 400 `INVALID_FILE` · 403 `ACCOUNT_NOT_VERIFIED` · 409 `CONFLICT` (already onboarded: use `PATCH /user/profile`).
```json
{
  "success": false,
  "code": "USER_NOT_FOUND",
  "message": "User doesn't exist!",
  "errorMessages": [
    {
      "path": "",
      "message": "User doesn't exist!"
    }
  ]
}
```

### 4.2 Profile & settings

#### `GET /user/profile` · Auth: USER, ADMIN
```json
{
  "success": true,
  "message": "Profile data retrieved successfully",
  "data": {
    "_id": "6b13e017c05f0099969a22b4",
    "email": "demo@seluna.test",
    "__v": 0,
    "age": 28,
    "allow_all_events_invitations": true,
    "allow_match_suggestions": true,
    "bio": "Solo traveller who plans trips around food markets and sunsets. Always up for a museum day or a spontaneous hike.",
    "city": "Manchester",
    "contact": null,
    "country": "United Kingdom",
    "createdAt": "2026-11-05T09:57:43.299Z",
    "date_of_birth": "1998-06-15T00:00:00.000Z",
    "gallery": [
      "https://images.unsplash.com/photo-1499856871958-5b9627545d1a?w=1200&q=80&auto=format&fit=crop",
      "https://images.unsplash.com/photo-1612698093158-e07ac200d44e?w=1200&q=80&auto=format&fit=crop",
      "https://images.unsplash.com/photo-1583422409516-2895a77efded?w=1200&q=80&auto=format&fit=crop"
    ],
    "gender": "female",
    "image": "https://randomuser.me/api/portraits/women/44.jpg",
    "interests": [
      "travel",
      "food",
      "photography",
      "hiking",
      "art"
    ],
    "is_onboarding_completed": true,
    "languages": [
      "English",
      "Spanish"
    ],
    "location": {
      "type": "Point",
      "coordinates": [
        -2.2426,
        53.4808
      ]
    },
    "location_visibility": "Show exact city",
    "name": "Demo Traveler",
    "notifications_settings": {
      "all_notifications": true,
      "matches": true,
      "messages": true,
      "events": true,
      "offer_and_updates": true,
      "email_notifications": true
    },
    "role": "USER",
    "show_my_age": true,
    "show_up_coming_trips": true,
    "status": "active",
    "updatedAt": "2026-12-05T10:04:53.128Z",
    "verified": true,
    "subscription": {
      "_id": "6b13e1c8cf5c92f204e68f81",
      "name": "Free",
      "price": 0,
      "startDate": "2026-11-05T09:00:00.000Z",
      "endDate": "2027-11-05T09:00:00.000Z",
      "status": "active",
      "user": "6b13e017c05f0099969a22b4",
      "plan": "6b13e019c05f0099969a22d1",
      "txId": "seed-free",
      "createdAt": "2026-11-05T09:00:00.000Z",
      "updatedAt": "2026-11-05T09:00:00.000Z",
      "__v": 0
    }
  }
}
```

#### `PATCH /user/profile` · Auth: Yes
Either a JSON body, or `multipart/form-data` with `data` = JSON string of the fields plus optional files `image` (1) and `gallery` (≤ 6).
Accepted fields: `name, contact, city, country, bio, date_of_birth, image, gender (female|male|non-binary|other), location_visibility ("Show exact city"|"Show approximate location only"|"Hide current location"), show_my_age, show_up_coming_trips, allow_match_suggestions, allow_all_events_invitations, interests[], languages[], gallery[], notifications_settings{}`. **Other fields (role, verified, email, password, status…) are ignored.** Use `/auth/change-password` to change the password. Setting `city` / `country` re-geocodes the location. Success `200`: the updated user.
Errors: 400 `VALIDATION_ERROR` · 400 `INVALID_JSON` (bad `data`) · 400 `INVALID_FILE`.

#### `DELETE /user/profile` (alias `DELETE /user`) · Auth: USER
Optional body `{ "password" }` (verified when sent). Soft-deletes and anonymises the account and frees the email. The token stops working immediately (401).
```json
{
  "success": true,
  "message": "Account deleted successfully",
  "data": null
}
```

#### `GET /user/notification-settings` · Auth: Yes
```json
{
  "success": true,
  "message": "Notification settings retrieved successfully",
  "data": {
    "all_notifications": true,
    "matches": true,
    "messages": true,
    "events": true,
    "offer_and_updates": true,
    "email_notifications": true
  }
}
```

#### `PATCH /user/notification-settings` · Auth: Yes
Body: any of `all_notifications, matches, messages, events, offer_and_updates, email_notifications` (booleans). Aliases: `push_notifications` → `all_notifications`, `match_alerts` → `matches`. Returns all 6 flags. Empty body → 400.

### 4.3 People, matches & connections

#### `GET /user/match-users` · Auth: USER
Query (all optional): `minAge, maxAge, interests (csv or repeated), languages, startDate, endDate, traveling_address, living_address`. Returns up to 5 travellers with active trips who you haven't actioned. Friends and blocked users (either direction) are excluded.
```json
{
  "success": true,
  "message": "Match users retrieved successfully",
  "data": [
    {
      "_id": "6b13e019c05f0099969a22bc",
      "name": "Camila Torres",
      "age": 25,
      "city": "Mexico City",
      "country": "Mexico",
      "interests": [
        "design",
        "food",
        "nightlife",
        "art"
      ],
      "languages": [
        "Spanish",
        "English"
      ],
      "image": "https://randomuser.me/api/portraits/women/50.jpg",
      "bio": "Design student doing a tapas-and-Gaudí weekend in Barcelona. Happy to share tables!",
      "traveling_country": "Spain",
      "traveling_city": "Barcelona"
    },
    "… 4 more item(s) omitted"
  ]
}
```

#### `POST /user/match-action/:id` · Auth: USER
Body `{ "type": "Connect" | "Pass" }`. When both users have sent Connect it's a match: a chat is created and both become friends.
```json
{
  "success": true,
  "message": "Match action created successfully",
  "data": {
    "is_match": false,
    "chat_id": null,
    "match_action": {
      "_id": "6b13e1db0d9bf626a8016e84",
      "type": "Connect",
      "status": "pending"
    },
    "matched_user": null
  }
}
```
Errors: 400 `VALIDATION_ERROR` / `INVALID_ID` · 404 `NOT_FOUND` (user) · 409 `CONFLICT` (already actioned).

#### `GET /user/connection-requests` · Auth: USER (paginated)
Pending requests **received**. `meta.total` = number of requests.
```json
{
  "success": true,
  "message": "Connection requests retrieved successfully",
  "pagination": {
    "total": 2,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 2,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "data": [
    {
      "_id": "6b13e1c7cf5c92f204e68f2e",
      "user": {
        "_id": "6b13e018c05f0099969a22b7",
        "age": 31,
        "city": "Rome",
        "country": "Italy",
        "image": "https://randomuser.me/api/portraits/women/79.jpg",
        "name": "Isabella Rossi"
      }
    },
    "… 1 more item(s) omitted"
  ]
}
```

#### `PATCH /user/connection-requests/:id` · Auth: USER
Body `{ "status": "accepted" | "rejected" }` (`:id` = the request `_id` above).
```json
{
  "success": true,
  "message": "Connection request rejected successfully",
  "data": {
    "_id": "6b13e1db0d9bf626a8016e84",
    "user": "6b13e017c05f0099969a22b4",
    "match_user": "6b13e1d10d9bf626a8016e2f",
    "type": "Connect",
    "status": "rejected",
    "createdAt": "2026-12-05T10:05:15.029Z",
    "updatedAt": "2026-12-05T10:05:16.256Z",
    "__v": 0
  }
}
```
Errors: 404 `NOT_FOUND` · 403 `FORBIDDEN` (not addressed to you) · 400 (already connected).

#### `GET /user/friends` · Auth: USER (paginated)
`meta.total` = friend count. **`meta.pendingRequests`** = pending received requests (drawer badge).
```json
{
  "success": true,
  "message": "Friends retrieved successfully",
  "pagination": {
    "total": 2,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 2,
    "limit": 10,
    "page": 1,
    "totalPage": 1,
    "pendingRequests": 2
  },
  "data": [
    {
      "_id": "6b13e1c7cf5c92f204e68f38",
      "friend": {
        "_id": "6b13e018c05f0099969a22b6",
        "age": 29,
        "city": "Paris",
        "country": "France",
        "image": "https://randomuser.me/api/portraits/women/68.jpg",
        "name": "Ava Laurent"
      },
      "createdAt": "2026-11-30T14:00:00.000Z"
    },
    "… 1 more item(s) omitted"
  ]
}
```

#### `GET /user/blocked-members` · Auth: USER (paginated)
```json
{
  "success": true,
  "message": "Blocked members retrieved successfully",
  "pagination": {
    "total": 1,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 1,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "data": [
    {
      "_id": "6b13e1c7cf5c92f204e68f61",
      "chatId": "6b13e1c7cf5c92f204e68f5e",
      "blocked": {
        "_id": "6b13e018c05f0099969a22b9",
        "age": 33,
        "city": "Dubai",
        "country": "United Arab Emirates",
        "image": "https://randomuser.me/api/portraits/women/33.jpg",
        "name": "Lina Haddad"
      },
      "createdAt": "2026-12-01T10:00:00.000Z"
    }
  ]
}
```

#### `POST /user/block/:id` · Auth: USER
Toggles block or unblock. `data: { "is_blocked": boolean }`; `message` says "User blocked successfully" or "User unblocked successfully".
```json
{
  "success": true,
  "message": "User blocked successfully",
  "data": {
    "is_blocked": true
  }
}
```

#### `GET /user/details/:id` · Auth: USER
```json
{
  "success": true,
  "message": "User details retrieved successfully",
  "data": {
    "user": {
      "_id": "6b13e017c05f0099969a22b5",
      "age": 26,
      "bio": "London-based photographer heading to Bali for a month of hiking, rice terraces and street food.",
      "city": "London",
      "country": "United Kingdom",
      "gallery": [
        "https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=1200&q=80&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1513635269975-59663e0ac1ad?w=1200&q=80&auto=format&fit=crop"
      ],
      "image": "https://randomuser.me/api/portraits/women/65.jpg",
      "interests": [
        "hiking",
        "photography",
        "food",
        "adventure"
      ],
      "languages": [
        "English"
      ],
      "name": "Maya Rivera"
    },
    "upcomingTrip": {
      "_id": "6b13e1c7cf5c92f204e68ee6",
      "name": "Bali Wellness Escape",
      "cover_image": "https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=1200&q=80&auto=format&fit=crop",
      "city": "Bali",
      "country": "Indonesia",
      "start_date": "2026-12-25T09:00:00.000Z",
      "end_date": "2027-01-04T09:00:00.000Z"
    }
  }
}
```
Errors: 400 `INVALID_ID` · 404 `USER_NOT_FOUND`.

### 4.4 Home feed

All four are **Auth: USER** and paginated (`page`, `limit` ≤ 50).

#### `GET /user/recommended-places` / `GET /user/trending-destinations`
Destination cards. Trips by other users are grouped by city, best match first. The list is then topped up with curated destinations (`isRecommended` / `isTrending`). Use **`_id, name, city, country, image, travellersCount`**. `source` is `"trip"` (`trip_id` set) or `"destination"` (`destination_id` set; open `GET /destination/:id`). Old keys `cover_image` and `travelling_soon` remain.
```json
{
  "success": true,
  "message": "Recommended places retrieved successfully",
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 11,
    "totalPage": 2
  },
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 11,
    "totalPage": 2
  },
  "data": [
    {
      "_id": "6b13e1c7cf5c92f204e68ee7",
      "source": "trip",
      "trip_id": "6b13e1c7cf5c92f204e68ee7",
      "destination_id": "6b13e019c05f0099969a22c1",
      "name": "Lisbon",
      "city": "Lisbon",
      "country": "Portugal",
      "image": "https://images.unsplash.com/photo-1585208798174-6cedd86e019a?w=1200&q=80&auto=format&fit=crop",
      "cover_image": "https://images.unsplash.com/photo-1585208798174-6cedd86e019a?w=1200&q=80&auto=format&fit=crop",
      "description": "Sunny miradouros, tiled facades and pastel de nata; evenings mean fado in Alfama and seafood by the river.",
      "rating": 4.7,
      "travellersCount": 97,
      "travelling_soon": 1,
      "location": {
        "lat": 38.7223,
        "lng": -9.1393
      }
    },
    "… 9 more item(s) omitted"
  ]
}
```

#### `GET /user/popular-events`
```json
{
  "success": true,
  "message": "Popular events retrieved successfully",
  "pagination": {
    "total": 12,
    "limit": 10,
    "page": 1,
    "totalPage": 2
  },
  "meta": {
    "total": 12,
    "limit": 10,
    "page": 1,
    "totalPage": 2
  },
  "data": [
    {
      "_id": "6b13e1c7cf5c92f204e68eff",
      "title": "Beach Cleanup",
      "category": "Beach",
      "date": "2026-12-14T08:00:00.000Z",
      "startTime": "08:00",
      "city": "Bali",
      "country": "Indonesia",
      "max_joiners": 25,
      "total_joined": 4,
      "cover_image": "https://images.unsplash.com/photo-1537996194471-e657df975ab4?w=1200&q=80&auto=format&fit=crop",
      "going_users": [
        {
          "_id": "6b13e017c05f0099969a22b4",
          "image": "https://randomuser.me/api/portraits/women/44.jpg",
          "name": "Demo Traveler"
        },
        "… 2 more item(s) omitted"
      ]
    },
    "… 9 more item(s) omitted"
  ]
}
```

#### `GET /user/recent-travelers` ("Women travelling soon")
Use **`_id, name, avatar, destination, date`**. Excludes yourself, blocked users and people you have already actioned.
```json
{
  "success": true,
  "message": "Recent travelers retrieved successfully",
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 5,
    "totalPage": 1
  },
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 5,
    "totalPage": 1
  },
  "data": [
    {
      "_id": "6b13e019c05f0099969a22bc",
      "name": "Camila Torres",
      "image": "https://randomuser.me/api/portraits/women/50.jpg",
      "avatar": "https://randomuser.me/api/portraits/women/50.jpg",
      "destination": "Barcelona, Spain",
      "date": "2026-12-13T09:00:00.000Z",
      "from_city": "Mexico City",
      "from_country": "Mexico",
      "to_city": "Barcelona",
      "to_country": "Spain",
      "trip_id": "6b13e1c7cf5c92f204e68ef0",
      "start_date": "2026-12-13T09:00:00.000Z",
      "end_date": "2026-12-17T09:00:00.000Z",
      "createdAt": "2026-12-05T03:04:53.128Z"
    },
    "… 4 more item(s) omitted"
  ]
}
```

#### `GET /destination` · `GET /destination/:idOrSlug` (new) · Auth: Yes
Query: `page, limit, searchTerm, category (cafes|restaurants|hotels|attractions), trending=true|false, recommended=true|false`.
```json
{
  "success": true,
  "message": "Destination retrieved successfully",
  "data": {
    "_id": "6b13e019c05f0099969a22c5",
    "slug": "kyoto-japan",
    "category": "attractions",
    "city": "Kyoto",
    "country": "Japan",
    "description": "Temples, bamboo groves and tea houses; spring cherry blossoms and autumn maples make it magical.",
    "image": "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=1200&q=80&auto=format&fit=crop",
    "images": [
      "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=1200&q=80&auto=format&fit=crop",
      "https://images.unsplash.com/photo-1511920170033-f8396924c348?w=1200&q=80&auto=format&fit=crop",
      "https://images.unsplash.com/photo-1505761671935-60b3a7427bad?w=1200&q=80&auto=format&fit=crop"
    ],
    "isRecommended": true,
    "isTrending": true,
    "lat": 35.0116,
    "lng": 135.7681,
    "name": "Kyoto",
    "rating": 4.9,
    "reviewCount": 1530,
    "travellersCount": 64
  }
}
```

### 4.5 Trips

Trip object: `_id, name, description, cover_image, is_public, user, members[], budget, city, country, start_date, end_date, travel_type[], looking_for[], status, location{type,coordinates[lng,lat]}, travellersCount, is_owner, is_member`.

| Method & path | Auth | Notes |
|---|---|---|
| `GET /trip?scope=owned\|joined\|all` | USER | `owned` (default) = My Trips; `joined` = trips of others you are a member of. Paginated, `searchTerm` |
| `GET /trip/discover` | USER | Public active trips of **other** users. `user` is populated |
| `POST /trip` | USER | multipart: `name, description, start_date, end_date, country, city, travel_type, looking_for, is_public, budget?` + file `image` (cover, **required**). Arrays as CSV, JSON or repeated; booleans `true/false`. `201` |
| `GET /trip/:id` | USER | `user` and `members` populated. 404 if deleted |
| `PATCH /trip/:id` (also `PUT`) | USER (owner) | Any create field, optional `image`. 403 if not owner |
| `DELETE /trip/:id` | USER (owner) | Returns the deleted trip |

`GET /trip`:
```json
{
  "success": true,
  "message": "Trips fetched successfully",
  "pagination": {
    "total": 3,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 3,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "data": [
    {
      "_id": "6b13e1c7cf5c92f204e68eed",
      "name": "Barcelona Weekend",
      "description": "Sagrada Família, Park Güell and a tapas crawl through El Born. Short and sweet.",
      "cover_image": "https://images.unsplash.com/photo-1583422409516-2895a77efded?w=1200&q=80&auto=format&fit=crop",
      "is_public": false,
      "user": "6b13e017c05f0099969a22b4",
      "members": [],
      "budget": 700,
      "city": "Barcelona",
      "country": "Spain",
      "start_date": "2026-12-10T09:00:00.000Z",
      "end_date": "2026-12-13T09:00:00.000Z",
      "travel_type": [
        "City break"
      ],
      "looking_for": [
        "Food buddy"
      ],
      "status": "active",
      "location": {
        "type": "Point",
        "coordinates": [
          2.1686,
          41.3874
        ]
      },
      "createdAt": "2026-12-04T06:04:53.128Z",
      "updatedAt": "2026-12-04T06:04:53.128Z",
      "__v": 0,
      "travellersCount": 1,
      "is_owner": true,
      "is_member": false
    },
    "… 2 more item(s) omitted"
  ]
}
```
`GET /trip/:id`:
```json
{
  "success": true,
  "message": "Trip fetched successfully",
  "data": {
    "_id": "6b13e1c7cf5c92f204e68ef0",
    "name": "Barcelona Tapas Trail",
    "description": "Every evening a different neighbourhood: Gràcia, El Born, Barceloneta and Poble-sec.",
    "cover_image": "https://images.unsplash.com/photo-1583422409516-2895a77efded?w=1200&q=80&auto=format&fit=crop",
    "is_public": true,
    "user": {
      "_id": "6b13e019c05f0099969a22bc",
      "email": "camila@seluna.test",
      "image": "https://randomuser.me/api/portraits/women/50.jpg",
      "name": "Camila Torres"
    },
    "members": [],
    "budget": 800,
    "city": "Barcelona",
    "country": "Spain",
    "start_date": "2026-12-13T09:00:00.000Z",
    "end_date": "2026-12-17T09:00:00.000Z",
    "travel_type": [
      "Food",
      "Nightlife"
    ],
    "looking_for": [
      "Food buddy"
    ],
    "status": "active",
    "location": {
      "type": "Point",
      "coordinates": [
        2.1686,
        41.3874
      ]
    },
    "createdAt": "2026-12-05T03:04:53.128Z",
    "updatedAt": "2026-12-05T03:04:53.128Z",
    "__v": 0,
    "travellersCount": 1,
    "is_owner": false,
    "is_member": false
  }
}
```
Errors: 400 `VALIDATION_ERROR` (e.g. start after end) · 403 `FORBIDDEN` · 404 `NOT_FOUND`.
```json
{
  "success": false,
  "code": "FORBIDDEN",
  "message": "You don't have permission to modify this trip",
  "errorMessages": [
    {
      "path": "",
      "message": "You don't have permission to modify this trip"
    }
  ]
}
```

### 4.6 Events

Categories used by the seed (app tabs): `Coffee, Brunch, Dinner, Beach, Hiking, Culture`. `category` is free text; filter with `?category=Coffee`.
Event object: `_id, title, category, about, date (ISO), startTime "HH:mm", endTime, city, country, location{coordinates[lng,lat]}, max_joiners (capacity), total_joined, languages[], min_age, max_age (number|"any"), is_paid, open_to_join, status, author, cover_image, joined_users[≤3], is_joined (detail and going)`.

| Method & path | Auth | Notes |
|---|---|---|
| `GET /event` | USER | **My events** (hosted by me). Paginated, `searchTerm`, `category` |
| `GET /event/going` | USER | Events I joined. Paginated, `searchTerm`, `category` |
| `GET /event/discover` | USER | Not joined and not hosted by me. Paginated, `searchTerm`, `category` |
| `POST /event` | USER | multipart: `title, category, about, date, startTime, endTime, city, country, max_joiners, languages, min_age, max_age?, is_paid?, open_to_join?` + optional `image`. `201` |
| `GET /event/:id` | USER | `author` populated, `is_joined` |
| `PATCH /event/:id` | USER (host) | 403 if not host |
| `DELETE /event/:id` | USER (host) | Soft delete |
| `POST /event/join/:id` | USER | 409 if already joined · 400 if full or closed · 404 |
| `POST /event/leave/:id` | USER | `data: { "event": id, "is_joined": false }` · 400 if not joined |
| `GET /event/join-members/:id` | USER | Paginated attendees |

`GET /event/discover`:
```json
{
  "success": true,
  "message": "Events fetched successfully",
  "pagination": {
    "total": 7,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 7,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "data": [
    {
      "_id": "6b13e1c7cf5c92f204e68f08",
      "title": "Table Mountain Sunrise Hike",
      "category": "Hiking",
      "about": "Platteklip Gorge at first light and cable car down. Bring water and a warm layer.",
      "date": "2026-12-19T05:45:00.000Z",
      "startTime": "05:45",
      "endTime": "10:00",
      "city": "Cape Town",
      "country": "South Africa",
      "location": {
        "type": "Point",
        "coordinates": [
          18.4098,
          -33.9628
        ]
      },
      "max_joiners": 10,
      "total_joined": 1,
      "languages": [
        "English"
      ],
      "min_age": 18,
      "max_age": "any",
      "is_paid": false,
      "open_to_join": true,
      "status": "active",
      "author": "6b13e019c05f0099969a22bb",
      "cover_image": "https://images.unsplash.com/photo-1580060839134-75a5edca2e99?w=1200&q=80&auto=format&fit=crop",
      "createdAt": "2026-12-05T05:04:53.128Z",
      "updatedAt": "2026-12-05T05:04:53.128Z",
      "__v": 0,
      "joined_users": [
        {
          "_id": "6b13e018c05f0099969a22ba",
          "email": "emma@seluna.test",
          "image": "https://randomuser.me/api/portraits/women/12.jpg",
          "name": "Emma Schmidt"
        }
      ]
    },
    "… 6 more item(s) omitted"
  ]
}
```
`GET /event/:id`:
```json
{
  "success": true,
  "message": "Event fetched successfully",
  "data": {
    "location": {
      "type": "Point",
      "coordinates": [
        18.4098,
        -33.9628
      ]
    },
    "_id": "6b13e1c7cf5c92f204e68f08",
    "title": "Table Mountain Sunrise Hike",
    "category": "Hiking",
    "about": "Platteklip Gorge at first light and cable car down. Bring water and a warm layer.",
    "date": "2026-12-19T05:45:00.000Z",
    "startTime": "05:45",
    "endTime": "10:00",
    "city": "Cape Town",
    "country": "South Africa",
    "max_joiners": 10,
    "total_joined": 1,
    "languages": [
      "English"
    ],
    "min_age": 18,
    "max_age": "any",
    "is_paid": false,
    "open_to_join": true,
    "status": "active",
    "author": {
      "_id": "6b13e019c05f0099969a22bb",
      "email": "priya@seluna.test",
      "image": "https://randomuser.me/api/portraits/women/21.jpg",
      "name": "Priya Sharma"
    },
    "cover_image": "https://images.unsplash.com/photo-1580060839134-75a5edca2e99?w=1200&q=80&auto=format&fit=crop",
    "createdAt": "2026-12-05T05:04:53.128Z",
    "updatedAt": "2026-12-05T05:04:53.128Z",
    "__v": 0,
    "joined_users": [
      {
        "_id": "6b13e018c05f0099969a22ba",
        "email": "emma@seluna.test",
        "image": "https://randomuser.me/api/portraits/women/12.jpg",
        "name": "Emma Schmidt"
      }
    ],
    "is_joined": false
  }
}
```
`POST /event/join/:id`:
```json
{
  "success": true,
  "message": "Event joined successfully",
  "data": {
    "event": {
      "location": {
        "type": "Point",
        "coordinates": [
          18.4098,
          -33.9628
        ]
      },
      "_id": "6b13e1c7cf5c92f204e68f08",
      "title": "Table Mountain Sunrise Hike",
      "category": "Hiking",
      "about": "Platteklip Gorge at first light and cable car down. Bring water and a warm layer.",
      "date": "2026-12-19T05:45:00.000Z",
      "startTime": "05:45",
      "endTime": "10:00",
      "city": "Cape Town",
      "country": "South Africa",
      "max_joiners": 10,
      "total_joined": 2,
      "languages": [
        "English"
      ],
      "min_age": 18,
      "max_age": "any",
      "is_paid": false,
      "open_to_join": true,
      "status": "active",
      "author": "6b13e019c05f0099969a22bb",
      "cover_image": "https://images.unsplash.com/photo-1580060839134-75a5edca2e99?w=1200&q=80&auto=format&fit=crop",
      "createdAt": "2026-12-05T05:04:53.128Z",
      "updatedAt": "2026-12-05T10:05:24.495Z",
      "__v": 0
    },
    "user": {
      "_id": "6b13e1d10d9bf626a8016e2f",
      "name": "QA Bot",
      "role": "USER",
      "email": "qa+1796465105@seluna.test",
      "gallery": [
        "/gallery/a-1796465106914.png",
        "/gallery/b-1796465106914.png"
      ],
      "interests": [
        "food",
        "hiking"
      ],
      "image": "https://i.ibb.co/z5YHLV9/profile.png",
      "status": "active",
      "verified": true,
      "age": null,
      "date_of_birth": null,
      "bio": null,
      "city": null,
      "country": null,
      "contact": null,
      "is_onboarding_completed": true,
      "location_visibility": "Show exact city",
      "show_my_age": true,
      "show_up_coming_trips": true,
      "allow_match_suggestions": true,
      "allow_all_events_invitations": true,
      "notifications_settings": {
        "all_notifications": true,
        "matches": true,
        "messages": true,
        "events": true,
        "offer_and_updates": true
      },
      "languages": [],
      "gender": null,
      "createdAt": "2026-12-05T10:05:05.450Z",
      "updatedAt": "2026-12-05T10:05:09.771Z",
      "__v": 0
    },
    "_id": "6b13e1e40d9bf626a8016f24",
    "createdAt": "2026-12-05T10:05:24.495Z",
    "updatedAt": "2026-12-05T10:05:24.495Z",
    "__v": 0
  }
}
```
`GET /event/join-members/:id`:
```json
{
  "success": true,
  "message": "Event joined successfully",
  "pagination": {
    "total": 1,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 1,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "data": [
    {
      "_id": "6b13e018c05f0099969a22ba",
      "email": "emma@seluna.test",
      "image": "https://randomuser.me/api/portraits/women/12.jpg",
      "name": "Emma Schmidt"
    }
  ]
}
```

### 4.7 Chat & messages

| Method & path | Auth | Notes |
|---|---|---|
| `GET /chat` | Yes | Paginated. `searchTerm` filters by the other person's name. Sorted by last activity |
| `POST /chat/:otherUserId` | Yes | Returns the existing chat or creates one. `admin-chat` instead of an id opens a support chat |
| `GET /chat/:id` | Yes (participant) | 404 `NOT_FOUND` if missing or not yours |
| `DELETE /chat/:id` | Yes (participant) | Hides it for you; a new message un-hides it |
| `GET /chat/unread-counts` | Yes | `data` = total unread messages (number). `meta.chats`, `meta.perChat[]` |
| `POST /message` | Yes (participant) | JSON or multipart: `chatId`, `text?`, `type?` (`text|image|document|zoom-link`, default `text`), files `image` (≤ 3) / `doc` (≤ 3 PDFs). Needs text or a file. 403 if the chat is blocked |
| `GET /message/:chatId` | Yes (participant) | Paginated (`sort=createdAt` for oldest first; default newest first). **Marks the chat as read** |

`participants` in chat responses is the **other** user (an object, not an array).

`GET /chat`:
```json
{
  "success": true,
  "message": "Chat Retrieve Successfully",
  "pagination": {
    "total": 3,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 3,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "data": [
    {
      "_id": "6b13e1c7cf5c92f204e68f57",
      "participants": {
        "_id": "6b13e018c05f0099969a22b7",
        "contact": null,
        "image": "https://randomuser.me/api/portraits/women/79.jpg",
        "name": "Isabella Rossi"
      },
      "status": "active",
      "lastMessage": {
        "_id": "6b13e1c7cf5c92f204e68f5c",
        "sender": "6b13e018c05f0099969a22b7",
        "text": "That sounds great! Let’s meet at Café Norden.",
        "createdAt": "2026-12-05T09:04:53.128Z"
      },
      "unreadMessageCount": 1,
      "is_blocked": false,
      "is_blocked_by_you": false
    },
    "… 2 more item(s) omitted"
  ]
}
```
`GET /chat/unread-counts`:
```json
{
  "success": true,
  "message": "Unread count Retrieve Successfully",
  "meta": {
    "chats": 2,
    "perChat": [
      {
        "chatId": "6b13e1c7cf5c92f204e68f57",
        "count": 1
      },
      {
        "chatId": "6b13e1c7cf5c92f204e68f3b",
        "count": 2
      }
    ]
  },
  "data": 3
}
```
`POST /message`:
```json
{
  "success": true,
  "message": "Send Message Successfully",
  "data": {
    "_id": "6b13e1e70d9bf626a8016f5a",
    "chatId": "6b13e1e70d9bf626a8016f55",
    "sender": "6b13e1d10d9bf626a8016e2f",
    "text": "Hello from the smoke test",
    "image": [],
    "seenBy": [
      "6b13e1d10d9bf626a8016e2f"
    ],
    "docs": [],
    "type": "text",
    "createdAt": "2026-12-05T10:05:27.552Z",
    "updatedAt": "2026-12-05T10:05:27.552Z",
    "__v": 0
  }
}
```
`GET /message/:chatId`. `seen` = the other person has read it:
```json
{
  "success": true,
  "message": "Message Retrieve Successfully",
  "pagination": {
    "total": 1,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 1,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "data": {
    "pagination": {
      "total": 1,
      "limit": 10,
      "page": 1,
      "totalPage": 1
    },
    "messages": [
      {
        "_id": "6b13e1e70d9bf626a8016f5a",
        "chatId": "6b13e1e70d9bf626a8016f55",
        "sender": "6b13e1d10d9bf626a8016e2f",
        "text": "Hello from the smoke test",
        "image": [],
        "seenBy": [
          "6b13e1d10d9bf626a8016e2f"
        ],
        "docs": [],
        "type": "text",
        "createdAt": "2026-12-05T10:05:27.552Z",
        "updatedAt": "2026-12-05T10:05:27.552Z",
        "__v": 0,
        "seen": false
      }
    ]
  }
}
```
```json
{
  "success": false,
  "code": "NOT_FOUND",
  "message": "Chat not found",
  "errorMessages": [
    {
      "path": "",
      "message": "Chat not found"
    }
  ]
}
```

### 4.8 Notifications

#### `GET /notification` · Auth: Yes (paginated)
Query: `page, limit, type (match|event|message|system), isRead (true|false), date (ISO, newer than)`.
`data.unreadCount` (also `meta.unreadCount`) and `data.data[]`. Each item: **`_id, title, body, type, isRead, createdAt, data{}`**. Legacy keys `message`, `filePath` and `referenceId` remain. `data.kind` is the sub-type to deep-link on: `match`, `request_accepted`, `friend_request` (`requestId`, `userId`), `event_reminder` (`eventId`), `message` (`chatId`), `deal` (`dealId`), `trip_invite` (`tripId`), `welcome`.
```json
{
  "success": true,
  "message": "Notification retrieved successfully",
  "pagination": {
    "total": 9,
    "limit": 10,
    "page": 1,
    "totalPage": 1
  },
  "meta": {
    "total": 9,
    "limit": 10,
    "page": 1,
    "totalPage": 1,
    "unreadCount": 4
  },
  "data": {
    "unreadCount": 4,
    "data": [
      {
        "_id": "6b13e1c8cf5c92f204e68fa8",
        "title": "New message from Isabella",
        "receiver": [
          "6b13e017c05f0099969a22b4"
        ],
        "message": "That sounds great! Let’s meet at Café Norden.",
        "filePath": "message",
        "isRead": false,
        "referenceId": "6b13e1c7cf5c92f204e68f57",
        "readers": [],
        "type": "message",
        "data": {
          "kind": "message",
          "chatId": "6b13e1c7cf5c92f204e68f57",
          "userId": "6b13e018c05f0099969a22b7",
          "referenceId": "6b13e1c7cf5c92f204e68f57"
        },
        "createdAt": "2026-12-05T09:04:53.128Z",
        "updatedAt": "2026-12-05T09:04:53.128Z",
        "__v": 0,
        "body": "That sounds great! Let’s meet at Café Norden."
      },
      "… 8 more item(s) omitted"
    ]
  }
}
```

#### `PATCH /notification/:id` · Auth: Yes
Marks one notification as read (idempotent). Returns it with `isRead: true`. 404 if unknown or not yours.
```json
{
  "success": true,
  "message": "Notification updated successfully",
  "data": {
    "_id": "6b13e1e40d9bf626a8016f29",
    "title": "Event Joined",
    "receiver": [
      "6b13e1d10d9bf626a8016e2f"
    ],
    "message": "You have joined the event: Table Mountain Sunrise Hike",
    "filePath": "event",
    "isRead": true,
    "referenceId": "6b13e1c7cf5c92f204e68f08",
    "readers": [
      "6b13e1d10d9bf626a8016e2f"
    ],
    "createdAt": "2026-12-05T10:05:24.507Z",
    "updatedAt": "2026-12-05T10:05:29.451Z",
    "__v": 0,
    "body": "You have joined the event: Table Mountain Sunrise Hike",
    "type": "event",
    "data": {
      "referenceId": "6b13e1c7cf5c92f204e68f08"
    }
  }
}
```

#### `PATCH /notification/read-all` (also `PATCH /notification`) · Auth: Yes
```json
{
  "success": true,
  "message": "All notifications marked as read",
  "data": {
    "modifiedCount": 3,
    "unreadCount": 0
  }
}
```

### 4.9 Places (Google Places proxy)

| Method & path | Auth | Notes |
|---|---|---|
| `GET /place/filters` | USER | Static filter config |
| `GET /place?type=cafe\|restaurant\|hotel&lat=&lng=` | USER | Optional `search, radius (100–50000 m), amenities (csv), price (1–4), rating, sort (nearest\|top_rated), page, limit ≤ 20, pageToken`. Without lat/lng the user's saved location is used |
| `GET /place/:placeId` | USER | Google place id |
| `GET /place/photo?name=&maxWidthPx=` | No | **302 redirect** to the image (use the URL directly in `Image.network`) |

⚠️ **Not verified end to end:** the configured Google key returns `PERMISSION_DENIED` for Places API (New), so list, details and photo answer **502 `UPSTREAM_ERROR`** until the key is fixed (§10). Validation errors return 400 JSON as required:
```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "Photo name is required",
  "errorMessages": [
    {
      "path": "name",
      "message": "Photo name is required"
    }
  ]
}
```
```json
{
  "success": false,
  "code": "UPSTREAM_ERROR",
  "message": "Google Places error: The caller does not have permission",
  "errorMessages": [
    {
      "path": "",
      "message": "Google Places error: The caller does not have permission"
    }
  ]
}
```
`GET /place/filters`:
```json
{
  "success": true,
  "message": "Place filters fetched successfully",
  "data": {
    "types": [
      {
        "key": "cafe",
        "label": "Cafes"
      },
      "… 2 more item(s) omitted"
    ],
    "amenities": [
      {
        "key": "wifi",
        "label": "Wi-Fi"
      },
      "… 7 more item(s) omitted"
    ],
    "price_levels": [
      {
        "key": "any",
        "label": "Price Any"
      },
      "… 4 more item(s) omitted"
    ],
    "ratings": [
      3,
      "… 3 more item(s) omitted"
    ],
    "sort": [
      {
        "key": "nearest",
        "label": "Nearest"
      },
      "… 1 more item(s) omitted"
    ]
  }
}
```

### 4.10 Deals, plans, subscription

#### `GET /deal` (paginated, `searchTerm`) · `GET /deal/:id` · Auth: USER, ADMIN
Use **`_id, title, description, image, discount, partner, validUntil`**. Also `coupon_code`, `ref_url`, `address` and `location`.
```json
{
  "success": true,
  "message": "Deal fetched successfully",
  "data": {
    "_id": "6b13e019c05f0099969a22cb",
    "title": "20% off Bali Spa Retreat",
    "__v": 0,
    "address": "Jl. Raya Ubud, Ubud, Bali, Indonesia",
    "coupon_code": "SELUNA20",
    "createdAt": "2026-12-05T09:57:43.299Z",
    "description": "Save 20% on any full-day spa package including a Balinese massage, flower bath and herbal tea ritual.",
    "discount_percent": 20,
    "image": "https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=1200&q=80&auto=format&fit=crop",
    "location": {
      "type": "Point",
      "coordinates": [
        115.2625,
        -8.5069
      ]
    },
    "partner": "Ubud Serenity Spa",
    "ref_url": "https://example.com/deals/bali-spa",
    "status": "active",
    "updatedAt": "2026-12-05T10:04:53.128Z",
    "valid_until": "2027-02-03T23:59:00.000Z",
    "discount": 20,
    "validUntil": "2027-02-03T23:59:00.000Z"
  }
}
```

#### `GET /plan` · Auth: No (optional token)
Sorted by price. Use `interval` (`month|year|week`), `stripePriceId` (null for Free) and `isFree`.
```json
{
  "success": true,
  "message": "Plans retrieved successfully",
  "data": [
    {
      "_id": "6b13e019c05f0099969a22d1",
      "name": "Free",
      "__v": 0,
      "category": "month",
      "createdAt": "2026-12-05T09:57:43.299Z",
      "duration": 1,
      "features": [
        "Create your profile and trips",
        "Join up to 3 events per month",
        "5 match suggestions per day",
        "Chat with your connections"
      ],
      "paymentLink": "n/a",
      "price": 0,
      "priceId": "free",
      "productId": "free",
      "status": "active",
      "subtitle": "Start exploring",
      "updatedAt": "2026-12-05T10:04:53.128Z",
      "interval": "month",
      "stripePriceId": null,
      "isFree": true
    },
    "… 2 more item(s) omitted"
  ]
}
```

#### `GET /subscription` · Auth: Yes
The **active** subscription (with `plan` populated), or `null`.
```json
{
  "success": true,
  "message": "Subscription retrieved successfully",
  "data": {
    "_id": "6b13e1c8cf5c92f204e68f81",
    "name": "Free",
    "price": 0,
    "startDate": "2026-11-05T09:00:00.000Z",
    "endDate": "2027-11-05T09:00:00.000Z",
    "status": "active",
    "user": "6b13e017c05f0099969a22b4",
    "plan": {
      "_id": "6b13e019c05f0099969a22d1",
      "name": "Free",
      "category": "month",
      "duration": 1,
      "features": [
        "Create your profile and trips",
        "Join up to 3 events per month",
        "5 match suggestions per day",
        "Chat with your connections"
      ],
      "price": 0
    },
    "txId": "seed-free",
    "createdAt": "2026-11-05T09:00:00.000Z",
    "updatedAt": "2026-11-05T09:00:00.000Z",
    "__v": 0
  }
}
```

#### `POST /subscription/stripe` · Auth: USER
Body `{ "planId" }`. Returns the **Stripe Checkout URL** (test mode). Open it in a browser or WebView. After payment, Stripe calls the webhook (`/api/v1/stripe/webhook`), which activates the plan. Then refetch `GET /subscription`.
```json
{
  "success": true,
  "message": "Checkout session created successfully",
  "data": "https://checkout.stripe.com/g/pay/cs_test_a0pNqPSVU5ZDzm2uPW…"
}
```
Errors: 400 `VALIDATION_ERROR` (free plan / missing id) · 404 `NOT_FOUND` (plan) · 502 `UPSTREAM_ERROR` (Stripe).
```json
{
  "success": false,
  "code": "VALIDATION_ERROR",
  "message": "This plan does not require payment",
  "errorMessages": [
    {
      "path": "",
      "message": "This plan does not require payment"
    }
  ]
}
```

Also available: `GET /subscription/subscription-history` (paginated), `GET /subscription/details/:id` (own or admin), `POST /subscription/stripe/renew`.

### 4.11 Static content & help

| Screen | Endpoint (Auth: No) | `data` |
|---|---|---|
| Disclaimer | `GET /disclaimer` (or `?type=disclaimer`) | HTML string |
| Terms & Conditions | `GET /disclaimer?type=terms` or `GET /disclaimer/terms` | HTML string |
| Privacy Policy | `GET /disclaimer?type=privacy` or `/disclaimer/privacy` | HTML string |
| Community Guidelines | `GET /disclaimer?type=community-guideline` or `/disclaimer/community-guideline` | HTML string |
| Help & Support (intro text) | `GET /disclaimer?type=help` or `/disclaimer/help` | HTML string |
| FAQ | `GET /faq` (`?category=`) | `[{ _id, question, answer, category, order }]`, plus `meta.support.email` |

An unknown `type` → 400. `data` is `""` only if an admin hasn't written the page. Render it with an HTML widget.
```json
{
  "success": true,
  "message": "Disclaimer fetched successfully",
  "data": "<h1>Terms &amp; Conditions</h1>\n<p>By creating a Seluna account you confirm that you are at least 18 years old, that the information in your profile is accurate, and that you will use Seluna only for … (923 chars)"
}
```
```json
{
  "success": true,
  "message": "FAQs retrieved successfully",
  "meta": {
    "support": {
      "email": "support@linkfastesim.com",
      "responseTime": "within 24 hours"
    }
  },
  "data": [
    {
      "_id": "6b13e01dc05f0099969a22d9",
      "question": "How does Seluna match me with other travellers?",
      "answer": "We suggest women who are travelling to the same destinations around the same dates and share your interests. Tap Connect to send a request; when both of you connect, a chat opens automatically.",
      "category": "general",
      "order": 0
    },
    "… 7 more item(s) omitted"
  ]
}
```

### 4.12 Misc

`GET /health` (no auth):
```json
{
  "success": true,
  "message": "OK",
  "db": "up",
  "uptime": 17,
  "env": "development",
  "timestamp": "2026-12-05T10:04:57.464Z"
}
```

---

## 5. Auth details

| Item | Value |
|---|---|
| Access token | JWT HS256, payload `{ id, role, email, iat, exp }`. Lifetime = `JWT_EXPIRE_IN` (**350 days** in the current `.env`; check the staging value). Send it as `Authorization: Bearer <token>` |
| Refresh token | JWT with `type: "refresh"`. Lifetime = `JWT_REFRESH_EXPIRE_IN` (default **365 days**). Secret `JWT_REFRESH_SECRET` (falls back to `JWT_SECRET`). **Only** accepted by `POST /auth/refresh-token`; any other endpoint returns 401 |
| Refresh flow | On 401 with `code` = `TOKEN_EXPIRED` or `INVALID_TOKEN`, call `POST /auth/refresh-token {refreshToken}` once. On 200, store **both** new tokens and retry the request. On 401 `INVALID_REFRESH_TOKEN`, clear the session and go to login. Old refresh tokens aren't revoked; they simply expire |
| Deleted accounts | Their tokens stop working at once (401 `INVALID_TOKEN`) |
| OTP | 4 digits, valid **180 s**, field **`oneTimeCode`** (number or numeric string; `otp` is an alias). Resend cooldown 30 s (429 `OTP_COOLDOWN`, `retryAfterSeconds`) |
| `devOtp` | Outside production only: in the responses of `POST /user`, `/auth/resend-otp`, `/auth/forget-password` and the 403 unverified login. Use it **only in debug builds / QA** |
| Reset token | Returned as `data` (string) by `verify-email` after forget-password. Valid **5 min**, single use. Send it as **raw** `Authorization: <token>` (Bearer also works) or as body `resetToken` |
| Registration flow | `POST /user` → `POST /auth/verify-email` → `POST /user/complete-onboarding/:_id` (returns tokens) → logged in. If an unverified user tries to log in (correct password) the API answers 403 `ACCOUNT_NOT_VERIFIED` with `email`, after sending a fresh code: go to the OTP screen |
| Rate limits | 5/min/IP each for login, resend-otp and forget-password; 1000 per 15 min per IP globally. 429 `RATE_LIMITED`, `retryAfterSeconds` |

---

## 6. Socket.IO

- **URL:** `https://shariful5003.binarybards.online` (Socket.IO v4, path `/socket.io`).
- **Handshake auth** (recommended; required for client → server events): `IO.io(host, OptionBuilder().setTransports(['websocket']).setAuth({'token': accessToken}).build())`. `?token=` in the query also works. Unauthenticated sockets still connect and receive the broadcast events below.
- Server → client event **names contain the id** to listen for:

| Event (server → client) | When | Payload |
|---|---|---|
| `getMessage::<chatId>` | A message is sent in the chat | Message document (same as `POST /message` `data`) |
| `chatList::<userId>` | A chat of this user got a message (refresh the chat list) | Message document |
| `unreadCount::<userId>` | The receiver's unread total changed | `{ "total": 4 }` |
| `messageSeen::<chatId>` | The other participant read the chat (via `GET /message/:chatId` or `message-seen`) | `{ "chatId", "seenBy": "<userId>", "at": "ISO date" }` |
| `typing::<chatId>` | The other participant is typing | `{ "chatId", "userId", "isTyping": true }` |
| `get-notification::<userId>` | New notification | Notification document plus `body`, `type`, `data` (same as a `GET /notification` item, without `isRead`) |

| Event (client → server, authenticated socket) | Payload | Effect |
|---|---|---|
| `typing` | `{ "chatId", "isTyping": true\|false }` | Broadcasts `typing::<chatId>` (participants only) |
| `message-seen` | `{ "chatId" }` | Marks the chat read and broadcasts `messageSeen::<chatId>` |

Messages are **sent over REST** (`POST /message`), not over the socket.

---

## 7. Changed / renamed fields versus the previous API

**No success payload lost a key.** Additions and behaviour changes:

| Area | Before | Now |
|---|---|---|
| Error envelope | `{success,message,errorMessages,stack}` | adds **`code`**. `stack` only with `SHOW_ERROR_STACK=true`, never in production. Mongoose validation `message` = the first field error (was "Validation Error"). Zod `errorMessages[].path` is the dotted field path (e.g. `email`, `location.lat`) |
| Paginated responses | `pagination` | `pagination` **and** `meta` (same values + extras) |
| Unknown user (login, verify-email, resend-otp, forget-password) | 400 | **404 `USER_NOT_FOUND`** |
| Deactivated account (login, register, resend, forget) | 400 | **403 `ACCOUNT_DEACTIVATED`** |
| Login on an unverified account with a **wrong** password | 403 unverified | **400 `INVALID_CREDENTIALS`** (the password is checked first) |
| Unverified login / register | 403 `{success,code,message,suggestRoute,email}` | same + `errorMessages`, `devOtp` (non-prod) |
| Login data | `{accessToken, role}` | `{accessToken, refreshToken, role, user{…}}` |
| Complete-onboarding data | `{accessToken, role}` | same as login. Already onboarded: 403 → **409**. Unknown user: 400 → **404** |
| Register data | `{email}` | `{email, _id, expiresInSeconds, devOtp?}`; status stays 200 |
| Forget-password data | none | `{email, expiresInSeconds, devOtp?}` |
| Verify-email (signup) data | `{email,_id}` | `+ onboardingComplete` |
| Reset-password errors | missing or invalid token 401 | **400** `VALIDATION_ERROR` / `RESET_TOKEN_INVALID` / `RESET_TOKEN_EXPIRED` (so the global 401 → login redirect doesn't fire on the reset screen) |
| `PATCH /user/profile` | JSON body unvalidated | always validated; protected fields ignored; `location_visibility` optional; toggles no longer reset to `true`; new optional `gender` |
| User object | – | new nullable `gender` |
| `POST /user/match-action/:id` duplicate | 400 | **409 `CONFLICT`** |
| Connection request not found / not yours | 400 / 400 | **404 / 403** |
| `GET /user/match-users` | could include friends and blocked users | excludes them |
| `GET /user/friends` | – | `meta.pendingRequests` |
| Recommended / trending items | `{_id, city, country, cover_image, travelling_soon, location}` | + `name, image, travellersCount, source, trip_id, destination_id, description, rating`. Topped up with curated destinations. `_id` is a **destination** id when `source="destination"` |
| Recent travellers items | `{_id,name,image,from_*,to_*,trip_id,start_date,end_date,createdAt}` | + `avatar, destination, date`. Excludes yourself and blocked users |
| `GET /trip` | owner's trips; search on a non-existent `title` field | + `?scope=`; items + `members, budget, travellersCount, is_owner, is_member`; search on name/description/city/country |
| `GET /trip/discover` | included your own trips | excludes them |
| `GET /trip/:id` | deleted trips returned | 404; `members` populated |
| Trip create/update | multipart arrays failed; `is_public=false` became `true`; unknown fields accepted | arrays and booleans parsed; unknown fields stripped; `budget` added; `start_date ≤ end_date` |
| Event discover | included your own events | excludes events you host |
| Event going | search/filter didn't work | `searchTerm` / `category` work; items + `is_joined: true` |
| Event join twice | 400 | **409** |
| `POST /message` data | echo of the request | the **stored message** (`_id`, `seenBy`, `createdAt`…). `type` optional |
| Chat / message access | anyone could read or post; "Chat not found" → 500 | participants only; **404** |
| `GET /chat/:id` | – | + `unreadMessageCount` |
| `GET /chat/unread-counts` | `data: number` | unchanged + `meta.chats`, `meta.perChat` |
| Notifications items | `{title,message,filePath,isRead,referenceId,…}` | + `body, type, data`; `meta.unreadCount`; filters `type`, `isRead` |
| `PATCH /notification/:id` | `null` if already read | always the notification; 404 if unknown |
| `PATCH /notification` | raw Mongo result | `{modifiedCount, unreadCount: 0}`; alias `/read-all` |
| Deals | – | + `partner, valid_until` and aliases `discount, partner, validUntil` |
| Plans | – | + `interval, stripePriceId, isFree`; sorted by price |
| `POST /subscription/stripe` | unknown plan 400 | 404; free plan 400; Stripe error 502 |
| `GET /disclaimer` (no type) | `""` | general disclaimer; new types `disclaimer`, `help`; invalid type 400 |
| Uploads | no size limit; `gallery` accepted any file | 20 MB per file (`MAX_UPLOAD_MB`); gallery images only; `INVALID_FILE` |
| `GET /` | HTML page | JSON |
| New endpoints | – | `POST /auth/refresh-token`, `GET /user/notification-settings`, `PATCH /user/complete-onboarding/:id`, `PATCH /notification/read-all`, `GET /destination`, `GET /destination/:idOrSlug`, `GET /faq` (+ admin CRUD), `GET /disclaimer/:type`, `GET /health`, `GET /api/v1` |

---

## 8. Error code catalogue

| `code` | HTTP | Meaning | Suggested UI |
|---|---|---|---|
| `VALIDATION_ERROR` | 400 | Missing or invalid input; `errorMessages[].path` names the field | Show `message` under the field |
| `INVALID_JSON` | 400 | Body (or `data` field) isn't valid JSON | "Something went wrong. Please try again." |
| `INVALID_ID` | 400 | Path id isn't a valid id | "This item is no longer available." |
| `INVALID_FILE` | 400/413 | Wrong field, type or too large | "Please choose a JPG or PNG under 20 MB." |
| `UNAUTHORIZED` | 401 | No token | Go to login |
| `INVALID_TOKEN` | 401 | Bad token or deleted account | Try refresh once, then login |
| `TOKEN_EXPIRED` | 401 | Access token expired | Refresh, then retry |
| `INVALID_REFRESH_TOKEN` | 401 | Refresh failed | "Please log in again." → login |
| `FORBIDDEN` | 403 | Not allowed (not owner/host, chat blocked…) | Show `message` |
| `ACCOUNT_NOT_VERIFIED` | 403 | Email not verified; a fresh OTP was sent. Body has `email`, `suggestRoute` | Go to the OTP screen |
| `ACCOUNT_DEACTIVATED` | 403 | Account deleted | "This account has been deactivated." |
| `USER_NOT_FOUND` | 404 | No account with that email/id | "No account found with this email." |
| `NOT_FOUND` | 404 | Resource or route missing | "Not found." |
| `CONFLICT` | 409 | Already exists / already done | Show `message` |
| `EMAIL_ALREADY_EXISTS` | 409 | Registration with a used email | "An account with this email already exists. Log in instead?" |
| `INVALID_CREDENTIALS` | 400 | Wrong password | "Incorrect email or password." |
| `PASSWORD_MISMATCH` | 400 | New and confirm passwords differ | "Passwords don't match." |
| `OTP_INVALID` | 400 | Wrong code | "That code isn't right." |
| `OTP_EXPIRED` | 400 | Code older than 3 min | "Code expired. Tap resend." |
| `OTP_COOLDOWN` | 429 | Resend within 30 s; `retryAfterSeconds` | Count down the resend button |
| `RESET_TOKEN_INVALID` | 400 | Reset token unknown or used | Restart forgot-password |
| `RESET_TOKEN_EXPIRED` | 400 | Reset token older than 5 min | Restart forgot-password |
| `RATE_LIMITED` | 429 | Too many requests; `retryAfterSeconds` | "Too many attempts. Wait a minute." |
| `PAYLOAD_TOO_LARGE` | 413 | Body too large | "File too large." |
| `UPSTREAM_ERROR` | 502/504 | Google Places or Stripe failed | "Service unavailable. Try again later." |
| `INTERNAL_ERROR` | 500 | Unexpected server fault | "Something went wrong." |

---

## 9. Curl test script and results

Script: [`scripts/api-smoke-test.sh`](scripts/api-smoke-test.sh) (bash + curl + node). It:
- logs in as `demo@seluna.test`;
- registers a throw-away `qa+<timestamp>@seluna.test` user (using `devOtp`) for every write test, and deletes it at the end;
- writes every response body to `$OUT_DIR` (default `./api-test-output`).

```bash
npm run seed                      # on the target DB
BASE_URL=http://localhost:5003/api/v1 bash scripts/api-smoke-test.sh
# staging, after deploy + seed:
BASE_URL=https://shariful5003.binarybards.online/api/v1 bash scripts/api-smoke-test.sh
```
Wait 60 s between runs (auth rate limits).

**Actual output** (local, 2026-12-05, freshly seeded DB):
```
PASS  exp 200     got 200  GET    /health
PASS  exp 200     got 200  GET    /
PASS  exp 400     got 400  POST   /user
PASS  exp 400     got 400  POST   /auth/verify-email
PASS  exp 400     got 400  POST   /auth/resend-otp
PASS  exp 400     got 400  POST   /auth/login
PASS  exp 400     got 400  POST   /auth/forget-password
PASS  exp 400     got 400  POST   /auth/reset-password
PASS  exp 400     got 400  POST   /auth/refresh-token
PASS  exp 400     got 400  POST   /auth/verify-email
PASS  exp 404     got 404  POST   /auth/resend-otp
PASS  exp 400     got 400  GET    /place/photo
PASS  exp 400     got 400  POST   /user/complete-onboarding/abc
PASS  exp 404     got 404  POST   /user/complete-onboarding/64b000000000000000000000
PASS  exp 409     got 409  POST   /user
PASS  exp 401     got 401  GET    /user/profile
PASS  exp 401     got 401  GET    /user/profile
PASS  exp 401     got 401  GET    /user/profile
PASS  exp 400     got 400  POST   /auth/login
PASS  exp 403     got 403  POST   /auth/login
PASS  exp 200     got 200  POST   /auth/login
PASS  exp 200     got 200  POST   /auth/refresh-token
PASS  exp 401     got 401  POST   /auth/refresh-token
PASS  exp 401     got 401  GET    /user/profile
PASS  exp 400     got 400  GET    /user/details/abc
PASS  exp 200     got 200  POST   /user
PASS  exp 400     got 400  POST   /auth/verify-email
PASS  exp 200     got 200  POST   /auth/verify-email
PASS  exp 400     got 400  POST   /user/complete-onboarding/6b13e1d10d9bf626a8016e2f
PASS  exp 200     got 200  POST   /user/complete-onboarding/6b13e1d10d9bf626a8016e2f
PASS  exp 200     got 200  POST   /auth/login
PASS  exp 200     got 200  POST   /auth/change-password
PASS  exp 200     got 200  POST   /auth/forget-password
PASS  exp 200     got 200  POST   /auth/verify-email
PASS  exp 400     got 400  POST   /auth/reset-password
PASS  exp 200     got 200  POST   /auth/reset-password
PASS  exp 400     got 400  POST   /auth/reset-password
PASS  exp 200     got 200  GET    /user/profile
PASS  exp 200     got 200  PATCH  /user/profile
PASS  exp 200     got 200  PATCH  /user/profile
PASS  profile mass-assignment ignored (USER/true)
PASS  exp 200     got 200  GET    /user/notification-settings
PASS  exp 200     got 200  PATCH  /user/notification-settings
PASS  exp 400     got 400  PATCH  /user/notification-settings
PASS  exp 200     got 200  GET    /user/friends
PASS  exp 200     got 200  GET    /user/blocked-members
PASS  exp 200     got 200  POST   /user/block/6b13e018c05f0099969a22b9
PASS  exp 200     got 200  POST   /user/block/6b13e018c05f0099969a22b9
PASS  exp 200     got 200  GET    /user/details/6b13e017c05f0099969a22b5
PASS  exp 404     got 404  GET    /user/details/64b000000000000000000000
PASS  exp 200     got 200  GET    /user/match-users
PASS  exp 200     got 200  GET    /user/connection-requests
PASS  exp 400     got 400  POST   /user/match-action/6b13e1d10d9bf626a8016e2f
PASS  exp 200     got 200  POST   /user/match-action/6b13e1d10d9bf626a8016e2f
PASS  exp 409     got 409  POST   /user/match-action/6b13e1d10d9bf626a8016e2f
PASS  exp 200     got 200  GET    /user/connection-requests
PASS  exp 403     got 403  PATCH  /user/connection-requests/6b13e1db0d9bf626a8016e84
PASS  exp 200     got 200  PATCH  /user/connection-requests/6b13e1db0d9bf626a8016e84
PASS  exp 200     got 200  GET    /user/recommended-places
PASS  exp 200     got 200  GET    /user/trending-destinations
PASS  exp 200     got 200  GET    /user/popular-events
PASS  exp 200     got 200  GET    /user/recent-travelers
PASS  exp 200     got 200  GET    /destination
PASS  exp 200     got 200  GET    /destination/kyoto-japan
PASS  exp 200     got 200  GET    /trip
PASS  exp 200     got 200  GET    /trip?scope=joined
PASS  exp 200     got 200  GET    /trip/discover
PASS  exp 200     got 200  GET    /trip/6b13e1c7cf5c92f204e68ef0
PASS  exp 403     got 403  PATCH  /trip/6b13e1c7cf5c92f204e68ef0
PASS  exp 400     got 400  POST   /trip
PASS  exp 201     got 201  POST   /trip
PASS  exp 200     got 200  PATCH  /trip/6b13e1e00d9bf626a8016ed4
PASS  exp 200     got 200  DELETE /trip/6b13e1e00d9bf626a8016ed4
PASS  exp 404     got 404  GET    /trip/6b13e1e00d9bf626a8016ed4
PASS  exp 200     got 200  GET    /event
PASS  exp 200     got 200  GET    /event/going
PASS  exp 200     got 200  GET    /event/discover
PASS  exp 200     got 200  GET    /event/discover?category=Coffee
PASS  exp 200     got 200  GET    /event/6b13e1c7cf5c92f204e68f08
PASS  exp 200     got 200  GET    /event/join-members/6b13e1c7cf5c92f204e68f08
PASS  exp 201     got 201  POST   /event
PASS  exp 200     got 200  PATCH  /event/6b13e1e30d9bf626a8016f18
PASS  exp 200     got 200  POST   /event/join/6b13e1c7cf5c92f204e68f08
PASS  exp 409     got 409  POST   /event/join/6b13e1c7cf5c92f204e68f08
PASS  exp 200     got 200  POST   /event/leave/6b13e1c7cf5c92f204e68f08
PASS  exp 200     got 200  DELETE /event/6b13e1e30d9bf626a8016f18
PASS  exp 200     got 200  GET    /chat
PASS  exp 200     got 200  GET    /chat/unread-counts
PASS  exp 200     got 200  GET    /chat/6b13e1c7cf5c92f204e68f57
PASS  exp 404     got 404  GET    /chat/6b13e1c7cf5c92f204e68f57
PASS  exp 404     got 404  GET    /message/6b13e1c7cf5c92f204e68f57
PASS  exp 200     got 200  POST   /chat/6b13e017c05f0099969a22b5
PASS  exp 200     got 200  POST   /message
PASS  exp 400     got 400  POST   /message
PASS  exp 200     got 200  GET    /message/6b13e1e70d9bf626a8016f55
PASS  exp 200     got 200  DELETE /chat/6b13e1e70d9bf626a8016f55
PASS  exp 200     got 200  GET    /notification
PASS  exp 200     got 200  GET    /notification
PASS  exp 200     got 200  PATCH  /notification/6b13e1e40d9bf626a8016f29
PASS  exp 404     got 404  PATCH  /notification/64b000000000000000000000
PASS  exp 200     got 200  PATCH  /notification/read-all
PASS  exp 200     got 200  GET    /place/filters
FAIL  exp 200     got 502  GET    /place?type=cafe&lat=38.7223&lng=-9.1393
PASS  exp 400     got 400  GET    /place
PASS  exp 200     got 200  GET    /deal
PASS  exp 200     got 200  GET    /deal/6b13e019c05f0099969a22cb
PASS  exp 404     got 404  GET    /deal/64b000000000000000000000
PASS  exp 200     got 200  GET    /plan
PASS  exp 200     got 200  GET    /subscription
PASS  exp 200     got 200  POST   /subscription/stripe
PASS  exp 400     got 400  POST   /subscription/stripe
PASS  exp 200     got 200  GET    /disclaimer
PASS  exp 200     got 200  GET    /disclaimer?type=terms
PASS  exp 200     got 200  GET    /disclaimer/privacy
PASS  exp 200     got 200  GET    /disclaimer?type=community-guideline
PASS  exp 200     got 200  GET    /disclaimer/help
PASS  exp 400     got 400  GET    /disclaimer?type=nope
PASS  exp 200     got 200  GET    /faq
PASS  exp 200     got 200  DELETE /user/profile
PASS  exp 401     got 401  GET    /user/profile
PASS=119 FAIL=1
```
The single failure is `GET /place`: the Google key is refused by Places API (New) (§10). Because of that, `GET /place/:placeId` and `GET /place/photo` (redirect) were skipped; their validation paths were tested. All 6 Socket.IO events were exercised only indirectly (REST triggers); no socket client is in the repo.

---

## 10. Remaining known issues and what the Flutter team must do

**Backend / DevOps (blocking)**
1. **Deploy and seed staging.** Deploy this branch to `shariful5003.binarybards.online`, then run `npm run seed` on that server (it uses the server's `DATABASE_URL`). Then run the smoke test against staging.
2. **Google Places:** enable **Places API (New)** and the **Geocoding API** for the key in `GOOGLE_MAP_API_KEY`, or use a key that has them. Without this, `/place*` returns 502. Trip/event geocoding also falls back to `[0,0]`, which weakens location-based matching for user-created trips (seeded data has real coordinates).
3. **Stripe:** `STRIPE_API_SECRET` must be a `sk_test_…` key on staging (the seed creates test products/prices with lookup keys `seluna_seed_plus_monthly` / `seluna_seed_premium_monthly`). `WEBHOOK_SECRET` must match a webhook endpoint pointing at `https://…/api/v1/stripe/webhook`, otherwise paid plans never activate. Success/cancel redirects go to `FRONTEND_URL/subscription/success|cancel`, currently `http://10.10.7.30:3000`. Set it to a page or deep link the app can intercept.
4. New optional env vars: `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRE_IN`, `EXPOSE_DEV_OTP`, `SHOW_ERROR_STACK`, `AUTH_RATE_LIMIT_MAX`, `GLOBAL_RATE_LIMIT_MAX`, `CORS_ORIGINS` (production), `MAX_UPLOAD_MB`, `SESSION_SECRET`, `EMAIL_SUPPORT`.

**Known backend limitations (not fixed)**
- **Google sign-in:** there is no social-login endpoint in the backend, so Google client IDs aren't needed yet. This would be a new feature.
- **Socket privacy (P-15):** server → client events are still broadcast with `io.emit` to every connected socket (the event name carries the id). Per-user rooms exist (`user::<id>` after handshake auth), but switching delivery to rooms needs every client to authenticate its socket first. Once the app sends the token in the handshake, the backend can switch.
- **Onboarding without a token (P-02):** `complete-onboarding/:id` still works without a token for a verified, not-yet-onboarded account. Recommendation: the app sends the `Authorization` header when it has one (it's checked if present). A follow-up can make it mandatory.
- **Privacy (P-19):** `user.email` is still returned in `GET /trip/discover`, `GET /trip/:id`, `GET /event/:id` and `GET /event/join-members/:id`. Don't display it. Removing it later won't break the documented models.
- Seeded images are Unsplash/randomuser.me URLs, all checked to return HTTP 200. Their subject matter wasn't eyeballed.
- Access tokens last 350 days. Once the app uses the refresh flow, shorten `JWT_EXPIRE_IN` (e.g. `1d`).

**Flutter to-dos**
- Show only `message` in toasts. Branch on `code` (§8). Use the `ACCOUNT_NOT_VERIFIED` body's `email` to open the OTP screen.
- Store `refreshToken`; implement the §5 refresh flow before the global 401 → login redirect. Don't redirect on 401 from `/auth/login`, `/auth/reset-password` or `/auth/refresh-token`.
- Read `devOtp` only in debug/QA builds.
- Use the documented keys: home cards (`name`, `image`, `travellersCount`), recent travellers (`avatar`, `destination`, `date`), deals (`discount`, `partner`, `validUntil`), plans (`interval`, `stripePriceId`, `isFree`), notifications (`body`, `type`, `isRead`, `data.kind`).
- Drawer badge = `GET /user/friends` → `meta.pendingRequests` (or `GET /user/connection-requests` → `meta.total`).
- Resolve relative image paths with `<host>/files` (§2).
- Multipart: send arrays as `a,b` or a JSON string, booleans as `true`/`false`, onboarding `gallery` as 2–6 image files.
- Socket: pass `auth: {token}` in the handshake and emit `typing` / `message-seen`.
- Help & Support: `GET /faq` + `GET /disclaimer/help`. Legal screens: `GET /disclaimer/{terms|privacy|community-guideline}` (HTML).

---

## Appendix — re-verification of the backend audit (`BACKEND_INTEGRATION_SPEC.md` §3)

| ID | Issue | Status | Notes |
|---|---|---|---|
| P-01 | Path traversal in `/files` | **Fixed** | Resolved path must stay inside `uploads/` |
| P-02 | Unauthenticated onboarding takeover | **Partial** | Only verified, not-yet-onboarded accounts, once; a token is checked if sent. Making the token mandatory needs an app change |
| P-03 | Profile mass assignment / plain-text password | **Fixed** | Verified by test (`role/verified unchanged`) |
| P-04 | Register mass assignment, case-sensitive duplicate | **Fixed** | Whitelisted body, normalised email, 409 |
| P-05 | `validateRequest` discards parsed output | **Partial** | Opt-in `assignBody`, used for register, onboarding, trips, events, FAQ |
| P-06 | Auth: non-Bearer hang, invalid JWT 500, deleted users keep access | **Fixed** | All 401 |
| P-07 | CastError/E11000/Multer/JWT/malformed JSON → 500 | **Fixed** | Plus the ZodError logging crash |
| P-08 | No upload limits; gallery any MIME | **Fixed** | 20 MB, images only |
| P-09 | Trip/event IDOR | **Already OK** | Owner checks existed; verified 403 |
| P-10 | Chat/message IDOR, "Chat not found" 500 | **Fixed** | Participant checks, 404 |
| P-11 | Multipart booleans/arrays | **Fixed** | `src/shared/zodHelpers.ts` |
| P-12 | Unverified response 400 + double send | **Fixed** | 403 via the error handler |
| P-13 | Notification routes not mounted | **Already OK** | |
| P-14 | `/subscription/demo` free paid plan; details IDOR | **Fixed** | Disabled in production; owner/admin only |
| P-15 | Socket.IO broadcast to everyone | **Partial** | Handshake auth + rooms + typing/seen added; delivery still broadcast (see §10) |
| P-16 | Chunk upload crashes the process | **Fixed** | Reproduced (it took the dev server down), then fixed |
| P-17 | `statusCode` in success envelope | **Won't fix** | The HTTP status is authoritative; not needed by the app |
| P-18 | Login returns no user | **Fixed** | |
| P-19 | Email exposure, privacy toggles, blocked users | **Partial** | Blocked users and friends excluded from the deck; recent travellers exclude blocked. Email still exposed (§10) |
| P-20 | Query filter injection / base filter override | **Fixed** | Operator objects and base-filter keys are dropped; `limit` ≤ 100 |
| P-21 | Misc | **Partial** | Match-action self-check and response already OK. Empty-receiver notifications on trip/event creation and `Math.random` OTPs remain |
