# Pila release procedure

Use [the local rehearsal](local-deployment.md) for laptop testing. The release stack publishes ports 80 and 443 and sends real email. Run it first on a dedicated staging host with synthetic users, a staging database and an approved test recipient. Keep the previous image and configuration available.

## Before startup

1. Confirm [operating rules](live-review.md#operating-rules-for-release-review), public directory visibility, retention periods and who owns recovery. Set a backup schedule using [backup-host.sh](../deploy/backup-host.sh), encrypt off-host backups and rehearse a restore to a separate database before upgrading.
2. Point one DNS hostname directly at the Docker host. Allow inbound TCP 80 and 443 for Caddy. Use a single app replica and a single proxy. The login limit is in memory and shared across authentication routes. Another load balancer or CDN requires a separate trusted-proxy review. Reserve 172.29.244.0/24 or change the subnet, allocation range, proxy address and PILA_PROXY_IP together.
3. Provision a private PostgreSQL 16 database. Use a dedicated non-superuser migration login that owns the schema (`pila_owner`) and an independent login named `pila_runtime` without ownership, inherited grants or role creation rights (see [provision-roles.sql](../deploy/provision-roles.sql)). Configure certificate-verified database transport for remote connections and test it with both clients. Keep staging and production separate. Never seed either database.
4. Have a secret manager mount a directory outside the checkout. Each file must use LF line endings and contain one raw value without quotes or extra whitespace. Use runtime_url for the application PostgreSQL URL, migration_url for the migration URL and mail_key for the Resend key. Make each file readable by the container `node` user (UID/GID `1000`, for example `0640` with group `1000` or `0400`/`0600` owned by UID `1000`), while restricting access to the deployment account and that container user. Verify the sender domain before enabling mail. Inspect queued notices before reusing any database.
5. Set PILA_DOMAIN to the bare hostname, RESEND_FROM to the verified sender address and PILA_SECRET_DIR to the absolute secret directory. Supply these through the deployment environment. Do not put credentials in the Compose file, Git, shell history or a build argument.

## Staging and rollout

Run from the repository root on the release host with Docker Compose. The migration profile is a one-off job. Stop on any nonzero exit. For an existing installation, pause writes and take a verified snapshot before migrations.

~~~sh
set -eu
export COMPOSE_FILE=compose.release.yaml
docker compose --profile migration config --quiet
docker compose --profile migration build app migrate
docker compose run --rm migrate
docker compose run --rm migrate
~~~

Expect no pending migrations on replay. As the schema owner, apply [runtime-grants.sql](../deploy/runtime-grants.sql) to the same database. For example, configure a protected psql connection service named pila_owner and run the following commands.

~~~sh
psql service=pila_owner -X -v ON_ERROR_STOP=1 -f deploy/runtime-grants.sql
docker compose up -d --wait app proxy
curl --fail --silent --show-error "https://$PILA_DOMAIN/health"
curl --fail --silent --show-error "https://$PILA_DOMAIN/api/directory" >/dev/null
~~~

Check that the runtime login cannot create tables or modify _prisma_migrations. Add explicit grants for new application tables in future releases. The runtime container receives no migration secret. You can automate the endpoint, security-header, rate-limit and runtime-grant checks with [verify-staging.mjs](../deploy/verify-staging.mjs):

~~~sh
RUNTIME_DATABASE_URL="$(tr -d '\r' < "$PILA_SECRET_DIR/runtime_url")" node deploy/verify-staging.mjs "https://$PILA_DOMAIN" --check-rate-limit --check-db-grants
~~~

On first setup, register the intended administrator in /app, verify the email and set ADMIN_EMAIL and ORG_NAME in the operator shell. With COMPOSE_FILE still set, run once.

~~~sh
docker compose exec -T app sh -ec 'DATABASE_URL="$(tr -d "\r" < /run/secrets/runtime_url)" exec node build/src/bootstrap.js "$@"' sh "$ADMIN_EMAIL" "$ORG_NAME"
~~~

Check verification and password reset links, role restrictions, booking conflicts, cancellation, queue updates, sign-out and reload in separate browser profiles. Confirm that changing a client-supplied forwarded address cannot reset the authentication limit. Check certificate renewal, database backups, mail failures and application health in monitoring. Promote only after staging passes and the team approves the release.

## Recovery

If a check fails, keep traffic paused. Record the failing revision and migration status. Redeploy the previous image only if compatible with the current schema. Otherwise restore the pre-upgrade snapshot into a separate database, reconcile writes since the snapshot and validate data and grants before switching connections. Recreate containers after changing mounted credentials. Repeat health and role checks before reopening traffic. Keep the original database and certificate volume until recovery is confirmed.
