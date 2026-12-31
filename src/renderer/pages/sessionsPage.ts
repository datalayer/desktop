/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The Sessions page's view model: the merged list
 * the main process answers (`sessions:list`, agent-runtimes'
 * `portable/sessionList`: the places, the groups by application, each row
 * as `agent sessions list` prints it, the elsewhere rule) paged for the
 * page; what opening a row does — the always-on deployment of its application,
 * or the local runtime of its folder, started first when it is not
 * running — and the sentences said when it cannot: a session held in VS
 * Code or a terminal, a folder unknown, an
 * application not always on.
 *
 * Pure: no React, no `window`, no network. The page fetches and draws.
 *
 * @module renderer/pages/sessionsPage
 */

import {
  type SessionState,
  sessionStateSaid,
} from '@datalayer/agent-runtimes/lib/portable/activity';
import {
  type PlaceGroup,
  resumeRefusal,
  type SessionEntry,
  type SessionGroup,
  type SessionPlace,
} from '@datalayer/agent-runtimes/lib/portable/sessionList';
import {
  DEFAULT_SESSION_MODE,
  type SessionMode,
} from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
import type { AppChatChoice, AppChatHandle } from '../../shared/appChat';
import type { LocalRuntimeInfo } from '../../shared/types/ipc.types';

/** What the page says. */
export const SESSIONS_WORDS = {
  title: 'Sessions',
  showMore: (left: number): string =>
    `Show ${Math.min(left, PAGE_SIZE)} more (${left} left)`,
  resumeFolderUnknown: (uid: string): string =>
    `${uid} runs in a folder this runtime does not name yet: open the folder it was started in (File → Work in a folder…), then resume it.`,
  noDeployment: (name: string): string =>
    `${name || 'This session'} runs on Datalayer, and its agent is not always on: turn on Always on in its Ship tab, then open it again.`,
  opened: (name: string, state: string): string =>
    `${name || 'This session'} (${state}): its conversation is open here.`,
  startingRuntime: (folder: string): string =>
    `Starting the local runtime of ${folder}…`,
  pickASession: 'Pick a session on the left, or start one.',
  homeTitle: 'Start a session',
  homeSays:
    'A native agent in a folder of yours on this machine, or an always-on agent of yours on Datalayer.',
  homeWorkInFolder:
    'Claude Code, Codex or another harness, in a folder you pick, behind the Shield.',
  homeOnDatalayer: 'An agent you shipped and turned always on.',
  recentTitle: 'Recent sessions',
  signedOut: 'Sign in to Datalayer to see your sessions there.',
  workInFolder: 'Work in a folder…',
  newOnDatalayer: 'New session on Datalayer…',
  importSession: 'Import…',
  refresh: 'Refresh',
  filters: 'Filters',
  anyPlace: 'All',
  onDatalayer: 'Datalayer',
  onThisMachine: 'Local',
  anyState: 'Any state',
  app: 'Agent',
  nameFilter: 'Name',
  waiting: (count: number): string =>
    `${count} request${count === 1 ? '' : 's'} waiting for you`,
  deploymentsRefused: (why: string): string =>
    `Your agents on Datalayer could not be listed: ${why}`,
  newSessionOn: (name: string, mode: SessionMode): string =>
    mode === 'session'
      ? `A new session on ${name}, in session mode.`
      : `A new session on ${name}, in team mode: its first message opens it.`,
  notTalkedToHere: (name: string): string =>
    `${name} is not one of your always-on agents, the ones this chat talks to: pick one of them here, or talk to ${name} with \`agent\` or on datalayer.ai.`,
} as const;

/** How many rows a page shows before *Show more*. */
export const PAGE_SIZE = 50;

