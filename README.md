# Baresto restaurant web

Staff sign in at the site root using the restaurant name, username and password. Apply backend migration 0006 and use the name-aware API.


Use Bun 1.3.14. Copy .env.example to .env and run bun install --frozen-lockfile. Run bun run dev and open http://127.0.0.1:5173 with the backend RESTAURANT_ORIGIN set to that exact URL. The development proxy defaults to 127.0.0.1 port 3309. Override RESTAURANT_PROXY for another development API. Never place secrets in Vite variables.

Run bun run contracts, bun run check, bun run test and bun run build. Replace contracts/openapi-v2.json with a published backend artifact before regenerating types. For the Chromium service test point TEST_RESTAURANT_URL at a disposable restaurant web deployment using the synthetic fixtures, set CHROMIUM_PATH if needed and run bunx playwright test e2e/service-v2.spec.ts. This creates real test orders and payments.

Serve dist over HTTPS or run docker build -t baresto-web . and expose container port 80 behind TLS. Proxy /api/v2/ to Bun before the static fallback, including WebSocket upgrades. Keep the original Origin header. Only the public site origin needs to be accessible from browsers.

V2 is the default. It covers login, initial business details, team management, ordering, kitchen, serving, payment and receipt printing. VITE_API_VERSION=1 selects the older Django integration for transition testing. Its additional management functions are still awaiting v2 migration. Never run two writers against production.


## Related private repositories

[API](https://github.com/bishalbaniya/restaurant-backend) · [Staff web](https://github.com/bishalbaniya/restaurant-web) · [Super admin](https://github.com/bishalbaniya/restaurant-admin) · [Expo app](https://github.com/bishalbaniya/restaurant-mobile)

Each project installs and builds independently. Apply the API migrations before updating clients.
