/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The decks servers over stand-ins: one process per folder under two opens
 * at once, started without a shell on loopback with no token in its
 * environment; one still starting stopped as one running is; every server
 * signalled before any is waited for; a process that never spawned refused
 * without waiting for its exit; a deck's title given to `decks new` as one
 * argument, whatever it holds.
 *
 * Needs agent-runtimes with `portable/decksServer` (after 1.13.83).
 */

import { EventEmitter } from 'events';
import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/nowhere' },
  safeStorage: { isEncryptionAvailable: () => false },
  BrowserWindow: class {},
  session: { fromPartition: () => ({}) },
  shell: { openExternal: vi.fn() },
}));

vi.mock('electron-log/main', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock('@datalayer/core/lib/config/planes', () => ({
  DEFAULT_PLANE_URLS: { aiAgentsUrl: 'https://run1.datalayer.run' },
}));

vi.mock('../datalayer-sdk-bridge', () => ({
  sdkBridge: {
    getConfig: () => ({}),
    isAuthenticated: () => false,
    getAuthState: () => ({}),
    getSDK: () => ({}),
  },
}));

import { createDecksServers, type DecksServersDeps } from '../decks-server';

const CONFIG = {
  mcp_server: {
    url: '/mcp',
    name: 'datalayer-decks',
    tools: ['list_files', 'read_file', 'write_file'],
    toolsets: ['files'],
  },
  sandbox: null,
  ai_inference_url: null,
};

/** A child process as the service sees one. */
class FakeChild extends EventEmitter {
  pid: number | undefined = 4242;
  exitCode: number | null = null;
  signalCode: string | null = null;
  stdout = null;
  stderr = null;
  signals: string[] = [];
  kill(signal: string): boolean {
    this.signals.push(signal);
    setTimeout(() => {
      this.signalCode = signal;
      this.emit('exit', null, signal);
    }, 0);
    return true;
  }
}

/** What the service gave `spawn`, as the tests read it. */
interface SpawnOptionsSeen {
  shell?: unknown;
  cwd?: unknown;
  env: Record<string, string>;
}

interface Given {
  deps: DecksServersDeps;
  children: FakeChild[];
  spawned: { command: string; args: string[]; options: SpawnOptionsSeen }[];
  ran: { command: string; args: string[] }[];
  shown: string[];
  closed: string[];
  /** Whether `/config` answers: a server that is listening. */
  listening: { on: boolean };
}

const given = (over: Partial<DecksServersDeps> = {}): Given => {
  const children: FakeChild[] = [];
  const spawned: Given['spawned'] = [];
  const ran: Given['ran'] = [];
  const shown: string[] = [];
  const closed: string[] = [];
  const listening = { on: true };
  const deps: DecksServersDeps = {
    platform: 'linux',
    home: () => '/home/ada',
    env: () => ({
      PATH: '/usr/bin',
      HOME: '/home/ada',
      DATALAYER_API_KEY: 'secret',
      DATALAYER_TOKEN: 'secret',
    }),
    configuredPath: () => '/opt/decks',
    spawn: ((command: string, args: string[], options: SpawnOptionsSeen) => {
      spawned.push({ command, args, options });
      const child = new FakeChild();
      children.push(child);
      return child;
    }) as unknown as DecksServersDeps['spawn'],
    run: async (command, args) => {
      ran.push({ command, args });
      return {
        ok: true,
        output: args[0] === 'about' ? 'Datalayer Decks 1.0.30' : 'Created.',
      };
    },
    exists: async () => true,
    freePort: async () => 41231,
    fetch: (async (input: unknown) => {
      const url = String(input);
      if (url.endsWith('/config')) {
        if (!listening.on) {
          throw new Error('ECONNREFUSED');
        }
        return new Response(JSON.stringify(CONFIG), { status: 200 });
      }
      return new Response(JSON.stringify([{ id: 'q4-review' }]), {
        status: 200,
      });
    }) as unknown as typeof fetch,
    log: () => undefined,
    show: (_info, url) => shown.push(url),
    close: folder => closed.push(folder),
    ...over,
  };
  return { deps, children, spawned, ran, shown, closed, listening };
};

describe('a folder’s decks server', () => {
  it('is one process under two opens at once, with no shell, on loopback, with no token', async () => {
    const stage = given();
    const servers = createDecksServers(stage.deps);
    const [one, other] = await Promise.all([
      servers.open('/home/ada/talks'),
      servers.open('/home/ada/talks'),
    ]);
    expect(stage.spawned).toHaveLength(1);
    expect(one.origin).toBe('http://127.0.0.1:41231');
    expect(other.origin).toBe(one.origin);
    const { command, args, options } = stage.spawned[0];
    expect(command).toBe('/opt/decks');
    expect(args).toEqual([
      'server',
      '--host',
      '127.0.0.1',
      '--port',
      '41231',
      '--no-open',
    ]);
    expect(options.shell).toBe(false);
    expect(options.cwd).toBe('/home/ada/talks');
    expect(Object.keys(options.env).sort()).toEqual([
      'HOME',
      'NO_COLOR',
      'PATH',
      'PYTHONUNBUFFERED',
    ]);
    expect(stage.shown).toEqual([
      'http://127.0.0.1:41231/',
      'http://127.0.0.1:41231/',
    ]);
    expect(servers.list()).toHaveLength(1);
    // Nothing of the process reaches the renderer.
    expect(JSON.stringify(one)).not.toContain('4242');
    expect(JSON.stringify(one)).not.toContain('/opt/decks');
  });

  it('is stopped while it starts: no process is left behind a quit', async () => {
    const stage = given();
    stage.listening.on = false;
    const servers = createDecksServers(stage.deps);
    const opening = servers.open('/home/ada/talks');
    const refused = expect(opening).rejects.toThrow(/exited \(SIGTERM\)/);
    await vi.waitFor(() => expect(stage.children).toHaveLength(1));
    expect(servers.list()).toEqual([]);
    expect(servers.busy()).toBe(true);
    await servers.stop();
    expect(stage.children[0].signals).toEqual(['SIGTERM']);
    expect(servers.busy()).toBe(false);
    await refused;
    expect(stage.shown).toEqual([]);
  });

  it('signals every server before it waits for any', async () => {
    const stage = given();
    const servers = createDecksServers(stage.deps);
    await servers.open('/home/ada/talks');
    await servers.open('/home/ada/notes');
    expect(stage.children).toHaveLength(2);
    const stopping = servers.stop();
    expect(stage.children.map(child => child.signals)).toEqual([
      ['SIGTERM'],
      ['SIGTERM'],
    ]);
    expect(servers.busy()).toBe(true);
    await stopping;
    expect(servers.busy()).toBe(false);
    expect(servers.list()).toEqual([]);
    expect(stage.closed.sort()).toEqual(['/home/ada/notes', '/home/ada/talks']);
  });

  it('refuses one that never spawned, without waiting for an exit it will not have', async () => {
    const stage = given();
    stage.listening.on = false;
    stage.deps.spawn = (() => {
      const child = new FakeChild();
      child.pid = undefined;
      stage.children.push(child);
      setTimeout(() => child.emit('error', new Error('spawn EACCES')), 0);
      return child;
    }) as unknown as DecksServersDeps['spawn'];
    const servers = createDecksServers(stage.deps);
    await expect(servers.open('/home/ada/talks')).rejects.toThrow(
      'The decks server of talks could not start: spawn EACCES'
    );
    expect(stage.children[0].signals).toEqual([]);
    expect(servers.busy()).toBe(false);
  });
});

describe('a new deck', () => {
  it('gives the title to decks new as one argument, whatever it holds, under an id the store takes', async () => {
    const stage = given();
    const servers = createDecksServers(stage.deps);
    const title = 'Q4 review"; rm -rf ~ & $(calc) --decks-dir /etc';
    const info = await servers.create('/home/ada/talks', title);
    const created = stage.ran.find(run => run.args[0] === 'new');
    expect(created?.command).toBe('/opt/decks');
    expect(created?.args).toEqual([
      'new',
      'q4-review-rm--rf-calc---decks-dir-etc',
      `--title=${title}`,
    ]);
    expect(info.deckId).toBe('q4-review-rm--rf-calc---decks-dir-etc');
    expect(stage.shown).toEqual([
      'http://127.0.0.1:41231/decks/q4-review-rm--rf-calc---decks-dir-etc',
    ]);
  });

  it('takes a free id when the title’s is taken', async () => {
    const stage = given();
    const servers = createDecksServers(stage.deps);
    const info = await servers.create('/home/ada/talks', 'Q4 review');
    expect(info.deckId).toBe('q4-review-2');
  });
});
