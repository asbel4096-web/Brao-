import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Wraps an author's avatar/name in a link to their page (/traders/<uid>).
 * An empty uid renders only the children. Never place inside another link.
 * `ignoreClick` lets the caller swallow a click (e.g. right after a long press).
 * A second link to the same page next to a name link (an avatar) passes
 * `decorative`: it leaves the tab order and the accessibility tree, so a screen
 * reader hears one link, as the app does with `announce: false`.
 */
export function AccountLink({
  uid,
  name,
  className,
  ignoreClick,
  decorative,
  children,
}: {
  uid?: string | null;
  name?: string | null;
  className?: string;
  ignoreClick?: () => boolean;
  decorative?: boolean;
  children: ReactNode;
}) {
  if (!uid) return <>{children}</>;
  const label = (name ?? "").trim();
  return (
    <Link
      href={`/traders/${encodeURIComponent(uid)}`}
      aria-label={label ? `فتح صفحة ${label}` : "فتح الصفحة"}
      aria-hidden={decorative ? true : undefined}
      tabIndex={decorative ? -1 : undefined}
      className={className}
      onClick={(e) => {
        if (ignoreClick?.()) e.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}
