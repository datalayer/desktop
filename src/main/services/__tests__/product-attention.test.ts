/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * What the products ask of the person outside the window: the tray lists
 * the calls waiting and the last score; a call that comes to wait is
 * notified once — by a banner whose click opens Approvals when the window
 * is not in front, by the dock or the taskbar when it is — naming the
 * agent and the action, never an argument; the switch turns the
 * notification off and is kept; the renderer is told the calls waiting;
 * signed out, everything is taken away.
 */

import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/nowhere', dock: undefined },
  BrowserWindow: { getFocusedWindow: () => null },
  Notification: vi.fn(),
  Menu: {},
  Tray: vi.fn(),
}));
vi.mock('electron-log/main', () => ({
  default: { warn: vi.fn(), info: vi.fn(), debug: vi.fn(), error: vi.fn() },
}));
vi.mock('../../app/window-manager', () => ({ getMainWindow: () => null }));
vi.mock('../attention', () => ({
  focusWindowWith: vi.fn(),
  NOTIFICATION_TITLE: 'Datalayer',
}));
vi.mock('../datalayer-sdk-bridge', () => ({ sdkBridge: {} }));
vi.mock('../ready', () => ({ ready: {} }));
vi.mock('../server', () => ({ server: {} }));

import type { ReadySite } from '@datalayer/agent-ready/client';
import type { ShieldHold } from '@datalayer/agent-server/client';
import {
  createProductAttention,
  holdNotification,
  holdSaid,
  lastScoreSaid,
  type ProductAttentionDeps,
  productTrayOf,
} from '../product-attention';
import type { TrayPart } from '../tray';

const hold = (id: string, over: Partial<ShieldHold> = {}): ShieldHold => ({
  id,
  kind: 'defer',
  tool: 'send_mail',
  title: 'Send a mail',
  reason: '',
  agentName: 'Desk',
  createdAt: '',
  expiresAt: '',
  ...over,
});

const site = (over: Partial<ReadySite> = {}): ReadySite => ({
  uid: 's1',
  url: 'https://example.com',
  domain: 'example.com',
  role: 'own',
  target: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  auditStartedAt: null,
  latest: {
    uid: 'a1',
    siteUid: 's1',
    trigger: 'person',
    finishedAt: '2026-12-14T10:01:00.000Z',
    url: 'https://example.com',
    domain: 'example.com',
    state: 'done',
    reason: '',
    score: 61,
    scoreWithAgentServer: 88,
    grade: 'C',
    createdAt: '2026-12-14T10:00:00.000Z',
  },
  ...over,
});

const world = (over: Partial<ProductAttentionDeps> = {}) => {
  const state = {
    signedIn: true,
    frontmost: false,
    notifications: true,
    holds: [] as ShieldHold[],
    sites: [site()] as ReadySite[],
    banners: [] as Array<{ body: string; onClick: () => void }>,
    cues: 0,
    trays: [] as Array<TrayPart | null>,
    opened: [] as string[],
    sent: [] as ShieldHold[][],
    logged: [] as string[],
  };
  const deps: ProductAttentionDeps = {
    signedIn: () => state.signedIn,
    holds: async () => state.holds,
    sites: async () => state.sites,
    frontmost: () => state.frontmost,
    notify: (body, onClick) => state.banners.push({ body, onClick }),
    cue: () => {
      state.cues += 1;
    },
    tray: part => state.trays.push(part),
    open: place => state.opened.push(place),
    send: holds => state.sent.push(holds),
    notifications: () => state.notifications,
    setNotifications: on => {
      state.notifications = on;
    },
    log: line => state.logged.push(line),
    ...over,
  };
  return { state, service: createProductAttention(deps) };
};

const labels = (part: TrayPart | null | undefined): string[] =>
  (part?.items ?? []).map(item => item.label.trim());

