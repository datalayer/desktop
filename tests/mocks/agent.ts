/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A stand-in for `agent` in the desktop suite: no Python,
 * no model, no key. Run as `node tests/mocks/agent.ts` (Node 22 strips the
 * types; `tests/mocks/agent` is the wrapper a `PATH` entry points at).
 *
 * It answers `--version` (`agent_runtimes: 99.0.0`, `AGENT_STUB_VERSION`
 * to say another), and `run local: --host 127.0.0.1 --port 0` (a bare
 * `run` is a runtime on Datalayer: refused) prints the lines
 * the real command prints (`Auto-selected free port N`, `Uvicorn running on
 * http://127.0.0.1:N`) and serves what the app's main process and tests call:
 *
 * - `GET /health` (`routes/health.py`, at the root as the runtime mounts it);
 * - `GET /api/v1/harnesses` (the catalogue: Claude Code and a fake harness);
 * - `GET /api/v1/runtime-agents` (its one agent, `default`, with its ULID),
 *   `POST /api/v1/agents/configure` (an `agent/v1` spec);
 * - the agent's sessions under its ULID, `GET|POST
 *   /api/v1/agents/{agent_uid}/sessions`, with the rows the runtime describes
 *   (state, turn, agent, harness, turns, name, lineage, `held`), filtered as
 *   the route is (`?state=`, `?q=`, `?limit=`), and by uid: `GET`, `PUT`
 *   (rename), `DELETE` (removed, its export answered), `/messages`,
 *   `/resume`, `/stop`, `/fork`, `/conversation` (export, and import with
 *   `PUT`), `/agent` (swap) — a session's folder on `GET …/sessions/{uid}`
 *   as `harness_session.workspace`;
 * - `POST /api/v1/agents/agents/{agent}/ag-ui/`: one turn answered by the
 *   fake harness as AG-UI events, a diff display on the second turn;
 * - the approvals websocket `/api/v1/tool-approvals/ws`: `agent.snapshot`
 *   out (each approval named by its `uid`), `tool_approval_decision` in;
 *   one approval raised per session opened, `git push`, pending until
 *   decided;
 * - `GET /stub/decisions`, `POST /stub/sessions` and `POST /stub/approvals`
 *   `{uid}` (the suite's own back door: the decisions taken, a session
 *   planted, an approval raised for a session that exists).
 *
 * Shapes follow `routes/agentspecs.py`, `routes/harnesses.py` and
 * `routes/tool_approvals.py` of agent-runtimes 1.13.31. Anything else is a
 * 404 in a sentence.
 */

import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { WebSocketServer, type WebSocket } from 'ws';

// Newer than any floor the Desktop asks for: the suite does not follow each bump.
const VERSION = process.env.AGENT_STUB_VERSION || '99.0.0';
const args = process.argv.slice(2);

type Row = Record<string, unknown>;

const CATALOGUE = {
  harnesses: [
    {
      id: 'claude-code',
      name: 'Claude Code',
      acp: {
        command: 'npx',
        args: ['-y', '@agentclientprotocol/claude-agent-acp@0.91.0'],
        load_session: true,
        modes: ['default', 'plan'],
      },
      requires: { secrets: ['ANTHROPIC_API_KEY'], binaries: ['node', 'git'] },
      terms: {
        served_to_third_parties: 'api_key_only',
        licence:
          'Apache-2.0 (adapter); Anthropic Commercial Terms of Service (the agent)',
      },
      registered: {
        adapter: '@agentclientprotocol/claude-agent-acp',
        version: '0.91.0',
        credential: 'ANTHROPIC_API_KEY',
        binaries: 'Node 22, git',
      },
      capabilities: {
        resume: 'load',
        fork_history: 'replay',
        interrupt: true,
        steering: false,
        images: true,
        compaction: 'own',
      },
      instructions_file: 'CLAUDE.md',
      contributed_by: 'agent-runtimes',
    },
    {
      id: 'fake',
      name: 'Fake harness',
      acp: {
        command: 'python3',
        args: ['acp_fake_agent.py'],
        load_session: false,
        modes: [],
      },
      requires: { secrets: [], binaries: [] },
      terms: { served_to_third_parties: 'permitted', licence: 'BSD-3-Clause' },
      registered: {
        adapter: '',
        version: '',
        credential: 'none',
        binaries: '',
      },
      capabilities: {
        resume: 'replay',
        fork_history: 'replay',
        interrupt: true,
        steering: false,
        images: false,
        compaction: 'none',
      },
      instructions_file: 'AGENTS.md',
      contributed_by: 'agent-shield',
    },
  ],
};

/** The blank harness agent the catalogue's examples configure. */
const BLANK_APP = {
  id: 'shield-mvp-claude-code',
  version: '0.1.0',
  name: 'Shield MVP (Claude Code)',
};

/** The ULID of the runtime's one agent, `default`, under which its sessions are addressed. */
const AGENT_UID = '01JQ5TVB00000000000000000A';

/** The session routes of the agent: `/api/v1/agents/{agent_uid}/sessions`. */
const SESSIONS = `/api/v1/agents/${AGENT_UID}/sessions`;

/**
 * The sessions the file store holds when the stub starts: one paused in a
 * folder, one ended — what the Sessions page lists before anything is
 * opened. `AGENT_STUB_SESSIONS` names a JSON file with other rows.
 */
function plantedSessions(): Row[] {
  const file = process.env.AGENT_STUB_SESSIONS;
  if (file) {
    return JSON.parse(readFileSync(file, 'utf8')) as Row[];
  }
  const workspace =
    process.env.AGENT_RUNTIMES_WORKSPACE_ROOT || '/home/person/project';
  return [
    sessionRow({
      uid: 'stub00000001',
      state: 'paused',
      mode: 'team',
      agent: 'default',
      agentspec: BLANK_APP,
      name: 'Rename the helpers',
      turns: 2,
      harness: 'claude-code',
      workspace,
      started_at: '2026-10-20T09:00:00Z',
    }),
    sessionRow({
      uid: 'stub00000002',
      state: 'ended',
      mode: 'session',
      agent: 'default',
      agentspec: BLANK_APP,
      name: 'Add the changelog',
      turns: 1,
      harness: 'claude-code',
      workspace,
      started_at: '2026-10-19T15:30:00Z',
    }),
  ];
}

/** The modes a session is created in. */
const MODES = ['team', 'session'];

/** The refusal of a mode that is none, as the runtime words it. */
const notAMode = (said: unknown): string =>
  said === undefined || said === null
    ? 'A session says its mode (team or session); this one says none.'
    : `A session's mode is one of team, session, not ${JSON.stringify(said)}.`;

