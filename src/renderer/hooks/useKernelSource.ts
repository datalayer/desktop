/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The kernel source of one editor (a notebook, a document), and the Jupyter
 * service manager made of it: none until a source is picked, then the one
 * `services/kernelSources` maps the source to. The space notebook, the
 * space document, the local notebook and the local document share this.
 *
 * - `manager` is null only while a source starts; with no source, or one
 *   that did not start, it is a manager nothing runs on (`ready` false), so
 *   the editor still shows the document.
 * - A source that did not start says why in `error`, and the editor is back
 *   to no source.
 * - Picking another source, or leaving the page, ends what was made for the
 *   one before; a manager ended is never handed out again, so a source
 *   picked again waits for its own new connection.
 * - Signing out leaves a cloud runtime: the editor is back to no source,
 *   and says so. Pyodide and this machine need no account and stay.
 *
 * @module renderer/hooks/useKernelSource
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ServiceManager } from '@jupyterlab/services';
import {
  defaultCloudSource,
  type KernelSource,
  KERNEL_SOURCE_WORDS,
  kernelSourceKey,
  kernelSourceSaid,
  NO_KERNEL_SOURCE,
} from '../../shared/kernelSources';
import {
  KERNEL_SOURCE_DEPS,
  type KernelService,
  type KernelSourceContext,
  type KernelSourceDeps,
  kernelServiceOf,
} from '../services/kernelSources';
import { createMockServiceManager } from '../services/mockServiceManager';
import { useService } from '../contexts/ServiceContext';

/** What an editor reads of its kernel source. */
export interface KernelSourceState {
  /** The source picked; null for none. */
  source: KernelSource | null;
  /** The manager to draw the editor with; null while a source starts. */
  manager: ServiceManager.IManager | null;
  /** Whether code runs on the manager: false with no source. */
  ready: boolean;
  /** A source is starting. */
  connecting: boolean;
  /** Why the last source picked did not start. */
  error: string | null;
  /** Picks a source, or none. */
  pick: (source: KernelSource | null) => void;
  /** What the editor is rebuilt on: the source's key. */
  key: string;
}

/** Options of {@link useKernelSource}. */
export interface KernelSourceOptions extends KernelSourceContext {
  /** What a source is mapped with; the app's own by default. */
  deps?: KernelSourceDeps;
}

