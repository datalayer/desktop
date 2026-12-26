/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The kernels of this machine against a stub Python (a Node script that
 * answers the probe and serves `/api/status` as `python -m jupyter_server`
 * does): where a Python is looked for and in which order, the refusals (no
 * Python, none with Jupyter) each with the pip line, the server started on
 * loopback in the folder with a token handed through the environment and
 * kept out of the command line and the log, one server a folder, the stop.
 */

import { spawn } from 'child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/nowhere', on: vi.fn() },
  ipcMain: { handle: vi.fn() },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: () => Buffer.alloc(0),
    decryptString: () => '',
  },
}));

vi.mock('electron-log/main', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: { getConfig: () => ({}), isAuthenticated: () => false },
}));

import {
  candidatePythons,
  createLocalJupyters,
  freeLoopbackPort,
  type LocalJupyterDeps,
  LocalJupyterRefused,
  PROBE_ARGUMENTS,
  runPython,
} from '../local-jupyter';
import { pathExists } from '../local-runtime';

// The stubs run with this Node, whatever PATH the service hands them.

/** A Python that has Jupyter: answers the probe, serves `/api/status` to the token of its environment. */
const WITH_JUPYTER = `#!${process.execPath}
const args = process.argv.slice(2);
if (args[0] === '-c') {
  console.log('2.14.2');
  process.exit(0);
}
const port = Number(args.find(a => a.startsWith('--ServerApp.port=')).split('=')[1]);
const token = process.env.JUPYTER_TOKEN;
require('http')
  .createServer((req, res) => {
    const ok = req.headers.authorization === 'token ' + token;
    res.writeHead(ok ? 200 : 403, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ args, cwd: process.cwd() }));
  })
  .listen(port, '127.0.0.1', () => {
    console.log('Jupyter Server is running at http://127.0.0.1:' + port + '/?token=' + token);
  });
process.on('SIGTERM', () => process.exit(0));
`;

/** A Python with no Jupyter: the probe fails as an import does. */
const WITHOUT_JUPYTER = `#!${process.execPath}
console.error("ModuleNotFoundError: No module named 'jupyter_server'");
process.exit(1);
`;

let folder: string;
let lines: string[];

const python = (name: string, script: string): string => {
  const path = join(folder, name);
  writeFileSync(path, script);
  chmodSync(path, 0o755);
  return path;
};

const depsOf = (over: Partial<LocalJupyterDeps> = {}): LocalJupyterDeps => ({
  platform: 'linux',
  home: () => folder,
  env: () => ({ PATH: '', HOME: folder }),
  configured: () => '',
  agentPath: async () => null,
  spawn,
  run: runPython,
  exists: pathExists,
  freePort: freeLoopbackPort,
  token: () => 'secret-token-of-this-launch',
  log: line => lines.push(line),
  fetch: (input, init) => fetch(input, init),
  startTimeoutMs: 15_000,
  ...over,
});

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'local-jupyter-'));
  lines = [];
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe('where a Python is looked for', () => {
  it('is the configured one, the one beside agent, the active environment, then PATH', () => {
    expect(
      candidatePythons({
        platform: 'linux',
        env: {
          VIRTUAL_ENV: '/venv',
          CONDA_PREFIX: '/conda',
          PATH: '/usr/bin:/venv/bin',
        },
        configured: ' /opt/py/bin/python ',
        agentPath: '/tools/agent-runtimes/bin/agent',
      })
    ).toEqual([
      '/opt/py/bin/python',
      '/tools/agent-runtimes/bin/python3',
      '/tools/agent-runtimes/bin/python',
      '/venv/bin/python',
      '/conda/bin/python',
      '/usr/bin/python3',
      '/usr/bin/python',
      '/venv/bin/python3',
    ]);
  });

  it('is python.exe on Windows', () => {
    expect(
      candidatePythons({
        platform: 'win32',
        env: { Path: 'C:\\Python;C:\\Tools' },
        configured: '',
        agentPath: null,
      }).every(path => path.endsWith('python.exe'))
    ).toBe(true);
  });
});

