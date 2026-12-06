/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A deployed agent in Desktop (APPS A-20): the picker's choices from
 * ai-agents' deployments, the session API's address, the deployed version's
 * host terms (D-10, D-21), `host_context`, the transcript's lines
 * (A-06), the approvals (R-05) and what the main process lends the person's
 * token to — as the VS Code extension's (A-18) and Jupyter AI Agents' (A-19)
 * suites hold them.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  agentVersionUrl,
  agUiEndpoint,
  appHostOf,
  behaviourOf,
  cellReadOf,
  decideApprovalUrl,
  deploymentChoicesOf,
  deploymentProtocol,
  deploymentsUrl,
  NOTEBOOK_TEXT_LIMIT,
  notebookContextOf,
  notebookContextRefusal,
  outputsText,
  hostContextTool,
  pendingApprovalsOf,
  pendingApprovalsUrl,
  lentHeaders,
  signedPrefixesOf,
  fetchUserToken,
  isRunOf,
  noneTalkableSentence,
  pickedHandleOf,
  signedRunFetch,
  signedUserFresh,
  signedUserOf,
  SURFACE,
  takesSignedUser,
  talkableKeyOf,
  userTokenRefusal,
  userTokenUrl,
  withUserToken,
  outputsOfModel,
  signsRequest,
  toolLineOf,
} from '../appChat';

const running = {
  uid: 'd1',
  agent_uid: 'app-1',
  agentspec_name: 'Support Desk',
  version: 3,
  target: 'hosted',
  slug: 'support-desk',
  state: 'live',
  always_on: true,
  always_on_record: {
    state: 'running',
    url: 'https://run1.datalayer.run/agent-runtimes/pool/pod-1/',
    agent_id: 'support-desk-d1',
  },
};

/** A version of an agent's definition, as the Operator answers it. */
const item = (spec: Record<string, unknown>) => ({
  definition: {
    spec: { schema: 'agent/v1', name: 'Support Desk', ...spec },
    state: { revision: 3 },
  },
});

describe("the picker's choices", () => {
  it('talks to an always-on deployment, on a running runtime', () => {
    const [choice] = deploymentChoicesOf({ deployments: [running] });
    expect(choice).toEqual({
      kind: 'talk',
      handle: {
        uid: 'd1',
        agentspecUid: 'app-1',
        name: 'Support Desk',
        version: 3,
        target: 'hosted',
        slug: 'support-desk',
        url: 'https://run1.datalayer.run/agent-runtimes/pool/pod-1',
        agentId: 'support-desk-d1',
      },
    });
  });

  it('says why the others are not talked to, and lists them last', () => {
    const choices = deploymentChoicesOf({
      deployments: [
        { ...running, uid: 'p', state: 'paused' },
        { ...running, uid: 'off', always_on: false },
        {
          ...running,
          uid: 'down',
          always_on_record: {
            state: 'waiting',
            why: 'Its computer could not be started.',
          },
        },
        running,
        { nothing: true },
      ],
    });
    expect(choices.map(c => c.kind)).toEqual([
      'talk',
      'closed',
      'closed',
      'closed',
    ]);
    const why = choices.flatMap(c => (c.kind === 'closed' ? [c.why] : []));
    expect(why).toEqual([
      'Support Desk is paused.',
      'Support Desk is not always on, so no runtime holds its agent: turn on Always on in its Ship tab to talk to it here.',
      'Support Desk is always on, but its runtime is not running: Its computer could not be started.',
    ]);
  });

  it('reads nothing from an answer that lists nothing', () => {
    expect(deploymentChoicesOf({})).toEqual([]);
    expect(deploymentChoicesOf(null)).toEqual([]);
  });
});

