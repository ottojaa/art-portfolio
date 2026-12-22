-- Edits to a published work wait here until she presses Julkaise; the public side keeps reading the columns.
-- Null when nothing is waiting. Only a published work ever has it.
alter table artworks add column pending jsonb;

-- The uploader's own key for one upload, so a retry after a lost answer finds the photo already stored.
alter table artwork_photos add column client_key text;
create unique index artwork_photos_client_key on artwork_photos (artwork_id, client_key) where client_key is not null;

-- Her light fix for one crop (lighter / warmer), applied to the web pictures only; the original is never changed.
alter table photo_renditions add column adjust jsonb;
