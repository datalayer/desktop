/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The mode of a session about to be created, chosen by its person: team
 * mode (separate agents that message each other, the one picked when
 * nothing is chosen) or session mode (one shared session). A session keeps
 * the mode it starts in, so it is asked where the session is created and
 * nowhere after. The names, the lines and the marks are agent-runtimes'.
 *
 * @module renderer/components/sessions/SessionModeChoice
 */

import React from 'react';
import { ActionList, Box, Text } from '@primer/react';
import { SESSION_MODE_ICONS } from '@datalayer/agent-runtimes/lib/chat/base/SessionModeLabel';
import {
  modeDescribed,
  modeSaid,
  SESSION_MODES,
  type SessionMode,
} from '@datalayer/agent-runtimes/lib/portable/sessionInfo';

/** What the choice says. */
export const SESSION_MODE_CHOICE_WORDS = {
  label: 'Mode',
  hint: 'A session keeps the mode it starts in.',
} as const;

/** Props for {@link SessionModeChoice}. */
export interface SessionModeChoiceProps {
  /** The mode picked. */
  mode: SessionMode;
  onPick: (mode: SessionMode) => void;
  disabled?: boolean;
}

/**
 * The choice.
 *
 * @param props - Component props.
 *
 * @returns React element.
 */
export function SessionModeChoice(
  props: SessionModeChoiceProps
): React.JSX.Element {
  const { mode, onPick, disabled = false } = props;
  return (
    <Box data-testid="session-mode-choice">
      <Text as="p" sx={{ mt: 0, mb: 1, color: 'fg.muted' }}>
        {SESSION_MODE_CHOICE_WORDS.hint}
      </Text>
      <ActionList
        // A list of options, one picked: said so to a screen reader.
        role="listbox"
        selectionVariant="single"
        aria-label={SESSION_MODE_CHOICE_WORDS.label}
      >
        {SESSION_MODES.map(one => {
          const Icon = SESSION_MODE_ICONS[one];
          return (
            <ActionList.Item
              key={one}
              selected={one === mode}
              disabled={disabled}
              onSelect={() => onPick(one)}
              data-session-mode-choice={one}
            >
              <ActionList.LeadingVisual>
                <Icon />
              </ActionList.LeadingVisual>
              {modeSaid(one)}
              <ActionList.Description variant="block">
                {modeDescribed(one)}
              </ActionList.Description>
            </ActionList.Item>
          );
        })}
      </ActionList>
    </Box>
  );
}

export default SessionModeChoice;