describe('the addresses', () => {
  it("asks ai-agents, the Operator and the agent's session API", () => {
    expect(deploymentsUrl('https://run1.datalayer.run/')).toBe(
      'https://run1.datalayer.run/api/ai-agents/v1/agents/deployments'
    );
    expect(
      agentVersionUrl('https://run1.datalayer.run/', {
        agentspecUid: 'app 1',
        version: 3,
      })
    ).toBe(
      'https://run1.datalayer.run/api/runtimes/v1/agents/app%201/versions/3'
    );
    expect(
      agUiEndpoint({ url: 'https://run1/agent-runtimes/p/', agentId: 'a/b' })
    ).toBe('https://run1/agent-runtimes/p/api/v1/agents/agents/a%2Fb/ag-ui/');
    expect(
      deploymentProtocol(
        { url: 'https://run1/agent-runtimes/p/', agentId: 'a' },
        '01JAGENT0000000000000000AA'
      )
    ).toEqual({
      type: 'ag-ui',
      endpoint: 'https://run1/agent-runtimes/p/api/v1/agents/agents/a/ag-ui/',
      agentId: 'a',
      configEndpoint: 'https://run1/agent-runtimes/p/api/v1/configure',
      enableConfigQuery: true,
      agentSessions:
        'https://run1/agent-runtimes/p/api/v1/agents/01JAGENT0000000000000000AA/sessions',
      ownRoutesOnly: true,
    });
    expect(pendingApprovalsUrl('https://run1', 'agent-1')).toBe(
      'https://run1/api/ai-agents/v1/tool-approvals?agent_id=agent-1&status=pending'
    );
    expect(decideApprovalUrl('https://run1', 'x1', true)).toBe(
      'https://run1/api/ai-agents/v1/tool-approvals/x1/approve'
    );
    expect(decideApprovalUrl('https://run1', 'x1', false)).toBe(
      'https://run1/api/ai-agents/v1/tool-approvals/x1/reject'
    );
  });
});

describe("the deployed version's host terms", () => {
  it('reads what the host passes, who its user is, its rules and connections', () => {
    const host = appHostOf(
      item({
        deployment: {
          embedded: {
            host: {
              context: ['page', 'user', 'Bad Name'],
              functions: [{ name: 'open_ticket', description: 'Opens' }],
            },
          },
        },
        rules: [{ action: 'Read', applies_to: ['read'], behaviour: 'do_it' }],
        mcp_servers: [{ server: 'odoo-accounting', only: ['aged_balance'] }],
      })
    );
    expect(host).toEqual({
      name: 'Support Desk',
      context: ['page', 'user'],
      user: 'claimed',
      functions: ['open_ticket'],
      rules: [{ appliesTo: ['read'], behaviour: 'do_it' }],
      connections: [{ server: 'odoo-accounting', tools: ['aged_balance'] }],
    });
  });

  it('refuses a definition that holds no agent/v1 spec', () => {
    expect(() =>
      appHostOf({ definition: { spec: { schema: 'agent.app/v1' } } })
    ).toThrow(
      'The deployed version holds no agent/v1 spec that can be read: open the agent in the Studio and deploy it again.'
    );
    expect(() => appHostOf({})).toThrow();
  });

  it('signs a signed user (D-21)', () => {
    const signed = appHostOf(
      item({ deployment: { embedded: { host: { user: 'signed' } } } })
    );
    expect(takesSignedUser(signed)).toBe(true);
    expect(takesSignedUser(appHostOf(item({})))).toBe(false);
    expect(
      userTokenRefusal(
        'Support Desk',
        "Only the members of its owner's organization may open it, and you are not one of them."
      )
    ).toBe(
      "Support Desk takes only a signed user (deployment.embedded.host.user: signed), and Datalayer did not sign you for it: Only the members of its owner's organization may open it, and you are not one of them."
    );
  });

  it('reads the notebook only when the deployed version names the page', () => {
    const handle = { name: 'Support Desk' };
    const page = item({
      deployment: { embedded: { host: { context: ['page'] } } },
    });
    expect(notebookContextRefusal(handle, appHostOf(page))).toBe('');
    expect(notebookContextRefusal(handle, appHostOf(item({})))).toBe(
      'Support Desk does not let its host pass the page (deployment.embedded.host.context), so your notebook is not read.'
    );
  });
});

