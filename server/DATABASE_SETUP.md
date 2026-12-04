# SmartQueue database setup

## Stack

- Database: PostgreSQL
- ORM: Prisma ORM
- Prisma schema: `server/prisma/schema.prisma`
- Booking overlap migration: `server/prisma/migrations/20261204170000_protect_booking_overlap/migration.sql`

The Prisma schema defines the tables and relations. The migration history also
includes the PostgreSQL rule that prevents overlapping active bookings.

## 1. Install the server dependencies

```powershell
Set-Location .\server
npm.cmd ci
```

## 2. Configure the database

Create `server/.env` locally and enter your own values. The API and database
health endpoint use the same Prisma connection configured by `DATABASE_URL`.

| Variable | Value |
|---|---|
| `DATABASE_URL` | PostgreSQL connection URL, including the database name |
| `JWT_SECRET` | A randomly generated secret |
| `PORT` | API port, defaults to `5101` |

Use Node.js to generate a secret locally.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Make sure the PostgreSQL server and the `smartqueue` database already exist.

## 3. Apply the committed migrations

From the `server/` directory, use the `prisma7` CLI declared in the server's dependencies. For a database that already contains bookings, review the overlap checks in the next section before applying migrations.

```powershell
npx.cmd prisma7 validate
npx.cmd prisma7 migrate deploy
npx.cmd prisma7 generate
```

`migrate deploy` applies the pending migrations. `generate` prepares Prisma Client for the API.

## 4. Check an existing database before deploying the overlap rule

The migration needs permission to install `btree_gist` and locks the bookings table
while PostgreSQL builds the constraint. Existing overlaps between active bookings for
the same employee cause the migration to fail. Check the data on a backup or isolated
copy and resolve any conflicts with the business before applying it to an existing database.
Databases that already have the original named exclusion constraint can retain it.
`booking-constraints.sql` is the earlier reference file.

On an existing database, run these read-only checks in the query tool before deploying.
Both counts should be zero. A new empty database has no bookings table until the first migration.

```sql
SELECT COUNT(*) AS invalid_active_intervals
FROM bookings
WHERE status IN ('PENDING', 'CONFIRMED') AND start_at >= end_at;

SELECT COUNT(*) AS overlapping_active_pairs
FROM bookings AS a
JOIN bookings AS b
  ON a.employee_id = b.employee_id
 AND a.id < b.id
 AND a.start_at < b.end_at
 AND b.start_at < a.end_at
WHERE a.status IN ('PENDING', 'CONFIRMED')
  AND b.status IN ('PENDING', 'CONFIRMED');
```

## 5. Use Prisma Client in Express

The server creates a shared Prisma client and PostgreSQL adapter in
`server/src/utils/prisma.js`. Controllers import that instance as shown below.

```js
const prisma = require('../utils/prisma');

const bookings = await prisma.booking.findMany({
  where: {
    businessId,
    startAt: {
      gte: new Date(),
    },
  },
  include: {
    customer: true,
    employee: true,
    service: true,
  },
  orderBy: {
    startAt: 'asc',
  },
});
```

## 6. Useful Prisma commands

```powershell
npx.cmd prisma7 studio          # Open the visual database browser
npx.cmd prisma7 migrate dev     # Create and apply migrations during development
npx.cmd prisma7 migrate status  # Check which migrations have been applied
npx.cmd prisma7 migrate deploy  # Apply committed migrations
npx.cmd prisma7 generate        # Regenerate Prisma Client
npx.cmd prisma7 validate        # Validate schema.prisma
```

## 7. Run the PostgreSQL integration tests

Create a separate, disposable PostgreSQL database for tests. The integration
suite writes synthetic accounts and bookings to that database. Open a separate
PowerShell terminal in `server/` and enter the disposable database's URL when
prompted.

```powershell
$smartQueueTestUrl = Read-Host "Disposable PostgreSQL connection URL" -AsSecureString
$env:DATABASE_URL = [System.Net.NetworkCredential]::new("", $smartQueueTestUrl).Password
$env:SMARTQUEUE_TEST_DATABASE_URL = $env:DATABASE_URL
npx.cmd prisma7 migrate status
```

Check the database name shown by Prisma before applying migrations. A fresh test
database reports pending migrations. Run the following commands after confirming the target.

```powershell
npx.cmd prisma7 migrate deploy
npx.cmd prisma7 generate
npm.cmd test
```

The integration suite starts Express on a temporary local port. Close the test
terminal when finished so the database settings stay scoped to that session.
The default test run skips the PostgreSQL suite when `SMARTQUEUE_TEST_DATABASE_URL`
is unset.

## Important implementation notes

- Store booking instants as `TIMESTAMPTZ`; the business timezone is stored on `Business`
  (default `Europe/Tallinn`). Convert local business opening hours to real instants in
  the backend when calculating availability.
- `WorkingHours` supports multiple intervals per weekday. For a lunch break from
  12:00–13:00, store 09:00–12:00 and 13:00–17:00 as two rows.
- `Booking.serviceName`, `durationMinutes`, and `price` are snapshots. Copy them from
  the selected service when the booking is created.
- The exclusion constraint blocks overlapping `PENDING` and `CONFIRMED` bookings for
  the same employee, including simultaneous booking attempts. Catch PostgreSQL
  exclusion-constraint violations in the API and return HTTP 409 Conflict.
- The API creates bookings as `CONFIRMED`. Both `PENDING` and `CONFIRMED` block
  the time until the booking changes to a different status.
- Validate in the backend that the selected customer, employee, and service all belong
  to the booking's business, and that the employee is assigned to that service through
  `EmployeeService`. Foreign keys alone do not enforce all of these cross-table rules.
- When creating a booking, calculate `endAt` from the service duration on the server;
  do not trust a duration or price sent by the browser.
- Normalize emails to lowercase in the backend before saving.
- `dayOfWeek` uses JavaScript's `Date.getDay()` convention: Sunday is 0, Monday is 1.
- The `Customer.userId` field is nullable so guest bookings work in MVP and customer
  accounts can be linked later.
- The schema includes `WaitlistEntry` for future use. The current dashboard and
  customer booking flow have no waitlist controls.
