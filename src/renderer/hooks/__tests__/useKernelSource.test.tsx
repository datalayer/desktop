/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The kernel source of an editor: none at first and nothing started, the
 * picked source's manager once it started, the one before ended, a source
 * that did not start said and left; an editor of a space starts on the
 * live cloud runtime started last.
 */

import type { ServiceManager } from '@jupyterlab/services';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KernelSource } from '../../../shared/kernelSources';
import type { KernelSourceDeps } from '../../services/kernelSources';

const runtimes = vi.hoisted(() => ({
  listed: [] as unknown[],
  // How the list is read, when a test holds it back.
  list: null as (() => Promise<unknown[]>) | null,
  signedIn: true,
  expired: [] as ((name: string) => void)[],
  auth: [] as ((change: { current: { isAuthenticated: boolean } }) => void)[],
}));

vi.mock('../../contexts/ServiceContext', () => {
  // One service for the app, as the real container gives.
  const service = {
    state: 'ready',
    initialize: async () => undefined,
    listAllRuntimes: async () =>
      runtimes.list ? runtimes.list() : runtimes.listed,
    onRuntimeExpired: (callback: (name: string) => void) => {
      runtimes.expired.push(callback);
      return () => undefined;
    },
  };
  const authService = {
    isAuthenticated: () => runtimes.signedIn,
    onAuthStateChanged: (
      callback: (change: { current: { isAuthenticated: boolean } }) => void
    ) => {
      runtimes.auth.push(callback);
      return () => {
        runtimes.auth.splice(runtimes.auth.indexOf(callback), 1);
      };
    },
  };
  return {
    useService: (name: string) =>
      name === 'authService' ? authService : service,
  };
});

import { useKernelSource, useSpaceKernelSource } from '../useKernelSource';

const manager = (name: string) =>
  ({
    name,
    isDisposed: false,
    dispose: vi.fn(function (this: { isDisposed: boolean }) {
      this.isDisposed = true;
    }),
  }) as unknown as ServiceManager.IManager;

const CLOUD: KernelSource = {
  type: 'cloud',
  uid: 'u1',
  runtimeName: 'r1',
  ingress: 'https://run.example/r1',
  token: 't1',
};

let deps: KernelSourceDeps;
let lite: ServiceManager.IManager;

beforeEach(() => {
  lite = manager('lite');
  deps = {
    pyodide: vi.fn(async () => lite),
    localJupyter: vi.fn(async () => ({
      url: 'http://127.0.0.1:8899',
      token: 'local',
    })),
    proxy: vi.fn(async (url: string) => manager(url)),
  };
  runtimes.listed = [];
  runtimes.list = null;
  runtimes.signedIn = true;
  runtimes.expired = [];
  runtimes.auth = [];
});

/** The account signs in or out: its state, then the change told. */
const account = (signedIn: boolean) => {
  runtimes.signedIn = signedIn;
  act(() =>
    [...runtimes.auth].forEach(callback =>
      callback({ current: { isAuthenticated: signedIn } })
    )
  );
};

const signedOut = () => account(false);

