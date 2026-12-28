/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

import { afterEach, describe, expect, it } from 'vitest';
import {
  INPUT_MODALITY_ATTRIBUTE,
  modalityAfter,
  trackInputModality,
} from '../inputModality';

describe('modalityAfter', () => {
  it('is the keyboard after a key, never after a bare modifier', () => {
    expect(
      modalityAfter('pointer', { type: 'keydown', key: 'Tab' }, null)
    ).toBe('keyboard');
    expect(
      modalityAfter('pointer', { type: 'keydown', key: 'ArrowDown' }, null)
    ).toBe('keyboard');
    expect(
      modalityAfter('pointer', { type: 'keydown', key: 'Shift' }, null)
    ).toBe('pointer');
    expect(modalityAfter('pointer', { type: 'keydown' }, null)).toBe('pointer');
  });

  it('is the pointer after a press, a wheel or a move to another place', () => {
    expect(modalityAfter('keyboard', { type: 'pointerdown' }, null)).toBe(
      'pointer'
    );
    expect(modalityAfter('keyboard', { type: 'wheel' }, null)).toBe('pointer');
    expect(
      modalityAfter(
        'keyboard',
        { type: 'pointermove', screenX: 11, screenY: 20 },
        { x: 10, y: 20 }
      )
    ).toBe('pointer');
  });

  it('stays the keyboard when the page moves under a still pointer, or on its first sighting', () => {
    expect(
      modalityAfter(
        'keyboard',
        { type: 'pointermove', screenX: 10, screenY: 20 },
        { x: 10, y: 20 }
      )
    ).toBe('keyboard');
    expect(
      modalityAfter(
        'keyboard',
        { type: 'pointermove', screenX: 10, screenY: 20 },
        null
      )
    ).toBe('keyboard');
    expect(modalityAfter('keyboard', { type: 'focusin' }, null)).toBe(
      'keyboard'
    );
  });
});

describe('trackInputModality', () => {
  let stop: (() => void) | undefined;
  const said = () =>
    document.documentElement.getAttribute(INPUT_MODALITY_ATTRIBUTE);
  const move = (screenX: number, screenY: number) => {
    const event = new Event('pointermove', { bubbles: true });
    Object.assign(event, { screenX, screenY });
    document.body.dispatchEvent(event);
  };
  const key = (name: string) =>
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true })
    );

  afterEach(() => {
    stop?.();
    stop = undefined;
  });

  it('says the pointer first, the keyboard after a key, the pointer again once it moved', () => {
    stop = trackInputModality(document);
    expect(said()).toBe('pointer');

    key('Tab');
    expect(said()).toBe('keyboard');

    // A menu opened by hovering: no press, the pointer only moved.
    move(10, 20);
    expect(said()).toBe('keyboard');
    move(12, 20);
    expect(said()).toBe('pointer');

    key('ArrowDown');
    expect(said()).toBe('keyboard');
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(said()).toBe('pointer');
  });

  it('stops following and clears the root', () => {
    trackInputModality(document)();
    expect(said()).toBeNull();
    key('Tab');
    expect(said()).toBeNull();
  });
});
