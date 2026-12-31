"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { loginHref, useContactLocked } from "@/hooks/use-contact-locked";
import { useOpenContact, type ContactChannel, type ContactTarget } from "@/hooks/use-contact";
import { callHref, whatsappHref, type Contact } from "@/lib/contact-core";

interface Props extends ContactTarget {
  channel: ContactChannel;
  /** Where a guest returns after signing in. */
  path: string;
  /** The numbers, when the page already read them (useContact). */
  contact?: Contact | null;
  /** Runs only when a number is opened. */
  onOpen?: () => void;
  /** Told when a number starts and stops loading. With it, nothing opens once the button is gone from the screen. */
  onBusy?: (busy: boolean) => void;
  className: string;
  "aria-label"?: string;
  children: ReactNode;
}

/** Call or WhatsApp. Guests are sent to sign in; for everybody else the number is read when it is needed. */
export function ContactButton({ kind, id, numbers, channel, path, contact, onOpen, onBusy, children, ...rest }: Props) {
  const locked = useContactLocked();
  const open = useOpenContact();
  const [busy, setBusy] = useState(false);
  const shown = useRef(true);
  useEffect(() => {
    shown.current = true;
    return () => { shown.current = false; };
  }, []);

  if (locked) return <Link href={loginHref(path)} rel="nofollow" {...rest}>{children}</Link>;

  const href = contact && (channel === "phone" ? callHref(contact, kind) : whatsappHref(contact));
  if (href) {
    return (
      <a href={href} onClick={onOpen} rel="noopener noreferrer nofollow" target={channel === "whatsapp" ? "_blank" : undefined} {...rest}>
        {children}
      </a>
    );
  }

  const onClick = async (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    onBusy?.(true);
    await open({ kind, id, numbers }, channel, onOpen, onBusy && (() => `${window.location.pathname} ${shown.current}`));
    if (!shown.current) return;
    setBusy(false);
    onBusy?.(false);
  };
  return (
    <button type="button" onClick={onClick} aria-busy={busy} {...rest} className={`${rest.className} aria-busy:animate-pulse aria-busy:cursor-wait`}>
      {children}
    </button>
  );
}
