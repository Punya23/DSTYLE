#!/bin/bash
# Every API route, by curl, as an anonymous caller, a customer and an admin.
# Prints status and time per call. Local throwaway database only.
#
#   BASE=http://localhost:3210 ./e2e/curl-matrix.sh
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=${BASE:-http://localhost:3210}
if [ -z "${DATABASE_URL:-}" ]; then set -a; . e2e/test.env; set +a; fi
JARS=$(mktemp -d)
IP="10.$((RANDOM % 250)).$((RANDOM % 250)).$((RANDOM % 250))"

login() { # email jar
  local csrf
  csrf=$(curl -s -c "$2" "$BASE/api/auth/csrf" | sed -E 's/.*"csrfToken":"([^"]+)".*/\1/')
  curl -s -o "$JARS/login" -b "$2" -c "$2" \
    --data-urlencode "csrfToken=$csrf" --data-urlencode "email=$1" \
    --data-urlencode "password=couture-2026" "$BASE/api/auth/callback/password"
  curl -s -b "$2" "$BASE/api/auth/session" | grep -q "$1" || { echo "Could not sign in as $1. Is the app on the same DATABASE_URL?" >&2; exit 1; }
}
node e2e/users.mjs curl-customer@dstyle.test CUSTOMER
node e2e/users.mjs curl-admin@dstyle.test ADMIN
touch "$JARS/anon"
login curl-customer@dstyle.test "$JARS/customer"
login curl-admin@dstyle.test "$JARS/admin"

call() { # method path [json]
  local who out code secs args
  printf '%-7s %-44s' "$1" "${2:0:43}"
  for who in anon customer admin; do
    args=(-s -o "$JARS/body" -w '%{http_code} %{time_total}' -X "$1" -b "$JARS/$who" -H "x-forwarded-for: $IP-$who")
    if [ $# -ge 3 ]; then args+=(-H 'content-type: application/json' --data "$3"); fi
    out=$(curl "${args[@]}" "$BASE$2")
    code=${out% *}
    secs=${out#* }
    printf ' %s %5sms |' "$code" "$(node -p "Math.round($secs * 1000)")"
    if [ "$code" -ge 500 ]; then printf ' <-- %s' "$(head -c 120 "$JARS/body")"; fi
  done
  echo
}

FIRST=$(curl -s "$BASE/api/products?limit=1" | node -pe 'const p=JSON.parse(require("fs").readFileSync(0)).products[0]; p.id+" "+p.skus.find(s=>s.stock>0).id')
PRODUCT=${FIRST% *}
SKU=${FIRST#* }
ADDRESS='{"name":"A Shopper","line1":"1 Test Lane","city":"Mumbai","state":"Maharashtra","pincode":"400001","phone":"+91 98765 43210"}'
GHOST=clxxxxxxxxxxxxxxxxxxxxxxx

printf '%-52s %-13s %-13s %-13s\n' "" "anon" "customer" "admin"
call GET    "/api/products?limit=24"
call GET    "/api/products?limit=100000"
call GET    /api/collections
call POST   /api/cart/quote "{\"items\":[{\"skuId\":\"$SKU\",\"quantity\":1}]}"
call POST   /api/cart/quote '{"items":"nope"}'
call GET    "/api/recently-viewed?ids=$PRODUCT"
call POST   /api/recently-viewed "{\"productId\":\"$PRODUCT\"}"
call DELETE /api/recently-viewed
call GET    "/api/wishlist?detail=1"
call POST   /api/wishlist "{\"productId\":\"$PRODUCT\"}"
call DELETE /api/wishlist "{\"productId\":\"$PRODUCT\"}"
call GET    /api/saved
call POST   /api/saved "{\"skuId\":\"$SKU\"}"
call DELETE /api/saved "{\"skuId\":\"$SKU\"}"
call GET    /api/addresses
call POST   /api/addresses "$ADDRESS"
call PUT    /api/addresses/$GHOST "$ADDRESS"
call DELETE /api/addresses/$GHOST
call PUT    /api/account/profile '{"name":"Curl Tester"}'
call PUT    /api/account/password '{"currentPassword":"wrong","newPassword":"another-1234"}'
call POST   /api/account/reviews "{\"productId\":\"$PRODUCT\",\"rating\":5,\"body\":\"Lovely piece, thank you.\"}"
call DELETE /api/account/reviews/$GHOST
call POST   /api/account/returns "{\"orderId\":\"$GHOST\",\"reason\":\"Other\",\"items\":[{\"orderItemId\":\"x\",\"quantity\":1}]}"
call PATCH  /api/account/returns/$GHOST
call POST   /api/account/orders/$GHOST/cancel '{"reason":"Changed my mind"}'
call POST   /api/stock-alerts "{\"skuId\":\"$SKU\",\"email\":\"curl@dstyle.test\"}"
call POST   /api/orders/track '{"reference":"ABCD1234","email":"nobody@dstyle.test"}'
call POST   /api/payment/create-order '{"items":[]}'
call POST   /api/payment/verify '{"razorpay_order_id":"x","razorpay_payment_id":"y","razorpay_signature":"z"}'
call POST   /api/payment/webhook '{"event":"payment.captured"}'
call POST   /api/contact '{"name":"x"}'
call POST   /api/newsletter '{"email":"curl@dstyle.test"}'
call POST   /api/newsletter/unsubscribe '{"token":"0123456789abcdef0123"}'
call POST   /api/auth/register '{"name":"x","email":"bad"}'
call POST   /api/auth/forgot-password '{"email":"nobody@dstyle.test"}'
call POST   /api/auth/resend-verification '{"email":"nobody@dstyle.test"}'
call POST   /api/auth/reset-password '{"token":"nope","password":"couture-2027"}'
call GET    "/api/auth/verify-email?token=x&email=y"
call POST   /api/otp/send '{"phone":"12"}'
call POST   /api/otp/verify '{"phone":"+919999999999","otp":"000000"}'
call POST   /api/stylist '{"messages":[]}'
call GET    /api/admin/products
call GET    /api/admin/products/$PRODUCT
call POST   /api/admin/products '{}'
call PUT    /api/admin/products/$GHOST '{}'
call DELETE /api/admin/products/$GHOST
call PATCH  /api/admin/inventory/$GHOST '{"stock":1,"expectedStock":0}'
call PATCH  /api/admin/orders/$GHOST '{"status":"PACKED"}'
call PATCH  /api/admin/returns/$GHOST '{"status":"APPROVED"}'
call GET    /api/admin/coupons
call POST   /api/admin/coupons '{}'
call PUT    /api/admin/coupons/$GHOST '{}'
call DELETE /api/admin/coupons/$GHOST
call GET    /api/admin/settings
call PATCH  /api/admin/settings '{}'
call GET    /api/admin/insights
call POST   /api/admin/upload '{}'
call POST   /api/admin/collections '{}'
call PATCH  /api/admin/collections/$GHOST '{"name":"Nope"}'
call DELETE /api/admin/collections/$GHOST
call PATCH  /api/admin/reviews/$GHOST '{"isHidden":true}'
call POST   /api/admin/refunds/$GHOST '{"action":"retry"}'
call GET    /api/admin/orders/export
call POST   /api/cron/orders
