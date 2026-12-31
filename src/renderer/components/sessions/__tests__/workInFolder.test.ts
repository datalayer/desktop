/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Work in a folder, the pure parts: the harness choices
 * with their terms, the applications offered, the configure body, the
 * agent made, the session the start stream names, a refusal as the
 * runtime said it, the chat's protocol on a local runtime.
 */

import { describe, expect, it, vi } from 'vitest';
import type { HarnessFacts } from '@datalayer/agent-runtimes/lib/portable/localRuntime';
import {
  agentIdOf,
  appChoices,
  blankHarnessApp,
  configureBody,
  harnessChoices,
  localSessionProtocol,
  openSessionIn,
  runtimeRefusal,
  sessionUidOfEvents,
} from '../workInFolder';

const CLAUDE_CODE: HarnessFacts = {
  id: 'claude-code',
  name: 'Claude Code',
  adapter: '@agentclientprotocol/claude-agent-acp',
  adapterVersion: '0.91.0',
  credential: 'ANTHROPIC_API_KEY',
  secrets: ['ANTHROPIC_API_KEY'],
  binaries: ['node', 'git'],
  registeredBinaries: 'Node 22 (engines.node >=22 on npm), git',
  servedToThirdParties: 'api_key_only',
  licence: 'Anthropic Commercial Terms',
  tierRestrictions: '',
  capabilities: {
    resume: 'vendor',
    forkHistory: 'replay',
    interrupt: true,
    steering: false,
    images: true,
    compaction: 'vendor',
  },
} as HarnessFacts;

describe('the harness picker', () => {
  it('lists each harness with the credential it takes and its terms', () => {
    const [choice] = harnessChoices([CLAUDE_CODE]);
    expect(choice.id).toBe('claude-code');
    expect(choice.label).toBe('Claude Code');
    expect(choice.description).toBe('takes ANTHROPIC_API_KEY');
    expect(choice.detail).toBe(
      'Serving others: api key only · Anthropic Commercial Terms · adapter @agentclientprotocol/claude-agent-acp 0.91.0'
    );
  });
});

describe('the application picker', () => {
  it('offers the blank harness application first, then the folder’s own Appspecs', () => {
    const choices = appChoices({ id: 'codex', name: 'Codex' }, 'app', [
      {
        path: 'apps/triage.yaml',
        spec: { id: 'triage', name: 'Triage', description: 'Sorts issues.' },
      },
    ]);
    expect(choices.map(c => c.label)).toEqual([
      'Codex in this folder',
      'Triage',
    ]);
    expect(choices[0].path).toBe('');
    expect(choices[1]).toMatchObject({
      description: 'apps/triage.yaml',
      detail: 'Sorts issues.',
    });
  });

  it('builds the blank harness agent: extending the harness’s native agent, deleting and running asked first', () => {
    const spec = blankHarnessApp(
      { id: 'claude-code', name: 'Claude Code' },
      'app'
    );
    expect(spec).toMatchObject({
      schema: 'agent/v1',
      id: 'desktop-claude-code',
      name: 'Claude Code in app',
      extends: 'coding-agent-claude-code',
      tags: ['harness', 'desktop'],
    });
    const rules = spec.rules as { applies_to: string; behaviour: string }[];
    expect(
      Object.fromEntries(rules.map(rule => [rule.applies_to, rule.behaviour]))
    ).toEqual({
      read: 'do_it',
      write: 'do_it',
      delete: 'ask_first',
      execute: 'ask_first',
      host_context: 'do_it',
    });
    expect(configureBody(spec)).toEqual({ agentspec: spec });
  });
});

