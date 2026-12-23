/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The decks servers, the main process's side: `decks server` (Datalayer
 * Decks, `datalayer_decks` 1.0.30 or later) started **per folder** as a
 * child process the app manages, the way it manages the local runtimes —
 * found in `decksPath` of the app's `settings.json` first, then `PATH`, then
 * `uv tool`'s and `pipx`'s bins; on a free loopback port; ready when
 * `/config` names its MCP server; its output in the app's log; stopped
 * when the person stops it or the app quits (closing its window leaves it
 * running). The server runs in the folder: its agent's Jupyter
 * sandbox and its MCP server's files are the folder's.
 *
 * Each server's page opens in its own window, on the server's own origin
 * (`http://127.0.0.1:<port>`): the MCP server refuses a browser request
 * whose `Origin` is not the `Host` it was asked at, so the page is never
 * framed from elsewhere. The window has no preload and no Node, a
 * partition of its own (`persist:decks`, the page agent's sign-in kept
 * there), and opens any other address in the person's browser.
 *
 * The pure parts — candidate paths, the version floor, the arguments, the
 * environment (no token: the page agent signs in itself), the deck id,
 * `/config` — are agent-runtimes' `portable/decksServer.ts`; this module
 * does the I/O.
 *
 * @module main/services/decks-server
 */

import { type ChildProcess, spawn } from 'child_process';
import { createServer } from 'net';
import { homedir } from 'os';
import { basename } from 'path';
import * as readline from 'readline';
import { app, BrowserWindow, shell } from 'electron';
import log from 'electron-log/main';
import {
  candidateDecksPaths,
  type DecksConfig,
  type DecksDetection,
  DECKS_START_TIMEOUT_MS,
  DECKS_VERSION_ARGUMENTS,
  DECKS_WORDS,
  decksConfigOf,
  decksDetection,
  decksEnvironment,
  decksNewArguments,
  decksOriginOf,
  decksServerArguments,
  deckIdOf,
  deckIdsOf,
  deckPageUrl,
  DESKTOP_DECKS_HOST,
  onDecksOrigin,
} from '@datalayer/agent-runtimes/lib/portable/decksServer';
import type { DecksServerInfo } from '../../shared/types/ipc.types';
import { settingText } from './desktop-settings';
import { pathExists, runCommand, terminate } from './local-runtime';

/** The setting of `settings.json` that says where `decks` is. */
export const DECKS_PATH_SETTING = 'decksPath';

/** The partition of the decks windows: the page agent's sign-in kept apart from the app's. */
export const DECKS_PARTITION = 'persist:decks';

/** A decks server running for one folder. */
interface Running {
  info: DecksServerInfo;
  child: ChildProcess;
}

/** What the service reads from the machine, so the tests give their own. */
export interface DecksServersDeps {
  platform: string;
  home: () => string;
  env: () => Record<string, string | undefined>;
  /** Where `decks` is, when the person said it; `''` otherwise. */
  configuredPath: () => string;
  spawn: typeof spawn;
  run: (
    command: string,
    args: string[]
  ) => Promise<{ ok: boolean; output: string }>;
  exists: (path: string) => Promise<boolean>;
  freePort: () => Promise<number>;
  fetch: typeof fetch;
  log: (line: string) => void;
  /** Shows the server's page: its window, opened or brought forward. */
  show: (info: DecksServerInfo, url: string) => void;
  /** Closes a server's window, when it has one. */
  close: (folder: string) => void;
}

/** The service. */
export interface DecksServers {
  detect(): Promise<DecksDetection>;
  /** The folder's server, started when it is not running, its page shown (one deck, or the decks). */
  open(folder: string, deckId?: string): Promise<DecksServerInfo>;
  /** A starter deck made from the title, then opened. */
  create(folder: string, title: string): Promise<DecksServerInfo>;
  /** That folder's server, or every one, stopped. */
  stop(folder?: string): Promise<void>;
  list(): DecksServerInfo[];
  onChange(listener: () => void): () => void;
}

/** The decks server is not started: the sentence says why and what to do. */
export class DecksServerRefused extends Error {
  constructor(sentence: string) {
    super(sentence);
    this.name = 'DecksServerRefused';
  }
}

/**
 * A free port on loopback: listened on, then let go for the server.
 *
 * @returns The port.
 */
export function freeLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() =>
        port ? resolve(port) : reject(new Error('No free port on 127.0.0.1.'))
      );
    });
  });
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The decks servers over the deps given.
 *
 * @param deps - The machine, the windows.
 *
 * @returns The service.
 */
