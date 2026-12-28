/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The person's account in the app: **Profile** — who is signed in, as IAM
 * says it — and **Settings** — what the app itself keeps on this machine.
 *
 * The profile is read from the two IAM routes the web's profile reads:
 * `GET /api/iam/v1/whoami` (the person: names, handle, email, picture,
 * roles, where the account comes from, since when) and
 * `GET /api/iam/v1/principals/shareable` (the organizations and teams the
 * person belongs to). The first and last name are changed with the web's
 * own route, `PUT /api/iam/v1/me`. What the app does not do (the email,
 * the picture, API keys, secrets, the plan) is a link to the web.
 *
 * Pure: no Electron, no React. Read by the main process, which holds the
 * token and makes the calls, and by the renderer, which draws the pages.
 *
 * @module shared/account
 */

import type { ColorMode } from '@datalayer/primer-addons';

/** An organization or a team the person belongs to. */
export interface ProfileGroup {
  uid: string;
  handle: string;
  /** Its name; its handle when it has none. */
  name: string;
  /** The organization a team is of; empty for an organization. */
  organizationHandle: string;
}

/** Who is signed in. */
export interface Profile {
  uid: string;
  handle: string;
  firstName: string;
  lastName: string;
  /** First and last name; the handle when the person has neither. */
  displayName: string;
  email: string;
  avatarUrl: string;
  /** The avatar the person chose (`@datalayer/icons-react:…`, `emoji:…`); empty when none. */
  avatarIcon: string;
  /** Where the account comes from: `github`, `linkedin`, a password… empty when IAM does not say. */
  origin: string;
  /** Since when the person is a member, ISO; empty when IAM does not say. */
  memberSince: string;
  /** The account's roles on the platform, as IAM names them. */
  roles: string[];
  /** The organizations the person belongs to; null when they could not be read. */
  organizations: ProfileGroup[] | null;
  /** The teams the person belongs to; null when they could not be read. */
  teams: ProfileGroup[] | null;
}

/** The signed-in person, as the app shows them: nothing that opens anything. */
export interface IdentityPerson {
  uid: string;
  /** First and last name, else the display name; empty when IAM gave neither. */
  displayName: string;
  handle: string;
  email: string;
  avatarUrl: string;
}

/**
 * Who is signed in, as the main process answers the renderer: the person,
 * never their token.
 */
export interface Identity {
  signedIn: boolean;
  /** The person; null when nobody is signed in. */
  person: IdentityPerson | null;
}

/** A first and a last name, as the person changes them. */
export interface ProfileNames {
  firstName: string;
  lastName: string;
}

const said = (value: unknown): string =>
  typeof value === 'string' ? value.trim() : '';

/**
 * Who is signed in, from the session the main process holds. Each field
 * is copied by name: the session's token is not among them, nor anything
 * else it holds.
 *
 * @param session - Whether somebody is signed in, and the person.
 * @param session.isAuthenticated - Whether somebody is signed in.
 * @param session.user - The person, as the client has them.
 *
 * @returns The identity: nobody when signed out or the person has no uid.
 */
export function identityOf(session: {
  isAuthenticated: boolean;
  user: unknown;
}): Identity {
  const read =
    session.isAuthenticated && session.user && typeof session.user === 'object'
      ? (session.user as Record<string, unknown>)
      : undefined;
  const uid = said(read?.uid);
  if (!read || !uid) {
    return { signedIn: false, person: null };
  }
  return {
    signedIn: true,
    person: {
      uid,
      displayName:
        `${said(read.firstName)} ${said(read.lastName)}`.trim() ||
        said(read.displayName),
      handle: said(read.handle),
      email: said(read.email),
      avatarUrl: said(read.avatarUrl),
    },
  };
}

/**
 * The person, from what `whoami` answers.
 *
 * @param answer - The body of `GET /api/iam/v1/whoami`.
 *
 * @returns The person, with no organization or team read yet.
 */
export function profileOf(answer: unknown): Profile {
  const profile =
    answer && typeof answer === 'object'
      ? (answer as { profile?: unknown }).profile
      : undefined;
  if (!profile || typeof profile !== 'object') {
    throw new Error('IAM answered without a profile.');
  }
  const read = profile as Record<string, unknown>;
  const firstName = said(read.first_name_t);
  const lastName = said(read.last_name_t);
  const handle = said(read.handle_s);
  return {
    uid: said(read.uid),
    handle,
    firstName,
    lastName,
    displayName: `${firstName} ${lastName}`.trim() || handle,
    email: said(read.email_s),
    avatarUrl: said(read.avatar_url_s),
    avatarIcon: said(read.avatar_icon_s),
    origin: said(read.origin_s),
    memberSince: said(read.join_ts_dt) || said(read.creation_ts_dt),
    roles: Array.isArray(read.roles_ss)
      ? read.roles_ss.filter(
          (role): role is string => typeof role === 'string' && role !== ''
        )
      : [],
    organizations: null,
    teams: null,
  };
}