/** One row as `GET …/sessions` describes it (`describe()`). */
function sessionRow(given: {
  uid: string;
  state: string;
  /** Its mode, fixed since it was created: every session says one. */
  mode: string;
  agent: string;
  agentspec: Row;
  name: string;
  turns: number;
  harness: string | null;
  workspace?: string;
  started_at?: string;
  lineage?: Row;
}): Row {
  return {
    uid: given.uid,
    agent_uid: AGENT_UID,
    address: `${AGENT_UID}:${given.uid}`,
    agent: given.agent,
    agentspec: { id: given.agentspec.id, name: given.agentspec.name },
    instance: { agentspec_uid: '', deployment_uid: '', version: 0 },
    preview: true,
    acts_as: { kind: 'person', uid: 'person-1' },
    opened_by: { kind: 'person', uid: 'person-1' },
    user: null,
    state: given.state,
    mode: given.mode,
    turn: 'idle',
    held: given.state === 'open',
    harness: given.harness,
    name: given.name,
    archived: false,
    lineage: given.lineage ?? { forked_from: null, imported_from: null },
    runs_on: null,
    settings: {},
    profile: null,
    asking: null,
    actions: [],
    files: [],
    python: false,
    turns: given.turns,
    started_at: given.started_at ?? new Date().toISOString(),
    resumed: false,
    workspace: given.workspace ?? null,
  };
}

