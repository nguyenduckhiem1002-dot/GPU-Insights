// Shared by the server metadata and the client-side catalog.
export const PAGE_SIZE = 24;

export function catalogPage(value?: string | null) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

export function catalogUrl(page: number, query = "") {
  const params = new URLSearchParams(query);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  return params.size ? `/gpus?${params}` : "/gpus";
}
