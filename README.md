# GeoAssist

GeoAssist is a work-in-progress geolocated intervention management application.

- `backend/`: Express and MongoDB service with user, sector, site, and intervention models.
- `frontend/`: React application scaffold built with Vite.

## Local development

Install dependencies with `npm ci` in both `backend/` and `frontend/`.

Copy `backend/.env.example` to `backend/.env`, then configure your MongoDB connection. Start the backend with `npm run dev` from `backend/` and the frontend with `npm run dev` from `frontend/`.

The backend connects to MongoDB and initializes model indexes before listening on the configured port. Its health endpoint is `GET /api/health`.

## Checks

From `frontend/`, run `npm run lint` and `npm run build`.

Backend automated tests and seed data are not implemented yet; the existing test and seed scripts are placeholders.

Local environment files, dependencies, and build output are excluded from Git. Commit only placeholder values in environment examples.
