# Seluna app: women-only identity verification (Veriff)

You are working in the **Seluna Flutter app** (a travel community for women). The backend now requires every app user to pass identity verification through **Veriff** before she can use the app. Veriff checks a government ID and a selfie. Access is granted only if the person is **18 or older** and the ID says **female**.

Your job is to make the app match the backend contract below.

**Audit first, then change.** Search the codebase for anything already related to this: verification, Veriff, identity, badge, gender, 403 handling, login response parsing.
- If a piece exists and matches this contract, leave it alone.
- If it exists but is wrong (wrong endpoint, field name, status value, colour or copy), fix it.
- If it's missing, build it.

Follow the app's existing architecture, state management, routing, API client and folder structure. Don't add a second HTTP client or state library. When you finish, list what you found, what you fixed and what you added.

---

## 1. API contract (use exactly these paths and fields)

Base URL: the app's existing API base (ends in `/api/v1`). Every endpoint below needs `Authorization: Bearer <accessToken>`.

**Success envelope:** `{ "success": true, "message": "…", "data": … }`
**Error envelope:** `{ "success": false, "code": "…", "message": "…", "errorMessages": [ … ], …extra fields }`

### 1.1 Login and refresh-token responses: new fields on `data.user`

```json
{
  "accessToken": "…",
  "refreshToken": "…",
  "role": "USER",
  "user": {
    "_id": "…", "name": "…", "email": "…", "role": "USER",
    "verified": true,
    "onboardingComplete": true,
    "profileImage": "…",
    "identityVerified": false,
    "verificationStatus": "none",
    "verificationRequired": true
  }
}
```

