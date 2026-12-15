/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the products tell the person outside their pages: the calls that
 * wait for an approval at Agent Server and the last score of Agent Ready.
 *
 * - **The tray** (the menu-bar item on macOS) says how many calls wait,
 *   lists the first of them (a click opens Approvals), says the last score
 *   of the person's website (a click opens its audits), and holds the
 *   switch of the notification.
 * - **A notification** when a call comes to wait: one call is named by the
 *   agent that asked and the action's title — never an argument; several
 *   at once are counted in one banner. A click opens Approvals. With the
 *   app in front the dock bounces or the taskbar flashes instead, as for
 *   the sessions. The OS's own notification settings (Focus, Do Not
 *   Disturb) apply, and `"approvalNotifications": false` in
 *   `settings.json` — the tray's switch, and the one on Approvals — turns
 *   them off.
 * - **The renderer** is sent the calls waiting (`server:approvals-changed`)
 *   for the sidebar's count and Home.
 *
 * Read every {@link HOLDS_POLL_MS} while signed in (the websites every
 * {@link SITES_EVERY} readings), and whenever the pages read them. Signed
 * out, nothing is asked and the products' part of the tray goes away.
 *
 * What is read belongs to the sign-in it was asked under: each reading
 * takes the sign-in's number first ({@link ProductAttention.signIn}), and
 * an answer that comes back after the person signed out, or signed in
 * again, is dropped — the tray, the notification and the renderer never
 * get the calls or the score of the account before.
 *
 * `createProductAttention` takes what it reads and what the OS does, so
 * the tests run without Electron or a network.
 *
 * @module main/services/product-attention
 */

import { app, BrowserWindow, Notification } from 'electron';
import log from 'electron-log/main';
import { APPROVALS_PLACE, type PlaceId } from '../../shared/navigation';
import type { ReadySite } from '@datalayer/agent-ready/client';
import type { ShieldHold } from '@datalayer/agent-server/client';
import { IPC } from '../../shared/types/ipc.types';
import { getMainWindow } from '../app/window-manager';
import { focusWindowWith, NOTIFICATION_TITLE } from './attention';
import {
  APPROVAL_NOTIFICATIONS_SETTING,
  settingOn,
  writeSetting,
} from './desktop-settings';
import { sdkBridge } from './datalayer-sdk-bridge';
import { ready } from './ready';
import { server } from './server';
import { setTrayPart, type TrayPart } from './tray';

/** How often the calls waiting are read while signed in. */
export const HOLDS_POLL_MS = 15_000;

/** The websites are read once every this many readings of the calls. */
export const SITES_EVERY = 40;

/** How many calls the tray lists by name. */
export const TRAY_HOLDS = 5;

/** The words of the tray and the notification. */
export const PRODUCT_ATTENTION_WORDS = {
  waiting: (count: number) =>
    count === 1
      ? '1 call waits for your approval'
      : `${count} calls wait for your approval`,
  none: 'No call waits for your approval',
  more: (count: number) => `${count} more…`,
  notScored: 'Agent Ready: no website audited yet',
  switch: 'Notify me when a call waits for approval',
} as const;

/** A call in a line: who asked and what, never an argument. */
export function holdSaid(hold: ShieldHold): string {
  const what = hold.title || hold.tool || 'an action';
  return hold.agentName ? `${hold.agentName} · ${what}` : what;
}

/**
 * The banner for the calls that came to wait since the last reading.
 *
 * @param raised - The new calls.
 *
 * @returns Its words; null when there is none.
 */
export function holdNotification(raised: readonly ShieldHold[]): string | null {
  if (raised.length === 0) {
    return null;
  }
  if (raised.length > 1) {
    return `${PRODUCT_ATTENTION_WORDS.waiting(raised.length)}.`;
  }
  const [hold] = raised;
  const what = hold.title || hold.tool || 'an action';
  return hold.agentName
    ? `${hold.agentName} asks to run ${what}: it waits for your approval.`
    : `${what} waits for your approval.`;
}

/**
 * The last score, in a line: the person's first website with a finished
 * audit, its score and grade, and the score with an Agent Server when it
 * is higher.
 *
 * @param sites - The person's websites.
 *
 * @returns The line; empty when no website has a score.
 */
export function lastScoreSaid(sites: readonly ReadySite[]): string {
  const site = sites.find(
    one =>
      one.role === 'own' &&
      one.latest?.state === 'done' &&
      one.latest.score !== null
  );
  const audit = site?.latest;
  if (!site || !audit || audit.score === null) {
    return '';
  }
  const grade = audit.grade ? ` · ${audit.grade}` : '';
  const more =
    audit.scoreWithAgentServer !== null &&
    audit.scoreWithAgentServer > audit.score
      ? ` (${audit.scoreWithAgentServer} with an Agent Server)`
      : '';
  return `${site.domain || site.url}: ${audit.score}${grade}${more}`;
}

