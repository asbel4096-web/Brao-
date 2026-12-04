import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Wraps an author's avatar/name in a link to their page (/traders/<uid>).
 * An empty uid renders only the children. Never place inside another link.
 * `ignoreClick` lets the caller swallow a click (e.g. right after a long press).
 */
export function AccountLink({
  uid,
  name,
  className,
  ignoreClick,
  children,
}: {
  uid?: string | null;
  name?: string | null;
  className?: string;
  ignoreClick?: () => boolean;
  children: ReactNode;
}) {
  if (!uid) return <>{children}</>;
  const label = (name ?? "").trim();
  return (
    <Link
      href={`/traders/${encodeURIComponent(uid)}`}
      aria-label={label ? `فتح صفحة ${label}` : "فتح الصفحة"}
      className={className}
      onClick={(e) => {
        if (ignoreClick?.()) e.preventDefault();
      }}
    >
      {children}
    </Link>
  );
}
