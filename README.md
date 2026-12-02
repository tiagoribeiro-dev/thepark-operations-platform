# The Park Operations Platform

Internal web platform that runs day-to-day staff operations at **The Park VR** (The Park Playground franchise) — shift scheduling, time tracking, bookings and customer check-in in one place. Used by 200+ staff members and admins across The Park venues.

## Features

- **Shift scheduling** — generates weekly schedules from employee availability; staff can swap shifts, with an audit log of every change.
- **Time tracking** — digital timesheet with Excel import/export and a correction workflow, replacing manual hour books.
- **Bookings** — daily view of reservations, with CSV/Excel import from the booking system.
- **QR-code customer check-in** — visitors scan a QR code and register themselves; the data feeds a leads list.
- **Statistics** — dashboards for marketing channels, referrals and customer cities.
- **Role-based access** — Host, Manager and Admin roles; admins grant extra modules per person.
- **Bilingual** — Portuguese / English interface.

## Tech stack

Next.js 14 (App Router) · TypeScript · MongoDB + Mongoose · NextAuth · Tailwind CSS · SheetJS · Vercel

**Scale:** 14 pages · 27 API routes · ~14k lines of TypeScript

## Getting started

```bash
git clone https://github.com/tiagoribeiro-dev/thepark-operations-platform.git
cd thepark-operations-platform
npm install
```

Create a `.env.local` file:

```env
MONGODB_URI=your-mongodb-connection-string
NEXTAUTH_SECRET=a-long-random-string
```

```bash
npm run dev   # http://localhost:3000
```

## Author

**Tiago Ribeiro** — [LinkedIn](https://www.linkedin.com/in/tiago-dos-santos-ribeiro-4b8572200/) · [GitHub](https://github.com/Kayo04)
