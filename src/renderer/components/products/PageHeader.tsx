/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The top of a product's section: its name, the one line that says what it
 * is for, and its actions at the right. The same on every section of Home,
 * Agent Ready and Agent Server, so the eye finds the title and the refresh
 * in one place.
 *
 * @module renderer/components/products/PageHeader
 */

import React from 'react';
import { Heading, Text } from '@primer/react';
import { Box } from '@datalayer/primer-addons';

/** Props for {@link PageHeader}. */
export interface PageHeaderProps {
  title: string;
  purpose: string;
  /** The section's actions, at the right. */
  children?: React.ReactNode;
}

const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  purpose,
  children,
}) => (
  <Box
    as="header"
    sx={{
      display: 'flex',
      alignItems: 'flex-start',
      gap: 3,
      px: 4,
      pt: 4,
      pb: 3,
      borderBottom: '1px solid',
      borderColor: 'border.muted',
    }}
  >
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Heading as="h2" sx={{ fontSize: 3, m: 0 }}>
        {title}
      </Heading>
      <Text as="p" sx={{ m: 0, mt: 1, color: 'fg.muted', fontSize: 1 }}>
        {purpose}
      </Text>
    </Box>
    {children ? (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        {children}
      </Box>
    ) : null}
  </Box>
);

export default PageHeader;
