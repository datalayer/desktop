/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * An application's Activity, native: its sessions from the
 * Sessions page's own list (`sessions:list`, both places), newest first,
 * each with its state, agent, version, place and lineage; a row opens the
 * session in the Sessions tab's chat.
 *
 * @module renderer/components/apps/AppsActivity
 */

import React from 'react';
import { ActionList, Box, Text } from '@primer/react';
import { SessionModeLabel } from '@datalayer/agent-runtimes/lib/chat/base/SessionModeLabel';
import { type ActivityRow, APPS_WORDS } from '../../pages/appsPage';
import OpenOnWeb from './OpenOnWeb';

/** Props for {@link AppsActivity}. */
export interface AppsActivityProps {
  rows: ActivityRow[] | null;
  problem: string;
  onOpen: (uid: string) => void;
  /** The web Apps' Activity of this application (runs, schedules, usage). */
  webUrl: string;
}

const AppsActivity: React.FC<AppsActivityProps> = ({
  rows,
  problem,
  onOpen,
  webUrl,
}) => (
  <Box sx={{ display: 'grid', gap: 2 }} data-testid="apps-activity">
    <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
      <OpenOnWeb url={webUrl} label={APPS_WORDS.openOnWeb} />
    </Box>
    {problem ? (
      <Text as="p" sx={{ color: 'danger.fg', fontSize: 1 }}>
        {problem}
      </Text>
    ) : null}
    {rows && rows.length === 0 && !problem ? (
      <Text as="p" sx={{ color: 'fg.muted', fontSize: 1 }}>
        {APPS_WORDS.noSession}
      </Text>
    ) : null}
    {rows && rows.length > 0 ? (
      <ActionList aria-label={APPS_WORDS.sections.activity}>
        {rows.map(row => (
          <ActionList.Item
            key={`${row.said}-${row.entry.row.uid}`}
            onSelect={() => onOpen(row.entry.row.uid)}
            data-activity-row={row.entry.row.uid}
          >
            {row.name} <SessionModeLabel mode={row.entry.row.mode} compact />
            <ActionList.Description variant="block">
              {row.said}
              {row.lineage ? ` · ${row.lineage}` : ''}
            </ActionList.Description>
            <ActionList.TrailingVisual>
              <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                {APPS_WORDS.openSession}
              </Text>
            </ActionList.TrailingVisual>
          </ActionList.Item>
        ))}
      </ActionList>
    ) : null}
  </Box>
);

export default AppsActivity;