/**
 * The organizations and the teams among the principals the person can
 * share with (themself and the agents left out).
 *
 * @param answer - The body of `GET /api/iam/v1/principals/shareable`.
 *
 * @returns The two lists.
 */
export function groupsOf(answer: unknown): {
  organizations: ProfileGroup[];
  teams: ProfileGroup[];
} {
  const principals =
    answer && typeof answer === 'object'
      ? (answer as { principals?: unknown }).principals
      : undefined;
  const organizations: ProfileGroup[] = [];
  const teams: ProfileGroup[] = [];
  for (const one of Array.isArray(principals) ? principals : []) {
    if (!one || typeof one !== 'object') {
      continue;
    }
    const read = one as Record<string, unknown>;
    const handle = said(read.handle);
    const group: ProfileGroup = {
      uid: said(read.uid),
      handle,
      name: said(read.name) || handle,
      organizationHandle: said(read.organization_handle),
    };
    if (read.kind === 'organization') {
      organizations.push(group);
    } else if (read.kind === 'team') {
      teams.push(group);
    }
  }
  return { organizations, teams };
}

/** The longest a first or a last name may be, as the app accepts it. */
export const NAME_MAX = 60;

/**
 * Why a first and a last name cannot be sent, or the names as sent.
 *
 * @param names - What the person typed.
 *
 * @returns The trimmed names, or the sentence that refuses them.
 */
export function namesAsked(
  names: ProfileNames
): { ok: true; names: ProfileNames } | { ok: false; sentence: string } {
  const firstName = names.firstName.trim();
  const lastName = names.lastName.trim();
  if (!firstName || !lastName) {
    return { ok: false, sentence: 'Type a first name and a last name.' };
  }
  if (firstName.length > NAME_MAX || lastName.length > NAME_MAX) {
    return {
      ok: false,
      sentence: `A name is at most ${NAME_MAX} characters.`,
    };
  }
  return { ok: true, names: { firstName, lastName } };
}

