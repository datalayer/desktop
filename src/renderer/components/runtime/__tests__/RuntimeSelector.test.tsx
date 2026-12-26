/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The picker of where code runs: three groups (in the app, this machine,
 * the cloud), the first two with no account, the cloud runtimes listed
 * when signed in, and the source picked told; the account followed, the
 * cloud group emptied at sign-out and read again at sign-in.
 */

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

interface AuthChange {
  previous: { isAuthenticated: boolean };
  current: { isAuthenticated: boolean };
}

const services = vi.hoisted(() => ({
  auth: [] as ((change: AuthChange) => void)[],
  refreshed: [] as ((runtimes: unknown[]) => void)[],
  given: false,
  // The app's own runtime service, when a test follows it; else a stand-in.
  runtime: null as unknown,
  authService: {
    onAuthStateChanged: (callback: (change: AuthChange) => void) => {
      services.auth.push(callback);
      return () => {
        services.auth.splice(services.auth.indexOf(callback), 1);
      };
    },
  },
}));

vi.mock('../../../contexts/ServiceContext', () => {
  const runtimeService = {
    onRuntimeListRefreshed: (callback: (runtimes: unknown[]) => void) => {
      services.refreshed.push(callback);
      return () => {
        services.refreshed.splice(services.refreshed.indexOf(callback), 1);
      };
    },
  };
  return {
    // Null until the app's services are there, as the real container is.
    useService: (name: string) =>
      !services.given
        ? null
        : name === 'authService'
          ? services.authService
          : (services.runtime ?? runtimeService),
  };
});

import type { ILogger } from '../../../services/interfaces/ILogger';
import { RuntimeService } from '../../../services/runtime/RuntimeService';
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

const R1 = {
  uid: 'u1',
  runtimeName: 'r1',
  givenName: 'Analysis',
  environmentTitle: 'Python CPU',
  ingress: 'https://run.example/r1',
  token: 't1',
};

/** The account signs in or out: its state, then the change told. */
const account = (signedIn: boolean, runtimes: unknown[] = []) => {
  const listRuntimes = client(signedIn, runtimes);
  act(() =>
    [...services.auth].forEach(callback =>
      callback({
        previous: { isAuthenticated: !signedIn },
        current: { isAuthenticated: signedIn },
      })
    )
  );
  return listRuntimes;
};

