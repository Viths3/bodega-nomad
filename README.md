# Bodega Nomad

Java 21 and Spring Boot inventory adjustment demo. Each browser session gets its own workspace with two fictional companies, Andes and Costa. The same SKU starts with different stock in each company. Start as an operator, record a physical count of seven units for CBL-01 in Andes, then switch to supervisor to approve. The audit log shows both actors and timestamps. Switch to Costa to see that its stock stays at 24.

## Architecture

Spring Security enforces route roles and CSRF protection. A server-side principal holds the current workspace, company and role, so inventory requests never supply their tenant. In a deployed product, a trusted identity provider and membership records would supply those claims. Role switching is a deliberate feature of this public-data demo.

Flyway creates the PostgreSQL schema. Approvals lock the adjustment row, check the stock revision, and commit the stock update with the audit record. Retrying the same approval returns the existing result. A concurrent adjustment against an old stock revision returns HTTP 409 rather than overwriting newer data.

## Run locally

Run `docker compose up --build -d` and open [Bodega Nomad](http://localhost:8895). Compose exposes only the application on loopback. The API contract is available at `/openapi.yaml`. Use `docker compose down` to stop while retaining demo data.

Run `mvn -B verify` with Java 21 and Docker to test the real PostgreSQL database via Testcontainers. A disposable PostgreSQL database may also be provided with `BODEGA_TEST_DB`, `BODEGA_TEST_USER` and `BODEGA_TEST_PASSWORD`.

The demo covers counted-stock adjustments. Direct stock exits and production account provisioning are outside this version.
