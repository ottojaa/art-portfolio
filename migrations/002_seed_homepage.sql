insert into pages (slug, title)
values ('/', 'Home')
on conflict (slug) do nothing;

insert into blocks (page_id, type, order_index, content)
select
  pages.id,
  'hero',
  0,
  jsonb_build_object(
    'title', 'Art Portfolio',
    'subtitle', 'Selected paintings, studies, and works in progress.',
    'image', '/uploads/hero-placeholder.jpg'
  )
from pages
where pages.slug = '/'
  and not exists (
    select 1 from blocks where blocks.page_id = pages.id and blocks.type = 'hero'
  );
