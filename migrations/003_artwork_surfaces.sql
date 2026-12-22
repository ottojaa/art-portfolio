-- An artwork's own colour in the Valo and Graafinen colour versions (Huoneet uses wall_colour). A hex; null is automatic.
alter table artworks add column valo_tint text check (valo_tint ~ '^#[0-9a-fA-F]{6}$');
alter table artworks add column band_colour text check (band_colour ~ '^#[0-9a-fA-F]{6}$');
