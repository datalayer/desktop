/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Apps' shapes: the agents as the Operator lists them,
 * one agent's spec from its draft definition, the deployments as
 * ai-agents answers them, the one change offered, the landing's origin and
 * the web Apps' pages.
 */

import { describe, expect, it } from 'vitest';
import {
  LANDING_ORIGINS,
  NO_APPSPEC,
  agentDefinitionUrl,
  agentsUrl,
  deploymentUrl,
  landingOrigin,
  appDocumentOf,
  listedAppsOf,
  ownAppsOf,
  appDeploymentsOf,
  appsWebUrl,
  toggledStateOf,
} from '../apps';

const SPEC = {
  schema: 'agent/v1',
  name: 'Desk',
  kind: 'chat',
  description: 'Answers the books.',
  extends: 'accountant',
};

describe('the landing and Apps on the web', () => {
  it('takes DATALAYER_LANDING_URL when it is a web origin, else the landing or the dev server', () => {
    expect(landingOrigin({}, false)).toBe(LANDING_ORIGINS.production);
    expect(landingOrigin({}, true)).toBe(LANDING_ORIGINS.development);
    expect(
      landingOrigin({ DATALAYER_LANDING_URL: 'http://127.0.0.1:9/x' }, false)
    ).toBe('http://127.0.0.1:9');
    expect(landingOrigin({ DATALAYER_LANDING_URL: 'file:///etc' }, false)).toBe(
      LANDING_ORIGINS.production
    );
  });

  it('opens the Home or an application on a tab', () => {
    expect(appsWebUrl('https://datalayer.ai/')).toBe(
      'https://datalayer.ai/studio'
    );
    expect(appsWebUrl('https://datalayer.ai', 'a b', 'ship')).toBe(
      'https://datalayer.ai/studio/apps/a%20b?tab=ship'
    );
  });

  it('names the routes', () => {
    expect(agentsUrl('https://r.io/')).toBe(
      'https://r.io/api/runtimes/v1/agents'
    );
    expect(agentDefinitionUrl('https://r.io', 'u1')).toBe(
      'https://r.io/api/runtimes/v1/agents/u1/definition'
    );
    expect(deploymentUrl('https://a.io', 'd1')).toBe(
      'https://a.io/api/ai-agents/v1/agents/deployments/d1'
    );
  });
});

describe('the agents', () => {
  it('lists them newest first, an agent without a uid left out', () => {
    const apps = listedAppsOf({
      agents: [
        { uid: 'old', name: 'Old', created_at: '2026-01-01T00:00:00.000Z' },
        {
          uid: 'new',
          name: 'New',
          description: 'd',
          since: Date.parse('2026-10-01T00:00:00.000Z') / 1000,
        },
        { name: 'No uid' },
      ],
    });
    expect(apps.map(app => app.uid)).toEqual(['new', 'old']);
    expect(apps[0]).toEqual({
      uid: 'new',
      name: 'New',
      description: 'd',
      updatedAt: '2026-10-01T00:00:00.000Z',
    });
  });

  it('keeps the person’s own: none shared with them, none public', () => {
    const agents = [
      { uid: 'mine', name: 'Mine', access: 'owner' },
      { uid: 'demo', name: 'Shopper Demo', access: 'execute' },
      { uid: 'shared', name: 'Shared', access: 'update' },
    ];
    expect(ownAppsOf({ agents }).map(app => app.uid)).toEqual(['mine']);
    expect(() => ownAppsOf({ agents: [{ uid: 'u', name: 'U' }] })).toThrow(
      /listed without your access/
    );
  });

  it('refuses an answer with no list', () => {
    expect(() => ownAppsOf({})).toThrow(/no list of agents/);
    expect(() => listedAppsOf({})).toThrow(/no list of agents/);
  });

  it('reads an agent’s spec from its definition, or says why there is none', () => {
    const read = appDocumentOf(
      { definition: { spec: SPEC, state: { revision: 4 } } },
      'u1'
    );
    expect(read).toMatchObject({
      uid: 'u1',
      name: 'Desk',
      description: 'Answers the books.',
      revision: 4,
      problem: '',
    });
    expect(read.spec).toEqual(SPEC);

    const none = appDocumentOf(
      { definition: { spec: { schema: 'agent.app/v1', name: 'Old' } } },
      'u2'
    );
    expect(none).toMatchObject({
      name: 'Untitled agent',
      spec: null,
      problem: NO_APPSPEC,
    });
  });
});

describe('the deployments', () => {
  it('reads them as ai-agents answers', () => {
    const [one] = appDeploymentsOf({
      deployments: [
        {
          uid: 'd1',
          agent_uid: 'u1',
          agentspec_name: 'Desk',
          version: 3,
          target: 'hosted',
          state: 'live',
          slug: 'desk',
          always_on: true,
          always_on_record: { state: 'running', url: 'https://r.io' },
        },
        { agent_uid: 'no-uid' },
      ],
    });
    expect(one).toEqual({
      uid: 'd1',
      agentspecUid: 'u1',
      agentspecName: 'Desk',
      version: 3,
      target: 'hosted',
      state: 'live',
      slug: 'desk',
      alwaysOn: true,
      alwaysOnState: 'running',
      alwaysOnWhy: '',
      updatedAt: '',
    });
    expect(() => appDeploymentsOf({})).toThrow(/no list of deployments/);
  });

  it('pauses a live one and resumes a paused one, for its version', () => {
    expect(toggledStateOf({ uid: 'd1', version: 3, state: 'live' })).toEqual({
      uid: 'd1',
      version: 3,
      state: 'paused',
    });
    expect(toggledStateOf({ uid: 'd1', version: 2, state: 'paused' })).toEqual({
      uid: 'd1',
      version: 2,
      state: 'live',
    });
    expect(() =>
      toggledStateOf({ uid: 'd1', version: 0, state: 'live' })
    ).toThrow(/one exact version/);
  });
});