function listen(server: ReturnType<typeof createServer>): Promise<number> {
  return new Promise(resolve =>
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve(typeof address === 'object' && address ? address.port : 0);
    })
  );
}

function body(request: IncomingMessage): Promise<string> {
  return new Promise(resolve => {
    let text = '';
    request.setEncoding('utf8');
    request.on('data', chunk => (text += chunk));
    request.on('end', () => resolve(text));
  });
}

function serve(): Promise<void> {
  const sessions: Row[] = plantedSessions();
  const messages = new Map<string, Row[]>();
  for (const session of sessions) {
    messages.set(String(session.uid), [
      { id: `${session.uid}-u1`, role: 'user', content: 'Hello from the stub' },
      {
        id: `${session.uid}-a1`,
        role: 'assistant',
        content: 'The stub answers.',
      },
    ]);
  }
  const configured: Row[] = [BLANK_APP];
  const approvals: Row[] = [];
  const decisions: Row[] = [];
  const sockets = new Set<WebSocket>();
  let counter = sessions.length;

  const snapshot = () => ({
    version: '1.0',
    type: 'agent.snapshot',
    agentId: 'default',
    payload: {
      agentId: 'default',
      approvals: approvals.map(approval => ({ ...approval })),
      pendingApprovalCount: approvals.filter(a => a.status === 'pending')
        .length,
    },
  });
  const pushSnapshot = () => {
    const message = JSON.stringify(snapshot());
    for (const socket of sockets) {
      if (socket.readyState === 1) socket.send(message);
    }
  };
  const raise = (sessionUid: string) => {
    approvals.push({
      uid: `approval-${sessionUid}`,
      agent_id: 'default',
      tool_name: 'Run git push',
      tool_call_id: `call-${sessionUid}`,
      tool_args: { command: 'git push', _class: 'execute' },
      status: 'pending',
      created_at: new Date().toISOString(),
    });
    pushSnapshot();
  };
  const find = (uid: string) => sessions.find(s => s.uid === uid);
  const newUid = () => `stub${String(++counter).padStart(8, '0')}`;

  const server = createServer(
    async (request: IncomingMessage, response: ServerResponse) => {
      const url = new URL(request.url || '/', 'http://127.0.0.1');
      const json = (status: number, value: unknown) => {
        response.writeHead(status, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(value));
      };
      const method = request.method || 'GET';
      const path = url.pathname;

      if (method === 'GET' && path === '/health') {
        return json(200, {
          status: 'healthy',
          timestamp: new Date().toISOString(),
          service: 'agent-runtimes',
          version: VERSION,
        });
      }
      if (method === 'GET' && path === '/api/v1/harnesses')
        return json(200, CATALOGUE);
      const oneHarness = path.match(/^\/api\/v1\/harnesses\/([^/]+)$/);
      if (method === 'GET' && oneHarness) {
        const found = CATALOGUE.harnesses.find(h => h.id === oneHarness[1]);
        return found
          ? json(200, found)
          : json(404, {
              detail: `There is no harness named '${oneHarness[1]}' on this runtime: GET /api/v1/harnesses lists them.`,
            });
      }
      if (method === 'GET' && path === '/api/v1/runtime-agents')
        return json(200, {
          agents: [
            {
              id: 'default',
              agent_uid: AGENT_UID,
              agent_spec_id: String(configured[configured.length - 1].id),
            },
          ],
        });
      if (method === 'POST' && path === '/api/v1/agents/configure') {
        const asked = JSON.parse((await body(request)) || '{}');
        if (!asked.agentspec || asked.agentspec.schema !== 'agent/v1') {
          return json(422, {
            detail: { problems: ['The spec is not an agent/v1 spec.'] },
          });
        }
        const agentspec = {
          id: asked.agentspec.id,
          version: asked.agentspec.version,
          name: asked.agentspec.name,
        };
        if (!configured.some(c => c.id === agentspec.id))
          configured.push(agentspec);
        return json(200, { success: true, agent_id: 'default', agentspec });
      }

      const agentRoutes = path.match(/^\/api\/v1\/agents\/([0-9A-Z]{26})\//i);
      if (agentRoutes && agentRoutes[1].toUpperCase() !== AGENT_UID) {
        return json(404, {
          detail: `There is no agent ${agentRoutes[1]} on this runtime.`,
        });
      }
      /**
       * A session as an SSE answer, as the runtime streams an opening with
       * no turn: its `agent.session` event, then a run started and finished.
       */
      const streamed = (session: Row) => {
        response.writeHead(200, { 'Content-Type': 'text/event-stream' });
        const run = { threadId: session.uid, runId: `run-${session.uid}` };
        for (const event of [
          { type: 'CUSTOM', name: 'agent.session', value: session },
          { type: 'RUN_STARTED', ...run },
          { type: 'RUN_FINISHED', ...run },
        ]) {
          response.write(`data: ${JSON.stringify(event)}\n\n`);
        }
        response.end();
      };
      /** A session's conversation, exported whole. */
      const exportOf = (session: Row) => ({
        address: session.address,
        agent_uid: AGENT_UID,
        session_uid: session.uid,
        details: {
          name: session.name,
          agent: session.agent,
          mode: session.mode,
        },
        revision: `rev-${session.turns}`,
        messages: messages.get(String(session.uid)) || [],
        usage: {},
      });

      if (method === 'POST' && path === SESSIONS) {
        const asked = JSON.parse((await body(request)) || '{}');
        const agentspec = configured[configured.length - 1];
        const uid = String(asked.session_uid || newUid());
        // Team mode when none is said, as the runtime creates a session.
        const mode = asked.mode ?? 'team';
        if (!MODES.includes(mode)) {
          return json(422, { detail: notAMode(mode) });
        }
        const session = sessionRow({
          uid,
          state: 'open',
          mode,
          agent: 'default',
          agentspec,
          name: String(asked.name || agentspec.name),
          turns: 0,
          harness: 'claude-code',
          workspace: process.env.AGENT_RUNTIMES_WORKSPACE_ROOT,
        });
        sessions.push(session);
        messages.set(uid, []);
        raise(uid);
        return streamed(session);
      }
      if (method === 'GET' && path === SESSIONS) {
        const want = (name: string) => url.searchParams.get(name) || '';
        const state = want('state');
        if (state && !['open', 'paused'].includes(state)) {
          return json(422, {
            detail: `'${state}' is not a state of a held session: open or paused.`,
          });
        }
        const listed = sessions.filter(
          s =>
            (!state || s.state === state) &&
            (!want('q') ||
              String(s.name).toLowerCase().includes(want('q').toLowerCase()))
        );
        const limit = Math.max(1, Math.min(Number(want('limit')) || 50, 200));
        return json(200, { sessions: listed.slice(0, limit) });
      }

      const byUid = path.match(
        new RegExp(`^${SESSIONS}/([^/]+)(?:/([a-z]+))?$`)
      );
      if (byUid) {
        const [, uid, verb] = byUid;
        const session = find(uid);
        if (method === 'PUT' && verb === 'conversation') {
          if (session && url.searchParams.get('replace') !== 'true') {
            return json(409, {
              detail: `Session ${uid} is kept already: say ?replace=true.`,
            });
          }
          const text = await body(request);
          const exported = JSON.parse(text || '{}') as Row;
          if (!Array.isArray(exported.messages)) {
            return json(422, {
              detail:
                'The body is not a conversation export: it has no messages.',
            });
          }
          const details = (exported.details as Row) || {};
          // An export says its session's mode: none is assumed.
          if (!MODES.includes(details.mode as string)) {
            return json(422, { detail: notAMode(details.mode) });
          }
          const imported = sessionRow({
            uid,
            state: 'paused',
            mode: String(details.mode),
            agent: 'default',
            agentspec: configured[configured.length - 1],
            name: String(details.name || 'Imported session'),
            turns: (exported.messages as Row[]).filter(m => m.role === 'user')
              .length,
            harness: 'claude-code',
            workspace: process.env.AGENT_RUNTIMES_WORKSPACE_ROOT,
            // As the route says it: the export's digest (never the source session's uid).
            lineage: {
              forked_from: null,
              imported_from: {
                digest: `sha256:${createHash('sha256').update(text).digest('hex')}`,
                exported_at: '',
                exported_by: null,
              },
            },
          });
          sessions.push(imported);
          messages.set(uid, exported.messages as Row[]);
          return json(201, imported);
        }
        if (!session)
          return json(404, { detail: `No session ${uid} is held here.` });
        if (method === 'GET' && !verb) {
          return json(200, {
            ...session,
            harness_session: session.harness
              ? {
                  harness: session.harness,
                  vendor_session_id: `vendor-${uid}`,
                  workspace: session.workspace,
                }
              : null,
          });
        }
        if (method === 'PUT' && !verb) {
          const asked = JSON.parse((await body(request)) || '{}');
          session.name = String(asked.name || '').slice(0, 200) || session.name;
          return json(200, session);
        }
        if (method === 'DELETE' && !verb) {
          sessions.splice(sessions.indexOf(session), 1);
          const exported = exportOf(session);
          messages.delete(uid);
          return json(200, exported);
        }
        if (method === 'GET' && verb === 'messages')
          return json(200, { messages: messages.get(uid) || [] });
        if (method === 'GET' && verb === 'conversation')
          return json(200, exportOf(session));
        if (
          method === 'POST' &&
          session.state === 'ended' &&
          ['resume', 'stop', 'agent', 'fork'].includes(verb || '')
        ) {
          return json(409, {
            detail: `Session ${uid} has ended: nothing runs in it any more.`,
          });
        }
        if (method === 'POST' && verb === 'resume') {
          Object.assign(session, { state: 'open', held: true, resumed: true });
          return streamed(session);
        }
        if (method === 'POST' && verb === 'stop') {
          Object.assign(session, {
            state: 'paused',
            held: false,
            turn: 'idle',
          });
          return json(200, session);
        }
        if (method === 'POST' && verb === 'fork') {
          const asked = JSON.parse((await body(request)) || '{}');
          const at = Number(asked.at ?? (messages.get(uid) || []).length);
          // In its source's mode, unless another is said.
          const mode = asked.mode ?? session.mode;
          if (!MODES.includes(mode)) {
            return json(422, { detail: notAMode(mode) });
          }
          const fork = sessionRow({
            uid: newUid(),
            state: 'open',
            mode,
            agent: String(session.agent),
            agentspec: session.agentspec as Row,
            name: String(asked.name || session.name),
            turns: Math.floor(at / 2),
            harness: session.harness as string | null,
            workspace: session.workspace as string | undefined,
            lineage: {
              forked_from: { uid, at_turn: Math.floor(at / 2) },
              imported_from: null,
            },
          });
          sessions.push(fork);
          messages.set(
            String(fork.uid),
            (messages.get(uid) || []).slice(0, at)
          );
          return json(201, fork);
        }
        if (method === 'POST' && verb === 'agent') {
          const asked = JSON.parse((await body(request)) || '{}');
          if (!asked.agent)
            return json(422, {
              detail: 'Say which agent the session swaps to.',
            });
          const said = `You take over from ${session.agent}: the conversation so far is above, continue it.`;
          session.agent = asked.agent;
          (messages.get(uid) || []).push({
            id: `${uid}-swap`,
            role: 'assistant',
            content: said,
          });
          return json(200, { ...session, said });
        }
      }

      const run = path.match(/^\/api\/v1\/agents\/agents\/([^/]+)\/ag-ui\/?$/);
      if (method === 'POST' && run) {
        const asked = JSON.parse((await body(request)) || '{}');
        const threadId = String(asked.threadId || asked.thread_id || '');
        const runId = String(asked.runId || `run-${Date.now()}`);
        const given = Array.isArray(asked.messages)
          ? (asked.messages as Row[])
          : [];
        const last = [...given].reverse().find(m => m.role === 'user');
        const session = find(threadId);
        const thread = messages.get(threadId) || [];
        if (last)
          thread.push({
            id: String(last.id || `${threadId}-u${thread.length}`),
            role: 'user',
            content: String(last.content || ''),
          });
        const turn = session ? Number(session.turns) + 1 : 1;
        if (session) Object.assign(session, { turns: turn, turn: 'idle' });
        const messageId = `${threadId || 'thread'}-a${turn}`;
        const answer = `The fake harness heard: ${String(last?.content || '')}`;
        thread.push({ id: messageId, role: 'assistant', content: answer });
        messages.set(threadId, thread);
        response.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
        });
        const send = (event: Row) =>
          response.write(`data: ${JSON.stringify(event)}\n\n`);
        send({ type: 'RUN_STARTED', threadId, runId });
        send({ type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' });
        send({ type: 'TEXT_MESSAGE_CONTENT', messageId, delta: answer });
        send({ type: 'TEXT_MESSAGE_END', messageId });
        if (turn >= 2) {
          // The second turn edits a file: the diff display the chat draws.
          send({
            type: 'CUSTOM',
            name: 'agent.display',
            value: {
              kind: 'diff',
              path: 'README.md',
              language: 'markdown',
              before: '# Project\n',
              after: '# Project\n\nEdited by the fake harness.\n',
            },
          });
        }
        send({ type: 'RUN_FINISHED', threadId, runId });
        response.end();
        return;
      }

      if (method === 'GET' && path === '/stub/decisions')
        return json(200, { decisions });
      if (method === 'POST' && path === '/stub/approvals') {
        const asked = JSON.parse((await body(request)) || '{}');
        const uid = String(asked.uid || '');
        if (!find(uid))
          return json(404, { detail: `No session ${uid} is held here.` });
        raise(uid);
        return json(201, approvals[approvals.length - 1]);
      }
      if (method === 'POST' && path === '/stub/sessions') {
        const asked = JSON.parse((await body(request)) || '{}') as Row;
        const uid = String(asked.uid || newUid());
        const row = sessionRow({
          uid,
          state: String(asked.state || 'paused'),
          agent: String(asked.agent || 'default'),
          agentspec: (asked.agentspec as Row) || BLANK_APP,
          name: String(asked.name || 'Planted session'),
          turns: Number(asked.turns || 0),
          harness: (asked.harness as string | null) ?? 'claude-code',
          workspace: asked.workspace as string | undefined,
        });
        sessions.push(row);
        messages.set(uid, []);
        return json(201, row);
      }
      json(404, { detail: `The stub agent does not serve ${method} ${path}.` });
    }
  );

  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1');
    if (url.pathname !== '/api/v1/tool-approvals/ws') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws: WebSocket) => {
      sockets.add(ws);
      ws.send(JSON.stringify(snapshot()));
      ws.on('message', raw => {
        let message: Row;
        try {
          message = JSON.parse(String(raw));
        } catch {
          return;
        }
        if (
          message.type === 'tool_approval_decision' &&
          typeof message.approvalId === 'string' &&
          typeof message.approved === 'boolean'
        ) {
          const approval = approvals.find(a => a.uid === message.approvalId);
          if (approval && approval.status === 'pending') {
            approval.status = message.approved ? 'approved' : 'rejected';
            decisions.push({
              approvalId: message.approvalId,
              approved: message.approved,
            });
          }
          pushSnapshot();
        } else if (message.type === 'request_snapshot') {
          ws.send(JSON.stringify(snapshot()));
        }
      });
      ws.on('close', () => sockets.delete(ws));
    });
  });

  return listen(server).then(port => {
    console.log(`Auto-selected free port ${port}`);
    console.log(
      `Uvicorn running on http://127.0.0.1:${port} (Press CTRL+C to quit)`
    );
    const stop = () => {
      for (const socket of sockets) socket.close();
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 500).unref();
    };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
  });
}

if (args[0] === '--version') {
  console.log(`agent_runtimes: ${VERSION}`);
  process.exit(0);
} else if (args[0] === 'run' && args[1] === 'local:') {
  serve();
} else {
  console.error(
    `The stub agent knows --version and run local:; not: ${args.join(' ')}`
  );
  process.exit(2);
}
