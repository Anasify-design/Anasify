// Pure helpers (no client/server imports) so both the download API route
// and the pin page can share filename logic.
const KNOWN_EXTS = ["jpg", "jpeg", "png", "webp", "gif", "avif"];

export function imageExtension(pathOrUrl: string | null | undefined): string {
  if (!pathOrUrl) return "jpg";
  let p = pathOrUrl;
  try { p = new URL(pathOrUrl).pathname; } catch { /* plain storage path */ }
  const ext = (p.split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (KNOWN_EXTS.includes(ext)) return ext === "jpeg" ? "jpg" : ext;
  return "jpg";
}

export function downloadFilename(title: string, pathOrUrl: string | null | undefined): string {
  const base = (title || "anasify-pin")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 80).replace(/-+$/, "") || "anasify-pin";
  return `${base}.${imageExtension(pathOrUrl)}`;
}
