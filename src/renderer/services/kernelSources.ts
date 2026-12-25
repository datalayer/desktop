/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A kernel source (`shared/kernelSources`) as the Jupyter service manager
 * an editor runs its code with — the one place a source is mapped to one:
 *
 * - **Pyodide**: jupyter-react's lite server and its Pyodide kernel, in
 *   this window. Pyodide, the kernel's wheels and their index are the
 *   app's own static files (`pyodide/`, fetched by
 *   `scripts/fetch-pyodide.mjs` when the app is built): the lite kernel's
 *   URLs are pointed at them through the page's `litePluginSettings`, so
 *   the kernel starts offline and the window's policy admits no CDN. One
 *   lite server for the window, built when Pyodide is first picked.
 * - **This machine**: the Jupyter server the main process starts for a
 *   folder (`jupyter:ensure`), reached through the main process's proxy.
 * - **A cloud runtime**: its Jupyter server, through the same proxy.
 *
 * @module renderer/services/kernelSources
 */

import type { ServiceManager } from '@jupyterlab/services';
import {
  type KernelSource,
  PYODIDE_FOLDER,
  PYODIDE_KERNEL_PLUGIN,
  PYODIDE_MANIFEST,
  PYODIDE_MISSING,
  pyodideKernelSettings,
  readPyodideManifest,
} from '../../shared/kernelSources';

/** A service manager, and what ends it. */
export interface KernelService {
  manager: ServiceManager.IManager;
  /** Ends what was made for this editor; a manager shared by the window stays. */
  dispose: () => void;
}

/** What a source is mapped with, so the tests give their own. */
export interface KernelSourceDeps {
  /** The lite server's manager, on the Pyodide of the app. */
  pyodide: () => Promise<ServiceManager.IManager>;
  /** The Jupyter server of this machine for a folder (the home folder when none). */
  localJupyter: (folder?: string) => Promise<{ url: string; token: string }>;
  /** A manager on a Jupyter server, through the main process's proxy. */
  proxy: (
    url: string,
    token: string,
    id: string
  ) => Promise<ServiceManager.IManager>;
}

/** What the page a source runs for gives. */
export interface KernelSourceContext {
  /** The folder a local kernel starts in: a file's own folder. */
  folder?: string;
}

/** The URL of the app's Pyodide folder, with its trailing slash. */
export function pyodideBaseUrl(documentUrl: string = document.baseURI): string {
  return new URL(`${PYODIDE_FOLDER}/`, documentUrl).href;
}

/**
 * Points the lite kernel at the app's own Pyodide: reads the folder's
 * manifest and writes the kernel's settings in the page's configuration.
 *
 * A page that is a file (the packaged app) has no http address for the
 * lite server's own requests and sockets, which never leave the window:
 * it is given one that names nothing.
 *
 * @param deps - The page: its URL, `fetch`, and where an option is set.
 */
export async function configurePyodide(deps: {
  documentUrl: string;
  fetch: (url: string) => Promise<Response>;
  setOption: (name: string, value: string) => void;
}): Promise<void> {
  const base = pyodideBaseUrl(deps.documentUrl);
  let manifest;
  try {
    const response = await deps.fetch(`${base}${PYODIDE_MANIFEST}`);
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    manifest = readPyodideManifest(await response.json());
  } catch (error) {
    throw new Error(
      `${PYODIDE_MISSING} (${error instanceof Error ? error.message : String(error)})`
    );
  }
  if (!/^https?:/.test(deps.documentUrl)) {
    deps.setOption('baseUrl', 'http://pyodide.localhost/');
    deps.setOption('wsUrl', 'ws://pyodide.localhost/');
  }
  deps.setOption(
    'litePluginSettings',
    JSON.stringify({
      [PYODIDE_KERNEL_PLUGIN]: pyodideKernelSettings(manifest, base),
    })
  );
}

let pyodideManager: Promise<ServiceManager.IManager> | null = null;

/** The window's lite server on the app's Pyodide, built once. */
function pyodideServiceManager(): Promise<ServiceManager.IManager> {
  if (!pyodideManager) {
    pyodideManager = (async () => {
      const [{ PageConfig }, { createLiteServiceManager }] = await Promise.all([
        import('@jupyterlab/coreutils'),
        import('@datalayer/jupyter-react'),
      ]);
      await configurePyodide({
        documentUrl: document.baseURI,
        fetch: url => fetch(url),
        setOption: (name, value) => PageConfig.setOption(name, value),
      });
      return createLiteServiceManager();
    })();
    // A start that failed is tried again at the next pick.
    pyodideManager.catch(() => {
      pyodideManager = null;
    });
  }
  return pyodideManager;
}

/** The app's own: the lite server, the main process's Jupyter, its proxy. */
export const KERNEL_SOURCE_DEPS: KernelSourceDeps = {
  pyodide: pyodideServiceManager,
  localJupyter: folder => window.desktopAPI.jupyter.ensure(folder),
  // Fetched when a server is first reached: a file opened with no source needs none of it.
  proxy: async (url, token, id) => {
    const { createProxyServiceManager } = await import('./proxyServiceManager');
    return createProxyServiceManager(url, token, id);
  },
};

/**
 * The service manager code runs with on a source.
 *
 * @param source - Where the code runs.
 * @param context - The page it runs for.
 * @param deps - What a source is mapped with.
 *
 * @returns The manager and what ends it; rejects with the sentence to show when the source does not start.
 */
export async function kernelServiceOf(
  source: KernelSource,
  context: KernelSourceContext = {},
  deps: KernelSourceDeps = KERNEL_SOURCE_DEPS
): Promise<KernelService> {
  if (source.type === 'pyodide') {
    // The window's: the next editor takes the same one.
    return { manager: await deps.pyodide(), dispose: () => undefined };
  }
  const manager =
    source.type === 'local'
      ? await deps
          .localJupyter(context.folder)
          .then(server => deps.proxy(server.url, server.token, 'local-jupyter'))
      : await deps.proxy(source.ingress, source.token, source.uid);
  return {
    manager,
    dispose: () => {
      if (!manager.isDisposed) {
        manager.dispose();
      }
    },
  };
}
