# Swaply Architecture

## Current Shopify Decisions

Research date: 2026-10-04.

- Shopify's current recommended path for most new apps is the Shopify CLI app template using React Router and `@shopify/shopify-app-react-router`.
- Shopify recommends the global Shopify CLI. This workspace does not have the CLI installed or a Dev Dashboard organization/client ID, so the project is based directly on Shopify's official React Router template repository and should be linked with `shopify app config link` when credentials exist.
- Shopify API versioning docs list `2026-10` as the latest stable Admin API version as of October 2026. The app config targets `2026-10`.
- Customer-facing authenticated post-purchase UX should use Customer Account UI extensions where possible. The server route in this repo is the backend/public route boundary for tokenized exchange links; a Customer Account extension should be generated once the app is linked.
- Shopify Admin GraphQL is the primary API surface for orders, inventory, returns, exchanges, and fulfillments. REST is avoided.
- Public apps must implement compliance webhooks for `customers/data_request`, `customers/redact`, and `shop/redact`.

Sources:

- https://shopify.dev/docs/apps/build/scaffold-app
- https://shopify.dev/docs/api/libraries-and-templates
- https://shopify.dev/docs/apps/build/customer-accounts
- https://shopify.dev/docs/api/usage/versioning
- https://shopify.dev/docs/api/admin-graphql/latest/queries/return

## Technology

- React Router 7 Shopify app template
- TypeScript
- Shopify App Bridge through the official React Router package
- Shopify Polaris web components in App Home
- Prisma ORM
- PostgreSQL
- Node test runner for domain tests

## Shopify Scopes

Configured in `shopify.app.toml`:

- `read_orders`: read eligible order and line item data for exchange flows.
- `read_products`: read products and variants for replacement size selection.
- `read_inventory`: check replacement variant availability.
- `write_inventory`: hold/release replacement inventory when the reservation strategy is finalized against Shopify inventory behavior.
- `read_fulfillments`: show and react to shipment state.
- `write_fulfillments`: create/manage replacement fulfillment operations.
- `read_returns`: read Shopify return/exchange records.
- `write_returns`: create/process Shopify return and exchange records.

The app should request protected customer data access only if App Store review requires it for order/customer fields.

## Domain Boundaries

- `app/features/exchanges`: exchange state, eligibility, price difference, and transition service.
- `app/features/inventory`: reservation decision logic.
- `app/services/shopify`: Admin GraphQL operations.
- `app/services/shipping`: return shipment provider boundary. V1 defaults to manual until a provider account is selected.
- `app/services/email`: transactional email provider boundary. V1 defaults to console until a provider account is selected.
- `app/routes`: Shopify app screens, public exchange route, and webhook handlers.

## Exchange State Machine

Happy path:

`REQUESTED -> INVENTORY_RESERVED -> APPROVED -> RETURN_PENDING -> RETURN_RECEIVED -> REPLACEMENT_FULFILLED -> COMPLETED`

Failure/terminal states:

`CANCELLED`, `EXPIRED`, `OUT_OF_STOCK`, `RETURN_REJECTED`, `FAILED`

Transitions are validated in `app/features/exchanges/status.ts`; merchant actions call `transitionExchange`, which writes an `ExchangeEvent` in the same transaction.

## Database

The schema stores only Swaply-owned state and Shopify IDs needed to query Shopify:

- `Shop`
- `Customer`
- `Exchange`
- `ExchangeItem`
- `InventoryReservation`
- `ReturnShipment`
- `ReplacementShipment`
- `Notification`
- `ExchangeEvent`
- `ExchangeSetting`
- `CustomerExchangeLink`
- Shopify template `Session`

All tenant data is scoped by `shopId` or `shopDomain`, and key query paths have indexes.

## Customer Experience

The current public route is `/exchange/:token`. It expects a hashed token stored in `CustomerExchangeLink`, then renders the mobile-first exchange flow. It does not expose order data directly from query params.

Next implementation step after linking the Shopify app: generate a Customer Account UI extension that launches this flow from order pages and passes authenticated context to the app backend.

## External Dependencies Still Required

- Shopify Partner/Dev Dashboard app record and client ID.
- PostgreSQL database.
- Transactional email provider selection and credentials.
- Return shipping provider selection and credentials.
- Production host with HTTPS.
- App Store listing assets, privacy policy, and support contact.

## Deployment

1. Install Shopify CLI globally.
2. Link the project: `npm run config:link`.
3. Set environment variables from `.env.example`.
4. Provision PostgreSQL and run `npm run setup`.
5. Deploy app config and webhooks: `npm run deploy`.
6. Build and start the app: `npm run build` then `npm run start`.

