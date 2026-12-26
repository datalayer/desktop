/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Spaces: its two sections, the one shown in front and the other mounted
 * out of sight; signed out, Cloud spaces says so with a Sign in button and
 * nothing of the account is mounted, while This machine lists its files.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const mounted = { cloud: vi.fn(), local: vi.fn() };

vi.mock('../../components/artifacts/CloudArtifacts', async () => {
  const { createElement } = await import('react');
  return {
    default: (props: { active: boolean }) => {
      mounted.cloud(props);
      return createElement('div', {
        'data-testid': 'cloud-artifacts',
        'data-active': String(props.active),
      });
    },
  };
});
vi.mock('../../components/artifacts/LocalArtifacts', async () => {
  const { createElement } = await import('react');
  return {
    default: (props: { active: boolean; signedIn: boolean }) => {
      mounted.local(props);
      return createElement('div', {
        'data-testid': 'local-artifacts',
        'data-active': String(props.active),
        'data-signed-in': String(props.signedIn),
      });
    },
  };
});

import Spaces, { type SpacesProps } from '../Spaces';

const props = (): SpacesProps => ({
  section: 'cloud',
  active: true,
  isAuthenticated: true,
  files: {
    files: [],
    said: '',
    ask: vi.fn(),
    pick: vi.fn(async () => undefined),
    openPath: vi.fn(async () => undefined),
    askRename: vi.fn(),
    askTrash: vi.fn(),
  },
  onNotebook: vi.fn(),
  onDocument: vi.fn(),
  onSpaceFile: vi.fn(),
  onCopyToMachine: vi.fn(async () => undefined),
  onGone: vi.fn(),
  onRenamed: vi.fn(),
  onSignIn: vi.fn(),
});

const sectionShown = (name: string): boolean =>
  document
    .querySelector(`[data-spaces-section="${name}"]`)
    ?.getAttribute('data-shown') === 'true';

beforeEach(() => {
  mounted.cloud.mockReset();
  mounted.local.mockReset();
});

describe('Spaces', () => {
  it('shows the cloud spaces of the account, This machine mounted out of sight', () => {
    render(<Spaces {...props()} />);
    expect(sectionShown('cloud')).toBe(true);
    expect(sectionShown('local')).toBe(false);
    expect(screen.getByTestId('cloud-artifacts').dataset.active).toBe('true');
    expect(screen.getByTestId('local-artifacts').dataset.active).toBe('false');
  });

  it('shows This machine when it is the section, the cloud spaces not read out of sight', () => {
    render(<Spaces {...props()} section="local" />);
    expect(sectionShown('local')).toBe(true);
    expect(sectionShown('cloud')).toBe(false);
    expect(screen.getByTestId('local-artifacts').dataset.active).toBe('true');
    expect(screen.getByTestId('local-artifacts').dataset.signedIn).toBe('true');
    expect(screen.getByTestId('cloud-artifacts').dataset.active).toBe('false');
  });

  it('reads nothing while another product is in front', () => {
    render(<Spaces {...props()} active={false} />);
    expect(screen.getByTestId('cloud-artifacts').dataset.active).toBe('false');
    expect(screen.getByTestId('local-artifacts').dataset.active).toBe('false');
  });

  it('signed out, Cloud spaces says so with a Sign in button and mounts nothing of the account', async () => {
    const user = userEvent.setup();
    const given = { ...props(), isAuthenticated: false };
    render(<Spaces {...given} />);
    const notice = screen.getByTestId('cloud-signed-out');
    expect(notice.textContent).toContain(
      'Sign in to Datalayer to see your cloud spaces.'
    );
    expect(screen.queryByTestId('cloud-artifacts')).toBeNull();
    expect(mounted.cloud).not.toHaveBeenCalled();
    expect(
      Array.from(notice.querySelectorAll('button')).map(
        button => button.textContent
      )
    ).toEqual(['Sign in']);
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(given.onSignIn).toHaveBeenCalledTimes(1);
  });

  it('signed out, This machine lists its files all the same', () => {
    render(<Spaces {...props()} isAuthenticated={false} section="local" />);
    expect(sectionShown('local')).toBe(true);
    expect(screen.getByTestId('local-artifacts').dataset.signedIn).toBe(
      'false'
    );
  });
});
