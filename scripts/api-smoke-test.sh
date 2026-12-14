#!/usr/bin/env bash
# Seluna API smoke test.
#
#   BASE_URL=https://shariful5003.binarybards.online/api/v1 bash scripts/api-smoke-test.sh
#   (default BASE_URL=http://localhost:5003/api/v1)
#
# Requires: curl, node. Run `npm run seed` on the target database first.
# Logs in as demo@seluna.test and calls every endpoint the Flutter app uses.
# Everything that writes data runs as a throw-away "qa+<timestamp>@seluna.test"
# user that registers itself (via devOtp) and deletes its account at the end,
# so the demo accounts stay in their seeded state.
# Note: /auth/login, /auth/resend-otp and /auth/forget-password are rate limited
# (5/min/IP each); this script stays under that limit. Wait 60s between runs.
#
# Response bodies are written to $OUT_DIR (default ./api-test-output).

set -u
BASE="${BASE_URL:-http://localhost:5003/api/v1}"
HOST="${BASE%/api/v1}"
OUT="${OUT_DIR:-./api-test-output}"
mkdir -p "$OUT"
PASS=0
FAIL=0
N=0
RESULTS=()

# jget <file> <js expression using j>   e.g. jget f 'j.data.accessToken'
jget() {
  node -e '
    const fs = require("fs");
    let j; try { j = JSON.parse(fs.readFileSync(process.argv[1], "utf8")); } catch { process.exit(0); }
    let v; try { v = eval(process.argv[2]); } catch { v = undefined; }
    if (v !== undefined && v !== null) process.stdout.write(typeof v === "object" ? JSON.stringify(v) : String(v));
  ' "$1" "$2"
}