export function createDecksServers(deps: DecksServersDeps): DecksServers {
  const running = new Map<string, Running>();
  const starting = new Map<string, Promise<DecksServerInfo>>();
  const listeners = new Set<() => void>();

  const fire = (): void => {
    for (const listener of listeners) {
      try {
        listener();
      } catch (error) {
        deps.log(`A listener failed: ${message(error)}`);
      }
    }
  };

  const detect = async (): Promise<DecksDetection> => {
    const candidates = candidateDecksPaths({
      platform: deps.platform,
      home: deps.home(),
      pathVariable: deps.env().PATH,
      configured: deps.configuredPath(),
    });
    let found: string | null = null;
    for (const candidate of candidates) {
      if (await deps.exists(candidate)) {
        found = candidate;
        break;
      }
    }
    if (!found) {
      return decksDetection(null, DESKTOP_DECKS_HOST);
    }
    const answer = await deps.run(found, [...DECKS_VERSION_ARGUMENTS]);
    return decksDetection(
      {
        path: found,
        versionOutput: answer.ok ? answer.output : null,
        failure: answer.ok ? undefined : answer.output,
      },
      DESKTOP_DECKS_HOST
    );
  };

  const awaitConfig = async (
    origin: string,
    child: ChildProcess,
    folderName: string,
    lastLines: string[]
  ): Promise<DecksConfig> => {
    const until = Date.now() + DECKS_START_TIMEOUT_MS;
    let spawnError = '';
    child.once('error', error => {
      spawnError = error.message;
    });
    while (Date.now() < until) {
      if (spawnError) {
        throw new DecksServerRefused(
          `The decks server of ${folderName} could not start: ${spawnError}`
        );
      }
      if (child.exitCode !== null || child.signalCode !== null) {
        throw new DecksServerRefused(
          DECKS_WORDS.exited(
            folderName,
            String(child.signalCode ?? child.exitCode),
            lastLines.join(' | ')
          )
        );
      }
      let body: unknown;
      try {
        const response = await deps.fetch(`${origin}/config`);
        body = response.ok ? await response.json() : undefined;
      } catch {
        // Not listening yet.
      }
      if (body !== undefined) {
        try {
          return decksConfigOf(body);
        } catch (error) {
          throw new DecksServerRefused(message(error));
        }
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    throw new DecksServerRefused(
      DECKS_WORDS.timedOut(folderName, DESKTOP_DECKS_HOST)
    );
  };

  const start = async (folder: string): Promise<DecksServerInfo> => {
    const folderName = basename(folder) || folder;
    if (!(await deps.exists(folder))) {
      throw new DecksServerRefused(
        `${folder} is not a folder on this machine: pick another with File → Work in a folder….`
      );
    }
    const detection = await detect();
    if (!detection.ok) {
      throw new DecksServerRefused(detection.sentence);
    }
    const port = await deps.freePort();
    const origin = decksOriginOf(port);
    const args = decksServerArguments(port);
    deps.log(DECKS_WORDS.starting(folder));
    deps.log(
      `\`decks ${args.join(' ')}\` (${detection.path}, datalayer_decks ${detection.version}).`
    );
    const child = deps.spawn(detection.path, args, {
      cwd: folder,
      env: decksEnvironment(deps.env()),
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: deps.platform === 'win32' && /\.cmd$/i.test(detection.path),
    });
    const lastLines: string[] = [];
    for (const stream of [child.stdout, child.stderr]) {
      if (stream) {
        readline.createInterface({ input: stream }).on('line', line => {
          deps.log(`[${folderName}] ${line}`);
          lastLines.push(line);
          if (lastLines.length > 5) {
            lastLines.shift();
          }
        });
      }
    }
    let config: DecksConfig;
    try {
      config = await awaitConfig(origin, child, folderName, lastLines);
    } catch (error) {
      await terminate(child);
      throw error;
    }
    const info: DecksServerInfo = {
      folder,
      folderName,
      origin,
      version: detection.version,
      mcpServer: config.mcpServer,
    };
    running.set(folder, { info, child });
    child.on('exit', (code, signal) => {
      const entry = running.get(folder);
      if (entry && entry.child === child) {
        running.delete(folder);
        deps.close(folder);
        deps.log(
          `The decks server of ${folderName} exited (${signal ?? code}).`
        );
        fire();
      }
    });
    deps.log(DECKS_WORDS.ready(folderName, origin, config.mcpServer));
    fire();
    return info;
  };

  const ensureRunning = async (folder: string): Promise<DecksServerInfo> => {
    const already = running.get(folder);
    if (already) {
      return already.info;
    }
    const pending = starting.get(folder);
    if (pending) {
      return pending;
    }
    const started = start(folder).finally(() => starting.delete(folder));
    starting.set(folder, started);
    return started;
  };

  const open = async (
    folder: string,
    deckId?: string
  ): Promise<DecksServerInfo> => {
    const info = await ensureRunning(folder);
    deps.show(info, deckPageUrl(info.origin, deckId));
    return deckId ? { ...info, deckId } : info;
  };

  return {
    detect,
    open,
    async create(folder, title) {
      const info = await ensureRunning(folder);
      const response = await deps.fetch(`${info.origin}/decks`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new DecksServerRefused(
          `The decks server answered ${response.status} for /decks: its output is in ${DESKTOP_DECKS_HOST.logPlace}.`
        );
      }
      const id = deckIdOf(title, deckIdsOf(await response.json()));
      const detection = await detect();
      if (!detection.ok) {
        throw new DecksServerRefused(detection.sentence);
      }
      const answer = await deps.run(
        detection.path,
        decksNewArguments(id, title)
      );
      const first = answer.output.trim().split(/\r?\n/)[0] ?? '';
      deps.log(`[${info.folderName}] decks new ${id}: ${first}`);
      if (!answer.ok) {
        throw new DecksServerRefused(`\`decks new ${id}\` refused: ${first}`);
      }
      deps.log(DECKS_WORDS.created(id));
      return open(folder, id);
    },
    async stop(folder) {
      const keys = folder ? [folder] : [...running.keys()];
      let stopped = false;
      for (const key of keys) {
        const entry = running.get(key);
        if (!entry) {
          continue;
        }
        running.delete(key);
        stopped = true;
        deps.close(key);
        deps.log(`Stopping the decks server of ${entry.info.folderName}.`);
        await terminate(entry.child);
        deps.log(DECKS_WORDS.stopped(entry.info.folderName));
      }
      if (stopped) {
        fire();
      }
    },
    list: () => [...running.values()].map(entry => entry.info),
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** Each folder's decks window. */
const windows = new Map<string, BrowserWindow>();

/**
 * Opens a server's page in its window, or brings the window forward on it.
 *
 * @param info - The server.
 * @param url - The page, on the server's origin.
 */
function showDecksWindow(info: DecksServerInfo, url: string): void {
  const open = windows.get(info.folder);
  if (open && !open.isDestroyed()) {
    void open.loadURL(url);
    open.show();
    open.focus();
    return;
  }
  const opened = new BrowserWindow({
    width: 1280,
    height: 860,
    title: `Decks — ${info.folderName}`,
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      partition: DECKS_PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  windows.set(info.folder, opened);
  const contents = opened.webContents;
  const stayOnOrigin = (
    event: { preventDefault: () => void },
    to: string
  ): void => {
    if (onDecksOrigin(to, info.origin)) {
      return;
    }
    event.preventDefault();
    if (/^https?:/i.test(to)) {
      void shell.openExternal(to);
    }
  };
  contents.on('will-navigate', stayOnOrigin);
  contents.on('will-redirect', stayOnOrigin);
  contents.setWindowOpenHandler(({ url: asked }) => {
    if (/^https?:/i.test(asked)) {
      void shell.openExternal(asked);
    }
    return { action: 'deny' };
  });
  opened.on('closed', () => {
    if (windows.get(info.folder) === opened) {
      windows.delete(info.folder);
    }
  });
  void opened.loadURL(url);
}

/** The app's service: the machine, `settings.json`'s `decksPath`, a window per folder. */
export const decksServers: DecksServers = createDecksServers({
  platform: process.platform,
  home: () => homedir(),
  env: () => process.env,
  configuredPath: () =>
    settingText(
      { userData: () => app.getPath('userData') },
      DECKS_PATH_SETTING
    ) ?? '',
  spawn,
  run: runCommand,
  exists: pathExists,
  freePort: freeLoopbackPort,
  fetch: (input, init) => fetch(input, init),
  log: line => log.info(`[Decks] ${line}`),
  show: showDecksWindow,
  close: folder => {
    const open = windows.get(folder);
    windows.delete(folder);
    if (open && !open.isDestroyed()) {
      open.close();
    }
  },
});
