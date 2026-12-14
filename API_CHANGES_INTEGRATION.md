# Seluna Backend: API Changes for Mobile Integration

**Base URL:** `http://<host>:<PORT>/api/v1` (the dev server's `.env` currently uses `PORT=5003`; the QA report used `5002`, so confirm which one you're pointing at.)
**Scope:** This covers every API change made in response to the *Backend API Issues and Action Items Report* (17 items).

Each item says whether the app **must change** something, **may** use a new feature, or **needs no change**.

---

## 0. Quick summary

| # | Change | Endpoint | App action |
|---|---|---|---|
| 1 | Invalid/malformed JWT → **401** (was 500) | all authenticated | Treat 401 as "log out / refresh" |
| 2 | Non-`Bearer` header → **401** immediately (was a hang) | all authenticated | Always send `Bearer <token>` |
| 3 | Reset password accepts `Bearer`, raw token, or body `resetToken` | `POST /auth/reset-password` | Optional: switch to `Bearer` |
| 4 | Emails normalized (trim + lowercase); duplicate → **409** | `POST /user` + all auth email endpoints | **Must** handle 409 on register |
| 5 | **New:** update notification settings | `PATCH /user/notification-settings` | Wire up settings screen |
| 6 | **New:** `PATCH` alias for trip edit + owner check | `PATCH /trip/:id` | Wire up edit trip |
| 7 | **New:** delete account | `DELETE /user/profile` (or `DELETE /user`) | Wire up DeleteAccountScreen |
| 8 | **New:** resend OTP | `POST /auth/resend-otp` | Wire up "Resend code" |
| 9 | Notifications were already mounted | `/notification` | None |
| 10 | Unverified login/register → **403**, `success:false`, `code` | `POST /auth/login`, `POST /user` | **Must** change status check |
| 11 | OTP accepts number or string, key `oneTimeCode` **or** `otp` | `POST /auth/verify-email` | None (more lenient) |
| 12 | Onboarding is now one-time and needs a verified account | `POST /user/complete-onboarding/:id` | **Must** handle new 403s |
| 13/14 | Event field renames **not done** | `/event` | Keep using `about`, `startTime`, `endTime` |
| 15 | Match action now returns `is_match` + `chat_id` | `POST /user/match-action/:id` | Show "It's a Match!" |
| 16 | **New:** leave event | `POST /event/leave/:id` | Wire up "Leave event" |
| 17 | **New:** friends, blocked list, block/unblock toggle | `GET /user/friends`, `GET /user/blocked-members`, `POST /user/block/:id` | Replace static empty states |
| + | Trip & event edit/delete now need ownership (**403** otherwise) | `PUT/PATCH/DELETE /trip/:id`, `PATCH/DELETE /event/:id` | Only show edit/delete to the owner |
| + | Invalid MongoDB id → **400** (was 500) | any `/:id` route | None |

---

## 1. Common response formats

### Success
```json
{
  "success": true,
  "message": "Human readable message",
  "pagination": { "total": 42, "limit": 10, "page": 1, "totalPage": 5 },
  "data": { }
}
```
`pagination` only appears on list endpoints. List endpoints take `?page=1&limit=10` (defaults: page 1, limit 10).

### Error (all errors, unchanged shape)
```json
{
  "success": false,
  "message": "Invalid or expired token",
  "errorMessages": [{ "path": "", "message": "Invalid or expired token" }],
  "stack": "...only in non-production..."
}
```
Show `message` to the user. Use `errorMessages[].path` to highlight form fields on validation errors (400).

### Status codes the app should handle
| Code | Meaning | Suggested app behaviour |
|---|---|---|
| 400 | Validation / bad input / invalid id | Show `message` |
| 401 | Missing, malformed, invalid or expired token | Clear session → Login screen |
| 403 | Logged in but not allowed (wrong role, not owner, unverified account, onboarding already done) | Show `message`; see the specific cases below |
| 404 | Resource not found | Show `message` |
| 409 | Duplicate (e.g. email already registered) | Show "Email already exists" |
| 429 | Too many requests (resend OTP cooldown) | Show `message`, keep the countdown running |
| 500 | Real server bug | Generic error + report |

