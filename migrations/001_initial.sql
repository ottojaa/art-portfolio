-- Accounts exist only when created on the command line (scripts/user.ts). There is no sign-up.
create table users (
  id uuid primary key default gen_random_uuid(),
  username text not null check (length(username) between 1 and 100),
  password_hash text not null,
  created_at timestamptz not null default now(),
  password_changed_at timestamptz not null default now(),
  -- Hearts newer than this are "new since last time" in the CMS.
  hearts_seen_at timestamptz not null default now()
);
create unique index users_username_key on users (lower(username));

-- Only the SHA-256 of a session token is stored; the token itself lives in the browser's cookie.
create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index sessions_user_idx on sessions (user_id);

-- A device that has signed in before; its failed attempts are counted apart from strangers'.
create table trusted_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now()
);

create table login_attempts (
  id bigint generated always as identity primary key,
  username text not null,
  bucket text not null,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);
create index login_attempts_username_idx on login_attempts (username, bucket, created_at);

create table artworks (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null check (length(title) between 1 and 200),
  year integer check (year between 1000 and 3000),
  width_cm double precision check (width_cm > 0),
  height_cm double precision check (height_cm > 0),
  support text not null default 'kangas' check (support in ('kangas', 'paperi', 'muu')),
  support_other text,
  media text[] not null default '{}',
  -- null: no frame. Otherwise the kind of frame (puu, musta, valkoinen, or her own words).
  frame text,
  frame_width_cm double precision check (frame_width_cm >= 0),
  glazing text not null default 'ei' check (glazing in ('ei', 'lasi', 'akryyli')),
  mat boolean not null default false,
  mat_width_cm double precision check (mat_width_cm >= 0),
  hangs_both_ways boolean not null default false,
  -- Her corrections to the colours found in the main photo, kept apart so a new photo never overwrites them.
  colours_added text[] not null default '{}',
  colours_removed text[] not null default '{}',
  colour_note text not null default '',
  description text not null default '',
  wall_colour text,
  room jsonb,
  sort_order double precision not null default 0,
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  given boolean not null default false,
  -- Private to the CMS: never read by the public side.
  given_to text,
  revision integer not null default 1,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint artworks_size_to_publish check (status <> 'published' or (width_cm is not null and height_cm is not null))
);
create index artworks_public_idx on artworks (status, deleted_at, sort_order);

-- Every address an artwork has ever had, so old links keep working after a rename and are never reused by another work.
create table artwork_slugs (
  slug text primary key,
  artwork_id uuid not null references artworks (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table artwork_photos (
  id uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references artworks (id) on delete cascade,
  is_main boolean not null default false,
  sort_order double precision not null default 0,
  -- The original, byte for byte, relative to the storage folder. Never changed or replaced.
  original_path text not null,
  original_sha256 text not null,
  original_mime text not null,
  original_bytes integer not null,
  original_filename text not null default '',
  -- Size of the photo as you see it (after EXIF orientation); the corners are in these pixels.
  width integer not null,
  height integer not null,
  rendition_id uuid,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index artwork_photos_one_main on artwork_photos (artwork_id) where is_main and deleted_at is null;

-- One processing of a photo: its crop, the web pictures and what was measured from them.
create table photo_renditions (
  id uuid primary key default gen_random_uuid(),
  photo_id uuid not null references artwork_photos (id) on delete cascade,
  corners jsonb,
  size_cm jsonb,
  width integer not null,
  height integer not null,
  files jsonb not null,
  lqip text not null,
  average_colour text not null,
  palette text[] not null,
  colours text[] not null,
  colour_shares jsonb not null,
  luminance jsonb not null,
  created_at timestamptz not null default now()
);
alter table artwork_photos
  add constraint artwork_photos_rendition_fk foreign key (rendition_id) references photo_renditions (id);

-- Pages and the site settings: a draft and every published version.
create table documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('home', 'page', 'settings')),
  slug text not null unique,
  sort_order double precision not null default 0,
  draft jsonb not null,
  draft_revision integer not null default 1,
  draft_saved_at timestamptz not null default now(),
  published_version_id uuid,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index documents_one_home on documents (kind) where kind in ('home', 'settings');

create table document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents (id) on delete cascade,
  number integer not null,
  content jsonb not null,
  published_at timestamptz not null default now(),
  published_by uuid references users (id) on delete set null,
  unique (document_id, number)
);
alter table documents
  add constraint documents_published_version_fk foreign key (published_version_id) references document_versions (id);

-- A heart: a name and an anonymous device token. Only its hash is stored.
create table hearts (
  id uuid primary key default gen_random_uuid(),
  artwork_id uuid not null references artworks (id) on delete cascade,
  device_hash text not null,
  name text not null check (length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (artwork_id, device_hash)
);
create index hearts_created_idx on hearts (created_at);
