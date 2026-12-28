/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Which of the keyboard and the pointer the person used last, written on
 * the document's root as `data-input-modality`, for the stylesheet: a list
 * entry wears its focus ring only after a key.
 *
 * Chromium's `:focus-visible` alone does not say it: an entry focused by
 * script (a menu's first entry, when the menu opens) matches it whenever no
 * pointer was pressed since the last key, and a menu opened by hovering has
 * no press. A pointer that moved counts here, so that menu shows no ring;
 * the next key (Tab, an arrow) brings the ring back.
 *
 * @module renderer/utils/inputModality
 */

/** What was used last. */
export type InputModality = 'keyboard' | 'pointer';

/** The attribute of the document's root that says it. */
export const INPUT_MODALITY_ATTRIBUTE = 'data-input-modality';

/** Keys that are held with another input, not a use of the keyboard. */
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph']);

/** What the modality reads of an event. */
export interface ModalityEvent {
  type: string;
  /** A key event's key. */
  key?: string;
  /** A pointer event's place on the screen. */
  screenX?: number;
  screenY?: number;
}

/** Where the pointer was last seen. */
export interface PointerPlace {
  x: number;
  y: number;
}

/**
 * The modality after an event: the keyboard after a key that is not a bare
 * modifier, the pointer after a press, a wheel or a move to another place
 * (the browser also sends moves for a still pointer, when the page changes
 * under it), unchanged otherwise.
 *
 * @param current - The modality before.
 * @param event - What happened.
 * @param last - Where the pointer was last seen; null when never.
 *
 * @returns The modality after.
 */
export function modalityAfter(
  current: InputModality,
  event: ModalityEvent,
  last: PointerPlace | null
): InputModality {
  switch (event.type) {
    case 'keydown':
      return event.key !== undefined && !MODIFIERS.has(event.key)
        ? 'keyboard'
        : current;
    case 'pointerdown':
    case 'wheel':
      return 'pointer';
    case 'pointermove':
      return last && (last.x !== event.screenX || last.y !== event.screenY)
        ? 'pointer'
        : current;
    default:
      return current;
  }
}

/**
 * Follows the person's input on a document, the pointer first: the root
 * says the modality from now on, and is written only when it changes.
 *
 * @param doc - The document to follow.
 *
 * @returns What stops following and clears the root.
 */
export function trackInputModality(doc: Document): () => void {
  const root = doc.documentElement;
  let modality: InputModality = 'pointer';
  let last: PointerPlace | null = null;
  root.setAttribute(INPUT_MODALITY_ATTRIBUTE, modality);

  const seen = (event: Event) => {
    const read = event as Event & ModalityEvent;
    const next = modalityAfter(modality, read, last);
    if (
      event.type === 'pointermove' &&
      read.screenX !== undefined &&
      read.screenY !== undefined
    ) {
      last = { x: read.screenX, y: read.screenY };
    }
    if (next !== modality) {
      modality = next;
      root.setAttribute(INPUT_MODALITY_ATTRIBUTE, modality);
    }
  };

  // Captured: the root says the modality before the event moves the focus.
  const options = { capture: true, passive: true } as const;
  const types = ['keydown', 'pointerdown', 'pointermove', 'wheel'] as const;
  types.forEach(type => doc.addEventListener(type, seen, options));
  return () => {
    types.forEach(type => doc.removeEventListener(type, seen, options));
    root.removeAttribute(INPUT_MODALITY_ATTRIBUTE);
  };
}