> **Expired tokens** still return 401, but with `message: "Session Expired"`. Malformed or tampered tokens return 401 with `message: "Invalid or expired token"`. Both mean the user must log in again.

---

## 2. Authentication changes

### 2.1 Authorization header (Items 1 & 2)
All protected routes **require** exactly:
```
Authorization: Bearer <accessToken>
```
| Request | Before | Now |
|---|---|---|
| No header | 401 | 401 `"You are not authorized"` |
| `Bearer invalid_jwt` | **500** `"jwt malformed"` | **401** `"Invalid or expired token"` |
| `TokenWithoutBearer` | **hung ~60s** | **401** `"Authorization format must be Bearer <token>"` |
| `Bearer <expired>` | 401 | 401 `"Session Expired"` |

**App action:** Make the HTTP interceptor treat every 401 as "session invalid" and redirect to login. Remove any timeout/retry workarounds added for the hang.

---

### 2.2 Register: `POST /user` (Items 4 & 10)

Request (unchanged):
```json
{ "email": "User@Example.com ", "password": "Password123" }
```
- The email is now **trimmed and lowercased** on the server. `User@Example.com` and `user@example.com` count as the same account.

Responses:
| Case | Status | Body |
|---|---|---|
| New account | 200 | `{ "success": true, "message": "User created successfully", "data": { "email": "user@example.com" } }` → OTP emailed |
| Email exists and verified | **409** (was 400 or 500) | `{ "success": false, "message": "Email already exists", ... }` |
| Email exists but **not verified** | **403** (was 400) | see 2.3 (a new OTP is emailed) |
| Account deactivated/deleted | 400 | `"...your account has been deactivated."` |

---

### 2.3 Login: `POST /auth/login` (Item 10, **breaking**)

Request (unchanged):
```json
{ "email": "user@example.com", "password": "Password123" }
```

Success (unchanged):
```json
{ "success": true, "message": "User logged in successfully.", "data": { "accessToken": "eyJ...", "role": "USER" } }
```

**Unverified account. Before:**
```json
HTTP 400
{ "success": true, "statusCode": 400, "message": "...", "suggestRoute": "/api/v1/auth/verify-email", "email": "..." }
```
**Now:**
```json
HTTP 403
{
  "success": false,
  "code": "ACCOUNT_NOT_VERIFIED",
  "message": "Account is not verified. Please check your email for verification code.",
  "suggestRoute": "/api/v1/auth/verify-email",
  "email": "user@example.com"
}
```
A fresh OTP is emailed automatically when this response is returned.

**App action:** Detect it with `status == 403 && body.code == "ACCOUNT_NOT_VERIFIED"` and go to the OTP screen with `body.email`. Don't rely on `success == true` or on status 400 any more. Register (`POST /user`) returns the same 403 body for an existing unverified email.

Other login errors (unchanged): 400 `"User doesn't exist!"`, 400 `"Password is incorrect!"`, 400 deactivated account.

---

### 2.4 Verify email / OTP: `POST /auth/verify-email` (Item 11)

All of these are now accepted:
```json
{ "email": "user@example.com", "oneTimeCode": 1234 }
{ "email": "user@example.com", "oneTimeCode": "1234" }
{ "email": "user@example.com", "otp": 1234 }
{ "email": "user@example.com", "otp": "1234" }
```
- OTP is 4 digits, valid for **3 minutes**.
- Email is case-insensitive.

Responses (unchanged shape):
| Flow | `data` |
|---|---|
| Registration (account not verified yet) | `{ "email": "...", "_id": "<userId>" }` → keep `_id` for onboarding |
| Password recovery (account already verified) | `"<resetToken>"` (a string, valid 5 minutes) → use it in reset-password |

Errors: 400 `"You provided wrong otp"`, 400 `"Otp already expired, Please try again"`, 400 `"User doesn't exist!"`, 400 `"One time code is required"`.

