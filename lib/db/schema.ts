import type { ColumnType, Generated } from "kysely";

type CreatedAt = ColumnType<Date, Date | string | undefined, never>;
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type NullableTimestamp = ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
type Json<T> = ColumnType<T, string, string>;
/** A column with a database default: optional on insert. */
type WithDefault<T> = ColumnType<T, T | undefined, T>;
type NullableJson<T> = ColumnType<T | null, string | null | undefined, string | null>;

export type ArtworkStatus = "draft" | "published" | "hidden";
export type Support = "kangas" | "paperi" | "muu";
export type Glazing = "ei" | "lasi" | "akryyli";
export type DocumentKind = "home" | "page" | "settings";

/** A point in the photo's own pixels, as it is seen (after EXIF orientation). */
export interface Point {
  x: number;
  y: number;
}
/** Top-left, top-right, bottom-right, bottom-left: the painting's corners in the photo. */
export type Corners = [Point, Point, Point, Point];

export interface RenditionFile {
  width: number;
  height: number;
  format: "avif" | "webp";
  file: string;
  bytes: number;
}

export interface LuminanceMap {
  n: number;
  lo: number[];
  mid: number[];
  hi: number[];
}

/** Her light fix for a crop: each from -1 to 1, 0 meaning as photographed. */
export interface LightAdjust {
  brightness: number;
  warmth: number;
}

/** What waits for Julkaise on a published work: the whole form, and the photos as they will be. */
export interface PendingEdits {
  /** The artwork form as she left it, in the shape of `ArtworkInput`. */
  fields: Record<string, unknown>;
  photos: {
    /** Every photo that will show, in order; the first is not necessarily the main one. */
    order: string[];
    main: string | null;
    /** Photos whose picture changes (a new crop, or a new photo), by photo id. */
    renditions: Record<string, string>;
  };
}

export interface UsersTable {
  id: Generated<string>;
  username: string;
  password_hash: string;
  created_at: CreatedAt;
  password_changed_at: Timestamp;
  hearts_seen_at: Timestamp;
  first_steps_closed_at: NullableTimestamp;
}

export interface SessionsTable {
  id: Generated<string>;
  user_id: string;
  token_hash: string;
  user_agent: string | null;
  created_at: CreatedAt;
  last_used_at: Timestamp;
  expires_at: Timestamp;
}

export interface TrustedDevicesTable {
  id: Generated<string>;
  user_id: string;
  token_hash: string;
  created_at: CreatedAt;
  last_used_at: Timestamp;
}

export interface LoginAttemptsTable {
  id: Generated<string>;
  username: string;
  bucket: string;
  succeeded: boolean;
  created_at: CreatedAt;
}

export interface ArtworksTable {
  id: Generated<string>;
  slug: string;
  title: string;
  year: number | null;
  width_cm: number | null;
  height_cm: number | null;
  support: Support;
  support_other: string | null;
  media: string[];
  frame: string | null;
  frame_width_cm: number | null;
  glazing: Glazing;
  mat: boolean;
  mat_width_cm: number | null;
  hangs_both_ways: boolean;
  colours_added: string[];
  colours_removed: string[];
  colour_note: string;
  description: string;
  wall_colour: string | null;
  valo_tint: WithDefault<string | null>;
  band_colour: WithDefault<string | null>;
  room: NullableJson<Record<string, unknown>>;
  sort_order: WithDefault<number>;
  status: ArtworkStatus;
  given: boolean;
  given_to: string | null;
  revision: Generated<number>;
  /** Edits to a published work that wait for Julkaise (lib/artworks/pending.ts). */
  pending: NullableJson<PendingEdits>;
  published_at: NullableTimestamp;
  created_at: CreatedAt;
  updated_at: Timestamp;
  deleted_at: NullableTimestamp;
}

export interface ArtworkSlugsTable {
  slug: string;
  artwork_id: string;
  created_at: CreatedAt;
}

export interface ArtworkPhotosTable {
  id: Generated<string>;
  artwork_id: string;
  is_main: boolean;
  sort_order: WithDefault<number>;
  original_path: string;
  original_sha256: string;
  original_mime: string;
  original_bytes: number;
  original_filename: string;
  width: number;
  height: number;
  rendition_id: string | null;
  client_key: string | null;
  created_at: CreatedAt;
  deleted_at: NullableTimestamp;
}

export interface PhotoRenditionsTable {
  id: string;
  photo_id: string;
  corners: NullableJson<Corners>;
  size_cm: NullableJson<{ width: number; height: number }>;
  width: number;
  height: number;
  files: Json<RenditionFile[]>;
  lqip: string;
  average_colour: string;
  palette: string[];
  colours: string[];
  colour_shares: Json<Record<string, number>>;
  luminance: Json<LuminanceMap>;
  adjust: NullableJson<LightAdjust>;
  created_at: CreatedAt;
}

export interface DocumentsTable {
  id: Generated<string>;
  kind: DocumentKind;
  slug: string;
  sort_order: WithDefault<number>;
  draft: Json<unknown>;
  draft_revision: Generated<number>;
  draft_saved_at: Timestamp;
  published_version_id: string | null;
  created_at: CreatedAt;
  deleted_at: NullableTimestamp;
}

export interface DocumentVersionsTable {
  id: Generated<string>;
  document_id: string;
  number: number;
  content: Json<unknown>;
  published_at: CreatedAt;
  published_by: string | null;
}

export interface HeartsTable {
  id: Generated<string>;
  artwork_id: string;
  device_hash: string;
  name: string;
  created_at: CreatedAt;
}

export interface SchemaMigrationsTable {
  name: string;
  applied_at: CreatedAt;
}

export interface Database {
  users: UsersTable;
  sessions: SessionsTable;
  trusted_devices: TrustedDevicesTable;
  login_attempts: LoginAttemptsTable;
  artworks: ArtworksTable;
  artwork_slugs: ArtworkSlugsTable;
  artwork_photos: ArtworkPhotosTable;
  photo_renditions: PhotoRenditionsTable;
  documents: DocumentsTable;
  document_versions: DocumentVersionsTable;
  hearts: HeartsTable;
  schema_migrations: SchemaMigrationsTable;
}
