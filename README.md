# SmartQueue

SmartQueue is an appointment and availability management MVP for service businesses. It includes a bilingual Estonian/English dashboard where team members can review bookings, create appointments, manage booking statuses, add employees and services, and set weekly working hours.

Employees can have multiple working intervals per weekday; gaps represent lunch and other breaks. Booking suggestions use 15-minute start increments and exclude occupied appointments, employee time off, and times outside the configured intervals.

Each business also has a public customer page at `/business/<business-slug>` with services, company details, a free Google Maps embed, and a guest booking flow. Customers choose a service and employee before seeing that employee's available dates and times. New public bookings are revalidated against the business schedule and appear in the dashboard.

Owners and administrators can customize the public page from **Customer page** in the dashboard. Image fields accept HTTPS image URLs, and the business description, contact details, gallery, and brand colors are saved in PostgreSQL.

## Technology

- **Client:** React, Vite, Tailwind CSS, CalendarKit Pro, React DayPicker, date-fns, React Hook Form, and Zod
- **API:** Node.js and Express
- **Database:** PostgreSQL with Prisma

## Run locally

1. Configure PostgreSQL and create the local server environment file using the [database setup guide](./server/DATABASE_SETUP.md).
2. In `server/`, install dependencies, apply database migrations, and start the API:

   ```sh
   npm ci
   npx prisma migrate deploy
   npx prisma generate
   npm run dev
   ```

3. In `client/`, install dependencies and start Vite:

   ```sh
   npm ci
   npm run dev
   ```

The client uses `http://localhost:5101/api` by default. Set `VITE_API_BASE_URL` in `client/.env` if the API runs at a different address. The server defaults to port `5101`.

## Client checks

Run these commands from `client/`:

```sh
npm run lint
npm run build
npm run test:e2e
```

The Playwright end-to-end tests are in [`client/e2e/`](./client/e2e/). Install the browser once with `npx playwright install chromium` from `client/`.

The API's availability rules have focused Node.js tests in `server/test/`; run them from `server/` with `npm test`.

The public API is available without authentication at `GET /api/public/businesses/:slug`, `GET /api/public/businesses/:slug/availability`, and `POST /api/public/businesses/:slug/bookings`. Public bookings use the same availability validation as dashboard bookings.

## Tehniline ülevaade praktikaks

| Osa | Vastutus rakenduses |
|---|---|
| React ja Vite | React kuvab sisselogimise, tööruumi ja kliendilehe. Vite käivitab arendusserveri ning koostab veebirakenduse. |
| Express | API marsruut suunab päringu kontrollerisse. Tööruumi päringul kontrollitakse kasutaja JWT-d ja ettevõtte liikmesust. |
| Broneerimisteenus | Nii tööruum kui ka kliendileht kasutavad sama teenust. See kontrollib töötaja ja teenuse seost ning arvutab vabad ajad tööaegade, puudumiste ja aktiivsete broneeringute põhjal. |
| Prisma ja PostgreSQL | Prisma saadab päringud andmebaasi. Kliendikirje ja broneering salvestatakse ühes tehingus. Pärast vastava migratsiooni rakendamist keelab PostgreSQL ühe töötaja kattuvad aktiivsed broneeringud. |
| Testid | Node.js-i testid kontrollivad ajareegleid ja API käitumist. Playwright kontrollib kasutaja tegevusi brauseris. API integratsioonitestid vajavad eraldi testandmebaasi. |

Broneeringu viimaseks kontrolliks arvutab server valitud aja uuesti. Kui teine
klient jõudis aja juba võtta, vastab API koodiga `409`. Külalisbroneeringu kinnitus kuvab teenuse, töötaja nime ja
aja. Olemasoleva kliendi kontaktandmed jäävad külalisbroneeringul samaks.

- [Broneerimisteenus ja ajareeglid](./server/src/services/bookingService.js)
- [Andmemudel](./server/prisma/schema.prisma)
- [API integratsioonitestid](./server/test/booking.integration.test.js)
