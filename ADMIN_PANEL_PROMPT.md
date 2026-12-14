# Build the Seluna Admin Panel

You are building a complete, production-ready **admin dashboard web app** for **Seluna**, a travel community app for women. Admins use it to watch the platform, moderate users, trips and events, and manage deals, plans, subscriptions and notifications. The backend already exists. Use only the endpoints listed below, with the exact paths, field names and response shapes given. Don't invent endpoints or fields.

Build every page completely, with real API calls, loading states, empty states, error toasts and confirmation dialogs. No placeholders, mock data or TODOs.

---

## 1. Tech stack

- **React 18 + Vite + TypeScript**
- **Ant Design v5** (`antd`) for all UI components: Layout, Menu, Table, Form, Modal, Drawer, Card, Statistic, Tag, Badge, Avatar, Dropdown, Tabs, Upload, Select, DatePicker, Image (preview), Popconfirm, Skeleton, Empty, `message` and `notification`. Use `@ant-design/icons` for icons.
  - Theme antd globally through **`ConfigProvider`** with `theme.darkAlgorithm` and the tokens from §2 (`colorPrimary: '#C9A27E'`, `colorBgBase: '#0E0A08'`, `colorBgContainer: '#17110D'`, `colorBgElevated: '#1F1712'`, `colorBorder: '#33271F'`, `colorText: '#F4ECE3'`, `colorTextSecondary: '#A8988A'`, `colorSuccess: '#7BC59A'`, `colorWarning: '#E6B85C'`, `colorError: '#E07A6B'`, `colorInfo: '#8FB3D9'`, `borderRadius: 14`, `fontFamily: 'Plus Jakarta Sans, sans-serif'`), plus per-component tokens for `Layout`, `Menu`, `Table`, `Button`, `Input` and `Card` so nothing shows antd's default blue
  - Make the primary `Button` use the bronze gradient (`--primary-gradient`) with dark text through a custom class or `ConfigProvider` component token
- **Tailwind CSS** for layout, spacing and custom styling, with the §2 tokens as CSS variables in `tailwind.config`. Set `corePlugins.preflight: false` so Tailwind doesn't reset antd styles, and use `@layer` plus antd's `StyleProvider` (`hashPriority="high"`) so the two don't fight
- **Redux Toolkit + RTK Query** for all server state:
  - One `baseApi` built with `createApi` and `fetchBaseQuery({ baseUrl: VITE_API_BASE_URL, prepareHeaders })`. `prepareHeaders` reads the token from the Redux `auth` slice and sets `Authorization: Bearer <token>`
  - Wrap it in a `baseQueryWithLogout` that, on a `401`, dispatches `logout()` and redirects to `/login`
  - Split endpoints with `baseApi.injectEndpoints` into one file per resource: `authApi`, `dashboardApi`, `usersApi`, `tripsApi`, `eventsApi`, `dealsApi`, `plansApi`, `subscriptionsApi`, `notificationsApi`, `adminsApi`, `legalApi`
  - Use `tagTypes` (`Overview`, `User`, `Trip`, `Event`, `Deal`, `Plan`, `Subscription`, `Notification`, `Broadcast`, `Admin`, `Profile`, `Legal`) with `providesTags` and `invalidatesTags` so lists and the dashboard refresh after every mutation
  - Use `transformResponse` to unwrap the envelope (return `{ data, pagination }` for lists and `data` for single items) and `transformErrorResponse` to return `{ message, errorMessages }`
  - Multipart endpoints (deals, admin profile) send `FormData` as the `body`
- **Redux store:** `auth` slice (`token`, `role`, `user`) persisted to localStorage, and a `notification` slice for the live unread count
- **React Router v6** with a protected layout that checks `auth.token` and `role`
- **antd `Form`** with `rules` for every form validation (no other form library)
- **Recharts** for charts, styled with the §2 chart palette
- **socket.io-client** for real-time admin notifications
- **dayjs** for dates (the same library antd uses)
- Env vars: `VITE_API_BASE_URL` (e.g. `http://10.10.26.164:5002/api/v1`) and `VITE_SERVER_URL` (e.g. `http://10.10.26.164:5002`, used for files and sockets)

---

## 2. Design system (match the Seluna mobile app)