/** An entry of the products' part of the tray, before the OS: where it goes, or the switch. */
export interface ProductTrayItem {
  label: string;
  place?: PlaceId;
  /** The notification's switch, on or off. */
  notifications?: boolean;
}

/**
 * The products' part of the tray.
 *
 * @param holds - The calls waiting.
 * @param sites - The person's websites, or null before they are read.
 * @param notifications - Whether the notification is on.
 *
 * @returns Its tooltip and entries.
 */
export function productTrayOf(
  holds: readonly ShieldHold[],
  sites: readonly ReadySite[] | null,
  notifications: boolean
): { tooltip: string; items: ProductTrayItem[] } {
  const items: ProductTrayItem[] = [];
  if (holds.length === 0) {
    items.push({ label: PRODUCT_ATTENTION_WORDS.none });
  } else {
    items.push({
      label: PRODUCT_ATTENTION_WORDS.waiting(holds.length),
      place: APPROVALS_PLACE,
    });
    for (const hold of holds.slice(0, TRAY_HOLDS)) {
      items.push({ label: `    ${holdSaid(hold)}`, place: APPROVALS_PLACE });
    }
    if (holds.length > TRAY_HOLDS) {
      items.push({
        label: `    ${PRODUCT_ATTENTION_WORDS.more(holds.length - TRAY_HOLDS)}`,
        place: APPROVALS_PLACE,
      });
    }
  }
  if (sites) {
    const score = lastScoreSaid(sites);
    items.push(
      score
        ? { label: score, place: 'ready/past' }
        : { label: PRODUCT_ATTENTION_WORDS.notScored, place: 'ready/audit' }
    );
  }
  items.push({ label: PRODUCT_ATTENTION_WORDS.switch, notifications });
  return {
    tooltip:
      holds.length > 0 ? PRODUCT_ATTENTION_WORDS.waiting(holds.length) : '',
    items,
  };
}

/** What the service reads and what the OS does. */
export interface ProductAttentionDeps {
  signedIn: () => boolean;
  /** The calls waiting, from Agent Server. */
  holds: () => Promise<ShieldHold[]>;
  /** The person's websites, from Agent Ready. */
  sites: () => Promise<ReadySite[]>;
  /** Whether the app's window is focused. */
  frontmost: () => boolean;
  /** A banner; the click opens Approvals. */
  notify: (body: string, onClick: () => void) => void;
  /** The dock bounce or the taskbar flash. */
  cue: () => void;
  /** The products' part of the tray; null takes it away. */
  tray: (part: TrayPart | null) => void;
  /** Brings the window to the front on a place. */
  open: (place: PlaceId) => void;
  /** Tells the renderer the calls waiting. */
  send: (holds: ShieldHold[]) => void;
  /** Whether the notification is on. */
  notifications: () => boolean;
  /** Turns the notification on or off. */
  setNotifications: (on: boolean) => void;
  log: (line: string) => void;
}

/** The service. */
export interface ProductAttention {
  /** Reads the calls waiting (and the websites when asked), then tells the person. */
  refresh(withSites?: boolean): Promise<void>;
  /**
   * The number of the sign-in in force, taken before a reading and given
   * back with its answer: it changes each time the person signs in or out.
   */
  signIn(): number;
  /** The person signed in or out: what was read is taken away, readings in flight are dropped, and it is read again. */
  authenticationChanged(): Promise<void>;
  /** The calls waiting, as just read under the sign-in `asked`; dropped when that sign-in is over. */
  holdsRead(holds: readonly ShieldHold[], asked: number): void;
  /** The websites, as just read under the sign-in `asked`; dropped when that sign-in is over. */
  sitesRead(sites: readonly ReadySite[], asked: number): void;
  /** The calls waiting, as last read. */
  waiting(): ShieldHold[];
  /** Whether the notification is on. */
  notifications(): boolean;
  /** Turns the notification on or off, and draws the tray again. */
  setNotifications(on: boolean): void;
  /** Starts the readings. */
  start(): void;
  /** Stops them. */
  stop(): void;
}

/**
 * The service over what it reads and what the OS does.
 *
 * @param deps - The readings and the OS.
 *
 * @returns The service.
 */
