/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The picker of where code runs: three groups (in the app, this machine,
 * the cloud), the first two with no account, the cloud runtimes listed
 * when signed in, and the source picked told.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../contexts/ServiceContext', () => ({
  useService: () => null,
}));

import { RuntimeSelector } from '../RuntimeSelector';

const soon = () => new Date(Date.now() + 45 * 60_000 + 30_000).toISOString();

const client = (signedIn: boolean, runtimes: unknown[] = []) => {
  const listRuntimes = vi.fn(async () => runtimes);
  (window as unknown as { datalayerClient: unknown }).datalayerClient = {
    getAuthState: async () => ({ isAuthenticated: signedIn }),
    listRuntimes,
  };
  return listRuntimes;
};

const groups = () =>
  [...document.querySelectorAll('optgroup')].map(group => ({
    label: group.label,
    options: [...group.querySelectorAll('option')].map(option => ({
      text: option.textContent,
      value: option.value,
      disabled: option.disabled,
    })),
  }));

afterEach(() => {
  delete (window as unknown as { datalayerClient?: unknown }).datalayerClient;
});

describe('the picker of where code runs', () => {
  it('lists Pyodide and this machine with no account, and says the cloud needs one', async () => {
    const listRuntimes = client(false);
    render(<RuntimeSelector selected={null} onSelected={vi.fn()} />);
    await waitFor(() =>
      expect(groups()[2].options[0].text).toBe('Sign in to use a cloud runtime')
    );
    expect(groups()).toEqual([
      {
        label: 'In the app (Pyodide)',
        options: [
          {
            text: 'Python in the app (Pyodide)',
            value: 'pyodide',
            disabled: false,
          },
        ],
      },
      {
        label: 'This machine',
        options: [
          {
            text: 'Python on this machine (Jupyter)',
            value: 'local',
            disabled: false,
          },
        ],
      },
      {
        label: 'Cloud runtimes',
        options: [
          {
            text: 'Sign in to use a cloud runtime',
            value: 'cloud',
            disabled: true,
          },
        ],
      },
    ]);
    // Signed out, Datalayer is not asked for runtimes.
    expect(listRuntimes).not.toHaveBeenCalled();
    // Nothing picked yet: the picker says to.
    expect(
      (screen.getByTestId('kernel-source') as HTMLSelectElement).value
    ).toBe('none');
    expect(screen.getByText('Pick where the code runs')).toBeTruthy();
  });

  it('lists the live cloud runtimes when signed in, and tells the one picked', async () => {
    client(true, [
      {
        uid: 'u1',
        runtimeName: 'r1',
        givenName: 'Analysis',
        environmentTitle: 'Python CPU',
        ingress: 'https://run.example/r1',
        token: 't1',
        expiredAt: soon(),
      },
      { uid: 'u2', runtimeName: 'no-url', token: 't2' },
    ]);
    const onSelected = vi.fn();
    render(<RuntimeSelector selected={null} onSelected={onSelected} />);
    await waitFor(() =>
      expect(groups()[2].options).toEqual([
        {
          text: 'Analysis - Python CPU (45m)',
          value: 'cloud:r1',
          disabled: false,
        },
      ])
    );
    fireEvent.change(screen.getByTestId('kernel-source'), {
      target: { value: 'cloud:r1' },
    });
    expect(onSelected).toHaveBeenLastCalledWith({
      type: 'cloud',
      uid: 'u1',
      runtimeName: 'r1',
      ingress: 'https://run.example/r1',
      token: 't1',
    });
    fireEvent.change(screen.getByTestId('kernel-source'), {
      target: { value: 'pyodide' },
    });
    expect(onSelected).toHaveBeenLastCalledWith({ type: 'pyodide' });
    fireEvent.change(screen.getByTestId('kernel-source'), {
      target: { value: 'local' },
    });
    expect(onSelected).toHaveBeenLastCalledWith({ type: 'local' });
  });

  it('says when no cloud runtime runs, and shows the source picked', async () => {
    client(true, []);
    render(
      <RuntimeSelector selected={{ type: 'pyodide' }} onSelected={vi.fn()} />
    );
    await waitFor(() =>
      expect(groups()[2].options[0].text).toBe('No cloud runtime is running')
    );
    expect(
      (screen.getByTestId('kernel-source') as HTMLSelectElement).value
    ).toBe('pyodide');
    expect(screen.queryByText('Pick where the code runs')).toBeNull();
  });
});
