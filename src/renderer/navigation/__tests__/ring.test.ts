/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The ring and the navigation are the same three things: each product
 * stands on one step, each step opens one product, Home is on none, and
 * each product has the colour of its step.
 */

import { describe, expect, it } from 'vitest';
import { getColorPalette } from '@datalayer/primer-addons';
import {
  AGENTS_RING_STEPS,
  agentsRingInks,
} from '@datalayer/design/lib/svg/agents/SvgAgentsRing';
import { AGENT_PRODUCT_KEYS } from '../../../shared/navigation';
import {
  productInksOf,
  productOfStep,
  RING_PRODUCTS,
  RING_STEP_OF,
  stepOfProduct,
} from '../ring';

describe('the ring and the products', () => {
  it('puts the three products of an agent on their own step, in the ring’s order; Home and Spaces are not on it', () => {
    expect(RING_PRODUCTS).toEqual([...AGENT_PRODUCT_KEYS]);
    expect(RING_PRODUCTS.map(product => RING_STEP_OF[product])).toEqual([
      ...AGENTS_RING_STEPS,
    ]);
    expect(stepOfProduct('home')).toBeUndefined();
    expect(stepOfProduct('spaces')).toBeUndefined();
    expect(stepOfProduct('server')).toBe('serve');
  });

  it('opens the product of the step followed', () => {
    expect(AGENTS_RING_STEPS.map(productOfStep)).toEqual([
      'ready',
      'studio',
      'server',
    ]);
  });

  it('gives each product the colour of its step, light and dark', () => {
    for (const mode of ['light', 'dark'] as const) {
      const palette = getColorPalette('agent', mode);
      const steps = agentsRingInks(palette);
      expect(productInksOf(palette)).toEqual({
        ready: steps.ready,
        studio: steps.studio,
        server: steps.serve,
      });
    }
  });
});
