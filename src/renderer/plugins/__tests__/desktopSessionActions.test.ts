/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The app's entries on a session's menu: which apply per
 * place and state, what each does through the session API and the ways
 * the page lends, what each says, and a refusal passed on as the runtime
 * said it.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  type SessionActionContext,
  sessionActionsFor,
} from '@datalayer/agent-runtimes/lib/agents/core';
import { sessionRowOf } from '@datalayer/agent-runtimes/lib/portable/activity';
import { RuntimeRefusal } from '@datalayer/agent-runtimes/lib/portable/sessions';
import type { SessionPlace } from '@datalayer/agent-runtimes/lib/portable/sessionList';
import {
  DESKTOP_SESSION_ACTION_WORDS,
  desktopSessionActions,
  type DesktopSessionWays,
} from '../desktopSessionActions';

const LOCAL: SessionPlace = {
  kind: 'local',
  folder: '/w/app',
  folderName: 'app',
  url: 'http://127.0.0.1:4321',
};

const facts = (raw: Record<string, unknown> = {}) =>
  sessionRowOf({
    uid: 's-1',
    state: 'open',
    mode: 'team',
    turn: 'idle',
    name: 'Fix the tests',
    agentspec_uid: 'app-1',
    ...raw,
  });

function ways(place?: SessionPlace, typed?: string) {
  const w: DesktopSessionWays = {
    placeOf: () => place,
    askText: vi.fn(async () => typed),
    reveal: vi.fn(async () => undefined),
    openApps: vi.fn(async () => undefined),
  };
  return w;
}

function context() {
  const said: string[] = [];
  const downloaded: Array<[string, string, string]> = [];
  const client = {
    rename: vi.fn(async () => ({})),
    remove: vi.fn(async () => ({
      address: '01JQ0000000000000000000AAA:s-1',
      requests: [],
    })),
  };
  const ctx = {
    client,
    say: (sentence: string) => said.push(sentence),
    download: (name: string, text: string, mediaType: string) =>
      downloaded.push([name, text, mediaType]),
  } as unknown as SessionActionContext;
  return { ctx, said, client, downloaded };
}

const entries = (w: DesktopSessionWays) =>
  desktopSessionActions(w).map(value => ({ value }));

describe('which entries apply', () => {
  it('offers rename, end, reveal and Agent Studio for an open local session of an agent', () => {
    expect(
      sessionActionsFor(entries(ways(LOCAL)), facts()).map(e => e.id)
    ).toEqual([
      'desktop-rename',
      'desktop-end',
      'desktop-reveal-in-finder',
      'desktop-open-in-apps',
    ]);
  });

  it('keeps the Finder for this machine, Agent Studio for an agent', () => {
    expect(
      sessionActionsFor(entries(ways({ kind: 'datalayer' })), facts()).map(
        e => e.id
      )
    ).toEqual(['desktop-rename', 'desktop-end', 'desktop-open-in-apps']);
    expect(
      sessionActionsFor(entries(ways(LOCAL)), facts({ agentspec_uid: '' })).map(
        e => e.id
      )
    ).toEqual(['desktop-rename', 'desktop-end', 'desktop-reveal-in-finder']);
    expect(
      sessionActionsFor(
        entries(ways(undefined)),
        facts({ agentspec_uid: '' })
      ).map(e => e.id)
    ).toEqual(['desktop-rename', 'desktop-end']);
  });

  it('offers neither rename nor end on an ended session', () => {
    expect(
      sessionActionsFor(
        entries(ways(LOCAL)),
        facts({ state: 'ended', turn: '' })
      ).map(e => e.id)
    ).toEqual(['desktop-reveal-in-finder', 'desktop-open-in-apps']);
  });
});

describe('what each does', () => {
  it('renames through the session API with the text asked, nothing when declined', async () => {
    const w = ways(LOCAL, 'Green tests');
    const { ctx, said, client } = context();
    const [rename] = desktopSessionActions(w);
    await rename.run(facts(), ctx);
    expect(w.askText).toHaveBeenCalledWith(
      DESKTOP_SESSION_ACTION_WORDS.renameTitle,
      'Fix the tests'
    );
    expect(client.rename).toHaveBeenCalledWith('s-1', 'Green tests');
    expect(said).toEqual(['Renamed to Green tests.']);
    const declined = context();
    await desktopSessionActions(ways(LOCAL, undefined))[0].run(
      facts(),
      declined.ctx
    );
    expect(declined.client.rename).not.toHaveBeenCalled();
    expect(declined.said).toEqual([]);
  });

  it('ends through the session API, handing over the export it answers', async () => {
    const { ctx, said, client, downloaded } = context();
    const [, end] = desktopSessionActions(ways(LOCAL));
    await end.run(facts(), ctx);
    expect(client.remove).toHaveBeenCalledWith('s-1');
    const file = '01JQ0000000000000000000AAA:s-1.conversation.json';
    expect(downloaded.map(([name, , type]) => [name, type])).toEqual([
      [file, 'application/json'],
    ]);
    expect(said).toEqual([DESKTOP_SESSION_ACTION_WORDS.ended('s-1', file)]);
  });

  it('reveals the folder of a local session, and opens the agent’s Activity in Agent Studio', async () => {
    const w = ways(LOCAL);
    const { ctx, said } = context();
    const [, , reveal, apps] = desktopSessionActions(w);
    await reveal.run(facts(), ctx);
    await apps.run(facts(), ctx);
    expect(w.reveal).toHaveBeenCalledWith('/w/app');
    expect(w.openApps).toHaveBeenCalledWith('app-1');
    expect(said).toEqual([
      '/w/app is shown in the Finder.',
      'Fix the tests is listed on Activity, with every session of the agent.',
    ]);
  });

  it('passes the runtime’s refusal on as it said it (a 409 while a turn runs)', async () => {
    const { ctx, client } = context();
    client.remove.mockRejectedValueOnce(
      new RuntimeRefusal(409, 'Session s-1 is answering: stop it first.')
    );
    const [, end] = desktopSessionActions(ways(LOCAL));
    await expect(end.run(facts(), ctx)).rejects.toThrow(
      'Session s-1 is answering: stop it first.'
    );
  });
});