describe('the kernel source of an editor', () => {
  it('is none at first: a manager nothing runs on, and nothing started', () => {
    const { result } = renderHook(() => useKernelSource({ deps }));
    expect(result.current.source).toBeNull();
    expect(result.current.key).toBe('none');
    expect(result.current.ready).toBe(false);
    expect(result.current.connecting).toBe(false);
    expect(result.current.manager).not.toBeNull();
    expect(deps.pyodide).not.toHaveBeenCalled();
    expect(deps.localJupyter).not.toHaveBeenCalled();
    expect(deps.proxy).not.toHaveBeenCalled();
  });

  it('gives the picked source’s manager once it started, never the one before', async () => {
    const { result } = renderHook(() =>
      useKernelSource({ deps, folder: '/home/ada/work' })
    );
    act(() => result.current.pick({ type: 'local' }));
    // Starting: no manager to draw an editor with.
    expect(result.current.connecting).toBe(true);
    expect(result.current.manager).toBeNull();
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(deps.localJupyter).toHaveBeenCalledWith('/home/ada/work');
    const local = result.current.manager;
    expect(result.current.key).toBe('local');

    act(() => result.current.pick({ type: 'pyodide' }));
    expect(result.current.manager).toBeNull();
    await waitFor(() => expect(result.current.manager).toBe(lite));
    // The local server's manager was made for this editor: ended.
    expect(local?.isDisposed).toBe(true);

    // Leaving Pyodide keeps the window's lite server.
    act(() => result.current.pick(null));
    await waitFor(() => expect(result.current.ready).toBe(false));
    expect(lite.isDisposed).toBe(false);
    expect(result.current.manager).not.toBeNull();
  });

  it('says why a source did not start, and is back to none', async () => {
    deps.localJupyter = vi.fn(async () => {
      throw new Error(
        "Error invoking remote method 'jupyter:ensure': Error: No Jupyter is installed on this machine: run `pip install jupyter_server ipykernel`."
      );
    });
    const { result } = renderHook(() => useKernelSource({ deps }));
    act(() => result.current.pick({ type: 'local' }));
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error).toBe(
      'Python on this machine (Jupyter) did not start: No Jupyter is installed on this machine: run `pip install jupyter_server ipykernel`.'
    );
    expect(result.current.source).toBeNull();
    await waitFor(() => expect(result.current.manager).not.toBeNull());
    expect(result.current.ready).toBe(false);
    // Picking again clears what was said.
    act(() => result.current.pick({ type: 'pyodide' }));
    expect(result.current.error).toBeNull();
  });

  it('never hands out a manager it ended: a source picked again waits for its new connection', async () => {
    const starts: ((made: ServiceManager.IManager) => void)[] = [];
    deps.proxy = vi.fn(
      () =>
        new Promise<ServiceManager.IManager>(resolve => {
          starts.push(resolve);
        })
    );
    const { result } = renderHook(() => useKernelSource({ deps }));
    act(() => result.current.pick(CLOUD));
    const first = manager('first');
    await waitFor(() => expect(starts).toHaveLength(1));
    await act(async () => starts[0](first));
    expect(result.current.manager).toBe(first);

    // Another source, then the first one again before the other started.
    act(() => result.current.pick({ type: 'local' }));
    expect(first.isDisposed).toBe(true);
    act(() => result.current.pick(CLOUD));
    expect(result.current.key).toBe('cloud:r1');
    expect(result.current.manager).toBeNull();
    expect(result.current.ready).toBe(false);
    expect(result.current.connecting).toBe(true);

    const second = manager('second');
    await waitFor(() => expect(starts).toHaveLength(2));
    await act(async () => starts[1](second));
    expect(result.current.manager).toBe(second);
    expect(result.current.ready).toBe(true);
    expect(second.isDisposed).toBe(false);
  });

  it('leaves a cloud runtime at sign-out and says so; Pyodide and this machine stay', async () => {
    const { result } = renderHook(() => useKernelSource({ deps }));
    act(() => result.current.pick(CLOUD));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const cloud = result.current.manager;
    signedOut();
    await waitFor(() => expect(result.current.source).toBeNull());
    expect(result.current.error).toBe(
      'You signed out: the cloud runtime r1 is not used any more. Pick where the code runs again.'
    );
    expect(cloud?.isDisposed).toBe(true);
    await waitFor(() => expect(result.current.manager).not.toBeNull());
    expect(result.current.ready).toBe(false);

    act(() => result.current.pick({ type: 'pyodide' }));
    await waitFor(() => expect(result.current.manager).toBe(lite));
    signedOut();
    expect(result.current.source).toEqual({ type: 'pyodide' });
    expect(result.current.error).toBeNull();
    expect(result.current.manager).toBe(lite);
  });

  it('ends what it made when the editor leaves', async () => {
    const { result, unmount } = renderHook(() => useKernelSource({ deps }));
    act(() => result.current.pick(CLOUD));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const made = result.current.manager;
    unmount();
    expect(made?.isDisposed).toBe(true);
  });
});

