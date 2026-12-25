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
  expired: [] as ((name: string) => void)[],
}));

vi.mock('../../contexts/ServiceContext', () => {
  // One service for the app, as the real container gives.
  const service = {
    state: 'ready',
    initialize: async () => undefined,
    listAllRuntimes: async () => runtimes.listed,
    onRuntimeExpired: (callback: (name: string) => void) => {
      runtimes.expired.push(callback);
      return () => undefined;
    },
  };
  return { useService: () => service };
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
  runtimes.expired = [];
});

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
});