describe('the Python the kernels run with', () => {
  it('is refused with the pip line when the machine has no Python', async () => {
    const service = createLocalJupyters(depsOf());
    const refused = await service.detect().catch(error => error);
    expect(refused).toBeInstanceOf(LocalJupyterRefused);
    expect(refused.reason).toBe('no-python');
    expect(refused.message).toContain('pip install jupyter_server ipykernel');
  });

  it('is refused, naming the Pythons tried, when none has Jupyter', async () => {
    const without = python('python3', WITHOUT_JUPYTER);
    const service = createLocalJupyters(
      depsOf({ env: () => ({ PATH: folder }) })
    );
    const refused = await service.ensureRunning(folder).catch(error => error);
    expect(refused).toBeInstanceOf(LocalJupyterRefused);
    expect(refused.reason).toBe('no-jupyter');
    expect(refused.message).toContain(
      'No Jupyter is installed on this machine'
    );
    expect(refused.message).toContain(without);
    expect(refused.message).toContain('pip install jupyter_server ipykernel');
    expect(service.busy()).toBe(false);
  });

  it('is the first candidate that imports jupyter_server and ipykernel', async () => {
    python('python3', WITHOUT_JUPYTER);
    const configured = python('configured-python', WITH_JUPYTER);
    const run = vi.fn((command: string, args: string[]) =>
      runPython(command, args)
    );
    const service = createLocalJupyters(
      depsOf({
        env: () => ({ PATH: folder }),
        configured: () => configured,
        run,
      })
    );
    expect(await service.detect()).toEqual({
      path: configured,
      version: '2.14.2',
    });
    expect(run).toHaveBeenCalledWith(configured, PROBE_ARGUMENTS);
    // Kept for the launch: not looked for again.
    await service.detect();
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('the Jupyter server of a folder', () => {
  it('starts on loopback in the folder, the token in the environment and nowhere else', async () => {
    const path = python('python3', WITH_JUPYTER);
    const spawned = vi.fn(spawn) as unknown as typeof spawn;
    const service = createLocalJupyters(
      depsOf({ env: () => ({ PATH: folder }), spawn: spawned })
    );
    try {
      const info = await service.ensureRunning(folder);
      expect(info).toMatchObject({
        folder,
        token: 'secret-token-of-this-launch',
        python: path,
        version: '2.14.2',
      });
      expect(info.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);

      const [command, args, options] = vi.mocked(spawned).mock.calls[0];
      expect(command).toBe(path);
      expect(args).toEqual([
        '-m',
        'jupyter_server',
        '--no-browser',
        '--ServerApp.ip=127.0.0.1',
        `--ServerApp.port=${new URL(info.url).port}`,
        '--ServerApp.port_retries=0',
        `--ServerApp.root_dir=${folder}`,
      ]);
      expect(args.join(' ')).not.toContain('secret-token');
      expect(options).toMatchObject({
        cwd: folder,
        env: { JUPYTER_TOKEN: 'secret-token-of-this-launch' },
      });

      // It answers the token, and nothing without it.
      const answered = await fetch(`${info.url}/api/status`, {
        headers: { Authorization: `token ${info.token}` },
      });
      expect(answered.status).toBe(200);
      expect((await fetch(`${info.url}/api/status`)).status).toBe(403);

      // Jupyter writes its URL with the token: the log does not keep it.
      await vi.waitFor(() =>
        expect(lines.some(line => line.includes('?token=…'))).toBe(true)
      );
      expect(lines.join('\n')).not.toContain('secret-token');

      // One server a folder: asked again, the same one.
      expect(await service.ensureRunning(folder)).toBe(info);
      expect(vi.mocked(spawned)).toHaveBeenCalledTimes(1);
      expect(service.list()).toEqual([info]);
      expect(service.busy()).toBe(true);
    } finally {
      await service.stop();
    }
    expect(service.list()).toEqual([]);
    expect(service.busy()).toBe(false);
  });

  it('is the home folder’s when no folder is given, and stops when asked', async () => {
    python('python3', WITH_JUPYTER);
    const service = createLocalJupyters(
      depsOf({ env: () => ({ PATH: folder }) })
    );
    const info = await service.ensureRunning();
    expect(info.folder).toBe(folder);
    await service.stop(folder);
    await expect(fetch(`${info.url}/api/status`)).rejects.toThrow();
  });

  it('is refused for a folder that is not there', async () => {
    python('python3', WITH_JUPYTER);
    const service = createLocalJupyters(
      depsOf({ env: () => ({ PATH: folder }) })
    );
    await expect(
      service.ensureRunning(join(folder, 'missing'))
    ).rejects.toThrow('is not a folder on this machine');
  });

  it('says what the server wrote when it exits before it answers', async () => {
    python(
      'python3',
      `#!${process.execPath}
if (process.argv[2] === '-c') { console.log('2.14.2'); process.exit(0); }
console.error('The port is already in use');
process.exit(1);
`
    );
    const service = createLocalJupyters(
      depsOf({ env: () => ({ PATH: folder }) })
    );
    const refused = await service.ensureRunning(folder).catch(error => error);
    expect(refused).toBeInstanceOf(LocalJupyterRefused);
    expect(refused.reason).toBe('failed');
    expect(refused.message).toContain('did not start (1)');
    expect(refused.message).toContain('The port is already in use');
    expect(service.busy()).toBe(false);
  });

  it('gives up a server that takes the connection and never answers, at the limit, and ends it', async () => {
    python('python3', WITH_JUPYTER);
    const signals: (AbortSignal | undefined)[] = [];
    const service = createLocalJupyters(
      depsOf({
        env: () => ({ PATH: folder }),
        startTimeoutMs: 400,
        // The request is taken and never answered: it ends only when it is given up.
        fetch: (_input, init) => {
          const signal = init?.signal ?? undefined;
          signals.push(signal);
          return new Promise<Response>((_resolve, reject) => {
            signal?.addEventListener('abort', () => reject(signal.reason));
          });
        },
      })
    );
    const started = Date.now();
    const refused = await service.ensureRunning(folder).catch(error => error);
    expect(refused).toBeInstanceOf(LocalJupyterRefused);
    expect(refused.reason).toBe('failed');
    expect(refused.message).toContain('did not answer at http://127.0.0.1:');
    expect(refused.message).toContain('within 0.4 s');
    expect(Date.now() - started).toBeLessThan(5_000);
    // One request, given up by its signal; the process is ended.
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(true);
    expect(service.busy()).toBe(false);
    expect(service.list()).toEqual([]);
  });
});

describe('running a Python', () => {
  it('starts it with no shell: each argument reaches it whole', async () => {
    const calls: { command: string; args: string[]; shell: unknown }[] = [];
    const start = ((
      command: string,
      args: string[],
      options: { shell?: unknown },
      done: (error: Error | null, stdout: string, stderr: string) => void
    ) => {
      calls.push({ command, args, shell: options.shell });
      done(null, '2.14.2\n', '');
    }) as unknown as Parameters<typeof runPython>[2];
    const answer = await runPython(
      'C:\\Program Files\\Python312\\python.exe',
      [...PROBE_ARGUMENTS],
      start
    );
    expect(answer).toEqual({ ok: true, output: '2.14.2\n' });
    expect(calls).toEqual([
      {
        command: 'C:\\Program Files\\Python312\\python.exe',
        args: [
          '-c',
          'import ipykernel, jupyter_server; print(jupyter_server.__version__)',
        ],
        shell: false,
      },
    ]);
  });

  it('hands the code of the probe as one argument, from a folder with spaces', async () => {
    const spaced = join(folder, 'Program Files');
    mkdirSync(spaced);
    const path = join(spaced, 'python3');
    // Prints what it was given after `-c`, as one argument.
    writeFileSync(
      path,
      `#!${process.execPath}\nconsole.log(JSON.stringify(process.argv.slice(2)));\n`
    );
    chmodSync(path, 0o755);
    const answer = await runPython(path, [...PROBE_ARGUMENTS]);
    expect(answer.ok).toBe(true);
    expect(JSON.parse(answer.output)).toEqual(PROBE_ARGUMENTS);
  });

  it('says a Python that fails, with what it wrote', async () => {
    const answer = await runPython(python('python3', WITHOUT_JUPYTER), [
      ...PROBE_ARGUMENTS,
    ]);
    expect(answer.ok).toBe(false);
    expect(answer.output).toContain('No module named');
  });
});