describe('host_context (D-10)', () => {
  const notebook = {
    path: 'work/sales.ipynb',
    cells: 4,
    cell: {
      index: 2,
      type: 'code',
      source: 'df.head()',
      outputs: [
        { output_type: 'stream', name: 'stdout', text: ['loading\n'] },
        {
          output_type: 'execute_result',
          data: { 'text/plain': '   a  b\n0  1  2', 'text/html': '<table/>' },
          execution_count: 3,
          metadata: {},
        },
      ],
    },
  };

  it("passes the open notebook's selected cell as page and the person as user", async () => {
    const host = appHostOf(
      item({
        deployment: {
          embedded: { host: { context: ['page', 'user', 'plan'] } },
        },
        rules: [{ action: 'Read', applies_to: ['read'], behaviour: 'do_it' }],
      })
    );
    const tool = hostContextTool(
      host,
      async () => notebookContextOf(notebook),
      { handle: 'ada' }
    );
    expect(tool?.name).toBe('host_context');
    expect(tool?.location).toBe('frontend');
    expect(await tool?.handler({})).toEqual({
      values: {
        page: {
          path: 'work/sales.ipynb',
          cells: 4,
          cell: {
            index: 2,
            type: 'code',
            source: 'df.head()',
            outputs: 'loading\n   a  b\n0  1  2',
          },
          truncated: false,
        },
        user: { handle: 'ada', signed: false },
      },
      unsaid: ['plan'],
    });
  });

  it('says the page unsaid when no notebook is open', async () => {
    const host = appHostOf(
      item({
        deployment: { embedded: { host: { context: ['page'] } } },
        rules: [
          {
            action: 'It',
            applies_to: ['host_context'],
            behaviour: 'ask_first',
          },
        ],
      })
    );
    const tool = hostContextTool(host, async () => undefined, null);
    expect(await tool?.handler({})).toEqual({ values: {}, unsaid: ['page'] });
  });

  it('is refused when no rule lets it run, or one leaves it to the person', async () => {
    const none = appHostOf(
      item({ deployment: { embedded: { host: { context: ['page'] } } } })
    );
    const read = vi.fn(async () => notebookContextOf(notebook));
    expect(await hostContextTool(none, read, null)?.handler({})).toEqual({
      error:
        'No rule of this application lets host_context run: it is left to the person, and Desktop passed nothing.',
    });
    const left = appHostOf(
      item({
        deployment: { embedded: { host: { context: ['page'] } } },
        rules: [
          { action: 'Read', applies_to: ['read'], behaviour: 'do_it' },
          {
            action: 'It',
            applies_to: ['host_context'],
            behaviour: 'leave_to_me',
          },
        ],
      })
    );
    expect(behaviourOf(left, 'host_context')).toBe('leave_to_me');
    expect(await hostContextTool(left, read, null)?.handler({})).toHaveProperty(
      'error'
    );
    expect(read).not.toHaveBeenCalled();
  });

  it('is not given when the spec names nothing passed', () => {
    expect(
      hostContextTool(appHostOf(item({})), async () => undefined, null)
    ).toBeUndefined();
  });

  it('reads the outputs as text: streams, text/plain, the kinds of the rest, errors', () => {
    expect(
      outputsText([
        { output_type: 'stream', text: 'a\n' },
        { output_type: 'display_data', data: { 'image/png': '...' } },
        {
          output_type: 'error',
          ename: 'ValueError',
          evalue: 'bad',
          traceback: ['\u001b[0;31m...'],
        },
        { output_type: 'unknown' },
      ])
    ).toEqual({ text: 'a\n[image/png]\nValueError: bad', cut: false });
  });

  it('cuts a long cell, the source first, and passes no cell when none is selected', () => {
    const long = notebookContextOf({
      ...notebook,
      cell: { ...notebook.cell, source: 'x'.repeat(NOTEBOOK_TEXT_LIMIT - 3) },
    });
    expect(long.cell?.source).toHaveLength(NOTEBOOK_TEXT_LIMIT - 3);
    expect(long.cell?.outputs).toBe('loa');
    expect(long.truncated).toBe(true);
    const longer = notebookContextOf({
      ...notebook,
      cell: { ...notebook.cell, source: 'x'.repeat(NOTEBOOK_TEXT_LIMIT + 5) },
    });
    expect(longer.cell?.source).toHaveLength(NOTEBOOK_TEXT_LIMIT);
    expect(longer.cell?.outputs).toBe('');
    expect(notebookContextOf({ path: 'a.ipynb', cells: 0 })).toEqual({
      path: 'a.ipynb',
      cells: 0,
      truncated: false,
    });
    expect(
      notebookContextOf({
        path: 'a.ipynb',
        cells: 1,
        cell: { index: 0, type: 'markdown', source: '# Hi' },
      }).cell
    ).toEqual({ index: 0, type: 'markdown', source: '# Hi', outputs: '' });
  });
});