/** The places as the list draws them: the first `shown` rows across them, the rest counted. */
export function drawPlaces(
  places: readonly PlaceGroup[],
  shown: number = PAGE_SIZE
): { places: PlaceGroup[]; left: number } {
  let budget = shown;
  let left = 0;
  const drawn: PlaceGroup[] = [];
  for (const place of places) {
    const groups: SessionGroup<SessionEntry>[] = [];
    for (const group of place.groups) {
      const taken = group.sessions.slice(0, Math.max(budget, 0));
      left += group.sessions.length - taken.length;
      budget -= taken.length;
      if (taken.length > 0) {
        groups.push({ application: group.application, sessions: taken });
      }
    }
    drawn.push({ place: place.place, groups, note: place.note });
  }
  return { places: drawn, left };
}

/** Every listed session, by uid. */
export function entriesByUid(
  places: readonly PlaceGroup[]
): Map<string, SessionEntry> {
  const entries = new Map<string, SessionEntry>();
  for (const place of places) {
    for (const group of place.groups) {
      for (const entry of group.sessions) {
        entries.set(entry.row.uid, entry);
      }
    }
  }
  return entries;
}

/** How many sessions the home pane offers to pick up again. */
export const RECENT_SIZE = 5;

/**
 * The sessions the home pane offers to pick up again, when none is in
 * front: the newest first by when they started, neither ended nor
 * archived, at most `size` of them across both places.
 */
export function recentEntries(
  places: readonly PlaceGroup[],
  size: number = RECENT_SIZE
): SessionEntry[] {
  return [...entriesByUid(places).values()]
    .filter(entry => entry.row.state !== 'ended' && !entry.row.archived)
    .sort((a, b) => b.row.startedAt.localeCompare(a.row.startedAt))
    .slice(0, Math.max(size, 0));
}

/** The last segment of a folder's path. */
export function folderNameOf(folder: string): string {
  const trimmed = folder.replace(/[\\/]+$/, '');
  const at = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  return at >= 0 ? trimmed.slice(at + 1) : trimmed;
}

/** A local runtime as a place. */
export function localPlaceOf(
  runtime: Pick<LocalRuntimeInfo, 'folder' | 'folderName' | 'url'>
): Extract<SessionPlace, { kind: 'local' }> {
  return {
    kind: 'local',
    folder: runtime.folder,
    folderName: runtime.folderName || folderNameOf(runtime.folder),
    url: runtime.url,
  };
}

/**
 * The mode of the session a chat opens, as its row said it, or as it was
 * created here; `null` for a session the chat opened itself (an import, a
 * clone), until the list names it: none is assumed.
 */
export type ChatTargetMode = SessionMode | null;

/**
 * The mode of the session in front: what the list says of it once it lists
 * it, else what its target was opened with.
 *
 * @param target - The session in front.
 * @param entries - The listed sessions, by uid.
 *
 * @returns Its mode, or `null` while nothing said it.
 */
export function modeInFront(
  target: Pick<ChatTarget, 'uid' | 'mode'>,
  entries: ReadonlyMap<string, SessionEntry>
): ChatTargetMode {
  return (target.uid && entries.get(target.uid)?.row.mode) || target.mode;
}

/** What the chat opens: a session on a local runtime, or on an always-on deployment. */
export type ChatTarget =
  | {
      kind: 'local';
      uid: string;
      /** The agent the session's conversation goes to (the row's). */
      agent: string;
      /** Its ULID, under which its sessions are addressed. */
      agentUid: string;
      place: Extract<SessionPlace, { kind: 'local' }>;
      name: string;
      state: SessionState;
      mode: ChatTargetMode;
    }
  | {
      kind: 'datalayer';
      uid: string;
      handle: AppChatHandle;
      place: Extract<SessionPlace, { kind: 'datalayer' }>;
      name: string;
      state: SessionState;
      mode: ChatTargetMode;
    };

/** A target, the folder's runtime to start first, or the sentence when the row cannot be opened. */
export type OpenDecision =
  | { target: ChatTarget; startFolder?: undefined; said: string }
  | { target: null; startFolder: string; said: string }
  | { target: null; startFolder?: undefined; said: string };

