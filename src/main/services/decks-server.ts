/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The decks servers, the main process's side: `decks server` (Datalayer
 * Decks, `datalayer_decks` 1.0.53 or later: the first that keeps a deck in
 * a `.deck` file and writes nothing else in its folder) started **per folder** as a
 * child process the app manages, the way it manages the local runtimes —
 * found in `decksPath` of the app's `settings.json` first, then `PATH`, then
 * `uv tool`'s and `pipx`'s bins; on a free loopback port; ready when
 * `/config` names its MCP server; its output in the app's log; stopped
 * when its window closes, when the person stops it or when the app quits —
 * one still starting too. The server runs in the folder: its agent's
 * Jupyter sandbox and its MCP server's files are the folder's. `decks` is
 * always run without a shell (`decksInvocation`), with the trimmed
 * environment: a deck's title is an argument, never a command line.
 *
 * Its decks are the person's own store (`~/.datalayer/decks`, one `.deck`
 * file a deck) unless a `.deck` file is opened with it (`openFile`): then
 * the store is that file's folder, so the server edits the file itself. Its
 * backups and the rooms of open decks are then kept under the app's own
 * data (`stateDirectoryOf`), not in that folder, and the folder's lock in
 * `~/.datalayer/locks`, where every `decks` on the folder meets it. A
 * folder has one server, on one store: opening the other one is refused
 * until its window is closed.
 *
 * Each server's page opens in its own window, on the server's own origin
 * (`http://127.0.0.1:<port>`): the MCP server refuses a browser request
 * whose `Origin` is not the `Host` it was asked at, so the page is never
 * framed from elsewhere. The window has no preload and no Node, a
 * partition of its own (`persist:decks`, the page agent's sign-in kept
 * there), where a page is granted the clipboard and nothing else (no
 * camera, microphone, location, notifications…), and opens any other
 * address in the person's browser.
 *
 * The pure parts — candidate paths, the version floor, the arguments, the
 * environment (no token: the page agent signs in itself), the deck id,
 * `/config` — are agent-runtimes' `portable/decksServer.ts`; this module
 * does the I/O.
 *
 * @module main/services/decks-server
 */

import { type ChildProcess, execFile, spawn } from 'child_process';
import { createHash } from 'crypto';
import { createServer } from 'net';
import { homedir } from 'os';
import { basename, dirname, join } from 'path';
import * as readline from 'readline';
import { app, BrowserWindow, session, shell } from 'electron';
import log from 'electron-log/main';
import {
  candidateDecksPaths,
  type DecksConfig,
  type DecksDetection,
  DECKS_INSTALL_LINE,
  DECKS_START_TIMEOUT_MS,
  DECKS_VERSION_ARGUMENTS,
  DECKS_WORDS,
  decksConfigOf,
  decksDetection,
  decksEnvironment,
  decksInvocation,
  decksNewArguments,
  decksOriginOf,
  decksServerArguments,
  deckIdOf,
  deckIdsOf,
  deckPageUrl,
  DESKTOP_DECKS_HOST,
  onDecksOrigin,
} from '@datalayer/agent-runtimes/lib/portable/decksServer';
import { compareVersions } from '@datalayer/agent-runtimes/lib/portable/localRuntime';
import {
  FILE_KIND_FACTS,
  fileKindOf,
  fileRefusalOf,
  fileStemOf,
} from '../../shared/files';
import type { DecksServerInfo } from '../../shared/types/ipc.types';
import { shouldEnableDevTools } from '../app/environment';
import { settingText } from './desktop-settings';
import { pathExists, terminate } from './local-runtime';

/** The setting of `settings.json` that says where `decks` is. */
export const DECKS_PATH_SETTING = 'decksPath';

/**
 * The first `datalayer_decks` whose store keeps a deck in a `.deck` file
 * and its own files (backups, rooms, lock) out of a deck's folder: an
 * older one is refused.
 */
export const DECK_FILES_MIN_VERSION = '1.0.53';