/** A role as the page says it: `platform_member` → `Platform member`. */
export function roleSaid(role: string): string {
  const words = role.replace(/[_-]+/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : role;
}

/** A day as the page says it: `14 Dec 2026`; empty for no date. */
export function daySaid(iso: string): string {
  const at = iso ? new Date(iso) : null;
  return at && !Number.isNaN(at.getTime())
    ? at.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '';
}

/** What of the account stays on the web: a page of datalayer.ai's settings. */
export interface AccountWebLink {
  key: string;
  label: string;
  /** One line: what is done there. */
  says: string;
  path: string;
}

/** The web's own profile page: the email, the picture, the public profile. */
export const PROFILE_WEB_PATH = '/settings/profile';

/** The account's pages the app leaves to the web. */
export const ACCOUNT_WEB_LINKS: readonly AccountWebLink[] = [
  {
    key: 'sign-in',
    label: 'Sign-in and security',
    says: 'The providers you sign in to Datalayer with.',
    path: '/settings/identity-providers',
  },
  {
    key: 'api-keys',
    label: 'API keys',
    says: 'The keys your scripts and agents call Datalayer with.',
    path: '/settings/api-keys',
  },
  {
    key: 'secrets',
    label: 'Secrets',
    says: 'The credentials your agents are handed on Datalayer.',
    path: '/settings/secrets',
  },
  {
    key: 'organizations',
    label: 'Organizations and teams',
    says: 'Create an organization, invite people, manage teams.',
    path: '/settings/organizations',
  },
  {
    key: 'plan',
    label: 'Plan and billing',
    says: 'Your plan, your credits and your invoices.',
    path: '/settings/plans',
  },
];

/** Where the app's releases are: it does not update itself. */
export const RELEASES_URL = 'https://github.com/datalayer/desktop/releases';

/** The `agent` command as the app found it on this machine. */
export interface AgentFound {
  ok: boolean;
  /** Where it is; empty when it was not found. */
  path: string;
  /** agent-runtimes' version; empty when it did not answer. */
  version: string;
  /** Why it cannot be used, with what to do; empty when it can. */
  sentence: string;
}

/** The services the app talks to. */
export interface ServiceUrls {
  iam: string;
  runtimes: string;
  spacer: string;
  aiAgents: string;
  /** datalayer.ai, where what the app does not offer is opened. */
  web: string;
}

/** What the app keeps on this machine, as the Settings page reads it. */
export interface DesktopSettings {
  /** `approvalNotifications`: a call that comes to wait for approval is notified. */
  approvalNotifications: boolean;
  /** `attentionSound`: a session that needs the person plays a sound. */
  attentionSound: boolean;
  /** `agentPath`: where `agent` is, when the person says it; empty to let the app find it. */
  agentPath: string;
  /** `agent` as the app finds it now. */
  agent: AgentFound;
  /** The folders worked in, the last one first: its runtime starts at launch. */
  folders: string[];
  /** The app's own folder: `settings.json`, the folders remembered, the logs. */
  userData: string;
  /** `settings.json` in it. */
  settingsFile: string;
  services: ServiceUrls;
  /** The app's version. */
  version: string;
}

/** The switches of `settings.json` the page turns. */
export const SETTING_SWITCHES = [
  'approvalNotifications',
  'attentionSound',
] as const;

/** One of the switches. */
export type SettingSwitch = (typeof SETTING_SWITCHES)[number];

/** The colour modes, in the order the page offers them. */
export const COLOR_MODES: ReadonlyArray<{ mode: ColorMode; label: string }> = [
  { mode: 'light', label: 'Light' },
  { mode: 'dark', label: 'Dark' },
  { mode: 'auto', label: 'System' },
];

/** The words of the two pages. */
export const ACCOUNT_WORDS = {
  profile: {
    signedOut: 'Sign in to Datalayer to see your profile.',
    reading: 'Reading your profile…',
    identity: 'You',
    names: 'Your name',
    namesSays:
      'How your name is shown to the people you work with on Datalayer.',
    firstName: 'First name',
    lastName: 'Last name',
    save: 'Save',
    saved: 'Your name is saved.',
    account: 'Account',
    handle: 'Handle',
    email: 'Email',
    origin: 'Signs in with',
    memberSince: 'Member since',
    uid: 'Account ID',
    roles: 'Roles',
    noRole: 'No role.',
    organizations: 'Organizations',
    noOrganization: 'You belong to no organization.',
    teams: 'Teams',
    noTeam: 'You belong to no team.',
    groupsUnread: 'Your organizations and teams could not be read.',
    openOnWeb: 'Open on the web',
    webSays:
      'Your email, your picture and your public profile are changed on datalayer.ai.',
  },
  settings: {
    appearance: 'Appearance',
    appearanceSays: 'How the app looks on this machine.',
    colorMode: 'Colour mode',
    colorModeSays: 'Light, dark, or as your system is set.',
    theme: 'Theme',
    themeSays: 'The colours and the type of the whole app.',
    notifications: 'Notifications',
    notificationsSays:
      'What the app tells you when its window is not in front.',
    approvalNotifications: 'Notify me when a call waits for approval',
    approvalNotificationsSays:
      'A banner names the agent and the action, never its arguments. The tray keeps its count either way.',
    attentionSound: 'Play a sound when a session needs me',
    attentionSoundSays:
      'With the notification of a session that waits for you or has finished.',
    runtime: 'Local runtime',
    runtimeSays:
      'The agent command the app runs on this machine for the sessions of a folder.',
    agentPath: 'Path to agent',
    agentPathSays:
      'Leave empty to let the app find it on your PATH, or under uv tool’s or pipx’s bins.',
    agentPathSave: 'Save',
    agentPathSaved: 'The path is saved.',
    agentPathCleared: 'The app looks for agent itself again.',
    agentFound: (path: string, version: string) =>
      `Found: ${path} (agent-runtimes ${version}).`,
    running: 'Running now',
    noneRunning: 'No local runtime is running.',
    stop: 'Stop',
    stopped: (folder: string) => `The runtime of ${folder} is stopped.`,
    folders: 'Folders worked in',
    foldersSays:
      'The last ten, the last one first: its runtime starts when the app opens.',
    noFolder: 'No folder worked in yet.',
    storage: 'On this machine',
    storageSays:
      'Where the app keeps its settings, the folders it remembers and its logs. Your sessions are kept by agent in each folder’s own store.',
    userData: 'The app’s folder',
    settingsFile: 'Settings file',
    reveal: 'Show in folder',
    services: 'Services',
    servicesSays:
      'The Datalayer services this app talks to. They are set when the app is started (the DATALAYER_*_URL variables), not here.',
    about: 'About',
    aboutSays:
      'The app does not update itself: a new version is downloaded from its releases.',
    version: 'Version',
    releases: 'See the releases',
    account: 'Your account on the web',
    accountSays: 'What is managed on datalayer.ai, signed in as you.',
    unread: 'The settings could not be read.',
  },
} as const;
