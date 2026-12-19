# Multi-Branch_Management_system
Multi-Branch Service Booking and Queue Management System

## Pila directory

- [Local setup, demo accounts and verification](frontend/docs/Integration.md)
- [System architecture and entity relationships](docs/architecture.md)
- [OpenAPI contract](docs/openapi.yaml)
- [Frontend previews](frontend/README.md)

[GitHub Actions](.github/workflows/directory.yml) runs builds, formatting, backend tests and Chromium flows against disposable PostgreSQL on pull requests, manual runs and pushes to dev or main. Successful pushes package the compiled directory, backend, dependency manifests, migrations and contract as a downloadable artifact. Deployment requires a hosting target and approval for public directory access.

To run an extracted artifact on Node 24, supply DATABASE_URL for a migrated database, then run `npm ci --omit=dev` and `npm start` in its backend folder. Keep the sibling frontend folder in place. Apply migrations separately from a full checkout. Demo seed files are excluded.
