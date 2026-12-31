/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * New session on Datalayer: the person's applications as
 * ai-agents lists their deployments (`deploymentChoiceOf`) — one
 * always on and live is pickable, every other one closed with its
 * sentence, none talkable said so — and the mode the session starts in,
 * team mode unless the person picks the other.
 *
 * @module renderer/components/sessions/DeploymentPicker
 */

import React, { useState } from 'react';
import { ActionList, Box, Button, Dialog, Flash, Text } from '@primer/react';
import { SyncIcon } from '@primer/octicons-react';
import {
  DEFAULT_SESSION_MODE,
  type SessionMode,
} from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
import {
  type AppChatChoice,
  type AppChatHandle,
  noneTalkableSentence,
} from '../../../shared/appChat';
import SessionModeChoice from './SessionModeChoice';

/** Props for {@link DeploymentPicker}. */
export interface DeploymentPickerProps {
  /** The deployments listed, or null while not listed yet. */
  choices: AppChatChoice[] | null;
  /** The sentence when they could not be listed. */
  problem: string;
  onRefresh: () => void;
  /** The agent picked, and the mode its new session starts in. */
  onPick: (handle: AppChatHandle, mode: SessionMode) => void;
  onClose: () => void;
}

/**
 * The picker.
 *
 * @param props - Component props.
 *
 * @returns React element.
 */
export function DeploymentPicker(
  props: DeploymentPickerProps
): React.JSX.Element {
  const { choices, problem, onRefresh, onPick, onClose } = props;
  const none = choices ? noneTalkableSentence(choices) : '';
  const [mode, setMode] = useState<SessionMode>(DEFAULT_SESSION_MODE);
  const talkable = Boolean(choices?.some(choice => choice.kind === 'talk'));
  return (
    <Dialog onClose={onClose} title="New session on Datalayer">
      <Box sx={{ p: 3, minWidth: 480 }} data-testid="deployment-picker">
        {problem ? (
          <Flash variant="danger" sx={{ mb: 3 }}>
            {problem}
          </Flash>
        ) : null}
        {choices === null && !problem ? (
          <Text as="p" sx={{ color: 'fg.muted' }}>
            Listing your agents…
          </Text>
        ) : null}
        {none ? (
          <Text as="p" sx={{ color: 'fg.muted' }}>
            {none}
          </Text>
        ) : null}
        {talkable ? (
          <Box sx={{ mb: 3 }}>
            <SessionModeChoice mode={mode} onPick={setMode} />
          </Box>
        ) : null}
        {choices && choices.length > 0 ? (
          <ActionList aria-label="Your agents">
            {choices.map(choice =>
              choice.kind === 'talk' ? (
                <ActionList.Item
                  key={choice.handle.uid}
                  onSelect={() => onPick(choice.handle, mode)}
                >
                  {choice.handle.name}
                  <ActionList.Description variant="block">
                    version {choice.handle.version} · {choice.handle.target}
                  </ActionList.Description>
                </ActionList.Item>
              ) : (
                <ActionList.Item key={choice.uid} disabled>
                  {choice.name}
                  <ActionList.Description variant="block">
                    {choice.why}
                  </ActionList.Description>
                </ActionList.Item>
              )
            )}
          </ActionList>
        ) : null}
        <Box
          sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 3 }}
        >
          <Button leadingVisual={SyncIcon} onClick={onRefresh}>
            Refresh
          </Button>
          <Button onClick={onClose}>Close</Button>
        </Box>
      </Box>
    </Dialog>
  );
}

export default DeploymentPicker;