/** The variable that says where a decks server keeps its backups and its rooms. */
const DECKS_STATE_DIR_VARIABLE = 'DATALAYER_DECKS_STATE_DIR';

/**
 * Where the server of a folder of `.deck` files keeps its state: a
 * directory of the app's own data, one per folder, never in the folder.
 *
 * @param root - The app's directory for the servers' state.
 * @param store - The folder of `.deck` files.
 *
 * @returns `<root>/<a name made from the folder's path>`.
 */
export function stateDirectoryOf(root: string, store: string): string {
  return join(
    root,
    createHash('sha256').update(store).digest('hex').slice(0, 16)
  );
}

/** The variable that says where a decks server keeps its decks. */
const DECKS_DIR_VARIABLE = 'DATALAYER_DECKS_DIR';

/** What the decks server names a deck by: its file's name, without `.deck`. */
const DECK_FILE_STEM = /^[a-z0-9][a-z0-9._-]{0,63}$/;

/** The partition of the decks windows: the page agent's sign-in kept apart from the app's. */
export const DECKS_PARTITION = 'persist:decks';

/** What a decks page is granted: the clipboard (copying a slide's text), and nothing else. */
export const DECKS_PERMISSIONS: readonly string[] = [
  'clipboard-read',
  'clipboard-sanitized-write',
];

/** How long `decks about` and `decks new` have to answer. */
const DECKS_COMMAND_TIMEOUT_MS = 30_000;

/** A decks server running for one folder. */
interface Running {
  info: DecksServerInfo;
  child: ChildProcess;
}

/** A start under way: folder, `decks` and a port are looked up before the process is spawned. */
interface Pending {
  store: string | undefined;
  /** Stopped before its process was spawned: it spawns none. */
  cancelled: boolean;
  started?: Promise<DecksServerInfo>;
}

/** Where a folder's server keeps its decks, said: the folder itself, or the person's own store. */
const storeSaid = (store: string | undefined): string =>
  store ? 'the .deck files of that folder' : 'your decks';

/** What the service reads from the machine, so the tests give their own. */
export interface DecksServersDeps {
  platform: string;
  home: () => string;
  env: () => Record<string, string | undefined>;
  /** Where `decks` is, when the person said it; `''` otherwise. */
  configuredPath: () => string;
  /** The app's directory for the state of the servers of folders of `.deck` files. */
  stateRoot: () => string;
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
  /** A `.deck` file opened with the server of its folder, that folder as the store: the server edits the file itself. */
  openFile(path: string): Promise<DecksServerInfo>;
  /** That folder's server, or every one, stopped. */
  stop(folder?: string): Promise<void>;
  list(): DecksServerInfo[];
  /** Whether a decks process is alive, running or starting — one not spawned yet too: what a quit waits for. */
  busy(): boolean;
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
  // The starts under way, by folder: one stopped before its process is
  // spawned is cancelled and leaves the map at once.
  const starting = new Map<string, Pending>();
  // Every process spawned and not exited, by folder: one still starting is stopped as one running is.
  const children = new Map<string, ChildProcess>();
  // The stops under way: a quit waits for them too (a window closing stops its server).
  const ending = new Set<Promise<void>>();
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
    const detection = decksDetection(
      {
        path: found,
        versionOutput: answer.ok ? answer.output : null,
        failure: answer.ok ? undefined : answer.output,
      },
      DESKTOP_DECKS_HOST
    );
    if (
      detection.ok &&
      compareVersions(detection.version, DECK_FILES_MIN_VERSION) < 0
    ) {
      return {
        ok: false,
        reason: 'too-old',
        sentence:
          `\`decks\` at ${detection.path} is datalayer_decks ${detection.version}, and ${DESKTOP_DECKS_HOST.name} needs ${DECK_FILES_MIN_VERSION} or later ` +
          `(the first that keeps a deck in a ${FILE_KIND_FACTS.deck.extension} file and writes nothing else in its folder): update it with \`${DECKS_INSTALL_LINE} --upgrade\`, ` +
          `then run \`decks repair\` once: it makes your earlier decks ${FILE_KIND_FACTS.deck.extension} files.`,
      };
    }
    return detection;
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