---

### 2.5 **NEW** Resend OTP: `POST /auth/resend-otp` (Item 8)

Request:
```json
{ "email": "user@example.com" }
```
Response 200:
```json
{
  "success": true,
  "message": "A new one-time passcode (OTP) has been sent to your email.",
  "data": {
    "email": "user@example.com",
    "purpose": "verify_email",
    "expiresInSeconds": 180
  }
}
```
- `purpose` is `"verify_email"` when the account isn't verified yet, or `"reset_password"` when it is (password recovery). The server picks the right email template.
- **Cooldown:** a new code can be requested only **30 seconds** after the last one. Before that you get:
  ```json
  HTTP 429 { "success": false, "message": "Please wait 18 seconds before requesting a new code", ... }
  ```
- Errors: 400 `"User doesn't exist!"`, 403 deactivated account, 400 invalid email format.

**App action:** Add a "Resend code" button with a 30s countdown, and restart the 3-minute expiry timer using `expiresInSeconds`.

---

### 2.6 Forgot password: `POST /auth/forget-password`
Unchanged, except that the email is now case-insensitive.

### 2.7 Reset password: `POST /auth/reset-password` (Item 3)

All three ways of sending the reset token now work. **Recommended: `Bearer`**, to match the other endpoints.
```
# Option A (recommended)
Authorization: Bearer <resetToken>

# Option B (legacy, still works)
Authorization: <resetToken>

# Option C: token in the body
{ "resetToken": "<resetToken>", "newPassword": "Password123", "confirmPassword": "Password123" }
```
Body (always):
```json
{ "newPassword": "Password123", "confirmPassword": "Password123" }
```
If the body `resetToken` and a header are both sent, the **body wins**.

Errors: 401 `"Reset token is required"` / `"You are not authorized"`, 400 `"Token expired..."`, 400 passwords don't match.

Full password recovery flow:
```
POST /auth/forget-password {email}
  → POST /auth/verify-email {email, otp}        → data = resetToken
  → POST /auth/reset-password (Bearer resetToken) {newPassword, confirmPassword}
(code expired? → POST /auth/resend-otp {email})
```

---

## 3. Onboarding: `POST /user/complete-onboarding/:id` (Item 12, **behaviour change**)

Request is unchanged: `multipart/form-data` with
- `gallery`: 2 to 6 image files (**required, at least 2**)
- `name`: string
- `interests`: string array

The endpoint still works **without** a token, because the user doesn't have one yet. The full signup flow is:
```
POST /user {email,password}
  → POST /auth/verify-email {email, otp}  → data._id
  → POST /user/complete-onboarding/<_id>  → data.accessToken  (first token)
```

**New rules (security hardening):**
| Case | Status | Message |
|---|---|---|
| Invalid id format | 400 | `"Invalid user id"` |
| Email not verified yet | **403** | `"Please verify your email before completing onboarding"` |
| Onboarding already done | **403** | `"Onboarding is already completed. Use PATCH /user/profile to update your profile"` |
| Account deleted | 403 | `"Account is deactivated"` |
| A token is sent but belongs to another user | 403 | `"You don't have permission to update this user"` |
| Fewer than 2 photos | 400 | `"At least 2 images are required"` / `"Gallery is required"` |

- Only `name`, `interests` and `gallery` are saved. Any other fields in the body are ignored.
- **App action:** Call this once. To edit the profile afterwards, use `PATCH /user/profile`. If the app has a token at this point, send it as `Bearer`; that's optional.

Success (unchanged):
```json
{ "success": true, "message": "Onboarding completed successfully", "data": { "accessToken": "eyJ...", "role": "USER" } }
```

---

## 4. User endpoints

### 4.1 **NEW** Update notification settings: `PATCH /user/notification-settings` (Item 5)
Auth: `Bearer` (USER / ADMIN / SUPER_ADMIN)

Send **only the keys you want to change**. Other settings stay as they are.
```json
{ "matches": false, "email_notifications": true }
```
Accepted keys (all booleans):