describe('the runtime’s answers', () => {
  it('reads the agent the runtime made, and refuses an answer naming none', () => {
    expect(agentIdOf({ agent_id: 'desktop-claude-code' })).toBe(
      'desktop-claude-code'
    );
    expect(() => agentIdOf({ id: 'x' })).toThrow(/named no agent_id/);
    expect(() => agentIdOf({})).toThrow(/named no agent_id/);
  });

  it('reads the session the start stream names, and refuses a stream naming none', () => {
    expect(
      sessionUidOfEvents([
        { type: 'RUN_STARTED' },
        { type: 'CUSTOM', name: 'agent.session', value: { uid: 's-9' } },
      ])
    ).toBe('s-9');
    expect(() => sessionUidOfEvents([{ type: 'RUN_STARTED' }])).toThrow(
      /opened no session/
    );
  });

  it('opens a session in the mode said, in one request, and gives its uid', async () => {
    const AGENT = '01JQ0000000000000000000AAA';
    const fetched = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(
          'data: {"type":"CUSTOM","name":"agent.session","value":{"uid":"s-9","mode":"session"}}\n\n' +
            'data: {"type":"RUN_STARTED","threadId":"s-9","runId":"r"}\n\n' +
            'data: {"type":"RUN_FINISHED","threadId":"s-9","runId":"r"}\n\n',
          { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
        )
    );
    expect(
      await openSessionIn({
        baseUrl: 'http://127.0.0.1:41231/',
        agentUid: AGENT,
        mode: 'session',
        fetch: fetched as typeof fetch,
      })
    ).toBe('s-9');
    expect(fetched).toHaveBeenCalledTimes(1);
    const [url, init] = fetched.mock.calls[0];
    expect(String(url)).toBe(
      `http://127.0.0.1:41231/api/v1/agents/${AGENT}/sessions`
    );
    expect(init?.method).toBe('POST');
    // The mode is said at creation, and nothing is signed.
    expect(JSON.parse(String(init?.body))).toEqual({
      opener: '',
      mode: 'session',
    });
    expect(
      new Headers(init?.headers as HeadersInit).get('Authorization')
    ).toBeNull();
  });

  it('throws the runtime’s refusal of a session it does not open', async () => {
    await expect(
      openSessionIn({
        baseUrl: 'http://127.0.0.1:41231',
        agentUid: '01JQ0000000000000000000AAA',
        mode: 'team',
        fetch: (async () =>
          Response.json(
            { detail: 'This agent keeps no sessions.' },
            { status: 409 }
          )) as typeof fetch,
      })
    ).rejects.toThrow('This agent keeps no sessions.');
  });

  it('says a refusal as the runtime said it: its detail, its problems, else the text', () => {
    expect(
      runtimeRefusal('Configuring the agent', 422, '{"detail":"no such agent"}')
    ).toBe(
      'Configuring the agent was refused by the local runtime (422): no such agent'
    );
    expect(
      runtimeRefusal(
        'Configuring the agent',
        422,
        '{"detail":{"problems":["a","b"]}}'
      )
    ).toBe('Configuring the agent was refused by the local runtime (422): a b');
    expect(runtimeRefusal('Opening the session', 500, '')).toBe(
      'Opening the session was refused by the local runtime (500).'
    );
  });
});

describe('the chat’s protocol on a local runtime', () => {
  it('speaks the agent’s AG-UI route, with its ui channel and its sessions under its ULID, unsigned', () => {
    const protocol = localSessionProtocol(
      'http://127.0.0.1:4321/',
      'desktop-claude-code',
      '01JQ0000000000000000000AAA'
    ) as unknown as Record<string, unknown>;
    expect(protocol).toMatchObject({
      type: 'ag-ui',
      endpoint:
        'http://127.0.0.1:4321/api/v1/agents/agents/desktop-claude-code/ag-ui/',
      agentId: 'desktop-claude-code',
      configEndpoint: 'http://127.0.0.1:4321/api/v1/configure',
      uiSocket: 'ws://127.0.0.1:4321/api/v1/agents/ui',
      uiFiles:
        'http://127.0.0.1:4321/api/v1/agents/agents/desktop-claude-code/files',
      agentSessions:
        'http://127.0.0.1:4321/api/v1/agents/01JQ0000000000000000000AAA/sessions',
    });
    expect(protocol.authToken).toBeUndefined();
  });
});
