# The Cozy Room — Beat Store

A separate, single-product beat store. This project does not modify Beatstore_Cyberpunk.

## Current scope
- One beat product, full payment upfront (no instalments).
- Checkout choices: Paystack and PayPal.
- Default currency: ZAR; configurable in .env.
- Download access is issued only after server-side payment verification.
- No live charges, publishing, or deployment have been performed.

## Requirements
- Node.js 20+ (tested locally with Node v24.21.0).
- A Paystack merchant account and API keys.
- A PayPal Business account and REST app credentials.
- A real audio file supplied by the store owner.

## Run locally
1. Copy .env.example to .env.
2. Fill in credentials. Keep all secrets in .env; never paste them into chat or frontend files.
3. Place the licensed final MP3 at the path configured by BEAT_FILE (default: private-beat/sunday-morning.mp3).
4. Run: node --env-file=.env server.js
5. Open http://localhost:8787

## Provider setup
### Paystack
- Start with test keys from the Paystack Dashboard.
- Set the webhook URL to https://YOUR-PUBLIC-DOMAIN/webhooks/paystack.
- Configure the webhook signing secret in Paystack; this app currently validates the classic x-paystack-signature HMAC-SHA512 header using PAYSTACK_SECRET_KEY. If your dashboard sends the newer Paystack-Signature format, adapt to the v2 signed-webhook scheme before going live.
- Test checkout and confirm the order becomes paid only after server verification.

### PayPal
- Create a REST app in developer.paypal.com and copy its Client ID and Secret into .env.
- Keep PAYPAL_MODE=sandbox for testing; switch to live only after sandbox tests.
- Create a webhook for the app and subscribe to PAYMENT.CAPTURE.COMPLETED. Copy the webhook ID into PAYPAL_WEBHOOK_ID.
- The server verifies webhook signatures with PayPal's verify-webhook-signature API and also checks captured order details during the buyer return flow.

## Important
- Local JSON order storage is a starter implementation, not a production database. Use durable database storage and HTTPS hosting before launch.
- Webhooks require a publicly reachable HTTPS URL. Localhost alone cannot receive provider webhooks; use a secure tunnel only for development.
- Configure a real public base URL before payment testing.
- No audio file is bundled. The product stays unavailable for download until the owner supplies the beat file.
- Never run live payments until merchant accounts, webhook endpoints, price, licensing, refund terms, and download delivery have been tested.
