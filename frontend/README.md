# GeoAssist frontend

Simple React JavaScript frontend for Nador, built with Vite.

## Start

Install with `npm ci`. Copy `.env.example` to `.env` if the backend URL differs from `http://localhost:5000/api`. Start the existing backend against a transaction-capable MongoDB, then run `npm run dev` here and open the address Vite prints.

Use the existing seeded accounts. Their initial password is `Demo123456!`; insert-only seed reruns preserve any password changes. The frontend does not seed the database.

## Included in Phase 5

- Real login/logout, session restoration and role-protected routes.
- Client Overview, owned sites with create/edit forms, and geographical locking.
- Breakdown reports, status filtering and protected details/history/existing notes.
- Shared Nador polygons, saved site markers and map click coordinate selection.
- Basic technician account dashboard, unauthorized and not-found pages.
- Responsive plain CSS with loading/error/empty/success feedback.

Folders in `src/`: `components`, `pages`, `layouts`, `context`, `services`, `hooks`. No Redux, TanStack Query or TypeScript. Full technician controls and advanced screens belong to later authorized phases.

## Checks

```powershell
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
```

The 11 browser tests start the real API and seed in a disposable MongoDB replica set. Install backend packages and make `mongod` available first. A specific browser may be selected with `PLAYWRIGHT_EXECUTABLE_PATH` or `PLAYWRIGHT_CHANNEL`; see the working local alternative in [TESTING_GUIDE.md](../TESTING_GUIDE.md#phase-5-the-real-react-screens). Reports/screenshots are ignored by Git.

The build succeeds with a bundle-size advisory. Hosted BrowserRouter routes need a fallback to `index.html`; this phase does not deploy the project. OpenStreetMap backgrounds need internet; sector polygons come from the local source file and are illustrative, not verified official boundaries.

See [CODE_EXPLAINED.md](../CODE_EXPLAINED.md#phase-5-understand-the-react-frontend) for beginner explanations and [PROGRESS.md](../PROGRESS.md) for actual test evidence.
