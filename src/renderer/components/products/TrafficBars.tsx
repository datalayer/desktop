/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The traffic's days as bars, oldest first, each its share of the busiest
 * day; drawn on Home and on Agent Server's Traffic.
 *
 * @module renderer/components/products/TrafficBars
 */

import React from 'react';
import { Box } from '@datalayer/primer-addons';
import type { ServerTraffic } from '@datalayer/agent-server/client';
import { dayBarsOf } from '../../pages/agentServerPage';

/** Props for {@link TrafficBars}. */
export interface TrafficBarsProps {
  traffic: ServerTraffic;
  height?: number;
}

const TrafficBars: React.FC<TrafficBarsProps> = ({ traffic, height = 80 }) => (
  <Box
    role="img"
    aria-label={`Requests a day, the last ${traffic.days} days`}
    sx={{ display: 'flex', alignItems: 'flex-end', gap: '2px', height }}
  >
    {dayBarsOf(traffic).map(bar => (
      <Box
        key={bar.day}
        title={`${bar.day}: ${bar.turns}`}
        sx={{
          flex: 1,
          minHeight: '1px',
          height: `${Math.round(bar.share * 100)}%`,
          bg: 'accent.emphasis',
          borderRadius: '1px',
        }}
      />
    ))}
  </Box>
);

export default TrafficBars;