# req <name> <expected status> <METHOD> <path> [curl args...]
# Paths starting with / are relative to BASE; "HOST/..." is relative to HOST.
req() {
  local name="$1" expected="$2" method="$3" path="$4"; shift 4
  local url
  if [[ "$path" == HOST/* ]]; then url="$HOST/${path#HOST/}"; else url="$BASE$path"; fi
  N=$((N + 1))
  local file
  file="$OUT/$(printf '%03d' "$N")-$name.json"
  local status
  status=$(curl -s -o "$file" -w '%{http_code}' -m 30 -X "$method" "$url" "$@")
  LAST="$file"
  local ok="FAIL"
  if [[ ",$expected," == *",$status,"* ]]; then ok="PASS"; PASS=$((PASS + 1)); else FAIL=$((FAIL + 1)); fi
  local line
  line=$(printf '%-4s  exp %-7s got %-3s  %-6s %s' "$ok" "$expected" "$status" "$method" "${path#HOST}")
  RESULTS+=("$line")
  echo "$line"
}

AUTH() { echo "Authorization: Bearer $1"; }
JSON=(-H 'Content-Type: application/json')

# tiny PNGs for multipart uploads
node -e '
  const fs = require("fs");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
  ["a.png", "b.png", "c.png"].forEach(f => fs.writeFileSync(process.argv[1] + "/" + f, png));
' "$OUT"

echo "== health & index"
req health 200 GET HOST/health
req api-index 200 GET /

echo "== P0: empty / malformed bodies must be 4xx JSON"
req register-empty 400 POST /user
req verify-empty 400 POST /auth/verify-email
req resend-empty 400 POST /auth/resend-otp
req login-empty 400 POST /auth/login
req forget-empty 400 POST /auth/forget-password
req reset-empty 400 POST /auth/reset-password
req refresh-empty 400 POST /auth/refresh-token
req bad-json 400 POST /auth/verify-email "${JSON[@]}" -d '{bad'
req resend-unknown 404 POST /auth/resend-otp "${JSON[@]}" -d '{"email":"nobody@seluna.test"}'
req photo-missing-name 400 GET /place/photo
req onboarding-invalid-id 400 POST /user/complete-onboarding/abc
req onboarding-unknown-id 404 POST /user/complete-onboarding/64b000000000000000000000 -F name=QA -F interests=food
req register-duplicate 409 POST /user "${JSON[@]}" -d '{"email":"demo@seluna.test","password":"Demo@12345"}'

echo "== 1.1: invalid tokens must be 401"
req no-token 401 GET /user/profile
req garbage-token 401 GET /user/profile -H 'Authorization: Bearer not-a-jwt'
req no-bearer-prefix 401 GET /user/profile -H 'Authorization: abc.def.ghi'

echo "== auth"
req login-wrong-password 400 POST /auth/login "${JSON[@]}" -d '{"email":"demo@seluna.test","password":"wrong-password"}'
req login-unverified 403 POST /auth/login "${JSON[@]}" -d '{"email":"unverified@seluna.test","password":"Demo@12345"}'
req login-demo 200 POST /auth/login "${JSON[@]}" -d '{"email":"demo@seluna.test","password":"Demo@12345"}'
TOKEN=$(jget "$LAST" 'j.data.accessToken')
REFRESH=$(jget "$LAST" 'j.data.refreshToken')
DEMO_ID=$(jget "$LAST" 'j.data.user._id')
if [[ -z "$TOKEN" ]]; then echo "!! demo login failed - did you run npm run seed?"; fi
req refresh-token 200 POST /auth/refresh-token "${JSON[@]}" -d "{\"refreshToken\":\"$REFRESH\"}"
req refresh-with-access-token 401 POST /auth/refresh-token "${JSON[@]}" -d "{\"refreshToken\":\"$TOKEN\"}"
req access-with-refresh-token 401 GET /user/profile -H "$(AUTH "$REFRESH")"
req invalid-object-id 400 GET /user/details/abc -H "$(AUTH "$TOKEN")"

echo "== QA user: register -> verify -> onboarding (devOtp)"
QA_EMAIL="qa+$(date +%s)@seluna.test"
QA_PASS="Qa@123456"
req register 200 POST /user "${JSON[@]}" -d "{\"name\":\"QA Bot\",\"email\":\"$QA_EMAIL\",\"password\":\"$QA_PASS\"}"
QA_ID=$(jget "$LAST" 'j.data._id')
OTP=$(jget "$LAST" 'j.data.devOtp')
req verify-wrong-otp 400 POST /auth/verify-email "${JSON[@]}" -d "{\"email\":\"$QA_EMAIL\",\"oneTimeCode\":1}"
req verify-email 200 POST /auth/verify-email "${JSON[@]}" -d "{\"email\":\"$QA_EMAIL\",\"oneTimeCode\":\"$OTP\"}"
req onboarding-one-image 400 POST "/user/complete-onboarding/$QA_ID" -F name=QA -F interests=food -F "gallery=@$OUT/a.png;type=image/png"
req complete-onboarding 200 POST "/user/complete-onboarding/$QA_ID" -F "name=QA Bot" -F 'interests=["food","hiking"]' -F "gallery=@$OUT/a.png;type=image/png" -F "gallery=@$OUT/b.png;type=image/png"
QA_TOKEN=$(jget "$LAST" 'j.data.accessToken')
req login-qa 200 POST /auth/login "${JSON[@]}" -d "{\"email\":\"$QA_EMAIL\",\"password\":\"$QA_PASS\"}"

echo "== password flows (QA user)"
req change-password 200 POST /auth/change-password -H "$(AUTH "$QA_TOKEN")" "${JSON[@]}" -d "{\"currentPassword\":\"$QA_PASS\",\"newPassword\":\"Qa@654321\",\"confirmPassword\":\"Qa@654321\"}"
req forget-password 200 POST /auth/forget-password "${JSON[@]}" -d "{\"email\":\"$QA_EMAIL\"}"
OTP=$(jget "$LAST" 'j.data.devOtp')
req verify-email-reset 200 POST /auth/verify-email "${JSON[@]}" -d "{\"email\":\"$QA_EMAIL\",\"oneTimeCode\":$OTP}"
RESET_TOKEN=$(jget "$LAST" 'j.data')
req reset-password-mismatch 400 POST /auth/reset-password -H "Authorization: $RESET_TOKEN" "${JSON[@]}" -d '{"newPassword":"Qa@111111","confirmPassword":"Qa@222222"}'
req reset-password 200 POST /auth/reset-password -H "Authorization: $RESET_TOKEN" "${JSON[@]}" -d '{"newPassword":"Qa@111111","confirmPassword":"Qa@111111"}'
req reset-password-reused-token 400 POST /auth/reset-password -H "Authorization: $RESET_TOKEN" "${JSON[@]}" -d '{"newPassword":"Qa@111111","confirmPassword":"Qa@111111"}'

echo "== profile (demo)"
H=(-H "$(AUTH "$TOKEN")")
req profile 200 GET /user/profile "${H[@]}"
req profile-update 200 PATCH /user/profile "${H[@]}" "${JSON[@]}" -d '{"show_my_age":true}'
req profile-update-privilege-escalation 200 PATCH /user/profile "${H[@]}" "${JSON[@]}" -d '{"role":"SUPER_ADMIN","verified":false}'
ROLE_AFTER=$(curl -s "$BASE/user/profile" "${H[@]}" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log(j.data.role+"/"+j.data.verified)})')
if [[ "$ROLE_AFTER" == "USER/true" ]]; then echo "PASS  role/verified unchanged ($ROLE_AFTER)"; PASS=$((PASS+1)); RESULTS+=("PASS  profile mass-assignment ignored ($ROLE_AFTER)"); else echo "FAIL  role/verified changed ($ROLE_AFTER)"; FAIL=$((FAIL+1)); RESULTS+=("FAIL  profile mass-assignment ($ROLE_AFTER)"); fi
req notification-settings 200 GET /user/notification-settings "${H[@]}"
req notification-settings-update 200 PATCH /user/notification-settings "${H[@]}" "${JSON[@]}" -d '{"matches":true}'
req notification-settings-empty 400 PATCH /user/notification-settings "${H[@]}" "${JSON[@]}" -d '{}'

echo "== people (demo)"
req friends 200 GET /user/friends "${H[@]}"
MAYA_ID=$(jget "$LAST" 'j.data.find(f => f.friend.name === "Maya Rivera").friend._id')
req blocked-members 200 GET /user/blocked-members "${H[@]}"
LINA_ID=$(jget "$LAST" 'j.data[0].blocked._id')
req unblock 200 POST "/user/block/$LINA_ID" "${H[@]}"
req block-again 200 POST "/user/block/$LINA_ID" "${H[@]}"
req user-details 200 GET "/user/details/$MAYA_ID" "${H[@]}"
req user-details-unknown 404 GET /user/details/64b000000000000000000000 "${H[@]}"
req match-users 200 GET /user/match-users "${H[@]}"
req connection-requests 200 GET /user/connection-requests "${H[@]}"
req match-action-invalid 400 POST "/user/match-action/$QA_ID" "${H[@]}" "${JSON[@]}" -d '{"type":"Like"}'
req match-action 200 POST "/user/match-action/$QA_ID" "${H[@]}" "${JSON[@]}" -d '{"type":"Connect"}'
req match-action-duplicate 409 POST "/user/match-action/$QA_ID" "${H[@]}" "${JSON[@]}" -d '{"type":"Connect"}'
QH=(-H "$(AUTH "$QA_TOKEN")")
req qa-connection-requests 200 GET /user/connection-requests "${QH[@]}"
REQ_ID=$(jget "$LAST" 'j.data[0]._id')
req connection-request-not-yours 403 PATCH "/user/connection-requests/$REQ_ID" "${H[@]}" "${JSON[@]}" -d '{"status":"rejected"}'
req connection-request-reject 200 PATCH "/user/connection-requests/$REQ_ID" "${QH[@]}" "${JSON[@]}" -d '{"status":"rejected"}'

echo "== home feed (demo)"
req recommended-places 200 GET /user/recommended-places "${H[@]}"
req trending-destinations 200 GET /user/trending-destinations "${H[@]}"
req popular-events 200 GET /user/popular-events "${H[@]}"
req recent-travelers 200 GET /user/recent-travelers "${H[@]}"
req destinations 200 GET /destination "${H[@]}"
req destination-by-slug 200 GET /destination/kyoto-japan "${H[@]}"

echo "== trips"
req my-trips 200 GET /trip "${H[@]}"
req joined-trips 200 GET "/trip?scope=joined" "${H[@]}"
req discover-trips 200 GET /trip/discover "${H[@]}"
TRIP_ID=$(jget "$LAST" 'j.data[0]._id')
req trip-details 200 GET "/trip/$TRIP_ID" "${H[@]}"
req trip-update-not-owner 403 PATCH "/trip/$TRIP_ID" "${H[@]}" "${JSON[@]}" -d '{"name":"hijack"}'
req trip-create-invalid 400 POST /trip "${QH[@]}" "${JSON[@]}" -d '{"name":"x"}'
START=$(node -e 'console.log(new Date(Date.now()+20*864e5).toISOString().slice(0,10))')
END=$(node -e 'console.log(new Date(Date.now()+25*864e5).toISOString().slice(0,10))')
req trip-create 201 POST /trip "${QH[@]}" -F "name=QA Porto Trip" -F "description=Smoke test trip" -F "start_date=$START" -F "end_date=$END" -F "country=Portugal" -F "city=Porto" -F "travel_type=Food,Culture" -F 'looking_for=["Travel buddy"]' -F "is_public=false" -F "budget=900" -F "image=@$OUT/c.png;type=image/png"
QA_TRIP=$(jget "$LAST" 'j.data._id')
req trip-update 200 PATCH "/trip/$QA_TRIP" "${QH[@]}" "${JSON[@]}" -d '{"description":"Updated by smoke test"}'
req trip-delete 200 DELETE "/trip/$QA_TRIP" "${QH[@]}"
req trip-deleted 404 GET "/trip/$QA_TRIP" "${QH[@]}"

echo "== events"
req my-events 200 GET /event "${H[@]}"
req going-events 200 GET /event/going "${H[@]}"
req discover-events 200 GET /event/discover "${H[@]}"
req discover-events-category 200 GET "/event/discover?category=Coffee" "${H[@]}"
EVENT_ID=$(jget "$OUT/$(printf '%03d' $((N-1)))-discover-events.json" 'j.data[0]._id')
req event-details 200 GET "/event/$EVENT_ID" "${H[@]}"
req event-join-members 200 GET "/event/join-members/$EVENT_ID" "${H[@]}"
EDATE=$(node -e 'console.log(new Date(Date.now()+30*864e5).toISOString())')
req event-create 201 POST /event "${QH[@]}" -F "title=QA Coffee" -F "category=Coffee" -F "about=Smoke test event" -F "date=$EDATE" -F "startTime=10:00" -F "endTime=11:00" -F "city=Porto" -F "country=Portugal" -F "max_joiners=5" -F "languages=English,Portuguese" -F "min_age=18" -F "is_paid=false" -F "image=@$OUT/c.png;type=image/png"
QA_EVENT=$(jget "$LAST" 'j.data._id')
req event-update 200 PATCH "/event/$QA_EVENT" "${QH[@]}" "${JSON[@]}" -d '{"about":"Updated by smoke test"}'
req event-join 200 POST "/event/join/$EVENT_ID" "${QH[@]}"
req event-join-again 409 POST "/event/join/$EVENT_ID" "${QH[@]}"
req event-leave 200 POST "/event/leave/$EVENT_ID" "${QH[@]}"
req event-delete 200 DELETE "/event/$QA_EVENT" "${QH[@]}"

echo "== chat & messages"
req chats 200 GET /chat "${H[@]}"
CHAT_ID=$(jget "$LAST" 'j.data[0]._id')
req chat-unread-counts 200 GET /chat/unread-counts "${H[@]}"
req chat-details 200 GET "/chat/$CHAT_ID" "${H[@]}"
req chat-not-participant 404 GET "/chat/$CHAT_ID" "${QH[@]}"
req messages-not-participant 404 GET "/message/$CHAT_ID" "${QH[@]}"
req chat-create 200 POST "/chat/$MAYA_ID" "${QH[@]}"
QA_CHAT=$(jget "$LAST" 'j.data._id')
req message-send 200 POST /message "${QH[@]}" "${JSON[@]}" -d "{\"chatId\":\"$QA_CHAT\",\"text\":\"Hello from the smoke test\"}"
req message-send-empty 400 POST /message "${QH[@]}" "${JSON[@]}" -d "{\"chatId\":\"$QA_CHAT\"}"
req messages 200 GET "/message/$QA_CHAT" "${QH[@]}"
req chat-delete 200 DELETE "/chat/$QA_CHAT" "${QH[@]}"

echo "== notifications"
req notifications 200 GET /notification "${H[@]}"
req qa-notifications 200 GET /notification "${QH[@]}"
QA_NOTIF=$(jget "$LAST" 'j.data.data[0]._id')
req notification-read 200 PATCH "/notification/$QA_NOTIF" "${QH[@]}"
req notification-read-unknown 404 PATCH /notification/64b000000000000000000000 "${QH[@]}"
req notification-read-all 200 PATCH /notification/read-all "${QH[@]}"

echo "== places (Google Places proxy)"
req place-filters 200 GET /place/filters "${H[@]}"
req places 200 GET "/place?type=cafe&lat=38.7223&lng=-9.1393" "${H[@]}"
PLACE_ID=$(jget "$LAST" 'j.data.places[0].id || j.data.places[0].placeId || j.data.places[0]._id')
PHOTO_URL=$(jget "$LAST" 'j.data.places.find(p => p.photos && p.photos.length).photos[0].url')
if [[ -n "$PLACE_ID" ]]; then req place-details 200 GET "/place/$PLACE_ID" "${H[@]}"; fi
if [[ -n "$PHOTO_URL" ]]; then req place-photo 302 GET "${PHOTO_URL#/api/v1}"; fi
req places-missing-type 400 GET /place "${H[@]}"

echo "== deals, plans, subscription"
req deals 200 GET /deal "${H[@]}"
DEAL_ID=$(jget "$LAST" 'j.data[0]._id')
req deal-details 200 GET "/deal/$DEAL_ID" "${H[@]}"
req deal-unknown 404 GET /deal/64b000000000000000000000 "${H[@]}"
req plans 200 GET /plan
PLUS_ID=$(jget "$LAST" 'j.data.find(p => p.name === "Plus")._id')
FREE_ID=$(jget "$LAST" 'j.data.find(p => p.name === "Free")._id')
req subscription 200 GET /subscription "${H[@]}"
req subscription-checkout 200 POST /subscription/stripe "${H[@]}" "${JSON[@]}" -d "{\"planId\":\"$PLUS_ID\"}"
req subscription-checkout-free 400 POST /subscription/stripe "${H[@]}" "${JSON[@]}" -d "{\"planId\":\"$FREE_ID\"}"

echo "== static content"
req disclaimer 200 GET /disclaimer
req terms 200 GET "/disclaimer?type=terms"
req privacy 200 GET /disclaimer/privacy
req community-guideline 200 GET "/disclaimer?type=community-guideline"
req help 200 GET /disclaimer/help
req disclaimer-bad-type 400 GET "/disclaimer?type=nope"
req faq 200 GET /faq

echo "== cleanup: delete QA account"
req delete-account 200 DELETE /user/profile "${QH[@]}"
req deleted-account-token 401 GET /user/profile "${QH[@]}"

echo
echo "================ SUMMARY: $PASS passed, $FAIL failed ($(date -u +%FT%TZ)) ================"
printf '%s\n' "${RESULTS[@]}" > "$OUT/summary.txt"
echo "PASS=$PASS FAIL=$FAIL" >> "$OUT/summary.txt"
[[ "$FAIL" -eq 0 ]]
