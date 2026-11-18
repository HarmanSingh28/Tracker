"use client";

import { useEffect, useId, useRef } from "react";
import { registerEscapeDismiss } from "@/lib/utils/escape-dismiss";

/** Opt an open panel into the global Escape key (C10). */
export function useEscapeDismiss(open: boolean, close: () => void): void {
  const id = useId();
  const closeRef = useRef(close);

  useEffect(() => {
    closeRef.current = close;
  }, [close]);

  useEffect(() => {
    if (!open) return;
    return registerEscapeDismiss(id, () => closeRef.current());
  }, [id, open]);
}