function message(error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  // Electron prefixes a refusal of the main process with its channel.
  return said.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

/**
 * The kernel source of one editor.
 *
 * @param options - The folder a local kernel starts in.
 *
 * @returns The source, its manager, and how to pick another.
 */
export function useKernelSource(
  options: KernelSourceOptions = {}
): KernelSourceState {
  const { folder, deps = KERNEL_SOURCE_DEPS } = options;
  const [source, setSource] = useState<KernelSource | null>(null);
  // What was made, and for which source: a manager is never handed to the
  // editor of another source. A key of null: what was made was ended, and
  // nothing is handed out until the next one started.
  const [service, setService] = useState<{
    key: string | null;
    manager: ServiceManager.IManager | null;
    ready: boolean;
  }>(() => ({
    key: NO_KERNEL_SOURCE,
    manager: createMockServiceManager(),
    ready: false,
  }));
  const [error, setError] = useState<string | null>(null);
  const folderNow = useRef(folder);
  folderNow.current = folder;

  const key = kernelSourceKey(source);
  // The source is followed by its key: a runtime listed again is the same one.
  const sourceNow = useRef(source);
  sourceNow.current = source;

  useEffect(() => {
    const picked = sourceNow.current;
    if (!picked) {
      setService({
        key: NO_KERNEL_SOURCE,
        manager: createMockServiceManager(),
        ready: false,
      });
      return;
    }
    let live = true;
    let made: KernelService | null = null;
    kernelServiceOf(picked, { folder: folderNow.current }, deps).then(
      next => {
        if (!live) {
          next.dispose();
          return;
        }
        made = next;
        setService({ key, manager: next.manager, ready: true });
      },
      reason => {
        if (!live) {
          return;
        }
        setError(
          KERNEL_SOURCE_WORDS.failed(kernelSourceSaid(picked), message(reason))
        );
        setSource(null);
      }
    );
    return () => {
      live = false;
      if (made) {
        const ended = made.manager;
        made.dispose();
        // Not this source's manager any more, also when the same source is
        // picked again before the next one started.
        setService(before =>
          before.manager === ended
            ? { key: null, manager: null, ready: false }
            : before
        );
      }
    };
  }, [key, deps]);

  // Signed out: a cloud runtime is the account's, and is left.
  const authService = useService('authService');
  useEffect(() => {
    if (!authService) {
      return;
    }
    return authService.onAuthStateChanged(change => {
      const picked = sourceNow.current;
      if (!change.current.isAuthenticated && picked?.type === 'cloud') {
        setError(KERNEL_SOURCE_WORDS.signedOutLeft(picked.runtimeName));
        setSource(null);
      }
    });
  }, [authService]);

  const pick = useCallback((next: KernelSource | null) => {
    setError(null);
    setSource(next);
  }, []);

  const current = service.key === key;
  return {
    source,
    manager: current ? service.manager : null,
    ready: current && service.ready,
    connecting: source !== null && !current,
    error,
    pick,
    key,
  };
}

/**
 * The kernel source of an editor of a space: with none picked it starts on
 * the live cloud runtime started last, when there is one; a cloud runtime
 * that ends leaves the editor with no source, and the next one is taken.
 * Pyodide and this machine are picked in the toolbar. Nothing is taken
 * while signed out, and a list asked before the account signed in or out
 * is not taken from: its runtimes carry the tokens of the account before.
 *
 * @param options - As {@link useKernelSource}.
 *
 * @returns The source, its manager, and how to pick another.
 */
export function useSpaceKernelSource(
  options: KernelSourceOptions = {}
): KernelSourceState {
  const state = useKernelSource(options);
  const runtimeService = useService('runtimeService');
  const authService = useService('authService');
  const { source, pick, error } = state;
  const sourceRef = useRef(source);
  sourceRef.current = source;

  // A cloud runtime that ended is not the source any more.
  useEffect(() => {
    if (!runtimeService) {
      return;
    }
    return runtimeService.onRuntimeExpired(ended => {
      if (
        sourceRef.current?.type === 'cloud' &&
        sourceRef.current.runtimeName === ended
      ) {
        pick(null);
      }
    });
  }, [runtimeService, pick]);

  // Counts what the account was told to be: a list asked before the last
  // count is not taken from, with or without a source picked. The ref is
  // read when a list comes back, the state asks the list again.
  const account = useRef(0);
  const [accountSeen, setAccountSeen] = useState(0);
  useEffect(() => {
    if (!authService) {
      return;
    }
    return authService.onAuthStateChanged(() => {
      account.current += 1;
      setAccountSeen(account.current);
    });
  }, [authService]);

  // With no source, signed in: the live cloud runtime started last. A
  // source that did not start keeps its sentence shown: nothing is picked
  // over it.
  useEffect(() => {
    if (
      !runtimeService ||
      !authService ||
      source ||
      error ||
      !authService.isAuthenticated()
    ) {
      return;
    }
    let live = true;
    const asked = account.current;
    void (async () => {
      try {
        if (runtimeService.state === 'uninitialized') {
          await runtimeService.initialize();
        }
        const runtimes = await runtimeService.listAllRuntimes();
        const first = defaultCloudSource(runtimes, Date.now());
        if (
          live &&
          first &&
          !sourceRef.current &&
          asked === account.current &&
          authService.isAuthenticated()
        ) {
          pick(first);
        }
      } catch (error) {
        console.error(
          '[KernelSource] The cloud runtimes were not read:',
          error
        );
      }
    })();
    return () => {
      live = false;
    };
  }, [runtimeService, authService, source, error, pick, accountSeen]);

  return state;
}