describe("the transcript's lines (A-06)", () => {
  const host = {
    connections: [
      { server: 'odoo-accounting', tools: [] },
      { server: 'earthdata', tools: ['search_granules'] },
    ],
  };

  it('names the server of the connection the tool is of', () => {
    expect(toolLineOf('Desk', 'odoo_accounting_aged_balance', host)).toBe(
      'Desk → odoo-accounting: odoo_accounting_aged_balance'
    );
    expect(toolLineOf('Desk', 'search_granules', host)).toBe(
      'Desk → earthdata: search_granules'
    );
  });

  it('says its runtime for a tool of no connection, Desktop for host_context', () => {
    expect(toolLineOf('Desk', 'execute_code', host)).toBe(
      'Desk → its runtime: execute_code'
    );
    expect(toolLineOf('Desk', 'host_context', host)).toBe(
      'Desk → Desktop: host_context'
    );
    expect(toolLineOf('Desk', 'x', undefined)).toBe('Desk → its runtime: x');
  });
});

describe('approvals (R-05)', () => {
  it("lists the agent's pending approvals, oldest first", () => {
    const body = {
      approvals: [
        {
          id: 'b',
          agent_id: 'agent-1',
          tool_name: 'send_mail',
          tool_args: { to: 'x' },
          status: 'pending',
          created_at: '2026-10-07T10:01:00Z',
        },
        {
          id: 'a',
          agent_id: 'agent-1',
          tool_name: 'delete_row',
          note: 'Deletes a row',
          status: 'pending',
          created_at: '2026-10-07T10:00:00Z',
        },
        { id: 'c', agent_id: 'agent-2', status: 'pending' },
        { id: 'd', agent_id: 'agent-1', status: 'approved' },
      ],
    };
    expect(pendingApprovalsOf(body, 'agent-1')).toEqual([
      {
        id: 'a',
        toolName: 'delete_row',
        toolDescription: 'Deletes a row',
        args: {},
        agentId: 'agent-1',
        requestedAt: '2026-10-07T10:00:00Z',
      },
      {
        id: 'b',
        toolName: 'send_mail',
        args: { to: 'x' },
        agentId: 'agent-1',
        requestedAt: '2026-10-07T10:01:00Z',
      },
    ]);
  });
});

