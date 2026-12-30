/** For a row that can scroll sideways: `data-more` says on which side there is more, and the stylesheet fades that side. */
export function watchEdges(row: HTMLElement | null) {
  if (!row) return;
  const look = () => {
    const after = row.scrollWidth - row.clientWidth - row.scrollLeft;
    row.dataset.more = [row.scrollLeft > 4 ? "before" : "", after > 4 ? "after" : ""].join(" ").trim();
  };
  const size = new ResizeObserver(look);
  size.observe(row);
  const content = new MutationObserver(look);
  content.observe(row, { childList: true, characterData: true, subtree: true });
  row.addEventListener("scroll", look, { passive: true });
  return () => {
    size.disconnect();
    content.disconnect();
    row.removeEventListener("scroll", look);
  };
}
