"use client";

import {
  useEffect,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";

const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DialogProps {
  open: boolean;
  /** Esc, backdrop click or a native close all funnel here; the owner decides what closing means. */
  onRequestClose: () => void;
  labelledBy: string;
  describedBy?: string;
  className?: string;
  /** Focused right after `showModal()` (for example the dialog title). */
  initialFocusRef?: RefObject<HTMLElement | null>;
  onKeyDown?: (event: KeyboardEvent<HTMLDialogElement>) => void;
  children?: ReactNode;
}

/**
 * Shared native `<dialog>` shell (spec 6, design.md 5.8). `showModal()` provides the inert
 * background, Esc and keeps focus off the page behind (see `wrapTabAtEnds` for the one gap).
 * `open` is controlled: the effect keeps the element in step, and every user-initiated close is reported through `onRequestClose` (never closed behind the
 * owner's back). The backdrop closes only when pointerdown and click both land on it.
 */
export function Dialog({
  open,
  onRequestClose,
  labelledBy,
  describedBy,
  className,
  initialFocusRef,
  onKeyDown,
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const downOnBackdrop = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      initialFocusRef?.current?.focus({ preventScroll: true });
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, initialFocusRef]);

  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault();
        onRequestClose();
      }}
      onClose={() => {
        // `close` is queued asynchronously, so by the time it fires the element may already be
        // open again (React StrictMode re-runs the effect; a step re-opens it). Only a dialog
        // that really is closed while the owner still wants it open is a user-initiated close.
        if (open && !ref.current?.open) onRequestClose();
      }}
      onPointerDown={(event: PointerEvent<HTMLDialogElement>) => {
        downOnBackdrop.current = event.target === ref.current;
      }}
      onClick={(event) => {
        if (event.target === ref.current && downOnBackdrop.current) onRequestClose();
        downOnBackdrop.current = false;
      }}
      onKeyDown={(event) => {
        wrapTabAtEnds(event, ref.current);
        onKeyDown?.(event);
      }}
    >
      {children}
    </dialog>
  );
}

/**
 * Native modals keep focus off the page behind, but Tab past the last control (or Shift+Tab before
 * the first) hands focus to the browser's own UI, leaving `document.activeElement` on <body>. This
 * wraps only at those two ends, using the active element's real position in the DOM, so every
 * other Tab press (including Shift+Tab from the tabindex -1 title, whose neighbour is simply the
 * control before it) stays fully native.
 */
function wrapTabAtEnds(event: KeyboardEvent<HTMLDialogElement>, dialog: HTMLDialogElement | null) {
  if (event.key !== "Tab" || event.defaultPrevented || !dialog) return;
  const active = document.activeElement;
  if (!active || !dialog.contains(active)) return;
  const items = Array.from(dialog.querySelectorAll<HTMLElement>(TABBABLE)).filter(
    (el) => el.getClientRects().length > 0 && !el.contains(active),
  );
  if (items.length === 0) return;
  if (event.shiftKey) {
    const hasPrevious = items.some(
      (el) => el.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    if (!hasPrevious) {
      event.preventDefault();
      items[items.length - 1]!.focus();
    }
  } else {
    const hasNext = items.some(
      (el) => el.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_PRECEDING,
    );
    if (!hasNext) {
      event.preventDefault();
      items[0]!.focus();
    }
  }
}