describe("what the main process lends the person's token to", () => {
  const prefixes = signedPrefixesOf(
    [{ url: 'https://run1.datalayer.run/agent-runtimes/pool/pod-1' }],
    {
      aiAgentsUrl: 'https://run1.datalayer.run',
      runtimesUrl: 'https://run1.datalayer.run/',
    }
  );

  it("signs the always-on runtime, Tool Approvals and the Operator's agents", () => {
    for (const url of [
      'https://run1.datalayer.run/agent-runtimes/pool/pod-1/api/v1/agents/agents/a/ag-ui/',
      'https://run1.datalayer.run/api/ai-agents/v1/tool-approvals?agent_id=a&status=pending',
      'https://run1.datalayer.run/api/ai-agents/v1/tool-approvals/x/approve',
      'https://run1.datalayer.run/api/runtimes/v1/agents/app-1/versions/3',
    ]) {
      expect(signsRequest(url, prefixes)).toBe(true);
    }
  });

  it('signs nothing else', () => {
    for (const url of [
      'https://run1.datalayer.run/agent-runtimes/pool/pod-2/api/v1/agents/agents/a/ag-ui/',
      'https://run1.datalayer.run/agent-runtimes/pool/pod-1/../pod-2/api',
      'https://run1.datalayer.run/api/ai-agents/v1/agents/deployments',
      'https://run1.datalayer.run.evil.example/agent-runtimes/pool/pod-1/x',
      'http://run1.datalayer.run/agent-runtimes/pool/pod-1/x',
      'https://user:pw@run1.datalayer.run/agent-runtimes/pool/pod-1/x',
      'not a url',
    ]) {
      expect(signsRequest(url, prefixes)).toBe(false);
    }
  });

  it('lends the token only to the requests it signs, where none was sent', () => {
    const signed =
      'https://run1.datalayer.run/agent-runtimes/pool/pod-1/api/v1/configure';
    expect(
      lentHeaders(signed, { 'content-type': 'a' }, 'tok', prefixes)
    ).toEqual({ 'content-type': 'a', Authorization: 'Bearer tok' });
    expect(
      lentHeaders(
        signed,
        { authorization: 'Bearer undefined' },
        'tok',
        prefixes
      )
    ).toEqual({ Authorization: 'Bearer tok' });
    expect(
      lentHeaders(signed, { Authorization: 'Bearer other' }, 'tok', prefixes)
    ).toEqual({ Authorization: 'Bearer other' });
    expect(
      lentHeaders('https://example.com/x', { a: 'b' }, 'tok', prefixes)
    ).toEqual({ a: 'b' });
    expect(lentHeaders(signed, {}, null, prefixes)).toEqual({});
    expect(lentHeaders(signed, {}, 'tok', [])).toEqual({});
  });
});

describe("the notebook's cell, from its model", () => {
  it('reads the source and the outputs one at a time, never the whole cell', () => {
    const asked: number[] = [];
    const outputs = {
      length: 3,
      get(index: number) {
        asked.push(index);
        return {
          toJSON: () => ({
            output_type: 'stream',
            text: `${index}`.repeat(10),
          }),
        };
      },
    };
    const read = cellReadOf(2, {
      type: 'code',
      sharedModel: { getSource: () => 'df.head()' },
      outputs,
    });
    expect([read.index, read.type, read.source]).toEqual([
      2,
      'code',
      'df.head()',
    ]);
    expect(asked).toEqual([]);
    const passed = notebookContextOf(
      { path: 'a.ipynb', cells: 3, cell: read },
      9 + 15
    );
    expect(passed.cell?.outputs).toBe('0000000000\n1111');
    expect(passed.truncated).toBe(true);
    // The third output was never read: the budget was spent.
    expect(asked).toEqual([0, 1]);
    expect(
      cellReadOf(0, {
        type: 'markdown',
        sharedModel: { getSource: () => '# Hi' },
      })
    ).toEqual({ index: 0, type: 'markdown', source: '# Hi' });
  });
});

