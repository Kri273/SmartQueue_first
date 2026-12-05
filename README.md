# SmartQueue

SmartQueue is an appointment booking app for service businesses. Customers book through a public business page, and the team manages appointments in a separate dashboard. The sign-in, registration, dashboard, and public pages support Estonian and English.

| Page | What you can do |
| --- | --- |
| `/register` and `/login` | Register a business and its owner account, or sign in to an existing account. |
| `/dashboard` | View the calendar by day or week, filter bookings, create appointments, and manage booking statuses. Owners and administrators can edit employees, services, working hours, and public page settings. |
| `/business/<slug>` | View the business profile and open its `/services`, `/about`, and `/book` pages. Guests can book without an account. |

Employees can have multiple working intervals on the same day. The booking service calculates available starts at 15-minute intervals in the business time zone and checks that the full appointment fits around breaks, time off, and active bookings. The dashboard displays appointments in the device time zone. The server checks availability again before saving and returns HTTP `409` if the time is taken. A guest booking keeps the existing contact details when the email already belongs to a customer at that business.

## Technology

- **Client:** React, Vite, Tailwind CSS, CalendarKit Pro, React DayPicker, date-fns, React Hook Form, and Zod
- **API:** Node.js and Express
- **Database:** PostgreSQL with Prisma

## Run locally on Windows

Use Node.js 22.13 or later in the 22.x series, or Node.js 24.x, with npm. Start PostgreSQL, create a local database, and configure `DATABASE_URL` and `JWT_SECRET` in `server/.env`. The API listens on port `5101` by default. See the [database setup guide](./server/DATABASE_SETUP.md) for the environment variables and the checks to run before migrating a database with existing bookings.

Open PowerShell in the project root and start the API.

```powershell
Set-Location .\server
npm.cmd ci
npx.cmd prisma7 migrate deploy
npx.cmd prisma7 generate
npm.cmd run dev
```

Once the API is running, open the [database health endpoint](http://localhost:5101/api/health/database). The expected response is `{"database":"connected"}`.

Open a second PowerShell terminal in the project root and start the client.

```powershell
Set-Location .\client
npm.cmd ci
npm.cmd run dev
```

Leave both terminals running. Open the URL Vite prints, typically [localhost:5173](http://localhost:5173/). If the API uses a different address, set `VITE_API_BASE_URL` in `client/.env` to the corresponding URL ending in `/api`, then restart Vite.

### Try a booking

1. Open `/register` to create a test business, or sign in at `/login` with an existing account.
2. In **Availability**, add an active employee, set their working hours for the weekday you want to test, and assign an active service to them. Make the working interval long enough for the service.
3. Open **Customer page** and select **Open page preview**. Choose **Book a time** and select the service, employee, date, and an available time.
4. Submit the booking with a test customer's details. Check the confirmation, then return to **Bookings** in the dashboard and open the week that contains the appointment.

## Tests and build

Run the client commands from `client/` in PowerShell. Install Chromium once before running the browser tests.

```powershell
npx.cmd playwright install chromium
npm.cmd run lint
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run test:e2e:production
```

The regular build writes to `client/dist`. Both [Playwright suites](./client/e2e/) mock the API. The development suite uses port `4173`. The production suite builds into `client/.playwright-preview` and serves that build on port `4174`.

Run `npm.cmd test` from `server/` for the availability and configuration tests. The PostgreSQL integration suite runs when `SMARTQUEUE_TEST_DATABASE_URL` is set. Use a separate database as described in the [integration test setup](./server/DATABASE_SETUP.md#7-run-the-postgresql-integration-tests).

## Public booking API

| Endpoint | Purpose |
| --- | --- |
| `GET /api/public/businesses/:slug` | Get the public business profile, active services, and employees. |
| `GET /api/public/businesses/:slug/availability` | List times for `serviceId`, `employeeId`, and a `date` in `YYYY-MM-DD` format. |
| `GET /api/public/businesses/:slug/availability/next` | Find the next bookable date for the same service and employee, searching up to 60 days after the selected date. |
| `POST /api/public/businesses/:slug/bookings` | Create a guest booking for the selected service, employee, and start time. |

These routes are open to guests. Dashboard requests use a bearer token, and the server checks business membership before returning or changing workspace data.