describe('the words', () => {
  it('say a call by its agent and its action, never an argument', () => {
    expect(holdSaid(hold('h1'))).toBe('Desk · Send a mail');
    expect(holdSaid(hold('h1', { agentName: '', title: '' }))).toBe(
      'send_mail'
    );
    expect(holdNotification([])).toBeNull();
    expect(holdNotification([hold('h1')])).toBe(
      'Desk asks to run Send a mail: it waits for your approval.'
    );
    expect(holdNotification([hold('h1', { agentName: '' })])).toBe(
      'Send a mail waits for your approval.'
    );
    expect(holdNotification([hold('h1'), hold('h2')])).toBe(
      '2 calls wait for your approval.'
    );
  });

  it('say the last score, with the score an Agent Server would bring', () => {
    expect(lastScoreSaid([site()])).toBe(
      'example.com: 61 · C (88 with an Agent Server)'
    );
    expect(lastScoreSaid([site({ role: 'peer' })])).toBe('');
    expect(lastScoreSaid([site({ latest: null })])).toBe('');
  });

  it('draw the tray: what waits, the score, the switch', () => {
    const none = productTrayOf([], [site()], true);
    expect(none.tooltip).toBe('');
    expect(none.items.map(item => item.label)).toEqual([
      'No call waits for your approval',
      'example.com: 61 · C (88 with an Agent Server)',
      'Notify me when a call waits for approval',
    ]);
    expect(none.items[1].place).toBe('ready/past');
    expect(none.items[2].notifications).toBe(true);

    const many = productTrayOf(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => hold(id)),
      [],
      false
    );
    expect(many.tooltip).toBe('7 calls wait for your approval');
    expect(many.items.map(item => item.label.trim())).toEqual([
      '7 calls wait for your approval',
      'Desk · Send a mail',
      'Desk · Send a mail',
      'Desk · Send a mail',
      'Desk · Send a mail',
      'Desk · Send a mail',
      '2 more…',
      'Agent Ready: no website audited yet',
      'Notify me when a call waits for approval',
    ]);
    expect(many.items[0].place).toBe('server/approvals');
    expect(many.items[7].place).toBe('ready/audit');
    expect(many.items[8].notifications).toBe(false);
    // Before the websites are read, the tray says nothing of a score.
    expect(productTrayOf([], null, true).items).toHaveLength(2);
  });
});

