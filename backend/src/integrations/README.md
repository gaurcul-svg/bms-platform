# Integrations

External systems the BMS needs to talk to, behind small interfaces so a real
vendor can be swapped in without route changes. None of these have real
credentials configured yet — each ships with a mock/pass-through
implementation so the rest of the app can be built and tested against them.

- **payments.ts** — `PaymentProvider` interface, used by `POST /billing/invoices/:id/payments`
  to create a payment intent before recording the payment. `MockPaymentProvider`
  always succeeds; swap in a Stripe (or similar) implementation and set its API
  key via env var once available.
- **Access control hardware** — no SDK integration yet. `POST /access/events` is
  the intended webhook target: point a door controller / access panel's event
  webhook at it (with a shared secret, once chosen) instead of building a
  vendor-specific client now.
- **Cameras / alarms** — same shape as access control: `POST /security/incidents`
  is the webhook target for an alarm panel or camera analytics system to report
  into, pending a specific vendor choice.