The app is **dark, warm and premium**: near-black brown backgrounds, soft bronze/champagne gradients, cream text, generous rounding and a subtle glow. The logo is a thin **crescent moon icon + "SELUNA"** wordmark in bronze with wide letter spacing.

### Color tokens

```css
:root {
  --bg:            #0E0A08;  /* page background, near-black brown */
  --bg-gradient:   radial-gradient(120% 80% at 50% 0%, #2A1E16 0%, #120D0A 55%, #0B0807 100%);
  --surface:       #17110D;  /* cards, sidebar */
  --surface-2:     #1F1712;  /* inputs, table header, hover rows */
  --surface-3:     #2A2019;  /* active nav item, chips */
  --border:        #33271F;
  --border-strong: #4A392C;

  --primary:       #C9A27E;  /* bronze, main accent */
  --primary-light: #E2C4A3;  /* champagne */
  --primary-dark:  #9A7456;
  --primary-gradient: linear-gradient(180deg, #D8B593 0%, #B08866 100%); /* "Sign in" button */
  --on-primary:    #1A120C;  /* text on bronze buttons */

  --text:          #F4ECE3;  /* headings, cream */
  --text-muted:    #A8988A;  /* secondary text */
  --text-subtle:   #6E6156;  /* placeholders, captions */

  --success:       #7BC59A;
  --warning:       #E6B85C;
  --danger:        #E07A6B;
  --info:          #8FB3D9;

  --radius-sm: 10px;
  --radius:    14px;  /* inputs and buttons */
  --radius-lg: 20px;  /* cards */
  --shadow-glow: 0 0 0 1px rgba(201,162,126,.08), 0 10px 40px -12px rgba(201,162,126,.18);
}
```

Chart palette, in order: `#C9A27E`, `#E2C4A3`, `#8C6A50`, `#7BC59A`, `#8FB3D9`, `#E6B85C`.

### Typography
- Font: **Plus Jakarta Sans** (Google Fonts), weights 400/500/600/700
- Page title 24/700, section title 18/600, body 14/400, caption 12/500 in `--text-muted`
- The wordmark "SELUNA" uses 600 weight with `letter-spacing: .18em`, colored `--primary`

### Components
- **Primary button:** `--primary-gradient` background, `--on-primary` text, 600 weight, radius `--radius`, height 44px, slight inner highlight, hover brightness 1.05
- **Secondary button:** `--surface-2` background, 1px `--border`, cream text (like the "Continue with Google" button)
- **Danger button:** transparent with `--danger` border and text; solid `--danger` inside confirm dialogs
- **Inputs:** `--surface-2` background, 1px `--border`, radius `--radius`, leading `@ant-design/icons` prefix icon in `--text-muted` (like the Mail and Lock icons on the app login), focus ring `--primary` at 40% opacity
- **Cards:** `--surface`, 1px `--border`, radius `--radius-lg`, `--shadow-glow`, padding 20–24px
- **Status badges** (pill, 12px, tinted background at 15% opacity + solid text): active = success, suspended / deleted / cancelled = danger, pending / inactive = warning, expired = muted, completed = info
- **Tables:** header row `--surface-2` with uppercase 11px muted labels; rows separated by `--border`; hover `--surface-2`; avatar + name + email stacked in the first column
- **Sidebar:** 260px, `--surface`, logo at top, nav items with icon + label, active item `--surface-3` with a 3px bronze left bar and bronze icon. Collapses to icons under 1024px; becomes a drawer on mobile.
- **Topbar:** page title + breadcrumb on the left; notification bell with unread count badge (bronze) and admin avatar menu (Profile, Change password, Logout) on the right
- Body background uses `--bg-gradient` with a soft blurred bronze glow in the top-left corner (like the splash screen)
- Fully responsive. Mobile uses card lists instead of wide tables.

### Login page
Copy the mobile **Sign In** screen: a centered card on the dark gradient with a small rounded-square bronze moon logo badge, the title **"Welcome back"**, the subtitle **"Sign in to manage the Seluna community."**, Email and Password inputs with icons and a show/hide eye toggle, a right-aligned **"Forgot Password?"** link in `--primary`, and a full-width gradient **"Sign in"** button. No Google button and no sign-up link.

