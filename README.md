# Multi-Branch_Management_system
Multi-Branch Service Booking and Queue Management System

## Local live application

Open [the review guide](docs/live-review.md) for the PostgreSQL-backed application at /app, API summary, provisional rules and test steps. The public directory and file previews are separate.

See the [local Docker deployment guide](docs/local-deployment.md) for HTTPS, migrations, first-admin setup and backup verification. See the [release procedure](docs/release.md) for staging and public hosting.

## Pila directory

- [Local setup, demo accounts and verification](frontend/docs/Integration.md)
- [System architecture and entity relationships](docs/architecture.md)
- [OpenAPI contract](docs/openapi.yaml)
- [Frontend previews](frontend/README.md)

[GitHub Actions](.github/workflows/directory.yml) runs builds, formatting, backend tests and Chromium flows against disposable PostgreSQL on pull requests, manual runs and pushes to dev or main. Successful pushes package the compiled application and directory, backend, dependency manifests, migrations and contract as a downloadable artifact. Deployment requires a hosting target and approval for public directory access.

To run an extracted artifact on Node 24, supply DATABASE_URL for a migrated database, then run `npm ci --omit=dev` and `npm start` in its backend folder. Keep the sibling frontend folder in place. Apply migrations separately from a full checkout. Demo seed files are excluded.

## Dashboard walkthrough

Read the [role guide](docs/dashboard-guide.md) or open the [ten-slide defense presentation](docs/defense.html) locally and use Page Down.
