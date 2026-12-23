-- When this account closed the first steps on the CMS's first page, or had done them all. Null: they still show.
alter table users add column first_steps_closed_at timestamptz;
