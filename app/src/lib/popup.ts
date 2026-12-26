// Something small that opens at a button, and what shuts it again: a press beside it, Escape, and the keyboard leaving it.
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type WheelEvent } from 'react';

/** `around` belongs on what holds both the button and what opens. `shut` also takes the keyboard back to the button. */
export function usePopup() {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), shut = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (!open) return;
    // a touch beside it only shuts it, and doesn't also do what is there: neither turn the shelf nor open a record
    const drop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    const leave = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setOpen(false); e.stopPropagation();
      addEventListener('click', drop, { capture: true, once: true });
      for (const next of ['pointerdown', 'keydown']) addEventListener(next, () => removeEventListener('click', drop, true), { capture: true, once: true }); // it may have become no click at all, and a key makes one of its own
    };
    addEventListener('pointerdown', leave, true);
    return () => removeEventListener('pointerdown', leave, true);
  }, [open]);
  const around = {
    ref: box,
    // The keys and the wheel that move the shelf and work the player have their own meaning in here.
    onKeyDown: (e: KeyboardEvent) => { if (!open) return; e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); shut(); } },
    onWheel: (e: WheelEvent) => { if (open) e.stopPropagation(); },
    onBlur: (e: FocusEvent) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget)) setOpen(false); },
  };
  return { open, setOpen, shut, button, around };
}