afterEach(() => {
  services.auth = [];
  services.refreshed = [];
  services.given = false;
  services.runtime = null;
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

  it('empties the cloud group at sign-out, and reads it again at sign-in', async () => {
    services.given = true;
    client(true, [{ ...R1, expiredAt: soon() }]);
    const onSelected = vi.fn();
    const { unmount } = render(
      <RuntimeSelector selected={null} onSelected={onSelected} />
    );
    await waitFor(() =>
      expect(groups()[2].options.map(option => option.value)).toEqual([
        'cloud:r1',
      ])
    );

    // Signed out: the runtime read before, and its token, are not offered.
    const listRuntimes = account(false);
    expect(groups()[2].options).toEqual([
      {
        text: 'Sign in to use a cloud runtime',
        value: 'cloud',
        disabled: true,
      },
    ]);
    fireEvent.change(screen.getByTestId('kernel-source'), {
      target: { value: 'cloud:r1' },
    });
    expect(onSelected).not.toHaveBeenCalled();
    expect(listRuntimes).not.toHaveBeenCalled();
    // A list told while signed out is not shown.
    act(() =>
      services.refreshed.forEach(callback =>
        callback([{ ...R1, expiredAt: soon() }])
      )
    );
    expect(groups()[2].options[0].value).toBe('cloud');

    // Signed in again, as another account: its runtimes, read anew.
    const listed = account(true, [
      { ...R1, uid: 'u9', runtimeName: 'r9', token: 't9', expiredAt: soon() },
    ]);
    await waitFor(() =>
      expect(groups()[2].options.map(option => option.value)).toEqual([
        'cloud:r9',
      ])
    );
    expect(listed).toHaveBeenCalledTimes(1);
    // A list read elsewhere is shown while signed in.
    act(() =>
      services.refreshed.forEach(callback =>
        callback([{ ...R1, expiredAt: soon() }])
      )
    );
    expect(groups()[2].options.map(option => option.value)).toEqual([
      'cloud:r1',
    ]);

    unmount();
    expect(services.auth).toEqual([]);
  });

  it('does not show a read that comes back after the account signed out', async () => {
    services.given = true;
    let answer: (runtimes: unknown[]) => void = () => undefined;
    (window as unknown as { datalayerClient: unknown }).datalayerClient = {
      getAuthState: async () => ({ isAuthenticated: true }),
      listRuntimes: () =>
        new Promise(resolve => {
          answer = resolve;
        }),
    };
    render(<RuntimeSelector selected={null} onSelected={vi.fn()} />);
    await waitFor(() => expect(services.auth).toHaveLength(1));
    await act(async () => undefined);
    account(false);
    await act(async () => answer([{ ...R1, expiredAt: soon() }]));
    expect(groups()[2].options[0].text).toBe('Sign in to use a cloud runtime');
  });

  it('does not keep a cloud runtime picked listed once signed out', async () => {
    services.given = true;
    client(true, []);
    render(
      <RuntimeSelector
        selected={{
          type: 'cloud',
          uid: 'u1',
          runtimeName: 'r1',
          ingress: 'https://run.example/r1',
          token: 't1',
        }}
        onSelected={vi.fn()}
      />
    );
    await waitFor(() =>
      expect(groups()[2].options.map(option => option.value)).toEqual([
        'cloud:r1',
      ])
    );
    account(false);
    expect(groups()[2].options.map(option => option.value)).toEqual(['cloud']);
  });

  it('does not show a list asked under the account before, back after another account signed in', async () => {
    const logger: ILogger = {
      info: vi.fn(),
      debug: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
    const service = new RuntimeService(
      {} as never,
      logger,
      services.authService as never
    );
    await service.initialize();
    services.runtime = service;
    services.given = true;
    client(true, [{ ...R1, expiredAt: soon() }]);
    const onSelected = vi.fn();
    render(<RuntimeSelector selected={null} onSelected={onSelected} />);
    await waitFor(() =>
      expect(groups()[2].options.map(option => option.value)).toEqual([
        'cloud:r1',
      ])
    );

    // The first account's list is asked again elsewhere, and is slow.
    let answer: (runtimes: unknown[]) => void = () => undefined;
    (window as unknown as { datalayerClient: unknown }).datalayerClient = {
      getAuthState: async () => ({ isAuthenticated: true }),
      listRuntimes: () =>
        new Promise(resolve => {
          answer = resolve;
        }),
    };
    const late = service.refreshAllRuntimes();
    const dropped = expect(late).rejects.toThrow(
      'The account changed while its runtimes were read: the list is dropped.'
    );

    // Signed out, then in as another account, its runtimes read.
    account(false);
    const R9 = { ...R1, uid: 'u9', runtimeName: 'r9', token: 't9' };
    const listed = account(true, [{ ...R9, expiredAt: soon() }]);
    await waitFor(() =>
      expect(groups()[2].options.map(option => option.value)).toEqual([
        'cloud:r9',
      ])
    );

    // The first account's list comes back: neither shown nor kept.
    await act(async () => {
      answer([{ ...R1, expiredAt: soon() }]);
      await dropped;
    });
    expect(groups()[2].options.map(option => option.value)).toEqual([
      'cloud:r9',
    ]);
    fireEvent.change(screen.getByTestId('kernel-source'), {
      target: { value: 'cloud:r1' },
    });
    expect(onSelected).not.toHaveBeenCalled();
    listed.mockClear();
    expect(
      (await service.listAllRuntimes()).map(runtime => runtime.runtimeName)
    ).toEqual(['r9']);
    expect(listed).toHaveBeenCalledTimes(1);

    // A list the first account had read is not handed to the second.
    account(false);
    account(true, []);
    expect(await service.listAllRuntimes()).toEqual([]);
    await service.dispose();
  });
});