---

## 3. API contract

**Base URL:** `VITE_API_BASE_URL` (ends in `/api/v1`). Every endpoint below is relative to it.
**Auth header:** `Authorization: Bearer <accessToken>` for every endpoint except the auth ones.

**Success envelope:**
```json
{ "success": true, "message": "…", "pagination": { "total": 42, "limit": 10, "page": 1, "totalPage": 5 }, "data": … }
```
`pagination` is present only on list endpoints.

**Error envelope:**
```json
{ "success": false, "message": "…", "errorMessages": [{ "path": "email", "message": "…" }] }
```
Show `message` with antd `message.error()` and map `errorMessages[].path` to form fields with `form.setFields()`.

**Common list query params:** `page`, `limit` (default 10), `searchTerm`, `sort` (e.g. `-createdAt`, `price`). Any other model field can be passed as an exact-match filter (e.g. `status=active`).

**Files:** image fields hold relative paths like `/image/abc-1716.jpg`. Render them as `${VITE_SERVER_URL}/files${path}`. If a value already starts with `http`, use it as is (the default avatar is an absolute URL). Write a `fileUrl(path)` helper.

**Money:** `price` values are in **USD** (plain numbers like `9.99`, not cents).

### 3.1 Auth

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/login` | `{ email, password }` | `data: { accessToken, role }`. **Allow only `role` = `ADMIN` or `SUPER_ADMIN`.** Otherwise show "This account has no admin access" and don't store the token. Store the token in localStorage. |
| POST | `/auth/forget-password` | `{ email }` | Sends a 4-digit OTP by email |
| POST | `/auth/verify-email` | `{ email, oneTimeCode: number }` | `oneTimeCode` must be a **number**. `data` is a **reset token string** |
| POST | `/auth/reset-password` | `{ newPassword, confirmPassword }` | Send the reset token as the raw `Authorization` header (**no "Bearer"**) |
| GET | `/admin/profile` | – | `{ _id, name, email, contact, image, role, status, createdAt }` |
| PATCH | `/admin/profile` | multipart: `image` (file, optional), `data` = JSON string `{ name?, contact? }` | Returns the updated profile |
| POST | `/admin/change-password` | `{ currentPassword, newPassword, confirmPassword }` | min 8 chars |

Forgot-password flow pages: **Email → OTP (4 boxes, 3-minute countdown, resend calls forget-password again) → New password → back to Login.**

### 3.2 Dashboard

**GET `/admin/overview`** returns:
```json
{
  "users": { "total": 1200, "active": 1100, "suspended": 12, "unverified": 88, "new_this_month": 140, "growth_percent": 12.5 },
  "trips": { "total": 530, "active": 410 },
  "events": { "total": 220, "upcoming": 35 },
  "subscriptions": { "active": 310 },
  "revenue": { "currency": "usd", "total": 15430.5, "total_payments": 820, "this_month": 2100, "growth_percent": -3.2 },
  "deals": { "active": 18 },
  "plans": { "active": 3 },
  "recent_users": [ { "_id": "…", "name": "…", "email": "…", "image": "…", "city": "…", "country": "…", "status": "active", "verified": true, "is_suspended": false, "createdAt": "…" } ],
  "recent_payments": [ { "_id": "…", "name": "Premium", "price": 9.99, "status": "active", "startDate": "…", "endDate": "…", "createdAt": "…", "user": { "_id": "…", "name": "…", "email": "…", "image": "…" }, "plan": { "_id": "…", "name": "…", "category": "month", "duration": 1 } } ]
}
```

**GET `/admin/statistics?year=2026`** returns:
```json
{
  "year": 2026,
  "users":   [ { "month": "Jan", "count": 40 }, … 12 items ],
  "trips":   [ { "month": "Jan", "count": 12 }, … ],
  "events":  [ { "month": "Jan", "count": 5 }, … ],
  "revenue": [ { "month": "Jan", "revenue": 499.5, "subscriptions": 50 }, … ],
  "plan_distribution": [ { "plan": "<planId>", "name": "Premium", "count": 120, "revenue": 1198.8 } ]
}
```

**Dashboard page layout:**
1. Row of 4 KPI cards: Total Users (with `growth_percent` vs last month, green up arrow or red down arrow), Total Revenue (`$` formatted, with this month's revenue + growth), Active Subscribers, Active Trips. A second row of smaller cards: Upcoming Events, Suspended Users, Active Deals, Active Plans.
2. **Revenue chart**: bronze area chart with gradient fill, plus subscriptions as a bar or line on a second axis. Year selector (current year and the 4 before it).
3. **User growth**: bar chart of new users per month. Next to it, a **donut chart** of `plan_distribution`.
4. **Trips vs Events**: two-line chart per month.
5. Two tables: **Recent users** (avatar, name, email, location, status, joined) and **Recent payments** (user, plan, amount, date, status). Each has a "View all" link.

### 3.3 Users

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/users?page&limit&searchTerm&status=active\|suspended&verified=true\|false&sort` | `searchTerm` matches name, email, contact, city and country. Items: user fields + `is_suspended` + `subscription` (`{ name, price, status, startDate, endDate }` or null) |
| GET | `/admin/users/:id` | `{ user, stats: { trips, events_created, events_joined, friends }, recent_trips[], recent_events[], subscription_history[] }` |
| PATCH | `/admin/users/:id/status` | `{ status: "active" \| "suspended", reason? }` |