| Key | Meaning | Alias also accepted |
|---|---|---|
| `all_notifications` | Master push toggle | `push_notifications` |
| `matches` | Match alerts | `match_alerts` |
| `messages` | Chat messages | none |
| `events` | Event updates | none |
| `offer_and_updates` | Offers & updates | none |
| `email_notifications` | Email notifications (new key) | none |

Response 200: the full updated settings object
```json
{
  "success": true,
  "message": "Notification settings updated successfully",
  "data": {
    "all_notifications": true,
    "matches": false,
    "messages": true,
    "events": true,
    "offer_and_updates": true,
    "email_notifications": true
  }
}
```
- Aliases are stored under the real key: `push_notifications` → `all_notifications`, `match_alerts` → `matches`. **Read back the real keys** from `data` or `GET /user/profile` → `notifications_settings`.
- `email_notifications` is missing for users who have never set it. Treat a missing value as `true`.
- Errors: 400 `"At least one notification setting is required"`, or a non-boolean value.

---

### 4.2 **NEW** Delete account: `DELETE /user/profile` (or `DELETE /user`) (Item 7)
Auth: `Bearer` (USER)

Body (optional):
```json
{ "password": "Password123" }
```
If `password` is sent, it must be correct (400 `"Password is incorrect!"`). If it's left out, the account is deleted without a password check. **Recommended:** ask for the password on DeleteAccountScreen and send it.

Response 200:
```json
{ "success": true, "message": "Account deleted successfully", "data": null }
```

What the server does:
- Marks the account as deleted and **anonymizes** it: name becomes "Deleted User", photos, bio, contact, location, interests and languages are cleared, and the email is replaced.
- The original email is freed, so the person can **register again** with it later.
- Removes friendships, match actions/connection requests and event joins (attendee counts are lowered).
- Marks the user's trips and their own events as deleted.
- Uploaded photos are deleted from the server.

**App action:** On 200, **delete the stored token immediately** and go to the welcome/login screen. The server doesn't revoke JWTs, so the old token still passes the auth check until it expires. The app must never reuse it. Logging in with the old email afterwards returns `"User doesn't exist!"`.

> ⚠️ This does **not** cancel an active Stripe subscription yet. If the user has an active subscription, warn them to cancel it first. (Backend follow-up pending.)

---

### 4.3 Match action: `POST /user/match-action/:id` (Item 15, **response changed**)
Auth: `Bearer` (USER). `:id` is the user being swiped on.

Request (unchanged):
```json
{ "type": "Connect" }
```
or `"Pass"`.

**Response now includes `data`:**

