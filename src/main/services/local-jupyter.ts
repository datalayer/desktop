/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The kernels of this machine, the main process's side: a Jupyter server
 * the app starts with the person's own Python, **per folder**, for the
 * notebooks and the documents that run their code on *This machine*.
 *
 * `agent run local:` serves agents, not Jupyter's kernels API (its
 * `jupyter-server` sandbox is a server of one agent's own, started by the
 * agent), so the kernels are a service of their own, shaped as
 * `local-runtime.ts` is:
 *
 * - **Finding Python.** The candidates, in order: `pythonPath` of the
 *   app's `settings.json`, the Python beside `agent` (agent-runtimes'
 *   environment), the active virtual or conda environment, then `python3`
 *   and `python` on `PATH`. The first that imports `jupyter_server` and
 *   `ipykernel` is used, and kept for the launch. None found, or none with
 *   Jupyter, is refused in a sentence with the `pip` line — never bundled,
 *   never installed by the app. A Python is an executable: it is run with
 *   no shell, the probe and the server alike, so each argument reaches it
 *   whole (the probe's code, a path with spaces) on every OS.
 * - **Starting.** `python -m jupyter_server` on `127.0.0.1`, a free port,
 *   no browser, the folder as its root (a kernel starts in it), a random
 *   token of this launch handed through the environment (never on the
 *   command line, never in the app's log). It is ready once `/api/status`
 *   answers with the token.
 * - **Reaching it.** The renderer gets the URL and the token and talks to
 *   it through the main process's proxy: the window's policy admits no
 *   loopback origin for it.
 * - **Stopping.** Every server is stopped when the app quits; Jupyter
 *   shuts its kernels down with it.
 *
 * @module main/services/local-jupyter
 */

import { type ChildProcess, execFile, spawn } from 'child_process';
import { randomBytes } from 'crypto';
import { realpath } from 'fs/promises';
import { createServer } from 'net';
import { homedir } from 'os';
import { basename, dirname, join } from 'path';
import * as readline from 'readline';
import { app, ipcMain } from 'electron';
import log from 'electron-log/main';
import {
  LOCAL_JUPYTER_WORDS,
  type LocalJupyterInfo,
} from '../../shared/kernelSources';
import { IPC, readLocalJupyterEnsure } from '../../shared/types/ipc.types';
import { settingText } from './desktop-settings';
import { localRuntimes, pathExists, terminate } from './local-runtime';

/** How long the server has to answer `/api/status`. */
export const START_TIMEOUT_MS = 60_000;

/** How long a Python has to answer the probe. */
export const PROBE_TIMEOUT_MS = 30_000;

/** How many Pythons a refusal names. */
const NAMED_PYTHONS = 3;

/** What a candidate is asked: it prints its `jupyter_server` version when it has what a kernel needs. */
export const PROBE_ARGUMENTS = [
  '-c',
  'import ipykernel, jupyter_server; print(jupyter_server.__version__)',
];

/** The kernels of this machine are not started: the sentence says why and what to do. */
export class LocalJupyterRefused extends Error {
  /**
   * @param reason - Why.
   * @param sentence - The sentence shown.
   */
  constructor(
    public readonly reason: 'no-python' | 'no-jupyter' | 'failed',
    sentence: string
  ) {
    super(sentence);
    this.name = 'LocalJupyterRefused';
  }
}

/** What the service reads from the machine and the app, so the tests give their own. */
export interface LocalJupyterDeps {
  platform: string;
  home: () => string;
  env: () => Record<string, string | undefined>;
  /** `pythonPath` of the app's settings; empty when the person set none. */
  configured: () => string;
  /** Where `agent` is, its links followed; null when the app found none. */
  agentPath: () => Promise<string | null>;
  spawn: typeof spawn;
  /** Runs a command to completion: stdout and stderr together. */
  run: (
    command: string,
    args: string[]
  ) => Promise<{ ok: boolean; output: string }>;
  exists: (path: string) => Promise<boolean>;
  /** A port of loopback nothing listens on. */
  freePort: () => Promise<number>;
  /** A new token. */
  token: () => string;
  log: (line: string) => void;
  /** Reaches a server over loopback: `fetch`. */
  fetch: typeof fetch;
  /** How long a server has to answer; {@link START_TIMEOUT_MS} by default. */
  startTimeoutMs?: number;
}

/** A Python found with what a kernel needs. */
export interface PythonFound {
  path: string;
  /** Its `jupyter_server` version. */
  version: string;
}

/** The service. */
export interface LocalJupyters {
  /** The Python the kernels run with; refused when none has Jupyter. */
  detect(): Promise<PythonFound>;
  /** The folder's server (the home folder's when none is given), started when it is not running. */
  ensureRunning(folder?: string): Promise<LocalJupyterInfo>;
  /** Stops a folder's server, or every one. */
  stop(folder?: string): Promise<void>;
  /** The servers running now. */
  list(): LocalJupyterInfo[];
  /** Whether a server runs or starts: what a quit waits the stop of. */
  busy(): boolean;
}

/**
 * Where a Python may be, in the order tried.
 *
 * @param machine - The platform, the environment, the setting and where `agent` is.
 *
 * @returns The paths, each once.
 */
export function candidatePythons(machine: {
  platform: string;
  env: Record<string, string | undefined>;
  configured: string;
  agentPath: string | null;
}): string[] {
  const windows = machine.platform === 'win32';
  const names = windows ? ['python.exe'] : ['python3', 'python'];
  const candidates: string[] = [];
  if (machine.configured.trim()) {
    candidates.push(machine.configured.trim());
  }
  if (machine.agentPath) {
    for (const name of names) {
      candidates.push(join(dirname(machine.agentPath), name));
    }
  }
  for (const variable of ['VIRTUAL_ENV', 'CONDA_PREFIX']) {
    const prefix = machine.env[variable];
    if (prefix) {
      if (windows) {
        candidates.push(
          join(prefix, 'Scripts', 'python.exe'),
          join(prefix, 'python.exe')
        );
      } else {
        candidates.push(join(prefix, 'bin', 'python'));
      }
    }
  }
  const path = machine.env.PATH ?? machine.env.Path ?? '';
  for (const folder of path.split(windows ? ';' : ':')) {
    if (folder) {
      for (const name of names) {
        candidates.push(join(folder, name));
      }
    }
  }
  return [...new Set(candidates)];
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface Running {
  info: LocalJupyterInfo;
  child: ChildProcess;
}

/**
 * The service over its dependencies.
 *
 * @param deps - The machine and the app.
 *
 * @returns The service.
 */
export function createLocalJupyters(deps: LocalJupyterDeps): LocalJupyters {
  const running = new Map<string, Running>();
  const starting = new Map<string, Promise<LocalJupyterInfo>>();
  // Every process started and not exited, ready or not: what a stop ends.
  const spawned = new Set<ChildProcess>();
  let found: PythonFound | null = null;

  const detect = async (): Promise<PythonFound> => {
    if (found) {
      return found;
    }
    const candidates = candidatePythons({
      platform: deps.platform,
      env: deps.env(),
      configured: deps.configured(),
      agentPath: await deps.agentPath(),
    });
    const without: string[] = [];
    for (const candidate of candidates) {
      if (!(await deps.exists(candidate))) {
        continue;
      }
      const answer = await deps.run(candidate, [...PROBE_ARGUMENTS]);
      const version = answer.output.trim().split(/\s+/).pop() ?? '';
      if (answer.ok && /^\d+\.\d+/.test(version)) {
        found = { path: candidate, version };
        deps.log(`Python is ${candidate} (jupyter_server ${version}).`);
        return found;
      }
      without.push(candidate);
    }
    if (without.length === 0) {
      throw new LocalJupyterRefused('no-python', LOCAL_JUPYTER_WORDS.noPython);
    }
    throw new LocalJupyterRefused(
      'no-jupyter',
      LOCAL_JUPYTER_WORDS.noJupyter(without.slice(0, NAMED_PYTHONS))
    );
  };

  const awaitStatus = async (
    info: LocalJupyterInfo,
    child: ChildProcess,
    lastLines: string[]
  ): Promise<void> => {
    const folderName = basename(info.folder) || info.folder;
    const timeout = deps.startTimeoutMs ?? START_TIMEOUT_MS;
    const until = Date.now() + timeout;
    let failure: Error | null = null;
    child.on('error', error => {
      failure = error;
    });
    for (let left = timeout; left > 0; left = until - Date.now()) {
      if (failure || child.exitCode !== null || child.signalCode !== null) {
        throw new LocalJupyterRefused(
          'failed',
          `The Jupyter server of ${folderName} did not start${
            failure
              ? `: ${message(failure)}`
              : ` (${child.signalCode ?? child.exitCode})`
          }. ${lastLines.join(' | ') || 'It wrote nothing.'}`
        );
      }
      try {
        // A server that takes the connection and does not answer is given
        // up at the limit, as one that takes none.
        const response = await deps.fetch(`${info.url}/api/status`, {
          headers: { Authorization: `token ${info.token}` },
          signal: AbortSignal.timeout(left),
        });
        if (response.ok) {
          return;
        }
      } catch {
        // Not up yet.
      }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    await terminate(child);
    throw new LocalJupyterRefused(
      'failed',
      `The Jupyter server of ${folderName} did not answer at ${info.url} within ${timeout / 1000} s: its output is in the app's log.`
    );
  };

  const start = async (folder: string): Promise<LocalJupyterInfo> => {
    const folderName = basename(folder) || folder;
    if (!(await deps.exists(folder))) {
      throw new LocalJupyterRefused(
        'failed',
        `${folder} is not a folder on this machine: no kernel is started in it.`
      );
    }
    const python = await detect();
    const port = await deps.freePort();
    const token = deps.token();
    const info: LocalJupyterInfo = {
      folder,
      url: `http://127.0.0.1:${port}`,
      token,
      python: python.path,
      version: python.version,
    };
    deps.log(
      `Starting \`python -m jupyter_server\` (${python.path}, jupyter_server ${python.version}) in ${folder} on port ${port}.`
    );
    const child = deps.spawn(
      python.path,
      [
        '-m',
        'jupyter_server',
        '--no-browser',
        '--ServerApp.ip=127.0.0.1',
        `--ServerApp.port=${port}`,
        '--ServerApp.port_retries=0',
        `--ServerApp.root_dir=${folder}`,
      ],
      {
        cwd: folder,
        // The person's own environment, as a terminal would give Jupyter,
        // and the token: on no command line.
        env: { ...deps.env(), JUPYTER_TOKEN: token },
        stdio: ['ignore', 'pipe', 'pipe'],
        // The folder is one argument, whatever its name holds.
        shell: false,
        windowsHide: true,
      }
    );
    spawned.add(child);
    child.once('exit', () => spawned.delete(child));
    child.once('error', () => spawned.delete(child));
    const lastLines: string[] = [];
    for (const stream of [child.stdout, child.stderr]) {
      if (stream) {
        readline.createInterface({ input: stream }).on('line', line => {
          // Jupyter writes its URL with the token: not kept.
          const said = line.split(token).join('…');
          deps.log(`[${folderName}] ${said}`);
          lastLines.push(said);
          if (lastLines.length > 5) {
            lastLines.shift();
          }
        });
      }
    }
    await awaitStatus(info, child, lastLines);
    running.set(folder, { info, child });
    child.on('exit', (code, signal) => {
      const entry = running.get(folder);
      if (entry && entry.child === child) {
        running.delete(folder);
        deps.log(
          `The Jupyter server of ${folderName} exited (${signal ?? code}).`
        );
      }
    });
    deps.log(
      `The Jupyter server of ${folderName} is at ${info.url} (pid ${child.pid ?? 0}).`
    );
    return info;
  };

  const ensureRunning = (folder?: string): Promise<LocalJupyterInfo> => {
    const key = folder || deps.home();
    const already = running.get(key);
    if (already) {
      return Promise.resolve(already.info);
    }
    const pending = starting.get(key);
    if (pending) {
      return pending;
    }
    const started = start(key).finally(() => starting.delete(key));
    starting.set(key, started);
    return started;
  };

  const stop = async (folder?: string): Promise<void> => {
    const keys = folder ? [folder] : [...running.keys()];
    for (const key of keys) {
      const entry = running.get(key);
      if (!entry) {
        continue;
      }
      running.delete(key);
      deps.log(
        `Stopping the Jupyter server of ${basename(key) || key} (pid ${entry.child.pid ?? 0}).`
      );
      await terminate(entry.child);
    }
    if (!folder) {
      // A server still starting is ended too.
      await Promise.all([...spawned].map(child => terminate(child)));
    }
  };

  return {
    detect,
    ensureRunning,
    stop,
    list: () => [...running.values()].map(entry => entry.info),
    busy: () => spawned.size > 0,
  };
}

/**
 * Runs a Python to completion with no shell, stdout and stderr together:
 * the executable is started with the arguments as they are, each one whole.
 *
 * @param command - The Python's path.
 * @param args - Its arguments.
 * @param start - What starts the process; `execFile` by default.
 *
 * @returns Whether it exited 0, and what it wrote.
 */
export function runPython(
  command: string,
  args: string[],
  start: typeof execFile = execFile
): Promise<{ ok: boolean; output: string }> {
  return new Promise(resolve => {
    start(
      command,
      args,
      {
        timeout: PROBE_TIMEOUT_MS,
        shell: false,
        windowsHide: true,
        maxBuffer: 4 * 1024 * 1024,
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

/** A port of loopback nothing listens on: asked of the OS, then given back. */
export function freeLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

/** The app's service: the machine, the app's settings, the `agent` the local runtime found. */
export const localJupyters: LocalJupyters = createLocalJupyters({
  platform: process.platform,
  home: () => homedir(),
  env: () => process.env,
  configured: () =>
    settingText({ userData: () => app.getPath('userData') }, 'pythonPath') ??
    '',
  agentPath: async () => {
    const detection = await localRuntimes.detect();
    if (!detection.ok) {
      return null;
    }
    try {
      return await realpath(detection.path);
    } catch {
      return detection.path;
    }
  },
  spawn,
  run: runPython,
  exists: pathExists,
  freePort: freeLoopbackPort,
  token: () => randomBytes(24).toString('hex'),
  log: line => log.info(`[LocalJupyter] ${line}`),
  fetch: (input, init) => fetch(input, init),
});

/**
 * The handlers of the kernels of this machine, and their stop at quit.
 */
export function registerLocalJupyterIpc(): void {
  ipcMain.handle(IPC.localJupyterEnsure, (_event, argument: unknown) =>
    localJupyters.ensureRunning(readLocalJupyterEnsure(argument).folder)
  );
  app.on('will-quit', event => {
    if (!localJupyters.busy()) {
      return;
    }
    event.preventDefault();
    void localJupyters.stop().finally(() => app.quit());
  });
}