describe('the service', () => {
  it('notifies a call that comes to wait once, and the click opens Approvals', async () => {
    const { state, service } = world();
    await service.refresh(true);
    expect(state.banners).toHaveLength(0);
    expect(labels(state.trays.at(-1))[0]).toBe(
      'No call waits for your approval'
    );

    state.holds = [hold('h1')];
    await service.refresh();
    expect(state.banners.map(banner => banner.body)).toEqual([
      'Desk asks to run Send a mail: it waits for your approval.',
    ]);
    expect(state.sent.at(-1)).toEqual([hold('h1')]);
    expect(labels(state.trays.at(-1)).slice(0, 2)).toEqual([
      '1 call waits for your approval',
      'Desk · Send a mail',
    ]);
    state.banners[0].onClick();
    expect(state.opened).toEqual(['server/approvals']);

    // Read again unchanged: not notified again, the renderer not told again.
    const told = state.sent.length;
    await service.refresh();
    expect(state.banners).toHaveLength(1);
    expect(state.sent).toHaveLength(told);

    // Another call: that one alone is notified.
    state.holds = [hold('h1'), hold('h2', { title: 'Refund', agentName: '' })];
    await service.refresh();
    expect(state.banners.at(-1)?.body).toBe('Refund waits for your approval.');

    // Settled: the renderer is told, nothing is notified.
    state.holds = [];
    await service.refresh();
    expect(state.banners).toHaveLength(2);
    expect(state.sent.at(-1)).toEqual([]);
    expect(service.waiting()).toEqual([]);
  });

  it('cues the dock or the taskbar, with no banner, while the window is in front', async () => {
    const { state, service } = world();
    state.frontmost = true;
    state.holds = [hold('h1')];
    await service.refresh();
    expect(state.banners).toHaveLength(0);
    expect(state.cues).toBe(1);
  });

  it('says nothing with the notification off, and still lists and counts', async () => {
    const { state, service } = world();
    state.notifications = false;
    state.holds = [hold('h1')];
    await service.refresh(true);
    expect(state.banners).toHaveLength(0);
    expect(state.cues).toBe(0);
    expect(state.sent.at(-1)).toEqual([hold('h1')]);
    expect(labels(state.trays.at(-1))[0]).toBe(
      '1 call waits for your approval'
    );
  });

  it('turns the notification on or off from the tray’s switch, and draws it again', async () => {
    const { state, service } = world();
    await service.refresh(true);
    const toggle = state.trays.at(-1)?.items.at(-1);
    expect(toggle?.checked).toBe(true);
    toggle?.onClick?.();
    expect(state.notifications).toBe(false);
    expect(service.notifications()).toBe(false);
    expect(state.trays.at(-1)?.items.at(-1)?.checked).toBe(false);
  });

  it('opens the place of the tray’s entry clicked', async () => {
    const { state, service } = world();
    state.holds = [hold('h1')];
    await service.refresh(true);
    const items = state.trays.at(-1)?.items ?? [];
    items[0].onClick?.();
    items.find(item => item.label.startsWith('example.com'))?.onClick?.();
    expect(state.opened).toEqual(['server/approvals', 'ready/past']);
  });

  it('takes what a page just read, without asking again', () => {
    const { state, service } = world();
    service.holdsRead([hold('h1')], service.signIn());
    service.sitesRead([site()], service.signIn());
    expect(state.banners).toHaveLength(1);
    expect(labels(state.trays.at(-1))).toContain(
      'example.com: 61 · C (88 with an Agent Server)'
    );
  });

  it('keeps what it had when a reading is refused, and logs why', async () => {
    const { state, service } = world({
      holds: async () => {
        throw new Error('refused');
      },
    });
    await service.refresh(true);
    expect(state.logged).toEqual(['The approvals were not read: refused']);
    expect(state.banners).toHaveLength(0);
  });

  it('takes everything away signed out, once', async () => {
    const { state, service } = world();
    state.holds = [hold('h1')];
    await service.refresh(true);
    state.signedIn = false;
    await service.refresh();
    expect(state.trays.at(-1)).toBeNull();
    expect(state.sent.at(-1)).toEqual([]);
    expect(service.waiting()).toEqual([]);
    const drawn = state.trays.length;
    await service.refresh();
    expect(state.trays).toHaveLength(drawn);

    // Signed in again: what still waits is said again.
    state.signedIn = true;
    await service.refresh();
    expect(state.banners).toHaveLength(2);
  });

  it('drops a reading that answers after the person signed out', async () => {
    let answer: (holds: ShieldHold[]) => void = () => undefined;
    const { state, service } = world({
      holds: () =>
        new Promise<ShieldHold[]>(resolve => {
          answer = resolve;
        }),
    });
    const reading = service.refresh(true);
    // Signed out while Agent Server is still answering.
    state.signedIn = false;
    await service.authenticationChanged();
    const drawn = state.trays.length;
    answer([hold('h1')]);
    await reading;
    expect(state.banners).toHaveLength(0);
    expect(state.cues).toBe(0);
    expect(state.trays).toHaveLength(drawn);
    expect(state.sent.every(sent => sent.length === 0)).toBe(true);
    expect(service.waiting()).toEqual([]);
  });

  it('drops a reading of the account before when another one signed in meanwhile', async () => {
    const answers: Array<(holds: ShieldHold[]) => void> = [];
    const { state, service } = world({
      holds: () =>
        new Promise<ShieldHold[]>(resolve => {
          answers.push(resolve);
        }),
    });
    const before = service.refresh(true);
    // Signed out and in again: the first reading is still in flight.
    const after = service.authenticationChanged();
    answers[1]([hold('theirs')]);
    await after;
    answers[0]([hold('mine-before')]);
    await before;
    expect(service.waiting().map(one => one.id)).toEqual(['theirs']);
    expect(state.banners).toHaveLength(1);
    expect(labels(state.trays.at(-1))).toContain('Desk · Send a mail');
    expect(state.sent.at(-1)?.map(one => one.id)).toEqual(['theirs']);
  });

  it('drops what a page read under a sign-in that is over', async () => {
    const { state, service } = world();
    const asked = service.signIn();
    state.signedIn = false;
    await service.authenticationChanged();
    service.holdsRead([hold('h1')], asked);
    service.sitesRead([site()], asked);
    expect(state.banners).toHaveLength(0);
    expect(state.trays.every(part => part === null)).toBe(true);
    // Signed in again, the number of the sign-in before is still refused.
    state.signedIn = true;
    service.holdsRead([hold('h1')], asked);
    expect(state.banners).toHaveLength(0);
    expect(service.waiting()).toEqual([]);
    service.holdsRead([hold('h1')], service.signIn());
    expect(service.waiting().map(one => one.id)).toEqual(['h1']);
  });
});
