# SmartQueue

SmartQueue is an appointment and availability management MVP for service businesses. It includes a bilingual Estonian/English dashboard where team members can review bookings, create appointments, manage booking statuses, add employees and services, and set weekly working hours.

Employees can have multiple working intervals per weekday; gaps represent lunch and other breaks. Booking suggestions use 15-minute start increments and exclude occupied appointments, employee time off, and times outside the configured intervals.

Each business also has a public customer page at `/business/<business-slug>` with services, company details, a free Google Maps embed, and a guest booking flow. Customers choose a service and employee before seeing that employee's available dates and times. New public bookings are revalidated against the business schedule and appear in the dashboard.

Owners and administrators can customize the public page from **Customer page** in the dashboard. Image fields accept HTTPS image URLs, and the business description, contact details, gallery, and brand colors are saved in PostgreSQL.

## Technology

- **Client:** React, Vite, Tailwind CSS, CalendarKit Pro, React DayPicker, date-fns, React Hook Form, and Zod
- **API:** Node.js and Express
- **Database:** PostgreSQL with Prisma

## Run locally on Windows

Start PostgreSQL and set up `server/.env` using the [database setup guide](./server/DATABASE_SETUP.md).
If your database already contains bookings, review the overlap check in that guide before deploying migrations.

Open PowerShell in the project root and start the API.

```powershell
Set-Location .\server
npm.cmd ci
npx.cmd prisma migrate status
npx.cmd prisma migrate deploy
npx.cmd prisma generate
npm.cmd run dev
```

`migrate status` reports pending migrations before the first deployment. After deployment,
visit [the database health endpoint](http://localhost:5101/api/health/database).
It should show `{"database":"connected"}`.

Open a second PowerShell terminal in the project root and start the client.

```powershell
Set-Location .\client
npm.cmd ci
npm.cmd run dev
```

Open the URL Vite prints, usually [localhost:5173](http://localhost:5173/). Leave both terminals
running. The client calls `http://localhost:5101/api` by default. If you change the API port,
set `VITE_API_BASE_URL` in `client/.env` to match and restart Vite.

### Try a booking

1. Open `/register` to create a test business, or sign in at `/login` with an existing account.
2. In the dashboard's **Availability** section, add an employee and working hours for a future day. Add a service and assign it to that employee.
3. Open **Customer page** in the dashboard and follow the preview link. Use **Book a time** to choose the service, employee and a time during those hours.
4. Submit a test booking, return to **Bookings** in the dashboard, and check the week that contains the appointment.

## Client checks

Run these commands from `client/` in PowerShell.

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run test:e2e:production
```

Install the browser once with `npx.cmd playwright install chromium`. The two
Playwright commands run the same [browser scenarios](./client/e2e/) with mocked API
responses. The first uses Vite's development server on port `4173`. The second
builds the client into `client/.playwright-preview` and serves it locally on port
`4174`. Its files and test results are ignored by Git.

Run `npm.cmd test` from `server/` for the availability and configuration tests.
To exercise the API with real PostgreSQL, follow the [disposable database test steps](./server/DATABASE_SETUP.md#7-run-the-postgresql-integration-tests).

The public API is available without authentication at `GET /api/public/businesses/:slug`, `GET /api/public/businesses/:slug/availability`, and `POST /api/public/businesses/:slug/bookings`. Public bookings use the same availability validation as dashboard bookings.