/**
 * What opening a row does: a session on this machine opens on the runtime
 * holding it, else on the runtime of its folder — running, or started
 * first — unless it is held in VS Code or a terminal (refused until
 * paused) or ended; a session on Datalayer opens on the always-on deployment of
 * its application, or says why not.
 */
export function openDecision(
  entry: SessionEntry,
  running: readonly Pick<LocalRuntimeInfo, 'folder' | 'folderName' | 'url'>[],
  deployments: readonly AppChatChoice[]
): OpenDecision {
  const { row, place } = entry;
  const said = SESSIONS_WORDS.opened(row.name, sessionStateSaid(row));
  if (place.kind === 'local') {
    const refused = resumeRefusal(entry);
    if (refused) {
      return { target: null, said: refused };
    }
    const at =
      row.held === true
        ? place
        : entry.workspace
          ? running.find(runtime => runtime.folder === entry.workspace)
          : undefined;
    if (at) {
      return {
        target: {
          kind: 'local',
          uid: row.uid,
          agent: row.agent,
          agentUid: row.agentUid,
          place: localPlaceOf(at),
          name: row.name,
          state: row.state,
          mode: row.mode,
        },
        said,
      };
    }
    if (!entry.workspace) {
      return {
        target: null,
        said: SESSIONS_WORDS.resumeFolderUnknown(row.uid),
      };
    }
    return { target: null, startFolder: entry.workspace, said };
  }
  const deployment = deployments.find(
    choice =>
      choice.kind === 'talk' &&
      Boolean(row.agentspecUid) &&
      choice.handle.agentspecUid === row.agentspecUid
  );
  if (!deployment || deployment.kind !== 'talk') {
    return { target: null, said: SESSIONS_WORDS.noDeployment(row.name) };
  }
  return {
    target: {
      kind: 'datalayer',
      uid: row.uid,
      handle: deployment.handle,
      place: { kind: 'datalayer' },
      name: row.name,
      state: row.state,
      mode: row.mode,
    },
    said,
  };
}

const sameAddress = (one: string, other: string): boolean =>
  one.replace(/\/+$/, '') === other.replace(/\/+$/, '');

/**
 * A new session on a running agent of Home: the chat opened on the
 * always-on deployment whose runtime is that agent's (its address the same),
 * as the picker's choice opens it — or no target and the sentence when the
 * chat here talks to no deployment on that runtime.
 *
 * @param agent - The agent's name and its runtime's agent-runtimes address.
 * @param agent.name - Its name, as Home lists it.
 * @param agent.url - Its runtime's address; `''` when none was given.
 * @param deployments - The picker's choices.
 * @param mode - The mode it starts in: team mode when none is chosen.
 *
 * @returns The target and what is said.
 */
export function newSessionOn(
  agent: { name: string; url: string },
  deployments: readonly AppChatChoice[],
  mode: SessionMode = DEFAULT_SESSION_MODE
): { target: ChatTarget | null; said: string } {
  const choice = agent.url
    ? deployments.find(
        one => one.kind === 'talk' && sameAddress(one.handle.url, agent.url)
      )
    : undefined;
  if (!choice || choice.kind !== 'talk') {
    return { target: null, said: SESSIONS_WORDS.notTalkedToHere(agent.name) };
  }
  return {
    target: {
      kind: 'datalayer',
      uid: '',
      handle: choice.handle,
      place: { kind: 'datalayer' },
      name: choice.handle.name,
      state: 'open',
      mode,
    },
    said: SESSIONS_WORDS.newSessionOn(choice.handle.name, mode),
  };
}

/** The accept list `dialog:open-file` takes from what the chat asks (`.jsonl,application/x-ndjson`): the extensions, without dots. */
export function acceptedExtensionsOf(accept: string): string[] {
  const extensions = accept
    .split(',')
    .map(item => item.trim())
    .filter(item => item.startsWith('.'))
    .map(item => item.slice(1))
    .filter(Boolean);
  return extensions.length > 0 ? extensions : ['jsonl'];
}