Not a match yet (Pass, or Connect where the other user hasn't connected):
```json
{
  "success": true,
  "message": "Match action created successfully",
  "data": {
    "is_match": false,
    "chat_id": null,
    "match_action": { "_id": "674...", "type": "Connect", "status": "pending" },
    "matched_user": null
  }
}
```
Mutual match (the other user had already sent "Connect" to you):
```json
{
  "success": true,
  "message": "It's a match!",
  "data": {
    "is_match": true,
    "chat_id": "6750...",
    "match_action": { "_id": "674...", "type": "Connect", "status": "accepted" },
    "matched_user": { "_id": "6741...", "name": "Sara", "image": "/image/abc.png" }
  }
}
```
- On a mutual match the server automatically creates (or reuses) the 1-to-1 **chat** and makes both users **friends**.
- **App action:** If `data.is_match == true`, show the "It's a Match!" dialog using `matched_user`. Its "Send message" button can open the chat directly with `chat_id`.

New errors:
| Case | Status | Message |
|---|---|---|
| Swiping on yourself | 400 | `"You can't match with yourself!"` |
| Target user missing or deleted | 404 | `"User doesn't exist!"` |
| Already acted on this user | 400 | `"Match action already exist!"` (unchanged) |
| Invalid id | 400 | `"Invalid id"` |

---

### 4.4 **NEW** Friends list: `GET /user/friends` (Item 17)
Auth: `Bearer` (USER). Query: `?page=1&limit=10`

```json
{
  "success": true,
  "message": "Friends retrieved successfully",
  "pagination": { "total": 3, "limit": 10, "page": 1, "totalPage": 1 },
  "data": [
    {
      "_id": "<friendshipId>",
      "friend": {
        "_id": "<userId>",
        "name": "Sara",
        "image": "/image/abc.png",
        "age": 27,
        "city": "Lisbon",
        "country": "Portugal"
      },
      "createdAt": "2026-11-20T10:00:00.000Z"
    }
  ]
}
```
Use `friend._id` to open the profile (`GET /user/details/:id`) or start a chat (`POST /chat/:id`). Friends are created by a mutual match or an accepted connection request.

---

### 4.5 **NEW** Blocked members: `GET /user/blocked-members` (Item 17)
Auth: `Bearer` (USER). Query: `?page=1&limit=10`

```json
{
  "success": true,
  "message": "Blocked members retrieved successfully",
  "pagination": { "total": 1, "limit": 10, "page": 1, "totalPage": 1 },
  "data": [
    {
      "_id": "<blockId>",
      "blocked": {
        "_id": "<userId>",
        "name": "John",
        "image": "/image/x.png",
        "age": 30,
        "city": "Dhaka",
        "country": "Bangladesh"
      },
      "chatId": "<chatId>",
      "createdAt": "2026-11-21T09:00:00.000Z"
    }
  ]
}
```

---

### 4.6 **NEW** Block / Unblock user (toggle): `POST /user/block/:id` (Item 17)
Auth: `Bearer` (USER). `:id` is the user to block or unblock. No body.

The **same endpoint toggles**: call it once to block, call it again to unblock.
```json
{ "success": true, "message": "User blocked successfully", "data": { "is_blocked": true } }
{ "success": true, "message": "User unblocked successfully", "data": { "is_blocked": false } }
```
- Blocks are stored per chat, so a chat between the two users is created automatically if none exists. Chat endpoints (`GET /chat`, `GET /chat/:id`) already return `is_blocked` and `is_blocked_by_you` for that chat.
- Errors: 400 `"You can't block yourself!"`, 404 `"User doesn't exist!"`, 400 `"Invalid id"`.
- **App action:** Update the button state from `data.is_blocked`. On the Blocked Members screen, "Unblock" calls this endpoint with `blocked._id`.

> Note: blocked users are **not yet hidden** from `GET /user/match-users` / discovery (backend follow-up).

---

## 5. Trip endpoints

### 5.1 Edit trip: `PATCH /trip/:id` (new alias) / `PUT /trip/:id` (Item 6)
Auth: `Bearer` (USER). Both methods behave **exactly the same**.

`multipart/form-data` (if a new cover image is sent) or JSON. All fields are optional:
| Field | Type |
|---|---|
| `name` | string |
| `description` | string |
| `start_date`, `end_date` | ISO date string |
| `country`, `city` | string |
| `travel_type`, `looking_for` | string[] |
| `is_public` | boolean |
| `image` | file (replaces `cover_image`) |

> The trip model uses **`name`**, not `title`, and **`cover_image`** (upload it as the `image` file field).

New behaviour:
| Case | Status | Message |
|---|---|---|
| Not the trip owner | **403** | `"You don't have permission to modify this trip"` |
| Trip not found or deleted | 404 | `"Trip not found"` |
| `start_date` > `end_date` (after merging with the saved values) | 400 | `"Start date cannot be after end date"` |
| Invalid id | 400 | `"Invalid trip id"` |

- Changing `city`/`country` now updates the trip's map location, so it appears correctly in discovery.
- `user` and `status` in the body are ignored.

Response 200: `{ "success": true, "message": "Trip updated successfully", "data": { ...trip } }`

### 5.2 Delete trip: `DELETE /trip/:id`
Now **owner only** (403 otherwise; 404 if missing).

---

## 6. Event endpoints

### 6.1 **NEW** Leave event: `POST /event/leave/:id` (Item 16)
Auth: `Bearer` (USER). No body.
```json
{ "success": true, "message": "Event left successfully", "data": { "event": "<eventId>", "is_joined": false } }
```
- `total_joined` on the event goes down by 1.
- Errors: 404 `"Event not found"`, 400 `"You haven't joined this event"`, 400 invalid id.
- **App action:** After success, flip the button back to "Join" and re-fetch the event (or lower the count locally). The user can join again with `POST /event/join/:id`.

### 6.2 Edit / delete event: `PATCH /event/:id`, `DELETE /event/:id`
Now **only the event author** can do this:
- 403 `"You don't have permission to modify this event"`
- 404 `"Event not found"` (also for already-deleted events)
- `author` and `total_joined` in the body are ignored.

### 6.3 Event field names (Items 13 & 14): **NOT changed**
The event model still uses these keys:
```json
{
  "title": "...",
  "category": "...",
  "about": "description text",
  "date": "2026-12-01T00:00:00.000Z",
  "startTime": "18:00",
  "endTime": "21:00",
  "city": "...",
  "country": "..."
}
```
**App action:** Map `about` ↔ `description` and `startTime`/`endTime` in the Flutter model (e.g. `@JsonKey(name: 'about')`). The rename was postponed because it would break the admin panel and existing data. If we do it later, it will be a coordinated change with a migration.

---

## 7. Notifications (Item 9): no change
These were already live:
| Method | Path | Purpose |
|---|---|---|
| GET | `/notification` | List my notifications |
| PATCH | `/notification` | Mark all as read |
| PATCH | `/notification/:id` | Mark one as read |

If the app got 404 here, check the base URL/port. The routes are mounted.

---

## 8. Integration checklist (mobile)

**Must change (breaking):**
- [ ] HTTP interceptor: every **401** → clear token → Login (covers malformed, expired and wrong-format tokens).
- [ ] Login & register: detect unverified with **`403` + `code == "ACCOUNT_NOT_VERIFIED"`** (not 400 / `success:true`).
- [ ] Register: handle **409** "Email already exists".
- [ ] Onboarding: handle **403** "already completed" / "verify your email first"; use `PATCH /user/profile` for later edits.
- [ ] Trip & event edit/delete: show these actions only to the owner/author, and handle **403**.

**New features to wire up:**
- [ ] OTP screen: "Resend code" → `POST /auth/resend-otp` (30s cooldown, handle 429).
- [ ] Notification Settings screen → `PATCH /user/notification-settings` (send only changed keys).
- [ ] Edit Trip → `PATCH /trip/:id`.
- [ ] DeleteAccountScreen → `DELETE /user/profile` (send `password`) → clear session.
- [ ] Swipe: read `data.is_match`, show the match dialog, open chat via `data.chat_id`.
- [ ] Event details: "Leave event" → `POST /event/leave/:id`.
- [ ] Friends screen → `GET /user/friends`.
- [ ] Blocked Members screen → `GET /user/blocked-members`; Block/Unblock → `POST /user/block/:id`.

**Optional cleanups:**
- [ ] Reset password: send `Authorization: Bearer <resetToken>` like every other endpoint.
- [ ] Remove email lowercasing workarounds (the server now handles this).
- [ ] OTP can be sent as a string; `otp` key is also accepted.

---

## 9. Known gaps / backend follow-ups (not done yet)
| Area | Gap |
|---|---|
| `PATCH /user/profile` | `location_visibility` is currently **required** when sending `data`. Sending a partial `notifications_settings` there resets the missing keys to `true`. **Use the new `PATCH /user/notification-settings` for notification toggles.** |
| Account deletion | Does not cancel an active Stripe subscription. Existing JWTs aren't revoked (they stay valid until they expire). |
| Discovery | Blocked users are not yet excluded from `GET /user/match-users`. |
| Onboarding | Works without a token (by design for signup). It's locked to verified accounts that haven't onboarded yet. Fully securing it needs verify-email to return a token, which would be a coordinated app change. |
| Events | `about` / `startTime` / `endTime` naming kept as-is (see 6.3). |
