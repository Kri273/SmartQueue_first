# Developer Guide

## Project layout

| Folder | What it contains |
| --- | --- |
| [`client/`](https://github.com/Kri273/SmartQueue_first/tree/master/client) | React and Vite frontend, including the public booking flow, staff dashboard, and Playwright tests. |
| [`server/`](https://github.com/Kri273/SmartQueue_first/tree/master/server) | Express API, Prisma schema and migrations, booking and data retention logic, and server tests. |

## Run SmartQueue locally

The Windows setup uses Git, PowerShell, Node.js 22.13+ in the 22.x series or Node.js 24.x with npm, and PostgreSQL 16+ with `btree_gist` available. Follow the [README’s Windows setup](https://github.com/Kri273/SmartQueue_first#run-locally-on-windows) to create the database, configure `server/.env`, apply migrations, generate Prisma Client, and start both apps. For a database that already contains bookings, review the [database setup guide](https://github.com/Kri273/SmartQueue_first/blob/master/server/DATABASE_SETUP.md) before applying migrations.

| Local check | Expected result |
| --- | --- |
| [Vite app](http://localhost:5173/) | The client opens at the URL Vite prints, usually port `5173`. |
| [Database health](http://localhost:5101/api/health/database) | The API returns `{"database":"connected"}`. |
| [Register](http://localhost:5173/register) | You can create a demo workspace and follow the [Business Setup guide](https://github.com/Kri273/SmartQueue_first/wiki/Business-Setup) to test a booking. |

The frontend defaults to `http://localhost:5101/api`. If you change the API host or port, set `VITE_API_BASE_URL` in `client/.env` to the new base URL ending in `/api`, then restart Vite.

## Tests and build

Run these commands from `client/` in PowerShell. Install Chromium once before running the browser tests.

```powershell
npx.cmd playwright install chromium
npm.cmd run lint
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run test:e2e:production
```

The application build writes to `client/dist`. Both browser suites mock API responses. The development suite uses port `4173`. The production suite builds into `client/.playwright-preview` and serves it on port `4174`.

Run `npm.cmd test` from `server/`. To include the PostgreSQL integration tests, configure `SMARTQUEUE_TEST_DATABASE_URL` for a separate database. Follow the [integration test setup](https://github.com/Kri273/SmartQueue_first/blob/master/server/DATABASE_SETUP.md#7-run-the-postgresql-integration-tests).

## Public booking API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/public/businesses/:slug` | Read the public business profile, active services, and employees. |
| `GET /api/public/businesses/:slug/availability` | List available start times for a `serviceId`, `employeeId`, and `date` in `YYYY-MM-DD` format. |
| `GET /api/public/businesses/:slug/availability/next` | Find the next available date for the same query, searching up to 60 days after the selected date. |
| `POST /api/public/businesses/:slug/bookings` | Create a guest booking for a service, employee, and start time. Returns HTTP `201` on success. |

Guests can use these routes without signing in. Dashboard routes require a bearer token, and the server checks business membership before giving access to workspace data.

## Booking and retention behavior

- The API calculates available starts in the business’s time zone and checks that the full booking fits. It rechecks availability when saving and returns HTTP `409` when the selected time conflicts with another booking.
- Guest bookings reuse the existing contact profile when the email already belongs to a customer at that business.
- Once the retention migration is applied, cleanup runs at API startup and hourly while the API is running. It removes identifying data from bookings whose scheduled end was at least 90 days ago. See the [README’s booking data retention section](https://github.com/Kri273/SmartQueue_first#booking-data-retention) for the retention rules.

[Back to the SmartQueue wiki](https://github.com/Kri273/SmartQueue_first/wiki)