export function createProductAttention(
  deps: ProductAttentionDeps
): ProductAttention {
  let holds: ShieldHold[] = [];
  let sites: ReadySite[] | null = null;
  const seen = new Set<string>();
  let timer: ReturnType<typeof setInterval> | null = null;
  let readings = 0;
  let cleared = true;
  // The sign-in in force: an answer asked under another one is dropped.
  let signIn = 0;
  const current = (asked: number): boolean =>
    asked === signIn && deps.signedIn();

  const draw = (): void => {
    const part = productTrayOf(holds, sites, deps.notifications());
    deps.tray({
      tooltip: part.tooltip,
      items: part.items.map(item => {
        if (item.notifications !== undefined) {
          return {
            label: item.label,
            checked: item.notifications,
            onClick: () => service.setNotifications(!deps.notifications()),
          };
        }
        const place = item.place;
        return place
          ? { label: item.label, onClick: () => deps.open(place) }
          : { label: item.label };
      }),
    });
  };

  const clear = (): void => {
    // Whatever is still being read was asked before: it is not this state's.
    signIn += 1;
    if (cleared) {
      return;
    }
    cleared = true;
    holds = [];
    sites = null;
    seen.clear();
    deps.tray(null);
    deps.send([]);
  };

  const service: ProductAttention = {
    async refresh(withSites = false) {
      if (!deps.signedIn()) {
        clear();
        return;
      }
      const asked = signIn;
      try {
        service.holdsRead(await deps.holds(), asked);
      } catch (error) {
        if (current(asked)) {
          deps.log(
            `The approvals were not read: ${error instanceof Error ? error.message : String(error)}`
          );
        }
      }
      if (current(asked) && (withSites || sites === null)) {
        try {
          service.sitesRead(await deps.sites(), asked);
        } catch (error) {
          if (current(asked)) {
            deps.log(
              `The websites were not read: ${error instanceof Error ? error.message : String(error)}`
            );
          }
        }
      }
    },
    signIn: () => signIn,
    async authenticationChanged() {
      clear();
      await service.refresh(true);
    },
    holdsRead(read, asked) {
      if (!current(asked)) {
        return;
      }
      cleared = false;
      const raised = read.filter(hold => !seen.has(hold.id));
      const changed =
        raised.length > 0 ||
        read.length !== holds.length ||
        read.some((hold, index) => hold.id !== holds[index]?.id);
      holds = [...read];
      seen.clear();
      for (const hold of read) {
        seen.add(hold.id);
      }
      const said = holdNotification(raised);
      if (said && deps.notifications()) {
        if (deps.frontmost()) {
          deps.cue();
        } else {
          deps.notify(said, () => deps.open(APPROVALS_PLACE));
        }
      }
      if (changed) {
        deps.send(holds);
      }
      draw();
    },
    sitesRead(read, asked) {
      if (!current(asked)) {
        return;
      }
      cleared = false;
      sites = [...read];
      draw();
    },
    waiting: () => [...holds],
    notifications: () => deps.notifications(),
    setNotifications(on) {
      deps.setNotifications(on);
      if (!cleared) {
        draw();
      }
    },
    start() {
      if (timer) {
        return;
      }
      void service.refresh(true);
      timer = setInterval(() => {
        readings += 1;
        void service.refresh(readings % SITES_EVERY === 0);
      }, HOLDS_POLL_MS);
    },
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
  return service;
}

const settings = { userData: () => app.getPath('userData') };

/** The app's service: Agent Server's and Agent Ready's calls, Electron's notifications, dock and tray. */
export const productAttention: ProductAttention = createProductAttention({
  signedIn: () => sdkBridge.isAuthenticated(),
  holds: () => server.approvals(),
  sites: () => ready.sites(),
  frontmost: () => BrowserWindow.getFocusedWindow() !== null,
  notify: (body, onClick) => {
    if (!Notification.isSupported()) {
      log.info(`[Products] ${body} (notifications are not supported here)`);
      return;
    }
    const notification = new Notification({
      title: NOTIFICATION_TITLE,
      body,
      silent: true,
    });
    notification.on('click', onClick);
    notification.show();
  },
  cue: () => {
    const window = getMainWindow();
    if (process.platform === 'darwin') {
      app.dock?.bounce('informational');
    } else if (window && !window.isDestroyed()) {
      window.flashFrame(true);
    }
  },
  tray: part => setTrayPart('products', part),
  open: place => focusWindowWith(IPC.shellOpen, place),
  send: holds => {
    const window = getMainWindow();
    if (window && !window.isDestroyed()) {
      window.webContents.send(IPC.serverApprovalsChanged, holds);
    }
  },
  notifications: () => settingOn(settings, APPROVAL_NOTIFICATIONS_SETTING),
  setNotifications: on =>
    writeSetting(settings, APPROVAL_NOTIFICATIONS_SETTING, on),
  log: line => log.warn(`[Products] ${line}`),
});
