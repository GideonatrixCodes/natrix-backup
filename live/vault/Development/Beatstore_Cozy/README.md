# The Cozy Room — Beat Store

A new, separate single-product beat store. The existing Beatstore_Cyberpunk project is not modified.

## Included
- One beat product, paid 100% upfront in one transaction (no instalments).
- Paystack and PayPal checkout choices only.
- ZAR price for Paystack; PayPal has a separate configurable foreign-currency price.
- Server-side Paystack transaction verification and webhook signature checks.
- PayPal Orders API create/capture flow and PayPal webhook signature verification.
- Download token created only after a matching, successful payment; token expires after the configured time.
- Credentials are read from local .env, never from browser code.

## Run locally
1. Copy .env.example to .env (a blank local .env has already been created).
2. Add your provider test credentials to .env; never send secret keys in chat.
3. Add the actual licensed beat file at private-beat/sunday-morning.mp3, or change BEAT_FILE.
4. Run: node --env-file=.env server.js
5. Open http://127.0.0.1:8787

## Paystack setup
1. Create/verify your Paystack merchant account and obtain test API keys.
2. Set PAYSTACK_SECRET_KEY in .env. PAYSTACK_PUBLIC_KEY is reserved for a future inline checkout; this build uses Paystack's hosted authorization URL.
3. Set PAYSTACK_WEBHOOK_SECRET from the signing secret configured in the Paystack Dashboard.
4. Set the webhook URL to https://YOUR-DOMAIN/webhooks/paystack.
5. The server checks the current Paystack-Signature format, timestamp (300-second window) and HMAC-SHA512 signature over the raw request body. It also supports the legacy x-paystack-signature header.

## PayPal setup and South African currency note
1. South African PayPal Business accounts can accept eligible cross-border payments; PayPal's current Orders API supported-currency list does not include ZAR.
2. Create a REST app in developer.paypal.com and copy its Client ID and Secret into .env.
3. Set PAYPAL_CURRENCY to a supported currency such as USD, EUR or GBP, and set PAYPAL_PRICE to the actual amount you choose to charge in that currency. Do not assume it converts the ZAR price automatically.
4. Keep PAYPAL_MODE=sandbox while testing.
5. Add a webhook subscribed to PAYMENT.CAPTURE.COMPLETED and copy its webhook ID into PAYPAL_WEBHOOK_ID.
6. Set the webhook URL to https://YOUR-DOMAIN/webhooks/paypal.
7. PayPal checkout remains disabled until the API credentials, webhook ID, supported currency and separate price are all configured.
8. The server verifies webhook signatures through PayPal's verify-webhook-signature endpoint and independently checks the capture response, order amount and currency before unlocking a download.

## Important before launch
- This is a local starter build using JSON order storage, not a production deployment. Move orders to a durable database before launch.
- Webhooks need a publicly reachable HTTPS endpoint; localhost alone cannot receive provider events.
- No audio file was found in the Development folder. The product remains undeliverable until the owner supplies the beat.
- Add the final beat licence, support email, privacy/refund terms and correct final price before going live.
- Do not use live keys or accept real payments until sandbox checkout, webhook delivery, failed payments, retries and download expiry have been tested.
