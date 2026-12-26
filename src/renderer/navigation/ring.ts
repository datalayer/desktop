/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The ring and the navigation are the same three things: each step of the
 * shared drawing (Ready, Studio, Serve) is one product of the app, and each
 * product is said in its step's colour wherever it is named.
 *
 * The drawing reads its colours from a palette; the app's theme is kept in
 * its own store, so the palette is worked out from that store here.
 *
 * @module renderer/navigation/ring
 */

import { type ColorPalette, getColorPalette } from '@datalayer/primer-addons';
import {
  type AgentsRingStep,
  agentsRingInks,
} from '@datalayer/design/lib/svg/agents/SvgAgentsRing';
import type { AgentProductKey, ProductKey } from '../../shared/navigation';
import { useThemeStore } from '../theme/themeStore';

/** A product that stands on the ring: Agent Ready, Agent Studio, Agent Server. Home and Spaces do not. */
export type RingProduct = AgentProductKey;

/** The ring's step of each product. */
export const RING_STEP_OF: Record<RingProduct, AgentsRingStep> = {
  ready: 'ready',
  studio: 'studio',
  server: 'serve',
};

/** The products on the ring, in its order. */
export const RING_PRODUCTS = Object.keys(RING_STEP_OF) as RingProduct[];

/**
 * The product a step of the ring opens.
 *
 * @param step - The step.
 *
 * @returns Its product.
 */
export const productOfStep = (step: AgentsRingStep): RingProduct => {
  const product = RING_PRODUCTS.find(key => RING_STEP_OF[key] === step);
  if (!product) {
    throw new Error(`No product for the ring's step ${step}`);
  }
  return product;
};

/**
 * The ring's step of a product; undefined for Home and Spaces, which are
 * not on it.
 *
 * @param product - The product.
 *
 * @returns Its step, or undefined.
 */
export const stepOfProduct = (
  product: ProductKey
): AgentsRingStep | undefined =>
  product === 'home' || product === 'spaces'
    ? undefined
    : RING_STEP_OF[product];

/**
 * The colour of each product, from the colours of the ring's steps.
 *
 * @param palette - The palette the ring is drawn with.
 *
 * @returns One colour a product.
 */
export const productInksOf = (
  palette: ColorPalette
): Record<RingProduct, string> => {
  const inks = agentsRingInks(palette);
  return {
    ready: inks[RING_STEP_OF.ready],
    studio: inks[RING_STEP_OF.studio],
    server: inks[RING_STEP_OF.server],
  };
};

/**
 * The palette of the app's own theme, for the ring.
 *
 * @returns The palette.
 */
export const useRingPalette = (): ColorPalette => {
  const theme = useThemeStore(state => state.theme);
  const colorMode = useThemeStore(state => state.colorMode);
  return getColorPalette(theme, colorMode);
};

/**
 * The colour of each product in the app's own theme.
 *
 * @returns One colour a product.
 */
export const useProductInks = (): Record<RingProduct, string> =>
  productInksOf(useRingPalette());
