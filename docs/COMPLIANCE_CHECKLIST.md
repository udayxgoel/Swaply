# Shopify App Store Readiness Checklist

## Implemented Foundation

- Official Shopify React Router template base.
- Embedded App Home navigation: Overview, Exchanges, Settings.
- PostgreSQL Prisma schema with tenant scoping and audit events.
- Required privacy webhook routes.
- App uninstall webhook clears sessions.
- Minimal Shopify scopes documented.
- Exchange state machine with unit tests.
- Tokenized customer exchange route.
- Shipping and email integration boundaries.

## Must Complete Before Submission

- Link to a real Shopify app record.
- Generate and wire a Customer Account UI extension for order-level exchange entry.
- Finalize inventory reservation strategy with live Admin GraphQL behavior and race-condition testing.
- Create Shopify returns/exchanges through Admin GraphQL `returnCreate`/return processing mutations where applicable.
- Select and implement one real return shipping provider.
- Select and implement one real transactional email provider.
- Implement Shopify Billing subscription flow and plan checks.
- Add protected customer data justification if required.
- Add privacy policy, terms, support email, and app listing content.
- Run OAuth install/uninstall, webhook, billing, and end-to-end exchange tests on a development store.
- Complete accessibility and performance review on desktop and mobile.

## Security Checklist

- No secrets in frontend code.
- All merchant routes use `authenticate.admin`.
- Public exchange route requires an unguessable token hash.
- Database queries in merchant routes are scoped by authenticated shop.
- Webhook routes use `authenticate.webhook`.
- Customer PII is minimized and redactable.
- Exchange state changes are validated and audited.