User fields: `name, email, contact, image, gallery[], bio, age, date_of_birth, city, country, interests[], languages[], status, is_suspended, verified, is_onboarding_completed, createdAt`.

**Users page:** a debounced (400ms) search bar, a status filter (All / Active / Suspended) and a verified filter. Table columns: User (avatar + name + email), Location, Age, Plan (badge or "Free"), Verified, Status, Joined, Actions. The actions menu has **View**, and **Suspend** or **Activate**. Suspend opens a confirm dialog with an optional reason textarea. Paginate with page size 10/20/50.

**User details page (or a wide side sheet):** a header with avatar, name, email, contact, status badge and a Suspend/Activate button. Then 4 stat tiles (Trips, Events created, Events joined, Friends), profile info (bio, age, location, interests and languages as chips, gallery grid with a lightbox), tabs for **Trips**, **Events** and **Subscription history**, and a "View all trips by this user" link to `/trips?user=<id>`.

### 3.4 Trips

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/trips?page&limit&searchTerm&status&is_public&user=<userId>&sort` | `searchTerm` matches trip name, description, city and country, **and the owner's name or email** |
| GET | `/admin/trips/:id` | Trip with the full `user` populated |
| DELETE | `/admin/trips/:id` | Body `{ reason? }`. **Permanent.** The owner gets a notification |

Trip fields: `name, description, cover_image, status (pending|active|deleted|completed), is_public, city, country, start_date, end_date, travel_type[], looking_for[], createdAt, user { _id, name, email, image, contact, city, country, status, verified }`.

**Trips page:** search, a status filter, a Public/Private filter and a table/grid toggle. The grid shows cards with the cover image, destination, dates and an owner avatar chip. Table columns: Cover thumbnail, Trip name, Destination (city, country), Dates, Owner (avatar + name + email, clicking opens the user details), Visibility, Status, Created, Actions (**View**, **Delete**). The view drawer shows all trip info plus an owner card. Delete opens a confirm dialog with an optional reason, then invalidates the list.

### 3.5 Events

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/events?page&limit&searchTerm&status&category&is_paid&author=<userId>&sort` | Search also matches the author's name or email |
| GET | `/admin/events/:id` | Event with `author` populated |
| GET | `/admin/events/:id/members?page&limit` | Items: `{ _id, createdAt, user: { _id, name, email, image, city, country, status } }` |
| DELETE | `/admin/events/:id` | Body `{ reason? }`. Sets status to `deleted`. The author and all joined members get a notification |

Event fields: `title, category, about, date, startTime, endTime, city, country, max_joiners, total_joined, languages[], cover_image, min_age, max_age (number or "any"), is_paid, open_to_join, status (pending|active|deleted|completed), author {…}, createdAt`.

**Events page:** same pattern as Trips. Columns: Cover, Title, Category, Date & time, Location, Joined (`total_joined / max_joiners` with a small progress bar), Paid/Free, Host (avatar + name + email), Status, Actions. The details drawer has an info section and a **Members** tab with a paginated list.

