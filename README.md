# SmartQueue

SmartQueue is an appointment booking app for service businesses. Customers book through a public business page, and staff manage appointments, services, employees, and working hours in a dashboard. The interface supports Estonian and English.

| Page | What you can do |
| --- | --- |
| `/register` and `/login` | Register a business and its owner account, or sign in to an existing account. |
| `/dashboard` | View the calendar by day or week, filter bookings, create appointments, and manage booking statuses. Owners and administrators can edit employees, services, working hours, and public page settings. |
| `/business/<slug>` | View the business profile and open its `/services`, `/about`, and `/book` pages. Guests can book without an account. |

Employees can have multiple working intervals on the same day. The booking service calculates available starts at 15-minute intervals in the business time zone and checks that the full appointment fits around breaks, time off, and active bookings. The dashboard displays appointments in the device time zone. The server checks availability again before saving and returns HTTP `409` if the time is taken. A guest booking keeps the existing contact details when the email already belongs to a customer at that business.

## Project layout

- [`client/`](./client/) contains the React and Vite frontend, including the public booking flow, staff dashboard, and Playwright tests.
- [`server/`](./server/) contains the Express API, Prisma schema and migrations, and server tests.

## Run locally on Windows

Use Git, PowerShell, Node.js 22.13+ in the 22.x series or Node.js 24.x with npm, and a running PostgreSQL 16+ instance with `btree_gist` available. The PostgreSQL user in `DATABASE_URL` must be able to create tables and install that extension in the app database. [PostgreSQL extension documentation](https://www.postgresql.org/docs/16/btree-gist.html)

1. Clone the repository and open its root in PowerShell.

   ```powershell
   git clone https://github.com/Kri273/SmartQueue_first.git
   Set-Location .\SmartQueue_first
   ```

2. Create an empty local database named `smartqueue` in pgAdmin, or run this command if the PostgreSQL tools are on your `PATH`. Use the PostgreSQL user you plan to configure in the next step.

   ```powershell
   createdb -h localhost -p 5432 -U postgres smartqueue
   ```

3. Configure the API in `server/.env`. The example generates a local JWT secret. Replace the database password placeholder in the file with the URL-encoded password for your PostgreSQL user. Adjust the host, port, user, or database name if you used different values.

   ```powershell
   Set-Location .\server
   $smartQueueJwt = node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   @"
   DATABASE_URL=postgresql://postgres:REPLACE_WITH_PASSWORD@localhost:5432/smartqueue
   JWT_SECRET=$smartQueueJwt
   PORT=5101
   "@ | Set-Content -Encoding ascii .env
   notepad .env
   ```

4. In the same terminal, install the server dependencies, apply the migrations, generate Prisma Client, and start the API. For a database that already contains bookings, review the [database setup guide](./server/DATABASE_SETUP.md) before applying migrations.

   ```powershell
   npm.cmd ci
   npx.cmd prisma7 migrate deploy
   npx.cmd prisma7 generate
   npm.cmd run dev
   ```

   Open the [database health endpoint](http://localhost:5101/api/health/database). It should return `{"database":"connected"}`.

5. In a second PowerShell terminal opened at the repository root, install the client dependencies and start Vite. Leave both terminals running.

   ```powershell
   Set-Location .\client
   npm.cmd ci
   npm.cmd run dev
   ```

   Open the URL Vite prints, typically [http://localhost:5173](http://localhost:5173/). The client defaults to `http://localhost:5101/api`. If you change the API port or host, set `VITE_API_BASE_URL` in `client/.env` to the corresponding URL ending in `/api` and restart Vite. For example, `VITE_API_BASE_URL=http://localhost:5102/api` points at an API on port `5102`.

## Demo walkthrough

1. Open [Register](http://localhost:5173/register) and create a business with a test address such as `owner@example.com` and a password of at least eight characters. You can switch the interface to English with the language button.
2. In the dashboard, go to **Availability → Add employee**. Enter a name such as **Alex Demo** and save.
3. Choose **Add service**, enter **Consultation**, set the duration to 30 minutes and the price to €25, select **Alex Demo** under the employee assignment, and save.
4. Under **Working hours**, expand **Alex Demo**. Pick a weekday that occurs on a future date, edit its hours, add an interval such as **09:00–12:00**, and save.
5. Go to **Customer page → Open page preview**. In the new tab, choose **Book a time**, select the service and employee, then choose a future date on the weekday you configured and one of the times. Enter a guest name and a test address such as `guest@example.com`, submit, and check the confirmation.
6. Return to the dashboard's **Bookings** page, use the arrows to open the week of the appointment, and check the guest name, time, and status. Select **Booking details** to view the employee and contact information.

## Booking data retention

After the retention migration is applied, the API removes identifying details from bookings once their scheduled end is at least 90 days old. Cleanup runs at startup and hourly while the API is running. It keeps the booking time, service, and status for reporting and retains a customer's contact profile while it is linked to a newer booking, a user account, or a waitlist entry. The public booking form explains the policy. Provide business contact details under **Customer page** so customers can reach you about privacy requests.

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
