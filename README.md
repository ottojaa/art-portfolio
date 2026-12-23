# Art portfolio

A gallery site and a small CMS for one painter's work, in Finnish. Visitors browse the paintings, filter them by
colour and mark the ones they would like with a heart; the artist adds works and photos, builds her pages from
blocks, and publishes when she is ready. It runs on its own: Next.js, Postgres, and a folder for the photos.

The site's name, the artist's name and every text she writes live in the database. The repository holds no names,
no photos and nothing about where it is hosted.

## Run it

You need Node 22.12 or newer and pnpm (`corepack enable`). No Docker, no `.env`.

```bash
pnpm install
pnpm dev                 # http://localhost:3000
pnpm user:create         # in another terminal: asks for a username and a password
```

Then sign in at <http://localhost:3000/hallinta>.

Without `DATABASE_URL`, `pnpm dev` runs an in-process Postgres ([PGlite](https://pglite.dev)) stored in `.data/dev-db`,
brings its tables up to date, and serves it on a localhost port so the command-line tools can use it while the dev
server runs. Photos go to `.data/storage`. Both are git-ignored; delete `.data` to start again.

With `DATABASE_URL` set, everything uses that Postgres instead. The SQL is the same for both.

### Demo content

```bash
pnpm seed:demo <folder of pictures> [demo.json]
```

Fills an empty database with artworks, a home page, text pages and settings, running every picture through the real
photo pipeline. The JSON (default `<folder>/demo.json`) names each artwork's picture file in the folder; see
`scripts/seed-demo.ts` for its shape. It refuses to run in production and on a database that already has content.
No pictures are kept in this repository.

An artwork may carry a `ref` (say `"w07"`); a block names it as `"@w07"` anywhere in its props, such as a list of works,
and the seed puts in that artwork's id. An artwork's `addedAt` date becomes its publishing date, and dated works are put
newest first, so "latest" and the order of all works come out as dated.

## Accounts

Accounts exist only when made on the command line. There is no sign-up, no e-mail and no third-party sign-in.

```bash
pnpm user:create             # a new account; the password is typed at a prompt, never given as an argument
pnpm user:reset-password     # a new password for an account; ends all of its sessions
```

A session lasts a year from its last use and lives in the `sessions` table (delete a row to end it). Changing the
password in the CMS ends the other sessions. Repeated wrong passwords are slowed down, never locked out: a device that
has signed in before is counted on its own, so failures from elsewhere don't slow it.

## Test

```bash
pnpm verify      # lint, types, tests and a production build
pnpm test        # just the tests (vitest), on an in-memory Postgres
```

## How it is put together

| Where | What |
| --- | --- |
| `app/(public)` | The public pages: home, all works, an artwork, a text page, the 404 and error pages. Their styles are in `app/(public)/styles`, ported from the design round's prototype with its class names, and used only by these pages. |
| `components/public` | What the pages draw with: a work hung at true size, frames, the six heroes, the viewer, the heart, the header, and the page transitions (`transitions.tsx` says how they work). |
| `app/hallinta` | The CMS. Every page, action and route checks the session itself (`lib/auth/guard.ts`); `tests/entry-points.test.ts` fails if one doesn't. |
| `app/kuvat` | Serves the web pictures: published works' to anyone (cached for a year), others only to a signed-in session. |
| `lib/photos` | The photo pipeline: keeps the original byte for byte, turns by EXIF, reads HEIC, straightens from four corners to the real size, makes AVIF and WebP sizes, a blurred preview, the palette, the colour families and a brightness map. Published pictures carry no metadata. |
| `lib/documents` | Pages and site settings: a draft, Julkaise, and every published version kept. |
| `blocks/` | The page builder's block types. Adding one is a file here and a line in `blocks/index.ts`. |
| `lib/public` | Everything the public side may read (it never selects private fields), and the rules the pages share: label rows, frame sizes, the all-works address. |
| `lib/site/colour.ts`, `lib/heroes/readability.ts` | Colour arithmetic and Panoraama's readability rule: plain functions, for the site and the CMS alike. |
| `lib/labels/fi.ts` | Every fixed text, in Finnish. Another language is one more file of the same type. |
| `migrations/` | Plain SQL, applied in order at start-up (and by `pnpm db:migrate`). |
| `app/fonts` | Cormorant Garamond and Inter, self-hosted, with their licences (SIL OFL 1.1). |

Search engines get `noindex` on every response (pages and pictures) and no sitemap until the "Näkyy hakukoneille"
setting is published.

## Containers

`docker-compose.yml` runs the site with its own Postgres for local use. Make an account in it with
`docker compose --profile tools run --rm migrate pnpm user:create`.

### On a server

`docker-compose.prod.yml` takes everything specific to the machine from `.env.production` (see the comment at its
top), and listens on the loopback address only: put a reverse proxy or a tunnel in front, and name the header that
carries the visitor's address in `CLIENT_IP_HEADER`. Additions for one machine go in an untracked
`docker-compose.server.yml`.

```bash
bash scripts/deploy.sh                        # fetch main, build, dump the database, migrate, start, wait for health
bash scripts/backup.sh                        # dump the database and copy the photos; run it daily
bash scripts/tools.sh pnpm user:create        # any of the command-line tools
```

Backups go to `BACKUP_DIR` (from `.env.production`): the newest 14 daily dumps and 7 from before deploys, and a copy
of the photo storage from which nothing is ever deleted. To restore, stop the site, load a dump, and copy the photos
back:

```bash
docker stop art-portfolio
docker exec -i art-portfolio-postgres sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --single-transaction' < <dump>
rsync -a <BACKUP_DIR>/storage/ <ART_PORTFOLIO_STORAGE>/
docker start art-portfolio
```

## Licence

MIT, see `LICENSE`. The fonts are under the SIL Open Font License (`app/fonts/LICENSE-*.txt`).
