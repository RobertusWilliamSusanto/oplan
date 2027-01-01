# OPlan

OPlan is a local-first personal task manager built with Next.js App Router and IndexedDB. Public visitors land in an isolated demo workspace, while owners unlock a separate browser database through server-verified password authentication.

## Key Features

- **Local-First Task Storage**: Create, edit, complete, and delete tasks in IndexedDB through Dexie.js with reactive updates via `dexie-react-hooks`.
- **Deadline Grouping & Filters**: View active tasks grouped by Today, Tomorrow, and Upcoming, toggle a collapsible Completed section, or filter by Today, Next 7 Days, and Next 30 Days.
- **Deterministic Priority Sidebar (OPlan OS)**: Scores active tasks by priority and deadline proximity, marks overdue items, estimates focus time, and surfaces the top three priorities beside a live WIB (`Asia/Jakarta`) clock.
- **Isolated Demo & Owner Modes**: Root visitors use the `oplan_demo` IndexedDB database with pre-seeded sample tasks and a reset control. Authenticated owners access `OPlanDatabase` via `/owner` (rewritten at `/` by `src/proxy.ts`), backed by `scrypt` password hashing, HMAC-SHA256 `HttpOnly` session cookies (14-day TTL), a 600 ms minimum failure delay, and CSRF-checked `POST /api/logout`.
- **Validated JSON Backup & Restore**: Export all tasks to JSON and merge-import backups validated with Zod (2 MB payload cap, 5,000-task limit, duplicate ID rejection) inside atomic Dexie transactions.
- **Keyboard Shortcuts & PWA Metadata**: Press `N` to open the new-task modal and `Escape` to close modals. Includes a web app manifest (`public/manifest.json`) and service worker registration in owner mode.

## Tech Stack

- **Framework**: Next.js 16 (App Router), React 19, TypeScript 5
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`)
- **Client Storage**: Dexie.js (`dexie`, `dexie-react-hooks`)
- **Validation**: Zod 4
- **Auth & Crypto**: Node.js `node:crypto` (`scrypt`) and Web Crypto API (`HMAC-SHA256`)
- **Linting & Verification**: ESLint 9 (`eslint-config-next`), TypeScript compiler, and Node.js test scripts

## Environment Variables

OPlan runs in demo mode without environment variables. To enable owner login at `/login`, configure these server-only keys in `.env.local` (or your hosting provider):

- `OWNER_PASSWORD_HASH`: `scrypt` hash in `scrypt:N:r:p:salt:hash` format.
- `SESSION_SECRET`: Signing secret of at least 32 characters for session cookies.

Generate both values with the interactive CLI helper:

```bash
npm run hash:password
```

Rotating `SESSION_SECRET` invalidates all active owner sessions. See `.env.example` for format notes.

## Getting Started

1. Clone the repository and install dependencies:

   ```bash
   git clone https://github.com/RobertusWilliamSusanto/oplan.git
   cd oplan
   npm install
   ```

2. *(Optional)* Configure owner authentication in `.env.local` using `.env.example` and `npm run hash:password`.

3. Start the development server:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000` in your browser.

4. Run verification checks and create a production build:

   ```bash
   npm run verify
   npm run build
   npm run start
   ```

   `npm run build` executes `npm run check:isolation` before building. To run the end-to-end HTTP and proxy integration suite after building:

   ```bash
   npm run test:http
   ```

## License

MIT
