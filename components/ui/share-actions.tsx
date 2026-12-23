"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { trackEvent } from "@/lib/analytics";
import styles from "./share-actions.module.css";

type CopyState = "idle" | "copied" | "failed";

function currentSurface(): string {
  const segment = window.location.pathname.split("/").filter(Boolean)[0];
  if (!segment) return "home";
  return segment === "tools" ? "tool_profile" : segment;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path below.
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand("copy");
    textarea.remove();
    return copied;
  } catch {
    return false;
  }
}

function useCopyFeedback(): [CopyState, (text: string) => Promise<boolean>] {
  const [state, setState] = useState<CopyState>("idle");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy(text: string): Promise<boolean> {
    const copied = await copyToClipboard(text);
    setState(copied ? "copied" : "failed");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2400);
    return copied;
  }

  return [state, copy];
}

/**
 * Share the current page (or an explicit path) via the native share sheet
 * when available, falling back to copying the link.
 */
export function ShareButton({
  title,
  text,
  url,
  label = "Share",
}: {
  title: string;
  text?: string;
  /** Path or absolute URL to share; defaults to the current page URL. */
  url?: string;
  label?: string;
}) {
  const [state, copy] = useCopyFeedback();

  async function handleShare() {
    const shareUrl = url ? new URL(url, window.location.origin).toString() : window.location.href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: shareUrl });
        trackEvent("share", { surface: currentSurface(), method: "native" });
        return;
      } catch (error) {
        // Dismissing the share sheet is not a failure; anything else
        // falls back to copying the link.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    if (await copy(shareUrl)) {
      trackEvent("share", { surface: currentSurface(), method: "copy_link" });
    }
  }

  return (
    <button
      type="button"
      className={styles.button}
      onClick={handleShare}
      aria-label={`${label}: ${title}`}
    >
      {state === "copied" ? (
        <Check size={15} aria-hidden="true" />
      ) : (
        <Share2 size={15} aria-hidden="true" />
      )}
      {state === "copied" ? "Link copied" : state === "failed" ? "Copy failed" : label}
      <span className="sr-only" role="status" aria-live="polite">
        {state === "copied" ? "Link copied to clipboard" : state === "failed" ? "Copying the link failed" : ""}
      </span>
    </button>
  );
}

/** Copy a fixed snippet (e.g. a badge embed) with copied feedback. */
export function CopyTextButton({
  text,
  label = "Copy",
  ariaLabel,
  onCopy,
}: {
  text: string;
  label?: string;
  ariaLabel?: string;
  /** Fired after a successful copy (e.g. analytics). */
  onCopy?: () => void;
}) {
  const [state, copy] = useCopyFeedback();

  return (
    <button
      type="button"
      className={styles.button}
      onClick={() => void copy(text).then((copied) => { if (copied) onCopy?.(); })}
      aria-label={ariaLabel ?? label}
    >
      {state === "copied" ? (
        <Check size={15} aria-hidden="true" />
      ) : (
        <Copy size={15} aria-hidden="true" />
      )}
      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}
      <span className="sr-only" role="status" aria-live="polite">
        {state === "copied" ? "Copied to clipboard" : state === "failed" ? "Copying failed" : ""}
      </span>
    </button>
  );
}
