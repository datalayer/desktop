/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * New session on Datalayer: the agent picked comes with the mode its
 * session starts in — team mode when the person chose none, the other when
 * they picked it — and no mode is asked when no agent can be talked to.
 */

import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '@primer/react';
import type { AppChatChoice } from '../../../../shared/appChat';
import { DeploymentPicker } from '../DeploymentPicker';

const TALK: AppChatChoice = {
  kind: 'talk',
  handle: {
    uid: 'd-1',
    agentspecUid: 'app-1',
    name: 'Analyst',
    version: 2,
    target: 'hosted',
    slug: '',
    url: 'https://run1.datalayer.run/agent-runtimes/runtime-a',
    agentId: 'analyst',
  },
};

const CLOSED: AppChatChoice = {
  kind: 'closed',
  uid: 'd-2',
  name: 'Draft',
  why: 'Draft is paused.',
};

function shown(choices: AppChatChoice[]) {
  const onPick = vi.fn();
  render(
    <ThemeProvider>
      <DeploymentPicker
        choices={choices}
        problem=""
        onRefresh={() => undefined}
        onPick={onPick}
        onClose={() => undefined}
      />
    </ThemeProvider>
  );
  return onPick;
}

describe('New session on Datalayer', () => {
  it('starts in team mode when the person chose none', async () => {
    const onPick = shown([TALK, CLOSED]);
    expect(
      document
        .querySelector('[data-session-mode-choice="team"]')
        ?.getAttribute('aria-selected')
    ).toBe('true');
    await userEvent.click(screen.getByText('Analyst'));
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ uid: 'd-1' }),
      'team'
    );
  });

  it('starts in session mode when the person picked it', async () => {
    const onPick = shown([TALK]);
    await userEvent.click(screen.getByText('Session mode'));
    await userEvent.click(screen.getByText('Analyst'));
    expect(onPick).toHaveBeenCalledWith(
      expect.objectContaining({ uid: 'd-1' }),
      'session'
    );
  });

  it('asks no mode when no agent can be talked to', () => {
    shown([CLOSED]);
    expect(
      document.querySelector('[data-testid="session-mode-choice"]')
    ).toBeNull();
  });
});