describe('the review of 2026-10-07: live only, the version said, a signed user signed', () => {
  it('offers only a live deployment that says the version it runs', () => {
    const choices = deploymentChoicesOf({
      deployments: [
        { ...running, uid: 'gone', state: 'deleted' },
        { ...running, uid: 'none', state: undefined },
        { ...running, uid: 'nov', version: undefined },
        { ...running, uid: 'badv', version: '3' },
        { ...running, uid: 'zero', version: 0 },
      ],
    });
    expect(choices.every(choice => choice.kind === 'closed')).toBe(true);
    expect(choices.flatMap(c => (c.kind === 'closed' ? [c.why] : []))).toEqual([
      'Support Desk is not live (deleted), so it is not offered here.',
      'Support Desk is not live, so it is not offered here.',
      `Support Desk does not say which version it runs, so what it lets ${SURFACE} do is not known: it is not offered here.`,
      `Support Desk does not say which version it runs, so what it lets ${SURFACE} do is not known: it is not offered here.`,
      `Support Desk does not say which version it runs, so what it lets ${SURFACE} do is not known: it is not offered here.`,
    ]);
  });

  it('says why none can be talked to, whatever the reason', () => {
    expect(noneTalkableSentence([])).toBe(
      'You have no deployed applications: ship one from its Ship tab in Apps to talk to it here.'
    );
    const closed = deploymentChoicesOf({
      deployments: [
        { ...running, uid: 'p', state: 'paused' },
        { ...running, uid: 'down', always_on_record: { state: 'stopped' } },
      ],
    });
    expect(noneTalkableSentence(closed)).toBe(
      'None of your applications can be talked to here now: each one says why — paused, not always on, or its runtime not running.'
    );
    expect(
      noneTalkableSentence(deploymentChoicesOf({ deployments: [running] }))
    ).toBe('');
  });

  it('keeps the conversation through a refresh, and takes the newest handle', () => {
    const first = deploymentChoicesOf({ deployments: [running] });
    const same = deploymentChoicesOf({ deployments: [{ ...running }] });
    expect(talkableKeyOf(first)).toBe(talkableKeyOf(same));
    const moved = deploymentChoicesOf({
      deployments: [
        {
          ...running,
          version: 4,
          always_on_record: {
            ...running.always_on_record,
            url: 'https://run1.datalayer.run/agent-runtimes/pool/pod-9',
            agent_id: 'a9',
          },
        },
      ],
    });
    expect(talkableKeyOf(moved)).not.toBe(talkableKeyOf(first));
    expect(pickedHandleOf(moved, 'd1')).toMatchObject({
      version: 4,
      url: 'https://run1.datalayer.run/agent-runtimes/pool/pod-9',
      agentId: 'a9',
    });
    expect(pickedHandleOf(moved, 'other')).toBeNull();
    expect(pickedHandleOf(moved, null)).toBeNull();
  });

  it('signs a request under a prefix however its origin is spelled', () => {
    const prefixes = signedPrefixesOf(
      [{ url: 'https://RUN1.DATALAYER.RUN:443/agent-runtimes/pool/pod-1' }],
      {
        aiAgentsUrl: 'https://run1.datalayer.run:443',
        runtimesUrl: 'https://Run1.Datalayer.Run',
      }
    );
    expect(
      signsRequest(
        'https://run1.datalayer.run/agent-runtimes/pool/pod-1/api/v1/configure',
        prefixes
      )
    ).toBe(true);
    expect(
      signsRequest(
        'https://run1.datalayer.run/api/ai-agents/v1/tool-approvals?agent_id=a',
        prefixes
      )
    ).toBe(true);
    expect(
      signsRequest(
        'https://run1.datalayer.run/api/runtimes/v1/agents/app-1/versions/3',
        prefixes
      )
    ).toBe(true);
    expect(
      signsRequest(
        'https://run1.datalayer.run/agent-runtimes/pool/pod-2/x',
        prefixes
      )
    ).toBe(false);
  });

  it('asks ai-agents to sign the person, with their own token', async () => {
    expect(userTokenUrl('https://run1.datalayer.run/', 'd 1')).toBe(
      'https://run1.datalayer.run/api/ai-agents/v1/agents/deployments/d%201/user-token'
    );
    const asked: Array<[string, RequestInit]> = [];
    const answer =
      (status: number, body: unknown) =>
      async (url: string, init: RequestInit) => {
        asked.push([url, init]);
        return new Response(JSON.stringify(body), { status });
      };
    const signed = await fetchUserToken(
      'https://run1.datalayer.run',
      'd1',
      'tok',
      answer(200, { user_token: 'u.t.k', exp: 2000 })
    );
    expect(signed).toEqual({ token: 'u.t.k', exp: 2000 });
    expect(asked[0][0]).toBe(
      'https://run1.datalayer.run/api/ai-agents/v1/agents/deployments/d1/user-token'
    );
    expect(asked[0][1]).toMatchObject({
      method: 'POST',
      headers: { Authorization: 'Bearer tok' },
    });
    await expect(
      fetchUserToken(
        'https://run1.datalayer.run',
        'd1',
        'tok',
        answer(403, { detail: 'Only a person is signed as themselves.' })
      )
    ).rejects.toThrow('Only a person is signed as themselves.');
    await expect(
      fetchUserToken('https://run1.datalayer.run', 'd1', 'tok', answer(500, {}))
    ).rejects.toThrow('ai-agents refused to sign you (500).');
    expect(() => signedUserOf({})).toThrow('ai-agents answered no user token.');
    expect(signedUserFresh({ token: 't', exp: 1000 }, 900)).toBe(true);
    expect(signedUserFresh({ token: 't', exp: 1000 }, 950)).toBe(false);
    expect(signedUserFresh(null, 0)).toBe(false);
  });

  it("sends the user token with the agent's runs only", async () => {
    const handle = {
      url: 'https://run1.datalayer.run/agent-runtimes/pool/pod-1',
      agentId: 'a b',
    };
    const run = agUiEndpoint(handle);
    expect(isRunOf(run, 'POST', handle)).toBe(true);
    expect(isRunOf(run, 'GET', handle)).toBe(false);
    expect(
      isRunOf(
        'https://run1.datalayer.run/agent-runtimes/pool/pod-1/api/v1/configure',
        'POST',
        handle
      )
    ).toBe(false);
    expect(
      JSON.parse(
        withUserToken(
          JSON.stringify({ threadId: 't', forwardedProps: null }),
          'u.t.k'
        )
      )
    ).toEqual({
      threadId: 't',
      forwardedProps: { agent: { user_token: 'u.t.k' } },
    });
    expect(
      JSON.parse(
        withUserToken(
          JSON.stringify({
            forwardedProps: { voice: 1, agent: { modes: ['x'] } },
          }),
          'u'
        )
      ).forwardedProps
    ).toEqual({ voice: 1, agent: { modes: ['x'], user_token: 'u' } });
    expect(withUserToken('not json', 'u')).toBe('not json');
    expect(withUserToken('[1]', 'u')).toBe('[1]');
    const sent: Array<[string, RequestInit | undefined]> = [];
    const base = (async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push([String(input), init]);
      return new Response('{}');
    }) as typeof fetch;
    let asked = 0;
    const wrapped = signedRunFetch(base, handle, async () => {
      asked += 1;
      return 'u.t.k';
    });
    await wrapped(run, {
      method: 'POST',
      body: JSON.stringify({ threadId: 't' }),
    });
    await wrapped(
      'https://run1.datalayer.run/agent-runtimes/pool/pod-1/api/v1/configure',
      { method: 'POST', body: '{}' }
    );
    await wrapped('https://example.com/x');
    expect(
      JSON.parse(String(sent[0][1]?.body)).forwardedProps.agent.user_token
    ).toBe('u.t.k');
    expect(sent[1][1]?.body).toBe('{}');
    expect(sent[2][1]).toBeUndefined();
    expect(asked).toBe(1);
  });

  it('reads the outputs no further than the budget', () => {
    const read: number[] = [];
    function* outputs() {
      for (let index = 0; index < 1000; index++) {
        read.push(index);
        yield { output_type: 'stream', text: ['ab', 'cd', 'ef'] };
      }
    }
    expect(outputsText(outputs(), 10)).toEqual({
      text: 'abcdef\nabc',
      cut: true,
    });
    expect(read).toEqual([0, 1]);
    expect(outputsText([{ output_type: 'stream', text: 'abc\n' }], 3)).toEqual({
      text: 'abc',
      cut: false,
    });
    expect(
      outputsText([{ output_type: 'error', ename: 'E', evalue: 'v' }], 2)
    ).toEqual({ text: 'E:', cut: true });
    const models = {
      length: 2,
      get: (i: number) => ({
        toJSON: () => ({ output_type: 'stream', text: `${i}` }),
      }),
    };
    expect([...outputsOfModel(models)]).toEqual([
      { output_type: 'stream', text: '0' },
      { output_type: 'stream', text: '1' },
    ]);
    expect([...outputsOfModel(undefined)]).toEqual([]);
  });
});
