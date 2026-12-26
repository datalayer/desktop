/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The header's switch between Home, Agent Ready, Agent Studio, Agent
 * Server and Spaces: one segment per product, its mark and its name
 * (the name hidden when the window is narrow, the mark and its tooltip
 * left). The product picked opens on the section the person left it on.
 *
 * @module renderer/components/app/ProductSwitch
 */

import React from 'react';
import { SegmentedControl } from '@primer/react';
import { shortcutSaid } from '../../../shared/commands';
import { type ProductKey, PRODUCTS } from '../../../shared/navigation';
import type { IconProps } from '@primer/octicons-react';
import { PRODUCT_ICONS } from '../../navigation/icons';
import { type RingProduct, useProductInks } from '../../navigation/ring';

/** Props for {@link ProductSwitch}. */
export interface ProductSwitchProps {
  product: ProductKey;
  onProduct: (product: ProductKey) => void;
  /** Whether the shortcuts are written the Mac's way. */
  mac: boolean;
}

/** A product's icon in the colour of its step on the ring. */
const inked = (product: RingProduct): React.FC<IconProps> => {
  const ProductIcon = PRODUCT_ICONS[product];
  const Inked: React.FC<IconProps> = props => {
    const inks = useProductInks();
    return <ProductIcon {...props} fill={inks[product]} />;
  };
  Inked.displayName = `ProductIcon(${product})`;
  return Inked;
};

/** The icons of the switch: Home's and Spaces' plain, the three products' in their colour. */
const SWITCH_ICONS: Record<ProductKey, React.FC<IconProps>> = {
  home: PRODUCT_ICONS.home,
  ready: inked('ready'),
  studio: inked('studio'),
  server: inked('server'),
  spaces: PRODUCT_ICONS.spaces,
};

const ProductSwitch: React.FC<ProductSwitchProps> = ({
  product,
  onProduct,
  mac,
}) => (
  <SegmentedControl
    aria-label="Product"
    size="small"
    variant={{ narrow: 'hideLabels', regular: 'default' }}
    onChange={index => onProduct(PRODUCTS[index].key)}
  >
    {PRODUCTS.map(one => (
      <SegmentedControl.Button
        key={one.key}
        selected={product === one.key}
        leadingIcon={SWITCH_ICONS[one.key]}
        title={`${one.says} (${shortcutSaid(one.accelerator, mac)})`}
        data-product={one.key}
      >
        {one.label}
      </SegmentedControl.Button>
    ))}
  </SegmentedControl>
);

export default ProductSwitch;
