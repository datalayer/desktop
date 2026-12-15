/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What a section says when it has nothing to list: its mark, one line that
 * names the state, one that says what to do, and the action when there is
 * one — never a blank page.
 *
 * @module renderer/components/products/EmptyState
 */

import React from 'react';
import { Heading, Text } from '@primer/react';
import { Box, Card } from '@datalayer/primer-addons';
import type { Icon } from '@primer/octicons-react';

/** Props for {@link EmptyState}. */
export interface EmptyStateProps {
  icon: Icon;
  title: string;
  says?: string;
  /** The action that ends the state. */
  children?: React.ReactNode;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  icon: StateIcon,
  title,
  says,
  children,
}) => (
  <Card
    border
    dashed
    shadow="none"
    variant="subtle"
    data-testid="empty-state"
    sx={{ alignItems: 'center', textAlign: 'center', gap: 2, py: 6, px: 4 }}
  >
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 40,
        height: 40,
        borderRadius: '50%',
        bg: 'neutral.muted',
        color: 'fg.muted',
      }}
    >
      <StateIcon size={20} />
    </Box>
    <Heading as="h3" sx={{ fontSize: 2, m: 0 }}>
      {title}
    </Heading>
    {says ? (
      <Text as="p" sx={{ m: 0, maxWidth: 460, color: 'fg.muted', fontSize: 1 }}>
        {says}
      </Text>
    ) : null}
    {children ? <Box sx={{ mt: 2 }}>{children}</Box> : null}
  </Card>
);

export default EmptyState;