### 3.6 Deals (existing endpoints)

| Method | Path | Body |
|---|---|---|
| GET | `/deal?page&limit&searchTerm&sort` | – |
| GET | `/deal/:id` | – |
| POST | `/deal` | **multipart/form-data**: `image` (file, required), `title`, `description`, `ref_url`, `address`, `discount_percent` (0–100, optional), `coupon_code` (optional) |
| PATCH | `/deal/:id` | multipart, every field optional, `image` optional |
| DELETE | `/deal/:id` | Soft delete |

Deal fields: `_id, title, description, ref_url, image, address, location, discount_percent, coupon_code, status, createdAt`.

**Deals page:** a card grid (image, a "-20%" bronze ribbon, title, address, coupon code chip with a copy button, ref link) and a **"+ New Deal"** button. A create/edit modal has an image dropzone with preview, all fields and antd `Form` rules (`ref_url` must be a URL). Delete asks for confirmation.

### 3.7 Plans (existing endpoints)

| Method | Path | Body |
|---|---|---|
| GET | `/plan` | Returns an array (no pagination). Admins also see `inactive` plans |
| POST | `/plan` | JSON `{ name, subtitle, price, features: string[], category: "week"\|"month"\|"year", duration: number }` |
| PATCH | `/plan/:id` | JSON, all optional, plus `status: "active"\|"inactive"` |
| DELETE | `/plan/:id` | Soft delete; archives the Stripe product |

Plan fields: `_id, name, subtitle, price, features[], status, category, duration, priceId, productId, paymentLink, createdAt`.

**Plans page:** pricing-style cards (name, subtitle, big `$price / {duration} {category}`, features checklist with bronze check icons, status badge) with Edit, an Active/Inactive toggle and Delete. A create/edit modal has a dynamic features list (add/remove rows). Note in the UI: *"Changing the price creates a new Stripe price. Existing subscribers keep their current price."*

### 3.8 Subscribers & payments

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/subscriptions?page&limit&searchTerm&status=active\|inactive\|expired&plan=<planId>&include_demo=true&sort` | Search matches plan name, Stripe ids and **user name/email**. Demo/test subscriptions are hidden unless `include_demo=true` |
| GET | `/subscription/details/:id` | Single subscription with `user` and `plan` |
| PATCH | `/admin/subscriptions/:id/cancel` | `{ mode?: "immediate" \| "period_end", reason? }`. `immediate` cancels on Stripe and sets status to `inactive`. `period_end` keeps it active until the billing period ends |
| PATCH | `/admin/subscriptions/:id/change-plan` | `{ planId }`. Swaps the Stripe price with proration and updates the record |

Subscription fields: `_id, name (plan name), price, startDate, endDate, status, subscriptionId (Stripe "sub_…"), txId, createdAt, user { _id, name, email, image, city, country, status }, plan { _id, name, price, category, duration, status }`.

Build **two pages** on this endpoint:
- **Subscribers** (default `status=active`): columns User, Plan, Price, Started, Renews/Ends (relative, e.g. "in 12 days", red if expired), Status, Actions.
  - **Change plan:** a modal listing active plans from `GET /plan` as selectable cards, with the current plan disabled. Confirm calls change-plan.
  - **Cancel:** a modal with radio options "Cancel immediately" and "Cancel at end of billing period", plus an optional reason.
- **Payments** (all statuses): columns Transaction (`txId` truncated with a copy button), User, Plan, Amount (`$`), Date, Status. Summary cards at the top: total revenue, this month and payment count, taken from `/admin/overview`. Add an **Export CSV** button that exports the current page client-side.

### 3.9 Notifications

**Admin's own inbox (existing):**

| Method | Path | Notes |
|---|---|---|
| GET | `/notification?page&limit` | `data: { unreadCount, data: [ { _id, title, message, filePath, referenceId, isRead, createdAt } ] }` plus `pagination` |
| PATCH | `/notification` | Mark all as read |
| PATCH | `/notification/:id` | Mark one as read |

**Real-time:** connect `socket.io-client` to `VITE_SERVER_URL` after login and listen to the event **`get-notification::<adminUserId>`** (get the id from `GET /admin/profile`). On each event, show an antd `notification.open()`, increment the unread count in the `notification` slice and dispatch `baseApi.util.invalidateTags(['Notification', 'Overview'])`. Admins get events like new trips and new subscriptions.

The bell dropdown shows the latest 8 items with a relative time, an unread dot and "Mark all as read". **"View all"** opens a full notifications page. Clicking an item uses `filePath` + `referenceId` to navigate: `trip` → trip drawer, `event` → event drawer, `payment` → subscription details.

**Send push notifications to users (new):**

| Method | Path | Notes |
|---|---|---|
| POST | `/admin/notifications` | `{ title (≤120), message (≤1000), audience: "all"\|"subscribers"\|"non_subscribers"\|"specific", userIds?: string[] }`. `userIds` is required when `audience` is `specific`. Returns the broadcast `{ _id, title, message, audience, recipients_count, createdAt }` |
| GET | `/admin/notifications?page&limit&searchTerm` | History of sent broadcasts with `sent_by { name, email, image }` |
| DELETE | `/admin/notifications/:id` | Deletes the broadcast and removes it from users' inboxes |

**Send Notification page:** a form on the left with title, message (character counter) and an audience segmented control. "Specific users" shows an async multi-select that searches `/admin/users?searchTerm=`. On the right, a **live phone-style preview** of the push card in app styling. Below it, a history table: Title, Audience, Recipients, Sent by, Date, Delete.

### 3.10 Admin management (SUPER_ADMIN only)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/admins?page&limit&searchTerm` | – |
| POST | `/admin/admins` | `{ name, email, password (min 8), contact? }` creates an `ADMIN` |
| DELETE | `/admin/admins/:id` | Only `ADMIN` accounts can be deleted, never yourself |