- `verified` means the **email** is verified (OTP). That's a different thing from identity verification. Don't mix them up.
- `verificationRequired: true` means: after login (and after onboarding, if it isn't complete), send the user to the **Verify identity** screen instead of the home screen.

### 1.2 Verification endpoints

| Method | Path | Body | `data` |
|---|---|---|---|
| GET | `/verification/status` | none | status object (below) |
| POST | `/verification/session` | `{ "returnUrl"?: "https://…" }` (optional, http/https only) | `{ "url": "https://…veriff…", "session_id": "…" }` |
| POST | `/verification/manual-review` | none | status object |

Status object:

```json
{
  "verified": false,
  "identity_verified": false,
  "age_verified": false,
  "verification_status": "declined",
  "verification_decline_reason": "gender_not_eligible",
  "verification_provider": "Veriff",
  "verified_at": null,
  "can_retry": true,
  "can_request_manual_review": false
}
```

`verification_status` values: `none`, `pending`, `approved`, `declined`, `expired`, `abandoned`, `resubmission_requested`, `review`, `manual_review_requested`.

`verification_decline_reason` values: `null`, `veriff_declined`, `under_age`, `gender_not_eligible`.

Errors to handle:

| HTTP | `code` | When | App behaviour |
|---|---|---|---|
| 409 | `IDENTITY_ALREADY_VERIFIED` | session requested while already verified | refresh the status, show the verified state |
| 400 / 403 | `MANUAL_REVIEW_NOT_ALLOWED` | manual review not available (403 for a women-only decline) | hide the button, show the message |
| 502 / 503 | `UPSTREAM_ERROR` | Veriff is down or not configured | "Couldn't start verification. Please try again." with a retry |

### 1.3 The global gate: `403 IDENTITY_NOT_VERIFIED`

Until the user is verified, **every** endpoint returns this error, except auth, `/verification/*`, `GET/PATCH/DELETE /user/profile`, `DELETE /user` and `/notification*`:

```json
{
  "success": false,
  "code": "IDENTITY_NOT_VERIFIED",
  "message": "Please verify your identity to use Seluna.",
  "suggestRoute": "/api/v1/verification/session",
  "verification_status": "none"
}
```

Handle it **once, centrally**, in the API client or interceptor layer, not per screen. On this code:
- Navigate to the Verify identity screen. Replace the stack so the user can't go back into gated screens.
- Never show it as a generic error toast.
- Don't log the user out.

### 1.4 Other changes

- **Verified badge:** public user objects now include `identity_verified` (boolean). This applies to match users, `GET /user/details/:id`, recent travelers, friends and blocked members. Show a small bronze verified-badge icon next to the name when it's `true`, on swipe/match cards, profile details, traveler lists and friends lists. On the user's own profile, show it when `identity_verified && age_verified`.
- **Gender:** `PATCH /user/profile` now accepts only `gender: "female"`. Any other value returns `400 VALIDATION_ERROR` "Seluna is for women only". Remove the male, non-binary and other options from any gender picker. Either drop the picker or show "Woman" as a fixed, read-only value. Never send another value.
- **Notifications:** the backend sends in-app notifications with `data.kind = "identity_verification"` when a decision arrives. When one arrives (socket `get-notification::<userId>` or the list), re-fetch `GET /verification/status` and update the UI. If the user is now verified, move her to home.

---

## 2. Verify identity flow

### 2.1 Screen: "Verify your identity"

Content depends on `verification_status` and `verification_decline_reason`:

| State | Title / message | Primary button | Secondary |
|---|---|---|---|
| `none` | "Verify your identity" / "Seluna is a community for women. Confirm you're 18+ with a government ID and a selfie. Powered by Veriff." | **Verify identity** | none |
| `pending` | "Verification in progress, continue when you're ready." | **Continue verification** | **Check status** |
| `review`, `manual_review_requested` | "Your verification is under review. We'll notify you." | **Check status** | none |
| `expired` / `abandoned` | "Verification expired / was not finished. Please try again." | **Try again** | **Request manual review** (only if `can_request_manual_review`) |
| `resubmission_requested` | "Please resubmit your verification to continue." | **Resubmit** | **Request manual review** (if allowed) |
| `declined` + `veriff_declined` | "We couldn't verify your ID. You can try again or request a manual review." | **Try again** | **Request manual review** (if allowed) |
| `declined` + `under_age` | "Seluna is for members aged 18 and over." | none | **Contact support** (if the app has it) |
| `declined` + `gender_not_eligible` | "Seluna is a community for women only, so we couldn't verify this account." | none | **Delete account** (`DELETE /user/profile`, existing flow) |
| `approved` | redirect to home | none | none |

Always include a **Log out** text button on this screen. Explain in one line, as small muted text, that **no ID or selfie images are stored by Seluna**.

### 2.2 Starting and returning

1. Tap the primary button: `POST /verification/session` and show a loading state on the button.
2. Open `data.url`:
   - If the project already uses the official Veriff Flutter SDK, pass it the session URL.
   - Otherwise open it in an in-app browser (`url_launcher` with `LaunchMode.inAppBrowserView`, or the existing webview helper). It needs camera access, so make sure camera permission strings exist in iOS `Info.plist` (`NSCameraUsageDescription`) and in the Android manifest.
3. When the user comes back (browser closed, or the app resumes via `AppLifecycleState.resumed`), call `GET /verification/status`.
   - If the status is still `pending`, poll every 5 seconds for up to 60 seconds, showing "Checking your verification…".
   - After that, stop and show the pending state with a **Check status** button. The decision webhook can take a few minutes.
4. On `approved`: show a short success state ("You're verified ✨"), refresh the stored user (`identityVerified = true`, `verificationRequired = false`) and go to home.

Also show the same verification card on the user's own Profile screen for unverified users (compact version), and in profile setup if it exists.

---

## 3. Theme: match the Seluna design exactly

Check the app's existing theme (`ThemeData`, colour constants, `AppColors` or similar) **first**, and use those tokens. If the theme is missing any of these values, or uses different ones (for example a default Material blue or purple, or an old green `#277E16`), add or fix them. Don't hard-code hex values in widgets.

| Token | Hex | Use |
|---|---|---|
| bg | `#0E0A08` | page background |
| bg gradient | radial: `#2A1E16` → `#120D0A` → `#0B0807` | screen background (top centre glow) |
| surface | `#17110D` | cards |
| surface2 | `#1F1712` | inputs, inner boxes |
| surface3 | `#2A2019` | chips, icon badges |
| border | `#33271F` | card borders |
| borderStrong | `#4A392C` | emphasised borders |
| primary (bronze) | `#C9A27E` | accents, links, badge icon |
| primaryLight (champagne) | `#E2C4A3` | highlights |
| primaryDark | `#9A7456` | pressed states |
| primary gradient | vertical `#D8B593` → `#B08866` | primary buttons |
| onPrimary | `#1A120C` | text on primary buttons |
| text (cream) | `#F4ECE3` | headings |
| textMuted | `#A8988A` | body / secondary |
| textSubtle | `#6E6156` | captions |
| success | `#7BC59A` | approved state |
| warning | `#E6B85C` | pending / review states |
| danger | `#E07A6B` | declined states, delete |
| info | `#8FB3D9` | info |

- **Font:** Plus Jakarta Sans (400/500/600/700). Title 24/700, section 18/600, body 14/400, caption 12/500 muted.
- **Radius:** inputs and buttons 14, cards 20, small 10.
- **Primary button:** bronze gradient, `onPrimary` text, weight 600, height 48, radius 14.
- **Secondary button:** `surface2` background, 1px `border`, cream text.
- **Danger button:** transparent with a `danger` border and text.
- **Cards:** `surface`, 1px `border`, radius 20, soft bronze glow shadow (`#C9A27E` at about 18% opacity, blur 40, y 10).
- **Verify screen icon:** shield icon inside a 56px rounded-square `surface3` badge with a `borderStrong` border, icon in `primary`. Use the crescent-moon brand mark at the top if the app has it.
- **Status pills:** 12px text, background tinted at 15% opacity with solid text. Approved = success, pending/review = warning, declined/expired/abandoned = danger.
- **Verified badge:** `primary` (bronze) check-badge icon, 16–18px.
- Everything is dark. No white backgrounds, no default Material colours anywhere in this flow.

---

## 4. Acceptance checklist

- [ ] Login with an unverified account lands on Verify identity (after onboarding if needed), never on home.
- [ ] Any gated call returning `403 IDENTITY_NOT_VERIFIED` redirects to Verify identity from anywhere in the app, without an error toast or a logout.
- [ ] Verify → Veriff → back to the app → status polling → approved goes to home with no restart needed.
- [ ] Every status and decline reason in §2.1 shows the right copy and buttons. Manual review shows only when `can_request_manual_review` is true.
- [ ] `gender_not_eligible` shows the women-only message with no retry or review button.
- [ ] A notification with `data.kind = "identity_verification"` refreshes the status live.
- [ ] Gender picker offers only "Woman", or is removed. The app never sends another value.
- [ ] Verified badge appears wherever `identity_verified` is true.
- [ ] Email verification (`verified`, OTP) still works exactly as before.
- [ ] Every new or changed screen uses the theme tokens above. No hard-coded colours, no Material blue or purple.
- [ ] Camera permissions are declared for iOS and Android.
- [ ] The app builds and analyses cleanly (`flutter analyze`), and existing tests pass. Add widget tests for the Verify screen states and a unit test for the 403 interceptor.

Finish with a short report: what was already correct, what you fixed, what you added, and anything you couldn't do and why.
