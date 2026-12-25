/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A kernel source mapped to a service manager: Pyodide to the window's
 * lite server, this machine to the main process's Jupyter of the folder
 * through the proxy, a cloud runtime to its own server through the proxy;
 * and the lite kernel pointed at the app's own Pyodide files.
 */

import type { ServiceManager } from '@jupyterlab/services';
import { describe, expect, it, vi } from 'vitest';
import { PYODIDE_KERNEL_PLUGIN } from '../../../shared/kernelSources';
import { manifestOf } from '../../../../scripts/fetch-pyodide.mjs';
import {
  configurePyodide,
  type KernelSourceDeps,
  kernelServiceOf,
  pyodideBaseUrl,
} from '../kernelSources';

const manager = (name: string) =>
  ({
    name,
    isDisposed: false,
    dispose: vi.fn(function (this: { isDisposed: boolean }) {
      this.isDisposed = true;
    }),
  }) as unknown as ServiceManager.IManager & {
    name: string;
    dispose: ReturnType<typeof vi.fn>;
  };

const depsOf = (): KernelSourceDeps & {
  lite: ReturnType<typeof manager>;
} => {
  const lite = manager('lite');
  return {
    lite,
    pyodide: vi.fn(async () => lite),
    localJupyter: vi.fn(async () => ({
      url: 'http://127.0.0.1:8899',
      token: 'local-token',
    })),
    proxy: vi.fn(async (url: string) => manager(url)),
  };
};

describe('a source as a service manager', () => {
  it('runs Pyodide on the window’s lite server, which outlives the editor', async () => {
    const deps = depsOf();
    const service = await kernelServiceOf({ type: 'pyodide' }, {}, deps);
    expect(service.manager).toBe(deps.lite);
    service.dispose();
    expect(deps.lite.dispose).not.toHaveBeenCalled();
    expect(deps.proxy).not.toHaveBeenCalled();
    expect(deps.localJupyter).not.toHaveBeenCalled();
  });

  it('runs this machine on the folder’s Jupyter, through the proxy', async () => {
    const deps = depsOf();
    const service = await kernelServiceOf(
      { type: 'local' },
      { folder: '/home/ada/work' },
      deps
    );
    expect(deps.localJupyter).toHaveBeenCalledWith('/home/ada/work');
    expect(deps.proxy).toHaveBeenCalledWith(
      'http://127.0.0.1:8899',
      'local-token',
      'local-jupyter'
    );
    service.dispose();
    expect(service.manager.isDisposed).toBe(true);
  });

  it('runs a cloud runtime on its own server, through the proxy', async () => {
    const deps = depsOf();
    await kernelServiceOf(
      {
        type: 'cloud',
        uid: 'u1',
        runtimeName: 'r1',
        ingress: 'https://run.example/r1',
        token: 'cloud-token',
      },
      {},
      deps
    );
    expect(deps.proxy).toHaveBeenCalledWith(
      'https://run.example/r1',
      'cloud-token',
      'u1'
    );
    expect(deps.localJupyter).not.toHaveBeenCalled();
    expect(deps.pyodide).not.toHaveBeenCalled();
  });

  it('says why this machine runs nothing', async () => {
    const deps = depsOf();
    deps.localJupyter = vi.fn(async () => {
      throw new Error('No Jupyter is installed on this machine');
    });
    await expect(kernelServiceOf({ type: 'local' }, {}, deps)).rejects.toThrow(
      'No Jupyter is installed on this machine'
    );
    expect(deps.proxy).not.toHaveBeenCalled();
  });
});

describe('the app’s own Pyodide', () => {
  const answering = (body: unknown, ok = true) =>
    vi.fn(
      async () =>
        ({ ok, status: ok ? 200 : 404, json: async () => body }) as Response
    );

  it('is a folder beside the page', () => {
    expect(pyodideBaseUrl('file:///opt/app/dist/renderer/index.html')).toBe(
      'file:///opt/app/dist/renderer/pyodide/'
    );
    expect(pyodideBaseUrl('http://localhost:5173/')).toBe(
      'http://localhost:5173/pyodide/'
    );
  });

  it('points the lite kernel at the packaged files, and names the lite server an address a file page has none of', async () => {
    const options = new Map<string, string>();
    const fetched = answering(manifestOf());
    await configurePyodide({
      documentUrl: 'file:///opt/app/dist/renderer/index.html',
      fetch: fetched,
      setOption: (name, value) => options.set(name, value),
    });
    expect(fetched).toHaveBeenCalledWith(
      'file:///opt/app/dist/renderer/pyodide/manifest.json'
    );
    const settings = JSON.parse(options.get('litePluginSettings') ?? '{}')[
      PYODIDE_KERNEL_PLUGIN
    ];
    expect(settings.pyodideUrl).toBe(
      'file:///opt/app/dist/renderer/pyodide/pyodide.mjs'
    );
    expect(settings.pipliteUrls).toEqual([
      'file:///opt/app/dist/renderer/pyodide/pypi/all.json',
    ]);
    expect(settings.disablePyPIFallback).toBe(true);
    // No CDN, no PyPI, no other host in what the kernel is given.
    expect(options.get('litePluginSettings')).not.toMatch(/https?:/);
    expect(options.get('baseUrl')).toBe('http://pyodide.localhost/');
    expect(options.get('wsUrl')).toBe('ws://pyodide.localhost/');
  });

  it('keeps the page’s own address when it is served', async () => {
    const options = new Map<string, string>();
    await configurePyodide({
      documentUrl: 'http://localhost:5173/',
      fetch: answering(manifestOf()),
      setOption: (name, value) => options.set(name, value),
    });
    expect(options.has('baseUrl')).toBe(false);
    expect(options.has('wsUrl')).toBe(false);
    expect(
      JSON.parse(options.get('litePluginSettings') ?? '{}')[
        PYODIDE_KERNEL_PLUGIN
      ].pyodideUrl
    ).toBe('http://localhost:5173/pyodide/pyodide.mjs');
  });

  it('says what to run when the build holds no Pyodide', async () => {
    const options = new Map<string, string>();
    await expect(
      configurePyodide({
        documentUrl: 'http://localhost:5173/',
        fetch: answering(null, false),
        setOption: (name, value) => options.set(name, value),
      })
    ).rejects.toThrow('npm run pyodide:fetch');
    expect(options.size).toBe(0);
  });
});
