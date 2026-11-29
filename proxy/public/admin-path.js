/**
 * Decode percent-escapes until the text stops changing.
 * @param {string} text
 * @returns {string}
 * @throws {URIError} On a malformed escape.
 */
function decodeFully(text) {
  let current = text;
  for (;;) {
    const next = decodeURIComponent(current);
    if (next === current) return current;
    current = next;
  }
}

/**
 * Collapse repeated slashes and resolve `.` and `..` segments.
 * @param {string} path
 * @returns {string}
 */
function resolveSegments(path) {
  /** @type {string[]} */
  const kept = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") kept.pop();
    else kept.push(segment);
  }
  return `/${kept.join("/")}`;
}

/**
 * Report whether a URL path can reach an admin route under any spelling.
 * @param {string} pathname
 * @returns {boolean}
 */
export function isAdminPath(pathname) {
  let path;
  try {
    path = resolveSegments(decodeFully(pathname).toLowerCase());
  } catch {
    // Refuse what cannot be decoded.
    return true;
  }
  return (
    path === "/admin" ||
    path.startsWith("/admin/") ||
    path === "/api/admin" ||
    path.startsWith("/api/admin/")
  );
}
