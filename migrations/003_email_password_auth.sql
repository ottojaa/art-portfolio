alter table users
  add column if not exists password_hash text,
  add column if not exists email_verification_token_hash text,
  add column if not exists email_verification_expires timestamptz;

create index if not exists users_email_verification_token_hash_idx
  on users(email_verification_token_hash)
  where email_verification_token_hash is not null;
