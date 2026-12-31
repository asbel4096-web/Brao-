/** Which electronics pages open without signing in: the public ones, so that shared links and printed codes work. */
const PRIVATE = ["add", "edit", "mine", "favorites", "my-store", "stats", "deals"];

export function isGuestElectronicsPath(pathname: string): boolean {
  const [root, section] = pathname.split("/").filter(Boolean);
  return root === "electronics" && !PRIVATE.includes(section ?? "");
}