  const start = async (
    folder: string,
    pending: Pending
  ): Promise<DecksServerInfo> => {
    const { store } = pending;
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
    const invocation = decksInvocation(deps.platform, detection.path, args);
    if (pending.cancelled) {
      // Stopped while the folder, `decks` and a port were looked up: no process is spawned.
      throw new DecksServerRefused(DECKS_WORDS.stopped(folderName));
    }
    const child = deps.spawn(invocation.command, invocation.args, {
      cwd: folder,
      env: {
        ...decksEnvironment(deps.env()),
        ...(store
          ? {
              [DECKS_DIR_VARIABLE]: store,
              // Its backups and rooms: in the app's data, not beside the person's files.
              [DECKS_STATE_DIR_VARIABLE]: stateDirectoryOf(
                deps.stateRoot(),
                store
              ),
            }
          : {}),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: invocation.shell,
      windowsHide: true,
    });
    // Tracked from its spawn: stopped with the app while it starts.
    children.set(folder, child);
    const forget = (): void => {
      if (children.get(folder) === child) {
        children.delete(folder);
      }
    };
    child.once('exit', forget);
    child.once('error', forget);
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
      forget();
      // One that never spawned has no exit to wait for.
      if (child.pid !== undefined) {
        await terminate(child);
      }
      throw error;
    }
    if (children.get(folder) !== child) {
      // Stopped as it answered.
      await terminate(child);
      throw new DecksServerRefused(DECKS_WORDS.stopped(folderName));
    }
    const info: DecksServerInfo = {
      folder,
      folderName,
      origin,
      version: detection.version,
      mcpServer: config.mcpServer,
      ...(store ? { store } : {}),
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

  const ensureRunning = async (
    folder: string,
    store?: string
  ): Promise<DecksServerInfo> => {
    const sameStore = (other: string | undefined): void => {
      if (other !== store) {
        throw new DecksServerRefused(
          `The decks server of ${basename(folder) || folder} already runs on ${storeSaid(other)}, not on ${storeSaid(store)}: close its window first.`
        );
      }
    };
    const already = running.get(folder);
    if (already) {
      sameStore(already.info.store);
      return already.info;
    }
    const pending = starting.get(folder);
    if (pending?.started) {
      sameStore(pending.store);
      return pending.started;
    }
    const mine: Pending = { store, cancelled: false };
    starting.set(folder, mine);
    mine.started = start(folder, mine).finally(() => {
      if (starting.get(folder) === mine) {
        starting.delete(folder);
      }
    });
    return mine.started;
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
    async openFile(path) {
      if (fileKindOf(path) !== 'deck') {
        throw new DecksServerRefused(fileRefusalOf(path));
      }
      const id = fileStemOf(path);
      if (!DECK_FILE_STEM.test(id)) {
        throw new DecksServerRefused(
          `The decks server names a deck by its file: ${basename(path)} would need a name of lower-case letters, digits, dots, dashes and underscores (talk${FILE_KIND_FACTS.deck.extension}) to be opened with it. Rename the file, or edit it in the app.`
        );
      }
      const folder = dirname(path);
      const info = await ensureRunning(folder, folder);
      deps.show(info, deckPageUrl(info.origin, id));
      return { ...info, deckId: id };
    },
    async stop(folder) {
      const keys = folder
        ? [folder]
        : [...new Set([...starting.keys(), ...children.keys()])];
      const stopping: Promise<void>[] = [];
      let listed = false;
      for (const key of keys) {
        const pending = starting.get(key);
        if (pending) {
          // Its start ends here: it spawns nothing more, and the next open starts anew.
          pending.cancelled = true;
          starting.delete(key);
          if (!children.has(key)) {
            deps.log(
              `The decks server of ${basename(key) || key} was stopped before it started.`
            );
          }
        }
        const child = children.get(key);
        if (!child) {
          continue;
        }
        children.delete(key);
        const name =
          running.get(key)?.info.folderName ?? (basename(key) || key);
        listed = running.delete(key) || listed;
        deps.close(key);
        deps.log(`Stopping the decks server of ${name}.`);
        // Signalled now, each of them, before any is waited for.
        const ended = terminate(child).then(() =>
          deps.log(DECKS_WORDS.stopped(name))
        );
        ending.add(ended);
        void ended.finally(() => ending.delete(ended));
        stopping.push(ended);
      }
      await Promise.all(folder ? stopping : [...ending]);
      if (listed) {
        fire();
      }
    },
    list: () => [...running.values()].map(entry => entry.info),
    busy: () => starting.size > 0 || children.size > 0 || ending.size > 0,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/**
 * Runs `decks` to completion, stdout and stderr together: no shell
 * (`decksInvocation`), the trimmed environment.
 *
 * @param path - Where `decks` is.
 * @param args - Its arguments.
 *
 * @returns Whether it exited 0, and what it wrote.
 */
export function runDecks(
  path: string,
  args: string[]
): Promise<{ ok: boolean; output: string }> {
  return new Promise(resolve => {
    let invocation: ReturnType<typeof decksInvocation>;
    try {
      invocation = decksInvocation(process.platform, path, args);
    } catch (error) {
      resolve({ ok: false, output: message(error) });
      return;
    }
    execFile(
      invocation.command,
      invocation.args,
      {
        encoding: 'utf8',
        timeout: DECKS_COMMAND_TIMEOUT_MS,
        env: decksEnvironment(process.env),
        shell: invocation.shell,
        maxBuffer: 4 * 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const output = `${stdout}${stderr ? `\n${stderr}` : ''}`;
        resolve({
          ok: !error,
          output: error && !output.trim() ? error.message : output,
        });
      }
    );
  });
}

/** Each folder's decks window. */
const windows = new Map<string, BrowserWindow>();

let permissionsHeld = false;

/**
 * Holds the decks partition's permissions to {@link DECKS_PERMISSIONS}:
 * Electron grants a page every permission it asks unless a handler says no.
 */
function holdDecksPermissions(): void {
  if (permissionsHeld) {
    return;
  }
  permissionsHeld = true;
  const partition = session.fromPartition(DECKS_PARTITION);
  partition.setPermissionRequestHandler((_contents, permission, callback) =>
    callback(DECKS_PERMISSIONS.includes(permission))
  );
  partition.setPermissionCheckHandler((_contents, permission) =>
    DECKS_PERMISSIONS.includes(permission)
  );
}

/**
 * Opens a server's page in its window, or brings the window forward on it.
 *
 * @param info - The server.
 * @param url - The page, on the server's origin.
 */
function showDecksWindow(info: DecksServerInfo, url: string): void {
  const open = windows.get(info.folder);
  const failed = (error: unknown): void =>
    log.warn(`[Decks] ${url} did not load: ${message(error)}`);
  if (open && !open.isDestroyed()) {
    open.loadURL(url).catch(failed);
    open.show();
    open.focus();
    return;
  }
  holdDecksPermissions();
  const opened = new BrowserWindow({
    width: 1280,
    height: 860,
    title: `Decks — ${info.folderName}`,
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      partition: DECKS_PARTITION,
      devTools: shouldEnableDevTools(),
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
    if (windows.get(info.folder) !== opened) {
      // Closed by the server's stop, or replaced: nothing left to stop.
      return;
    }
    windows.delete(info.folder);
    // The window was the server's only page: no decks process is left behind it.
    decksServers
      .stop(info.folder)
      .catch(error =>
        log.warn(`[Decks] ${info.folderName} did not stop: ${message(error)}`)
      );
  });
  opened.loadURL(url).catch(failed);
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
  stateRoot: () => join(app.getPath('userData'), 'servers', 'decks'),
  spawn,
  run: runDecks,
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
