/**
 * Whether the site's name and the whole menu fit on the header's one line; if not, the header is marked `data-menu`
 * and the styles show a menu button instead. Measured on the page itself, as only it knows how wide her words are.
 *
 * The public layout also puts this function's source in the page, right after the header, so the choice is made before
 * anything is painted. It must therefore stand alone: no imports, nothing from outside its own body.
 */
export function fitHeader(head: HTMLElement) {
  head.removeAttribute("data-menu");
  const style = getComputedStyle(head);
  const room = head.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  let needed = parseFloat(style.columnGap);
  for (const part of head.querySelectorAll(".brand, .nav-links")) needed += part.getBoundingClientRect().width;
  if (needed > room) head.setAttribute("data-menu", "");
}
