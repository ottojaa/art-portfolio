# Art Portfolio

Self-hosted art portfolio and lightweight CMS built with Next.js App Router, Kysely, PostgreSQL, Auth.js, Tailwind CSS, and Docker.

## What is included

- Public portfolio homepage and artwork detail pages
- Admin sign-in with Google OAuth
- Role-aware CMS shell for posts, pages, layout blocks, and wishlist insights
- Kysely-backed PostgreSQL schema and SQL migrations
- Anonymous or signed-in wishlist tracking
- Local upload route and `/public/uploads` storage
- Dockerfile and compose setup with an app-owned PostgreSQL container

## Database

Art Portfolio runs independently from Reverie. Its compose file owns an `art-portfolio-postgres` container and a project-scoped Postgres volume.

For local host development, use the exposed port:

```env
DATABASE_URL=postgresql://art_user:art_password@localhost:5433/art_portfolio
```

Inside Docker, the app uses the internal service hostname:

```env
DATABASE_URL=postgresql://art_user:art_password@postgres:5432/art_portfolio
```

## Development

```bash
pnpm install
cp .env.example .env
docker compose up -d postgres
pnpm db:migrate
pnpm dev
```

Set `ADMIN_EMAILS` to the Google account that should become the first admin.

Email/password signup requires email verification. Configure SMTP in `.env` to send verification emails, or leave `SMTP_HOST` / `SMTP_FROM` empty during local development and read the verification link from the server console.

## Docker

The included `docker-compose.yml` starts both the app and its own Postgres service. The app binds to `127.0.0.1:3001`; Postgres binds to `127.0.0.1:5433` to avoid colliding with Reverie.

```bash
docker compose up -d --build
```

Run migrations in Docker with:

```bash
docker compose --profile tools run --rm migrate
```

## Production Deployment

The production flow mirrors Reverie:

- GitHub Actions SSHes into the server.
- The server repository lives at `/opt/art-portfolio`.
- Secrets live in `/opt/art-portfolio/.env.production`.
- `scripts/deploy.sh` builds images, starts Postgres, runs migrations, starts the app, and prunes old images.

Required `.env.production` values:

```env
POSTGRES_USER=art_user
POSTGRES_PASSWORD=change-this
POSTGRES_DB=art_portfolio
AUTH_SECRET=change-this
AUTH_TRUST_HOST=true
ADMIN_EMAILS=artist@example.com
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
```

## Next steps

- Add edit forms for post images and block reordering.
- Add thumbnail generation for uploads.
- Decide whether production uploads stay local or move to MinIO/S3-compatible storage.