describe('the kernel source of an editor of a space', () => {
  it('starts on the live cloud runtime started last', async () => {
    runtimes.listed = [
      {
        uid: 'u0',
        runtimeName: 'older',
        ingress: 'https://run.example/older',
        token: 't0',
        startedAt: '2030-01-01T10:00:00Z',
      },
      {
        uid: 'u1',
        runtimeName: 'r1',
        ingress: 'https://run.example/r1',
        token: 't1',
        startedAt: '2030-01-01T11:00:00Z',
      },
    ];
    const { result } = renderHook(() => useSpaceKernelSource({ deps }));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.key).toBe('cloud:r1');
    expect(deps.proxy).toHaveBeenCalledWith(
      'https://run.example/r1',
      't1',
      'u1'
    );
  });

  it('has no source with no cloud runtime, and takes Pyodide when picked', async () => {
    const { result } = renderHook(() => useSpaceKernelSource({ deps }));
    await waitFor(() => expect(runtimes.expired).toHaveLength(1));
    expect(result.current.source).toBeNull();
    act(() => result.current.pick({ type: 'pyodide' }));
    await waitFor(() => expect(result.current.manager).toBe(lite));
    expect(deps.proxy).not.toHaveBeenCalled();
  });

  it('leaves a cloud runtime that ended', async () => {
    const { result } = renderHook(() => useSpaceKernelSource({ deps }));
    act(() => result.current.pick(CLOUD));
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => runtimes.expired.forEach(callback => callback('another')));
    expect(result.current.key).toBe('cloud:r1');
    act(() => runtimes.expired.forEach(callback => callback('r1')));
    await waitFor(() => expect(result.current.source).toBeNull());
  });

  it('takes nothing from a list asked before the account signed out, with no source picked yet', async () => {
    const R1 = {
      uid: 'u1',
      runtimeName: 'r1',
      ingress: 'https://run.example/r1',
      token: 't1',
      startedAt: '2030-01-01T11:00:00Z',
    };
    const answers: ((listed: unknown[]) => void)[] = [];
    runtimes.list = () =>
      new Promise(resolve => {
        answers.push(resolve);
      });
    const { result } = renderHook(() => useSpaceKernelSource({ deps }));
    await waitFor(() => expect(answers).toHaveLength(1));

    // Signed out while the first account's list is read: no source yet.
    signedOut();
    expect(result.current.source).toBeNull();
    await act(async () => answers[0]([R1]));
    expect(result.current.source).toBeNull();
    expect(result.current.error).toBeNull();
    expect(deps.proxy).not.toHaveBeenCalled();
    // Signed out, no list is asked.
    expect(answers).toHaveLength(1);

    // Signed in as another account: its list is asked, its runtime taken.
    account(true);
    await waitFor(() => expect(answers).toHaveLength(2));
    await act(async () =>
      answers[1]([{ ...R1, uid: 'u9', runtimeName: 'r9', token: 't9' }])
    );
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.key).toBe('cloud:r9');
    expect(deps.proxy).toHaveBeenCalledTimes(1);
    expect(deps.proxy).toHaveBeenCalledWith(
      'https://run.example/r1',
      't9',
      'u9'
    );
  });

  it('takes nothing from a list asked under one account and back under the next', async () => {
    const answers: ((listed: unknown[]) => void)[] = [];
    runtimes.list = () =>
      new Promise(resolve => {
        answers.push(resolve);
      });
    const { result } = renderHook(() => useSpaceKernelSource({ deps }));
    await waitFor(() => expect(answers).toHaveLength(1));
    signedOut();
    account(true);
    await waitFor(() => expect(answers).toHaveLength(2));
    // The first account's list comes back once the second is signed in.
    await act(async () =>
      answers[0]([
        {
          uid: 'u1',
          runtimeName: 'r1',
          ingress: 'https://run.example/r1',
          token: 't1',
        },
      ])
    );
    expect(result.current.source).toBeNull();
    expect(deps.proxy).not.toHaveBeenCalled();
    await act(async () => answers[1]([]));
    expect(result.current.source).toBeNull();
  });

  it('takes no cloud runtime while signed out', async () => {
    runtimes.signedIn = false;
    runtimes.listed = [
      {
        uid: 'u1',
        runtimeName: 'r1',
        ingress: 'https://run.example/r1',
        token: 't1',
      },
    ];
    const { result } = renderHook(() => useSpaceKernelSource({ deps }));
    await waitFor(() => expect(runtimes.expired).toHaveLength(1));
    await act(async () => undefined);
    expect(result.current.source).toBeNull();
    expect(deps.proxy).not.toHaveBeenCalled();
  });
});
