/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * The stub `agent` answers what the app's main process asks of a local
 * runtime: its version, the port line, the health, the
 * harness catalogue, its agent and the agent's ULID, the agent's sessions
 * with their filters, a session opened, described, renamed, resumed,
 * forked, exported, imported and removed, a turn answered as AG-UI events,
 * and an approval decided over its websocket. Run here as the
 * app will run it: spawned from `tests/mocks/agent`, on `PATH`.
 */

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

const AGENT = resolve(__dirname, 'agent');

/** The port the stub names on its first line that names one. */
function portOf(line: string): number | null {
  const picked = line.match(/free port (\d{2,5})\b/);
  return picked ? Number(picked[1]) : null;
}

/** The session an opening's stream names: its first event, `agent.session`. */
function sessionOfStream(text: string): Record<string, unknown> {
  const events = text
    .split('\n\n')
    .filter(Boolean)
    .map(frame => JSON.parse(frame.replace(/^data: /, '')));
  expect(events.map(event => event.type)).toEqual([
    'CUSTOM',
    'RUN_STARTED',
    'RUN_FINISHED',
  ]);
  return events[0].value;
}

describe('the stub agent', () => {
  let child: ChildProcess;
  let base = '';

  beforeAll(async () => {
    child = spawn(
      AGENT,
      ['run', 'local:', '--host', '127.0.0.1', '--port', '0'],
      {
        env: { ...process.env, AGENT_RUNTIMES_WORKSPACE_ROOT: '/tmp/a-folder' },
      }
    );
    const port = await new Promise<number>((done, failed) => {
      let seen = '';
      const read = (chunk: Buffer) => {
        seen += chunk.toString();
        for (const line of seen.split('\n')) {
          const found = portOf(line);
          if (found) return done(found);
        }
      };
      child.stdout?.on('data', read);
      child.stderr?.on('data', read);
      child.on('exit', code =>
        failed(new Error(`the stub exited ${code}: ${seen}`))
      );
      setTimeout(() => failed(new Error(`no port line in: ${seen}`)), 8000);
    });
    base = `http://127.0.0.1:${port}`;
  }, 10000);

  afterAll(() => {
    child.kill('SIGTERM');
  });

  const get = async (path: string) => (await fetch(`${base}${path}`)).json();
  /** The agent's session routes, under the ULID the runtime lists it with. */
  const sessionsOf = async (): Promise<string> => {
    const listed = await get('/api/v1/runtime-agents');
    expect(listed.agents[0]).toMatchObject({ id: 'default' });
    return `/api/v1/agents/${listed.agents[0].agent_uid}/sessions`;
  };
  const post = async (path: string, body?: unknown) =>
    fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  it('says its version as agent does', () => {
    const answered = spawnSync(AGENT, ['--version'], { encoding: 'utf8' });
    expect(answered.status).toBe(0);
    expect(answered.stdout.trim()).toBe('agent_runtimes: 99.0.0');
    const older = spawnSync(AGENT, ['--version'], {
      encoding: 'utf8',
      env: { ...process.env, AGENT_STUB_VERSION: '1.13.81' },
    });
    expect(older.stdout.trim()).toBe('agent_runtimes: 1.13.81');
  });

  it('is healthy and serves the harness catalogue', async () => {
    expect(await get('/health')).toMatchObject({
      status: 'healthy',
      service: 'agent-runtimes',
    });
    const catalogue = await get('/api/v1/harnesses');
    expect(catalogue.harnesses.map((h: { id: string }) => h.id)).toEqual([
      'claude-code',
      'fake',
    ]);
    expect(catalogue.harnesses[0]).toMatchObject({
      terms: { served_to_third_parties: 'api_key_only' },
      registered: { credential: 'ANTHROPIC_API_KEY' },
      instructions_file: 'CLAUDE.md',
    });
    const missing = await fetch(`${base}/api/v1/harnesses/nope`);
    expect(missing.status).toBe(404);
  });

  it('configures an agent/v1 spec, and refuses another', async () => {
    const configured = await post('/api/v1/agents/configure', {
      agentspec: { schema: 'agent/v1', id: 'desktop-fake', name: 'Fake' },
    });
    expect(await configured.json()).toMatchObject({ agent_id: 'default' });
    const refused = await post('/api/v1/agents/configure', {
      app: { schema: 'agent.app/v1' },
    });
    expect(refused.status).toBe(422);
  });

  it('lists the planted sessions, filtered as the route is', async () => {
    const SESSIONS = await sessionsOf();
    const all = await get(SESSIONS);
    expect(
      all.sessions.map((s: { uid: string; state: string }) => [s.uid, s.state])
    ).toEqual([
      ['stub00000001', 'paused'],
      ['stub00000002', 'ended'],
    ]);
    expect((await get(`${SESSIONS}?state=paused`)).sessions).toHaveLength(1);
    expect((await get(`${SESSIONS}?q=changelog`)).sessions[0].uid).toBe(
      'stub00000002'
    );
    expect((await fetch(`${base}${SESSIONS}?state=ended`)).status).toBe(422);
    expect(
      (await fetch(`${base}/api/v1/agents/01JQ0000000000000000000ZZZ/sessions`))
        .status
    ).toBe(404);
  });

  it('describes a session with its folder, and its messages', async () => {
    const SESSIONS = await sessionsOf();
    const described = await get(`${SESSIONS}/stub00000001`);
    expect(described).toMatchObject({
      uid: 'stub00000001',
      address: `${SESSIONS.split('/')[4]}:stub00000001`,
      harness: 'claude-code',
      turns: 2,
      harness_session: { harness: 'claude-code', workspace: '/tmp/a-folder' },
    });
    const thread = await get(`${SESSIONS}/stub00000001/messages`);
    expect(thread.messages.map((m: { role: string }) => m.role)).toEqual([
      'user',
      'assistant',
    ]);
  });

  it('opens a session, raises an approval, answers a turn and decides over the websocket', async () => {
    const SESSIONS = await sessionsOf();
    const opened = await post(SESSIONS, { opener: '' });
    const text = await opened.text();
    const session = sessionOfStream(text);
    // Team mode when none is said, as the runtime opens a session.
    expect(session).toMatchObject({
      state: 'open',
      mode: 'team',
      held: true,
      turns: 0,
    });
    const refused = await post(SESSIONS, { opener: '', mode: 'pair' });
    expect(refused.status).toBe(422);
    expect((await get(`${SESSIONS}?state=open`)).sessions[0].uid).toBe(
      session.uid
    );

    const run = await post('/api/v1/agents/agents/default/ag-ui/', {
      threadId: session.uid,
      messages: [{ id: 'm1', role: 'user', content: 'rename the helpers' }],
    });
    const events = (await run.text())
      .split('\n\n')
      .filter(Boolean)
      .map(line => JSON.parse(line.replace(/^data: /, '')));
    expect(events.map(e => e.type)).toEqual([
      'RUN_STARTED',
      'TEXT_MESSAGE_START',
      'TEXT_MESSAGE_CONTENT',
      'TEXT_MESSAGE_END',
      'RUN_FINISHED',
    ]);
    expect((await get(`${SESSIONS}/${session.uid}`)).turns).toBe(1);

    const socket = new WebSocket(
      `${base.replace('http', 'ws')}/api/v1/tool-approvals/ws`
    );
    const first = await new Promise<Record<string, unknown>>(done =>
      socket.once('message', raw => done(JSON.parse(String(raw))))
    );
    expect(first.type).toBe('agent.snapshot');
    const pending = (
      first.payload as {
        approvals: Array<{ uid: string; status: string; tool_args: unknown }>;
      }
    ).approvals.filter(a => a.status === 'pending');
    expect(pending.map(a => a.uid)).toEqual([`approval-${session.uid}`]);
    expect(pending[0].tool_args).toEqual({
      command: 'git push',
      _class: 'execute',
    });

    const next = new Promise<Record<string, unknown>>(done =>
      socket.once('message', raw => done(JSON.parse(String(raw))))
    );
    socket.send(
      JSON.stringify({
        type: 'tool_approval_decision',
        approvalId: pending[0].uid,
        approved: false,
      })
    );
    const after = (await next).payload as { pendingApprovalCount: number };
    expect(after.pendingApprovalCount).toBe(0);
    expect((await get('/stub/decisions')).decisions).toEqual([
      { approvalId: pending[0].uid, approved: false },
    ]);
    socket.close();
  });

  it('renames, forks, exports, imports and removes, and refuses what has ended', async () => {
    const SESSIONS = await sessionsOf();
    const put = (path: string, body: unknown) =>
      fetch(`${base}${path}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const renamed = await (
      await put(`${SESSIONS}/stub00000001`, { name: 'Renamed' })
    ).json();
    expect(renamed.name).toBe('Renamed');
    const fork = await (
      await post(`${SESSIONS}/stub00000001/fork`, { at: 2, name: '' })
    ).json();
    expect(fork).toMatchObject({
      state: 'open',
      // Its source's mode, none being said.
      mode: 'team',
      turns: 1,
      lineage: { forked_from: { uid: 'stub00000001', at_turn: 1 } },
    });
    const exported = await get(`${SESSIONS}/stub00000001/conversation`);
    expect(exported).toMatchObject({
      session_uid: 'stub00000001',
      details: { mode: 'team' },
    });
    expect(exported.messages).toHaveLength(2);
    const imported = await put(`${SESSIONS}/stub0000new1/conversation`, {
      ...exported,
      session_uid: 'stub0000new1',
    });
    expect(imported.status).toBe(201);
    expect(await imported.json()).toMatchObject({
      uid: 'stub0000new1',
      state: 'paused',
      mode: 'team',
      lineage: {
        forked_from: null,
        imported_from: {
          digest: expect.stringMatching(/^sha256:[0-9a-f]{64}$/),
        },
      },
    });
    expect(
      (await put(`${SESSIONS}/stub0000new1/conversation`, exported)).status
    ).toBe(409);
    expect((await post(`${SESSIONS}/stub00000002/resume`)).status).toBe(409);
    const removed = await fetch(`${base}${SESSIONS}/stub0000new1`, {
      method: 'DELETE',
    });
    expect((await removed.json()).session_uid).toBe('stub0000new1');
    expect((await fetch(`${base}${SESSIONS}/stub0000new1`)).status).toBe(404);
  });

  it('opens and forks a session in the mode said, and refuses an export that says none', async () => {
    const SESSIONS = await sessionsOf();
    const opened = await post(SESSIONS, { opener: '', mode: 'session' });
    const session = sessionOfStream(await opened.text());
    expect(session).toMatchObject({ state: 'open', mode: 'session' });
    const kept = await (
      await post(`${SESSIONS}/${session.uid}/fork`, {})
    ).json();
    expect(kept.mode).toBe('session');
    const other = await (
      await post(`${SESSIONS}/${session.uid}/fork`, { mode: 'team' })
    ).json();
    expect(other.mode).toBe('team');
    const exported = await get(`${SESSIONS}/${session.uid}/conversation`);
    const modeless = await fetch(
      `${base}${SESSIONS}/stub0000new2/conversation`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...exported, details: { name: 'No mode' } }),
      }
    );
    expect(modeless.status).toBe(422);
    expect((await modeless.json()).detail).toBe(
      'A session says its mode (team or session); this one says none.'
    );
  });
});