Show the **Admins** nav item only when the stored `role === "SUPER_ADMIN"`.

### 3.11 Legal content (existing)

| Method | Path | Notes |
|---|---|---|
| GET | `/disclaimer?type=terms\|privacy\|community-guideline` | Public. `data` is the content **string** (`""` if none yet) |
| POST | `/disclaimer` | `{ type, content }`. Creates or updates (content is HTML/markdown text) |

**Settings → Legal pages:** three tabs with a rich text editor (e.g. TipTap) and a Save button.

---

## 4. Navigation & routes

Sidebar groups:
- **Overview:** Dashboard `/`
- **Community:** Users `/users`, Trips `/trips`, Events `/events`
- **Monetization:** Subscribers `/subscribers`, Payments `/payments`, Plans `/plans`, Deals `/deals`
- **Engagement:** Send Notification `/notifications/send`, Notifications `/notifications`
- **System:** Admins `/admins` (super admin only), Legal pages `/settings/legal`, Profile `/profile`

Public routes: `/login`, `/forgot-password`, `/verify-otp`, `/reset-password`.

Keep list filters, search and page in **URL query params** so links like `/trips?user=<id>` work and the back button keeps state.

## 5. UX requirements

- Skeleton loaders that match each layout; friendly empty states with a moon illustration and a short line
- Every destructive action (suspend, delete trip/event/deal/plan, cancel subscription, delete broadcast) uses a confirm dialog that names the item and has a red confirm button
- Use RTK Query `onQueryStarted` + `updateQueryData` for optimistic toggles (plan active/inactive, user suspend). Every mutation that changes counts also invalidates the `Overview` tag
- Use antd `Table` with server-side pagination (`pagination.current/pageSize/total` wired to `page`/`limit`) and `loading` bound to RTK Query's `isFetching`
- Format dates with dayjs (`MMM D, YYYY`) and relative times with the `relativeTime` plugin (`3h ago`); format money with `Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })`
- Accessible: focus rings, aria labels on icon buttons, keyboard-navigable menus, WCAG AA contrast on the dark theme
- Logout clears the `auth` slice, dispatches `baseApi.util.resetApiState()` and disconnects the socket

Deliver the full project: file structure, the Redux store, `baseApi` and one RTK Query endpoint file per resource (with TS interfaces matching the shapes above and the generated hooks, e.g. `useGetUsersQuery`, `useUpdateUserStatusMutation`), every component and page, the antd `ConfigProvider` theme + Tailwind config, and a README with setup steps.
