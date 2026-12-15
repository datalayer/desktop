/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The shared drawing of the three products around the agent (Ready, Studio,
 * Serve, and back), from `@datalayer/design`, in the app's own theme. Each
 * step opens its product through the app's navigation: the link it is drawn
 * as is never followed.
 *
 * @module renderer/components/products/AgentsRing
 */

import React from 'react';
import {
  type AgentsRingStep,
  SvgAgentsRing,
} from '@datalayer/design/lib/svg/agents/SvgAgentsRing';
import type { ProductKey } from '../../../shared/navigation';
import {
  productOfStep,
  RING_PRODUCTS,
  RING_STEP_OF,
  stepOfProduct,
  useRingPalette,
} from '../../navigation/ring';

/** Props for {@link AgentsRing}. */
export interface AgentsRingProps {
  /** Opens a product where the person left it. */
  onProduct: (product: ProductKey) => void;
  /** The product in front, shown ahead of the two others; none on Home. */
  active?: ProductKey;
  /** Whether the ring turns (never when the OS asks for less motion). */
  animated?: boolean;
  /** Its width; the verbs under the steps are left out when small. */
  width: number;
  title?: string;
}

/** Under this width the verbs are too small to read. */
const VERBS_FROM = 300;

const NO_VERBS: Record<AgentsRingStep, string> = {
  ready: '',
  studio: '',
  serve: '',
};

const HREFS = Object.fromEntries(
  RING_PRODUCTS.map(product => [RING_STEP_OF[product], `#${product}`])
) as Record<AgentsRingStep, string>;

const AgentsRing: React.FC<AgentsRingProps> = ({
  onProduct,
  active,
  animated = false,
  width,
  title,
}) => {
  const palette = useRingPalette();
  return (
    <SvgAgentsRing
      width={width}
      active={active ? stepOfProduct(active) : undefined}
      animated={animated}
      verbs={width < VERBS_FROM ? NO_VERBS : undefined}
      hrefs={HREFS}
      onSelect={(step, event) => {
        event.preventDefault();
        onProduct(productOfStep(step));
      }}
      palette={palette}
      title={title}
      style={{ maxWidth: '100%' }}
    />
  );
};

export default AgentsRing;
