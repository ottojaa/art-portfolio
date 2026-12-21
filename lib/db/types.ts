import type { ColumnType, Generated, Insertable, JSONColumnType, Selectable, Updateable } from "kysely";

export type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export type UserRole = "admin" | "editor" | "viewer";
export type PostStatus = "draft" | "published";
export type BlockType = "hero" | "text" | "gallery" | "banner";

export interface UsersTable {
  id: Generated<string>;
  email: string;
  name: string | null;
  image: string | null;
  password_hash: string | null;
  role: UserRole;
  email_verified: Timestamp | null;
  email_verification_token_hash: string | null;
  email_verification_expires: Timestamp | null;
  created_at: Timestamp;
}

export interface AccountsTable {
  id: Generated<string>;
  user_id: string;
  type: string;
  provider: string;
  provider_account_id: string;
  refresh_token: string | null;
  access_token: string | null;
  expires_at: number | null;
  token_type: string | null;
  scope: string | null;
  id_token: string | null;
  session_state: string | null;
}

export interface SessionsTable {
  id: Generated<string>;
  session_token: string;
  user_id: string;
  expires: Timestamp;
}

export interface VerificationTokensTable {
  identifier: string;
  token: string;
  expires: Timestamp;
}

export interface PostsTable {
  id: Generated<string>;
  title: string;
  slug: string;
  description: JSONColumnType<JsonObject, JsonObject, JsonObject>;
  status: PostStatus;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface PostImagesTable {
  id: Generated<string>;
  post_id: string;
  url: string;
  alt_text: string;
  order_index: number;
  created_at: Timestamp;
}

export interface WishlistsTable {
  id: Generated<string>;
  user_id: string | null;
  session_id: string | null;
  post_id: string;
  created_at: Timestamp;
}

export interface PagesTable {
  id: Generated<string>;
  slug: string;
  title: string;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface BlocksTable {
  id: Generated<string>;
  page_id: string;
  type: BlockType;
  order_index: number;
  content: JSONColumnType<JsonObject, JsonObject, JsonObject>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface KyselyMigrationTable {
  name: string;
  executed_at: Timestamp;
}

export interface Database {
  users: UsersTable;
  accounts: AccountsTable;
  sessions: SessionsTable;
  verification_tokens: VerificationTokensTable;
  posts: PostsTable;
  post_images: PostImagesTable;
  wishlists: WishlistsTable;
  pages: PagesTable;
  blocks: BlocksTable;
  kysely_migration: KyselyMigrationTable;
}

export type Post = Selectable<PostsTable>;
export type NewPost = Insertable<PostsTable>;
export type PostUpdate = Updateable<PostsTable>;
export type PostImage = Selectable<PostImagesTable>;
export type Page = Selectable<PagesTable>;
export type Block = Selectable<BlocksTable>;
