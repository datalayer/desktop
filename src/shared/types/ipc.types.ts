/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The IPC contract between the main process and the renderer: the channels
 * by name, the shape each one takes and answers, and the readers that
 * refuse a wrong shape at the boundary in a sentence (fail fast — a handler
 * never guesses what the other side meant).
 *
 * Sessions (the day-one contract): `local-runtime:*`,
 * `sessions:*`, `approvals:*`, `dialog:*`, `shell:reveal`, `apps:*`,
 * `attention:*`; Home's agents and sessions (`home:*`), the decks
 * servers (`decks:*`) and the files edited on this machine (`files:*`). The pure logic of the rows and the merge is not here but
 * in agent-runtimes `portable/`; these are the shapes that
 * travel.
 *
 * @module types/ipc
 */

// Re-export all SDK JSON types for convenience
export type {
  RuntimeJSON,
  EnvironmentJSON,
  NotebookJSON,
  LexicalJSON,
  SpaceJSON,
  UserJSON,
} from '@datalayer/agent-runtimes/lib/models';
import type { UserJSON } from '@datalayer/agent-runtimes/lib/models';
import type {
  CredentialSource,
  HarnessCheck,
  HarnessFacts,
} from '@datalayer/agent-runtimes/lib/portable/localRuntime';
import type {
  PlaceGroup,
  SessionFilter,
  SessionPlace,
} from '@datalayer/agent-runtimes/lib/portable/sessionList';
import type {
  HomeAgent,
  HomeSession,
} from '@datalayer/agent-runtimes/lib/portable/agentsHome';
import type { DecksMcpServer } from '@datalayer/agent-runtimes/lib/portable/decksServer';
import type { SessionMode } from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
import type { DeploymentStateChange } from '../apps';
import {
  FILE_KINDS,
  type FileKind,
  fileKindOf,
  fileNameOf,
  fileRefusalOf,
  type SaveRefusal,
} from '../files';
import {
  SPACE_FILE_KINDS,
  type SpaceFileCreate,
  type SpaceFileKind,
  type SpaceFileRename,
  type SpaceFileSave,
} from '../spaceFiles';
import {
  type ProfileNames,
  SETTING_SWITCHES,
  type SettingSwitch,
} from '../account';
import { auditAddressOf } from '../ready';
import type {
  ShieldLevel,
  ToolDecisionChoice,
} from '@datalayer/agent-server/client';
import {
  DECISION_CHOICES,
  type HoldResolution,
  type PermissionChange,
  SHIELD_LEVELS,
  siteOriginOf,
} from '../server';
export type {
  ListedApp,
  AppDocument,
  AppsListed,
  AppDeployment,
  DeploymentStateChange,
} from '../apps';

export type { FileKind, RecentFile, SaveRefusal } from '../files';
import {
  isItemRoomKind,
  ITEM_ROOM_KINDS,
  type ItemRoomKind,
} from '../documentRoom';
export type { ItemRoomDoorAnswer, ItemRoomKind } from '../documentRoom';
import { isSharedKind, SHARED_KINDS, type SharedItem } from '../sharing';
import {
  isSessionAddress,
  type SessionSharing,
  sessionSharingOf,
} from '../sessionSharing';
export type { SessionSharing, SessionSharingRead } from '../sessionSharing';
export type { SharedItem, SharingServices } from '../sharing';
export type {
  SpaceFile,
  SpaceFileCreate,
  SpaceFileKind,
  SpaceFileRename,
  SpaceFileSave,
} from '../spaceFiles';

/**
 * Authentication state shared between main and renderer processes.
 */
export interface AuthState {
  isAuthenticated: boolean;
  user: UserJSON | null;
  token: string | null;
  runUrl: string;
}

/**
 * Serialized data that can be safely sent over IPC.
 * SDK models handle serialization via toJSON(), so this is just unknown.
 */
export type SerializedData = unknown;

// ---------------------------------------------------------------------------
// The channels
// ---------------------------------------------------------------------------

/** Every channel of the sessions contract, by name: `ipcMain.handle` ones and the events the main process sends. */
export const IPC = {
  /** `{folder}` → {@link LocalRuntimeInfo}: the folder's runtime, started when it is not running. */
  localRuntimeStart: 'local-runtime:start',
  /** `{folder?}` → void: that folder's runtime, or every runtime. */
  localRuntimeStop: 'local-runtime:stop',
  /** → {@link LocalRuntimeInfo}[]: the runtimes running now. */
  localRuntimeList: 'local-runtime:list',
  /** `{folder?}` → {@link HarnessFacts}[]: the catalogue from a running runtime's `GET /api/v1/harnesses`. */
  localRuntimeHarnesses: 'local-runtime:harnesses',
  /** `{harness}` → {@link HarnessCheckResult}: what the machine has for it. */
  localRuntimeCheckHarness: 'local-runtime:check-harness',
  /** → {@link RememberedFolders}: the last ten folders worked in, the last one first. */
  localRuntimeFolders: 'local-runtime:folders',
  /** Event: a local runtime started or stopped; the renderer lists again. */
  localRuntimeChanged: 'local-runtime:changed',
  /** `{name, value}` → void: a credential kept in the app's keychain; an empty value forgets it. Never logged. */
  credentialsSet: 'credentials:set',
  /** `{name}` → boolean: whether the keychain holds it (never the value). */
  credentialsHas: 'credentials:has',
  /** `{filter?}` → {@link SessionsListed}: the two places merged. */
  sessionsList: 'sessions:list',
  /** Event: something changed that the list should show again. */
  sessionsChanged: 'sessions:changed',
  /** → {@link PendingApproval}[]: what waits for the person, both places. */
  approvalsPending: 'approvals:pending',
  /** {@link ApprovalDecision} → {@link ApprovalDecided}. */
  approvalsDecide: 'approvals:decide',
  /** Event: the pending list changed; the payload is the new list. */
  approvalsChanged: 'approvals:changed',
  /** → {@link FolderPicked} | null: the OS folder picker, the folder remembered. */
  dialogOpenFolder: 'dialog:open-folder',
  /** `{name, text}` → {@link FileSaved} | null: the OS save dialog, the text written. */
  dialogSave: 'dialog:save',
  /** `{accept}` → {@link FileOpened} | null: the OS open dialog, the file read as text. */
  dialogOpenFile: 'dialog:open-file',
  /** `{path}` → void: the file or folder shown in Finder, Explorer or the file manager. */
  shellReveal: 'shell:reveal',
  /** → {@link AppsListed}: the person's agents and the landing's origin. */
  appsList: 'apps:list',
  /** `{uid}` → {@link AppDocument}: one agent's spec. */
  appsApp: 'apps:app',
  /** → {@link AppDeployment}[]: the person's deployments at ai-agents. */
  appsDeployments: 'apps:deployments',
  /** {@link DeploymentStateChange} → {@link AppDeployment}: a deployment paused or resumed, for one version. */
  appsDeploymentState: 'apps:deployment-state',
  /** → string: the landing's origin, where what the app does not offer is opened on the web. */
  shellLanding: 'shell:landing',
  /** → {@link ReadySite}[]: the person's websites on Agent Ready, each with its newest audit. */
  readySites: 'ready:sites',
  /** `{url}` → {@link ReadySite}: a website added to the person's own. */
  readyAddSite: 'ready:add-site',
  /** `{siteUid}` → {@link ReadyAuditSummary}: an audit started on Datalayer. */
  readyStartAudit: 'ready:start-audit',
  /** `{siteUid}` → {@link ReadyAuditSummary}[]: a website's audits, newest first. */
  readyAudits: 'ready:audits',
  /** `{uid}` → {@link ReadyAudit}: one audit in full. */
  readyAudit: 'ready:audit',
  /** `{url}` → {@link ReadyAudit}: an audit run on this machine by `agent ready audit`; nothing asked of Datalayer. */
  readyLocalAudit: 'ready:local-audit',
  /** → {@link ServerTraffic}: what reached the person's published agents. */
  serverTraffic: 'server:traffic',
  /** → {@link ServerSite}[]: the person's websites an Agent Server serves. */
  serverSites: 'server:sites',
  /** `{origin}` → {@link ServerSite}: a website added, with the record that proves its domain. */
  serverAddSite: 'server:add-site',
  /** `{uid}` → {@link ServerSite}: its domain checked now. */
  serverCheckSite: 'server:check-site',
  /** → {@link ServerActions}: the actions an agent reaches, with the Shield's decision of each. */
  serverActions: 'server:actions',
  /** → {@link ServerPermissions}: the person's own permissions. */
  serverPermissions: 'server:permissions',
  /** {@link PermissionChange} → {@link PermissionChanged}: one action allowed, asked about or denied. */
  serverSetPermission: 'server:set-permission',
  /** → {@link ServerHold}[]: the calls that wait for a person. */
  serverApprovals: 'server:approvals',
  /** {@link HoldResolution} → void: a waiting call allowed or denied. */
  serverResolve: 'server:resolve',
  /** Event: the calls waiting changed; the payload is the new list ({@link ServerHold}[]). */
  serverApprovalsChanged: 'server:approvals-changed',
  /** Event main → renderer, a place (`server/approvals`): the tray or a notification was clicked. */
  shellOpen: 'shell:open',
  /** → boolean: whether a call that comes to wait for approval is notified. */
  settingsApprovalNotifications: 'settings:approval-notifications',
  /** `{on}` → void: turns that notification on or off. */
  settingsSetApprovalNotifications: 'settings:set-approval-notifications',
  /** → {@link DesktopSettings}: what the app keeps on this machine. */
  settingsRead: 'settings:read',
  /** `{name, on}` → void: one switch of `settings.json` turned. */
  settingsSetSwitch: 'settings:set-switch',
  /** `{path}` → {@link AgentFound}: where `agent` is (empty: found by the app), then judged again. */
  settingsSetAgentPath: 'settings:set-agent-path',
  /** → {@link Profile}: who is signed in, with their organizations and teams. */
  accountProfile: 'account:profile',
  /** {@link ProfileNames} → {@link Profile}: the first and last name changed. */
  accountRename: 'account:rename',
  /** `{uid}` renderer → main (invoke, answers nothing): the session the chat shows now, or null — it is never notified. */
  attentionFront: 'attention:front',
  /** Event main → renderer {@link AttentionFocus}: a notification or the tray was clicked; the renderer opens that session, or the approval's. */
  attentionFocus: 'attention:focus',
  /** → {@link AgentsHomeRead}: the person's agents and sessions, as Home lists them. */
  homeAgents: 'home:agents',
  /** {@link AgentsHomeAct} → {@link AgentsHomeRead}: a row's pause, resume or removal done (confirmed by the renderer first), then read again. */
  homeAgentsAct: 'home:agents-act',
  /** `{folder, deckId?}` → {@link DecksServerInfo}: the folder's decks server, started when it is not running, and its window opened on the decks or on one deck. */
  decksOpen: 'decks:open',
  /** `{folder, title}` → {@link DecksServerInfo}: the starter deck created under an id made from the title, and opened. */
  decksNew: 'decks:new',
  /** `{folder?}` → void: that folder's decks server, or every one, stopped; its window closed. */
  decksStop: 'decks:stop',
  /** → {@link DecksServerInfo}[]: the decks servers running now. */
  decksList: 'decks:list',
  /** Event: a decks server started or stopped. */
  decksChanged: 'decks:changed',
  /** `{path}` → {@link DecksServerInfo}: the decks server of a `.deck` file's folder, that folder as its store, its window on that deck. */
  decksOpenFile: 'decks:open-file',
  /** `{folder?}` → {@link LocalJupyterInfo}: the Jupyter server of this machine for a folder (the home folder when none), started when it is not running. */
  localJupyterEnsure: 'jupyter:ensure',
  /** `{path}` → {@link LocalFile}: a `.deck`, `.cells` or `.docs` file read as text, remembered as recent and watched. */
  filesOpen: 'files:open',
  /** `{path}` → {@link LocalFile}: a file read as text and nothing else: not remembered as recent, not watched. */
  filesRead: 'files:read',
  /** `{kind?}` → {@link LocalFile} | null: the OS open dialog on the three kinds (or one), the file opened. */
  filesPick: 'files:pick',
  /** `{kind, name, text}` → {@link LocalFile} | null: the OS save dialog, the new file written and opened. */
  filesCreate: 'files:create',
  /** {@link FileSave} → {@link FileSaveResult}: the text written, unless the file changed on disk since it was read. */
  filesSave: 'files:save',
  /** `{path}` → `{path}` | null: the OS save dialog for another place of the same kind; nothing written. */
  filesPickSaveAs: 'files:pick-save-as',
  /** `{path}` → void: the file is not shown any more; it is not watched. */
  filesClose: 'files:close',
  /** → {@link RecentFile}[]: the files opened or saved lately, the newest first. */
  filesRecent: 'files:recent',
  /** `{path}` → {@link RecentFile}[]: one file dropped from the recent ones. */
  filesForgetRecent: 'files:forget-recent',
  /** `{path, name}` → {@link FileRenamed}: the file renamed in its folder, never over another one. */
  filesRename: 'files:rename',
  /** `{path}` → void: the file moved to the OS's trash, not watched and not recent any more. */
  filesTrash: 'files:trash',
  /** `{names}` → void: the files with unsaved changes now, asked about before the window closes. */
  filesUnsaved: 'files:unsaved',
  /** → string[]: the paths the OS asked the app to open before the page listened; given once. */
  filesAsked: 'files:asked',
  /** `{ok}` → void: the page saved every file it was asked to (or could not); the window closes when it did. */
  filesSavedAll: 'files:saved-all',
  /** Event {@link FileChanged}: a file shown changed on disk, or is gone. */
  filesChanged: 'files:changed',
  /** Event `{path}`: the OS (a double-click, *Open recent*) asked the app to open a file. */
  filesOpenAsked: 'files:open-asked',
  /** Event: the window is closing and the person chose to save: the page saves every unsaved file, then answers `files:saved-all`. */
  filesSaveAll: 'files:save-all',
  /** Event: the recent files changed. */
  filesRecentChanged: 'files:recent-changed',
  /** `{spaceUid}` → {@link SpaceFile}[]: the decks and the spreadsheets of a space. */
  spaceFilesList: 'space-files:list',
  /** {@link SpaceFileCreate} → {@link SpaceFile}: a deck or a spreadsheet created in a space. */
  spaceFilesCreate: 'space-files:create',
  /** `{kind, uid}` → string: a deck's YAML or a workbook's JSON, as the platform holds it. */
  spaceFilesRead: 'space-files:read',
  /** {@link SpaceFileSave} → void: the content saved whole; a refusal is the platform's sentence. */
  spaceFilesSave: 'space-files:save',
  /** {@link SpaceFileRename} → void: a deck or a spreadsheet renamed. */
  spaceFilesRename: 'space-files:rename',
  /** `{kind, uid}` → {@link ItemRoomDoorAnswer}: the door of the room of a space's artifact, asked with the token the main process holds. */
  itemRoomDoor: 'item-room:door',
  /** {@link SharedItem} → {@link SharingServices}: the Share panel opens on an item — its sharing is the one signed; Spacer's and IAM's addresses; rejects signed out. */
  sharingServices: 'sharing:services',
  /** {@link SharedItem} → void: the Share panel of that item closed; its sharing is signed no longer. */
  sharingClosed: 'sharing:closed',
  /** → {@link Identity}: who is signed in, from what the main process holds; never the token. */
  accountIdentity: 'account:identity',
  /** `{address}` → {@link SessionSharingRead}: a session's sharing and the names of the people it names, read with the token the main process holds. */
  sessionSharingRead: 'session-sharing:read',
  /** `{address, sharing}` → void: a session's sharing saved whole; a refusal is the service's sentence. */
  sessionSharingSave: 'session-sharing:save',
  /** `{address}` → unknown: a session's information as ai-agents answers it, read when its (i) opens. */
  sessionInfoRead: 'session-info:read',
  /** `{address, name}` → string: an ended session renamed at ai-agents, by its person; the name kept. */
  sessionRenameEnded: 'session-rename:ended',
  /** `{address}` → SessionInvite[]: a session's invites, in one read, for whoever may share it. */
  sessionInvitesList: 'session-invites:list',
  /** `{address, client, sponsorUid, hours}` → `{invite}`: an agent of the person's own, or of a writer's, invited; no code is answered, the agent joins with its machine's key once its sponsor approved it. */
  sessionInviteMake: 'session-invites:make',
  /** `{address, uid}` → SessionInvite: an invite revoked; the key approved for it gets no token from then on. */
  sessionInviteRevoke: 'session-invites:revoke',
} as const;

/** One of the channels. */
export type IpcChannel = (typeof IPC)[keyof typeof IPC];

// ---------------------------------------------------------------------------
// The shapes
// ---------------------------------------------------------------------------

/** A local runtime running for one folder, as the renderer sees it (no pid, no path). */
export interface LocalRuntimeInfo {
  folder: string;
  folderName: string;
  /** `http://127.0.0.1:<port>`. */
  url: string;
  port: number;
  /** agent-runtimes' version, as `agent --version` said it. */
  version: string;
  /** Where each declared credential came from. */
  credentials: Record<string, CredentialSource>;
}

/** The folders worked in, remembered across launches. */
export interface RememberedFolders {
  /** The last ten, the most recent first. */
  folders: string[];
  /** The last folder worked in, whose runtime starts at launch; null when none. */
  last: string | null;
}

/** What `local-runtime:check-harness` answers: the verdict and the command `setup` would run. */
export interface HarnessCheckResult {
  harness: HarnessFacts;
  check: HarnessCheck;
  /** Which credential source was used, said, or empty when none was found. */
  credentialSaid: string;
}

/** What `sessions:list` answers. */
export interface SessionsListed {
  /** The places in order, Datalayer first, each with its groups or its note. */
  places: PlaceGroup[];
  signedIn: boolean;
  folders: RememberedFolders;
}

/**
 * One open or paused session as Home lists it: agent-runtimes' row
 * (`homeSessionsOf`), with what the web's Sessions table says of it — the
 * application its record names, the agent bound to it, its turns, where it
 * comes from and when it started.
 */
export interface HomeSessionListed extends HomeSession {
  /** The application its record names: an agent's uid, `agent:<spec>` or `team:<team>`; a local runtime's agentspec id. */
  application: string;
  /** The agent bound to it, with its harness (`sessionAgentSaid`): *bills-reviewer*. */
  agentSaid: string;
  /** Its mode, as its row said it: team mode or session mode, fixed since it was created. */
  mode: SessionMode;
  /** The person's turns so far. */
  turns: number;
  /** Cloned or imported, in words (`sessionLineageSaid`); `''` otherwise. */
  lineageSaid: string;
  /** When it started (ISO 8601). */
  startedAt: string;
  /**
   * On this machine, the folder of the runtime of this app that holds it
   * (its row says `held`); `''` when none does — paused, or open in VS Code
   * or a terminal, listed by whichever runtime answered first — and on
   * Datalayer.
   */
  heldIn: string;
}

/** One of the person's agents as Agent Studio lists it: what its sessions and runtimes are named by. */
export interface HomeApp {
  uid: string;
  name: string;
}

/** What Home lists of the person's agents and sessions (`home:agents`). */
export interface AgentsHomeRead {
  signedIn: boolean;
  /** Running first, then changing, then paused (`homeAgentsOf`). */
  agents: HomeAgent[];
  /** Open and paused, most recently active first (`homeSessionsOf`); the page cuts them. */
  sessions: HomeSessionListed[];
  /** The person's agents (`GET /api/runtimes/v1/agents`), read with the runtimes and the sessions. */
  apps: HomeApp[];
  /**
   * Whether the person's agents were read: when not, `apps` is empty for
   * want of a read, not of agents — no session's agent is said theirs nor
   * shared.
   */
  appsRead: boolean;
  /** The agent each runtime runs: its uid → the Operator's Agent uid (`agent_uid`), for an agent's runtime that names one. */
  runtimeApps: Record<string, string>;
  /** A list that could not be read, a sentence each. */
  problems: string[];
  /** What the action did, or why it was refused; `''` for nothing. */
  said: string;
}

/** The verbs the main process does for a row: opening and a new session are the renderer's. */
export const AGENTS_HOME_VERBS = ['pause', 'resume', 'remove'] as const;

/** A row's verb: an agent by its runtime's uid, a session by its key. */
export type AgentsHomeAct =
  | { target: 'agent'; uid: string; action: (typeof AGENTS_HOME_VERBS)[number] }
  | {
      target: 'session';
      key: string;
      action: (typeof AGENTS_HOME_VERBS)[number];
    };

/** A decks server running for one folder, as the renderer sees it (no pid, no path). */
export interface DecksServerInfo {
  folder: string;
  folderName: string;
  /** `http://127.0.0.1:<port>`: the page's origin, the one its MCP server answers. */
  origin: string;
  /** datalayer_decks' version. */
  version: string;
  mcpServer: DecksMcpServer;
  /** The deck opened, when one was. */
  deckId?: string;
  /** Where its decks are kept, when it is not the person's own store: the folder of a `.deck` file opened with it. */
  store?: string;
}

/** A file of one of the three kinds, read as text. */
export interface LocalFile {
  path: string;
  name: string;
  kind: FileKind;
  text: string;
  /** When the file was last written, as the file system says it: what a save is checked against. */
  mtimeMs: number;
}

/** A save asked by the page. */
export interface FileSave {
  path: string;
  text: string;
  /**
   * The file's `mtimeMs` when the page last read or wrote it: the save is
   * refused when the disk says otherwise. Null writes whatever is there (a
   * new place, or the person chose to keep their changes).
   */
  mtimeMs: number | null;
}

/** What a save came to. */
export type FileSaveResult =
  { saved: true; mtimeMs: number } | { saved: false; why: SaveRefusal };

/** A file renamed: where it is now, and what the disk says of it. */
export interface FileRenamed {
  path: string;
  name: string;
  mtimeMs: number;
  /**
   * What the disk said of the file just before it was moved: another time
   * than the one a page read the file at means another program wrote the
   * file since, and the page does not hold what was renamed.
   */
  mtimeMsBefore: number;
}

/** A file shown changed on disk (`mtimeMs`), or is gone (null). */
export interface FileChanged {
  path: string;
  mtimeMs: number | null;
}

/** A pending approval of either place, as the banner and the OS say it. */
export interface PendingApproval {
  place: SessionPlace;
  id: string;
  toolName: string;
  args: Record<string, unknown>;
  agentId: string;
  requestedAt: string;
  /** The application asking, in words: the deployment's name, or *The native agent in <folder>*. */
  app: string;
}

/** A decision on an approval, from the renderer. */
export interface ApprovalDecision {
  place: SessionPlace;
  id: string;
  decision: 'approve' | 'reject';
  note?: string;
}

/** What a decision came to, in a sentence (done, answered elsewhere, gone, refused). */
export interface ApprovalDecided {
  said: string;
}

/** What `attention:focus` carries: a session to open, or an approval to show whole in its chat. */
export type AttentionFocus =
  | { uid: string; approval?: undefined }
  | { uid?: undefined; approval: PendingApproval };

/** A folder picked. */
export interface FolderPicked {
  folder: string;
  folderName: string;
}

/** A file written where the person chose. */
export interface FileSaved {
  path: string;
}

/** A file read as text. */
export interface FileOpened {
  name: string;
  path: string;
  text: string;
}

// ---------------------------------------------------------------------------
// The readers at the boundary
// ---------------------------------------------------------------------------

const record = (value: unknown, channel: string): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(
      `${channel} takes an object, not ${JSON.stringify(value)}.`
    );
  }
  return value as Record<string, unknown>;
};

const text = (
  value: Record<string, unknown>,
  name: string,
  channel: string
): string => {
  const read = value[name];
  if (typeof read !== 'string' || !read.trim()) {
    throw new Error(`${channel} takes ${name} as a non-empty string.`);
  }
  return read;
};

const optionalText = (
  value: Record<string, unknown>,
  name: string,
  channel: string
): string | undefined => {
  const read = value[name];
  if (read === undefined || read === null) {
    return undefined;
  }
  if (typeof read !== 'string') {
    throw new Error(`${channel} takes ${name} as a string when given.`);
  }
  return read;
};

/** `local-runtime:start {folder}`: the folder, required. */
export function readFolder(value: unknown, channel: string): string {
  return text(record(value, channel), 'folder', channel);
}

/** `local-runtime:stop {folder?}`, `local-runtime:harnesses {folder?}`: the folder when named. */
export function readOptionalFolder(
  value: unknown,
  channel: string
): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  return optionalText(record(value, channel), 'folder', channel);
}

/** `local-runtime:check-harness {harness}`. */
export function readHarness(value: unknown): string {
  return text(
    record(value, IPC.localRuntimeCheckHarness),
    'harness',
    IPC.localRuntimeCheckHarness
  );
}

/** A credential's name: upper-case, as the harness specs declare them. */
export const CREDENTIAL_NAME = /^[A-Z][A-Z0-9_]*$/;

/** `credentials:set {name, value}`: the value may be empty (forgets it), never anything but a string. */
export function readCredential(value: unknown): {
  name: string;
  value: string;
} {
  const given = record(value, IPC.credentialsSet);
  const name = text(given, 'name', IPC.credentialsSet);
  if (!CREDENTIAL_NAME.test(name)) {
    throw new Error(
      `${IPC.credentialsSet} takes a credential's name as the harness declares it (ANTHROPIC_API_KEY), not ${JSON.stringify(name)}.`
    );
  }
  const read = given.value;
  if (typeof read !== 'string') {
    throw new Error(`${IPC.credentialsSet} takes value as a string.`);
  }
  return { name, value: read };
}

/** `credentials:has {name}`. */
export function readCredentialName(value: unknown): string {
  const name = text(
    record(value, IPC.credentialsHas),
    'name',
    IPC.credentialsHas
  );
  if (!CREDENTIAL_NAME.test(name)) {
    throw new Error(
      `${IPC.credentialsHas} takes a credential's name as the harness declares it, not ${JSON.stringify(name)}.`
    );
  }
  return name;
}

const SESSION_STATES = ['open', 'paused', 'ended', ''] as const;
const PLACE_KINDS = ['datalayer', 'local', ''] as const;

/** `sessions:list {filter?}`: nothing narrowed when absent. */
export function readFilter(value: unknown): SessionFilter {
  if (value === undefined || value === null) {
    return { app: '', state: '', name: '', place: '' };
  }
  const given = record(value, IPC.sessionsList);
  const filter =
    given.filter === undefined ? given : record(given.filter, IPC.sessionsList);
  const app = optionalText(filter, 'app', IPC.sessionsList) ?? '';
  const name = optionalText(filter, 'name', IPC.sessionsList) ?? '';
  const state = optionalText(filter, 'state', IPC.sessionsList) ?? '';
  const place = optionalText(filter, 'place', IPC.sessionsList) ?? '';
  if (!(SESSION_STATES as readonly string[]).includes(state)) {
    throw new Error(
      `${IPC.sessionsList} narrows to a state of open, paused or ended, not ${JSON.stringify(state)}.`
    );
  }
  if (!(PLACE_KINDS as readonly string[]).includes(place)) {
    throw new Error(
      `${IPC.sessionsList} narrows to a place of datalayer or local, not ${JSON.stringify(place)}.`
    );
  }
  return {
    app,
    name,
    state: state as SessionFilter['state'],
    place: place as SessionFilter['place'],
  };
}

/** A place as it travels: `{kind: 'datalayer'}` or `{kind: 'local', folder, folderName, url}`. */
export function readPlace(value: unknown, channel: string): SessionPlace {
  const given = record(value, channel);
  if (given.kind === 'datalayer') {
    return { kind: 'datalayer' };
  }
  if (given.kind === 'local') {
    const url = text(given, 'url', channel);
    if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(url)) {
      throw new Error(
        `${channel} takes a local place's url as http://127.0.0.1:<port>, not ${JSON.stringify(url)}.`
      );
    }
    return {
      kind: 'local',
      folder: text(given, 'folder', channel),
      folderName: text(given, 'folderName', channel),
      url,
    };
  }
  throw new Error(
    `${channel} takes a place of kind datalayer or local, not ${JSON.stringify(given.kind)}.`
  );
}

/** `approvals:decide {place, id, decision, note?}`. */
export function readDecision(value: unknown): ApprovalDecision {
  const given = record(value, IPC.approvalsDecide);
  const decision = text(given, 'decision', IPC.approvalsDecide);
  if (decision !== 'approve' && decision !== 'reject') {
    throw new Error(
      `${IPC.approvalsDecide} takes a decision of approve or reject, not ${JSON.stringify(decision)}.`
    );
  }
  const note = optionalText(given, 'note', IPC.approvalsDecide);
  return {
    place: readPlace(given.place, IPC.approvalsDecide),
    id: text(given, 'id', IPC.approvalsDecide),
    decision,
    ...(note ? { note } : {}),
  };
}

/** `dialog:save {name, text}`. */
export function readSave(value: unknown): { name: string; text: string } {
  const given = record(value, IPC.dialogSave);
  const name = text(given, 'name', IPC.dialogSave);
  if (/[\\/]/.test(name)) {
    throw new Error(
      `${IPC.dialogSave} takes a file name, not a path: ${JSON.stringify(name)}.`
    );
  }
  if (typeof given.text !== 'string') {
    throw new Error(`${IPC.dialogSave} takes text as a string.`);
  }
  return { name, text: given.text };
}

/** `dialog:open-file {accept}`: the extensions accepted, without dots. */
export function readOpenFile(value: unknown): { accept: string[] } {
  const given = record(value, IPC.dialogOpenFile);
  const accept = given.accept;
  if (
    !Array.isArray(accept) ||
    accept.length === 0 ||
    !accept.every(
      item => typeof item === 'string' && /^[A-Za-z0-9.]+$/.test(item)
    )
  ) {
    throw new Error(
      `${IPC.dialogOpenFile} takes accept as a list of extensions, such as ["jsonl"].`
    );
  }
  return { accept: accept.map(item => item.replace(/^\./, '')) };
}

/** `shell:reveal {path}`: an absolute path. */
export function readRevealPath(value: unknown): string {
  const path = text(record(value, IPC.shellReveal), 'path', IPC.shellReveal);
  if (!(path.startsWith('/') || /^[A-Za-z]:[\\/]/.test(path))) {
    throw new Error(
      `${IPC.shellReveal} takes an absolute path, not ${JSON.stringify(path)}.`
    );
  }
  return path;
}

/** `apps:app {uid}`: an agent's uid. */
export function readAppUid(value: unknown): string {
  const uid = text(record(value, IPC.appsApp), 'uid', IPC.appsApp);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
    throw new Error(
      `${IPC.appsApp} takes an agent's uid, not ${JSON.stringify(uid)}.`
    );
  }
  return uid;
}

/** `apps:deployment-state {uid, version, state}`: one exact version, live or paused. */
export function readDeploymentStateChange(
  value: unknown
): DeploymentStateChange {
  const channel = IPC.appsDeploymentState;
  const given = record(value, channel);
  const uid = text(given, 'uid', channel);
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
    throw new Error(
      `${channel} takes a deployment's uid, not ${JSON.stringify(uid)}.`
    );
  }
  const version = given.version;
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    throw new Error(
      `${channel} changes one exact version, not ${JSON.stringify(version)}.`
    );
  }
  const state = given.state;
  if (state !== 'live' && state !== 'paused') {
    throw new Error(
      `${channel} sets a state of live or paused, not ${JSON.stringify(state)}.`
    );
  }
  return { uid, version, state };
}

/** `attention:front {uid}`: the session in front, or null for none. */
export function readFront(value: unknown): string | null {
  const given = record(value, IPC.attentionFront);
  if (given.uid === null || given.uid === undefined) {
    return null;
  }
  return text(given, 'uid', IPC.attentionFront);
}

const UID = /^[A-Za-z0-9_.:-]{1,128}$/;

/** `{<name>}`: a uid of Agent Ready's or Agent Server's (a website, an audit, a hold). */
export function readProductUid(
  value: unknown,
  channel: string,
  name = 'uid'
): string {
  const uid = text(record(value, channel), name, channel);
  if (!UID.test(uid)) {
    throw new Error(
      `${channel} takes ${name} as a uid, not ${JSON.stringify(uid)}.`
    );
  }
  return uid;
}

/** `ready:add-site {url}`, `ready:local-audit {url}`: a website's address, as an audit takes it. */
export function readAuditAddress(value: unknown, channel: string): string {
  return auditAddressOf(text(record(value, channel), 'url', channel));
}

/** `server:add-site {origin}`: a website's `https` origin. */
export function readSiteOrigin(value: unknown): string {
  return siteOriginOf(
    text(record(value, IPC.serverAddSite), 'origin', IPC.serverAddSite)
  );
}

/** `server:set-permission {level, subject, tool, decision}`. */
export function readPermissionChange(value: unknown): PermissionChange {
  const channel = IPC.serverSetPermission;
  const given = record(value, channel);
  const decision = text(given, 'decision', channel);
  if (!(DECISION_CHOICES as readonly string[]).includes(decision)) {
    throw new Error(
      `${channel} takes a decision of allow, ask, deny or inherit, not ${JSON.stringify(decision)}.`
    );
  }
  const level = text(given, 'level', channel);
  if (!(SHIELD_LEVELS as readonly string[]).includes(level)) {
    throw new Error(
      `${channel} takes a level of personal, team or organization, not ${JSON.stringify(level)}.`
    );
  }
  return {
    level: level as ShieldLevel,
    subject: text(given, 'subject', channel),
    tool: text(given, 'tool', channel),
    decision: decision as ToolDecisionChoice,
  };
}

/** `server:resolve {id, outcome, note?}`. */
export function readHoldResolution(value: unknown): HoldResolution {
  const channel = IPC.serverResolve;
  const given = record(value, channel);
  const outcome = text(given, 'outcome', channel);
  if (outcome !== 'allow' && outcome !== 'deny') {
    throw new Error(
      `${channel} takes an outcome of allow or deny, not ${JSON.stringify(outcome)}.`
    );
  }
  const note = optionalText(given, 'note', channel);
  return {
    id: readProductUid(given, channel, 'id'),
    outcome,
    ...(note ? { note } : {}),
  };
}

/** `settings:set-switch {name, on}`: one of the switches the page turns. */
export function readSettingSwitch(value: unknown): {
  name: SettingSwitch;
  on: boolean;
} {
  const channel = IPC.settingsSetSwitch;
  const name = record(value, channel).name;
  if (!SETTING_SWITCHES.includes(name as SettingSwitch)) {
    throw new Error(
      `${channel} takes name as one of ${SETTING_SWITCHES.join(', ')}.`
    );
  }
  return { name: name as SettingSwitch, on: readSwitch(value, channel) };
}

/** `settings:set-agent-path {path}`: a path, or empty to let the app find `agent`. */
export function readAgentPath(value: unknown): string {
  const path = record(value, IPC.settingsSetAgentPath).path;
  if (typeof path !== 'string') {
    throw new Error(`${IPC.settingsSetAgentPath} takes path as a string.`);
  }
  return path.trim();
}

/** `account:rename {firstName, lastName}`. */
export function readProfileNames(value: unknown): ProfileNames {
  const read = record(value, IPC.accountRename);
  return {
    firstName: text(read, 'firstName', IPC.accountRename),
    lastName: text(read, 'lastName', IPC.accountRename),
  };
}

/** `settings:set-approval-notifications {on}`. */
export function readSwitch(value: unknown, channel: string): boolean {
  const on = record(value, channel).on;
  if (typeof on !== 'boolean') {
    throw new Error(`${channel} takes on as true or false.`);
  }
  return on;
}

/** `home:agents-act {target, uid | key, action}`: a pause, a resume or a removal of one row. */
export function readAgentsHomeAct(value: unknown): AgentsHomeAct {
  const channel = IPC.homeAgentsAct;
  const read = record(value, channel);
  const action = read.action;
  if (!(AGENTS_HOME_VERBS as readonly unknown[]).includes(action)) {
    throw new Error(
      `${channel} takes action as one of ${AGENTS_HOME_VERBS.join(', ')}, not ${JSON.stringify(action)}.`
    );
  }
  const verb = action as AgentsHomeAct['action'];
  if (read.target === 'agent') {
    return { target: 'agent', uid: text(read, 'uid', channel), action: verb };
  }
  if (read.target === 'session') {
    return { target: 'session', key: text(read, 'key', channel), action: verb };
  }
  throw new Error(
    `${channel} takes target as agent or session, not ${JSON.stringify(read.target)}.`
  );
}

/** `decks:open {folder, deckId?}`. */
export function readDecksOpen(value: unknown): {
  folder: string;
  deckId?: string;
} {
  const read = record(value, IPC.decksOpen);
  const deckId = optionalText(read, 'deckId', IPC.decksOpen);
  return {
    folder: text(read, 'folder', IPC.decksOpen),
    ...(deckId ? { deckId } : {}),
  };
}

/** `decks:new {folder, title}`: the title needs a letter or a digit to name the deck. */
export function readDecksNew(value: unknown): {
  folder: string;
  title: string;
} {
  const read = record(value, IPC.decksNew);
  const title = text(read, 'title', IPC.decksNew).trim();
  if (!/[a-z0-9]/i.test(title)) {
    throw new Error(
      `${IPC.decksNew} takes a title with a letter or a digit to name the deck.`
    );
  }
  return { folder: text(read, 'folder', IPC.decksNew), title };
}

/** An absolute path, as the OS writes one. */
const absolute = (path: string): boolean =>
  path.startsWith('/') ||
  /^[A-Za-z]:[\\/]/.test(path) ||
  path.startsWith('\\\\');

/** `jupyter:ensure {folder?}`: the folder is absolute when given. */
export function readLocalJupyterEnsure(value: unknown): { folder?: string } {
  const read = record(value, IPC.localJupyterEnsure);
  const folder = optionalText(read, 'folder', IPC.localJupyterEnsure);
  if (!folder) {
    return {};
  }
  if (!absolute(folder)) {
    throw new Error(
      `${IPC.localJupyterEnsure} takes an absolute folder, not ${JSON.stringify(folder)}.`
    );
  }
  return { folder };
}

/**
 * A file's path, read at the boundary: absolute, and of one of the three
 * kinds (`.deck`, `.cells`, `.docs`). A retired extension (`.dlex`,
 * `.lexical`) or another one is refused in the sentence the person reads.
 */
export function readFilePath(value: unknown, channel: string): string {
  const path = text(record(value, channel), 'path', channel);
  if (!absolute(path)) {
    throw new Error(
      `${channel} takes an absolute path, not ${JSON.stringify(path)}.`
    );
  }
  if (!fileKindOf(path)) {
    throw new Error(fileRefusalOf(path));
  }
  return path;
}

const readKind = (value: unknown, channel: string): FileKind => {
  if (!FILE_KINDS.includes(value as FileKind)) {
    throw new Error(
      `${channel} takes kind as one of ${FILE_KINDS.join(', ')}, not ${JSON.stringify(value)}.`
    );
  }
  return value as FileKind;
};

/** `files:pick {kind?}`: one kind, or the three. */
export function readFilesPick(value: unknown): { kind?: FileKind } {
  if (value === undefined || value === null) {
    return {};
  }
  const given = record(value, IPC.filesPick);
  return given.kind === undefined || given.kind === null
    ? {}
    : { kind: readKind(given.kind, IPC.filesPick) };
}

/** `files:create {kind, name, text}`: the name a file name of that kind, never a path. */
export function readFilesCreate(value: unknown): {
  kind: FileKind;
  name: string;
  text: string;
} {
  const given = record(value, IPC.filesCreate);
  const kind = readKind(given.kind, IPC.filesCreate);
  const name = text(given, 'name', IPC.filesCreate);
  if (fileNameOf(name) !== name) {
    throw new Error(
      `${IPC.filesCreate} takes a file name, not a path: ${JSON.stringify(name)}.`
    );
  }
  if (fileKindOf(name) !== kind) {
    throw new Error(
      `${IPC.filesCreate} takes a name of the kind asked (${kind}), not ${JSON.stringify(name)}.`
    );
  }
  if (typeof given.text !== 'string') {
    throw new Error(`${IPC.filesCreate} takes text as a string.`);
  }
  return { kind, name, text: given.text };
}

/** `files:rename {path, name}`: the new name a file name of the file's own kind, never a path. */
export function readFilesRename(value: unknown): {
  path: string;
  name: string;
} {
  const given = record(value, IPC.filesRename);
  const path = readFilePath(given, IPC.filesRename);
  const name = text(given, 'name', IPC.filesRename);
  if (fileNameOf(name) !== name) {
    throw new Error(
      `${IPC.filesRename} takes a file name, not a path: ${JSON.stringify(name)}.`
    );
  }
  if (fileKindOf(name) !== fileKindOf(path)) {
    throw new Error(
      `${IPC.filesRename} keeps the file's kind (${fileKindOf(path)}): ${JSON.stringify(name)} is not of it.`
    );
  }
  return { path, name };
}

/** `files:save {path, text, mtimeMs}`: the time the page read the file at, or null to write whatever is there. */
export function readFileSave(value: unknown): FileSave {
  const given = record(value, IPC.filesSave);
  const path = readFilePath(given, IPC.filesSave);
  if (typeof given.text !== 'string') {
    throw new Error(`${IPC.filesSave} takes text as a string.`);
  }
  const mtimeMs = given.mtimeMs;
  if (
    mtimeMs !== null &&
    !(typeof mtimeMs === 'number' && Number.isFinite(mtimeMs))
  ) {
    throw new Error(
      `${IPC.filesSave} takes mtimeMs as the time the file was read at, or null.`
    );
  }
  return { path, text: given.text, mtimeMs };
}

/** `files:unsaved {names}`: the names of the files with unsaved changes. */
export function readFilesUnsaved(value: unknown): string[] {
  const names = record(value, IPC.filesUnsaved).names;
  if (
    !Array.isArray(names) ||
    !names.every(name => typeof name === 'string' && name.length > 0)
  ) {
    throw new Error(`${IPC.filesUnsaved} takes names as a list of file names.`);
  }
  return names as string[];
}

/** `files:saved-all {ok}`. */
export function readFilesSavedAll(value: unknown): boolean {
  const ok = record(value, IPC.filesSavedAll).ok;
  if (typeof ok !== 'boolean') {
    throw new Error(`${IPC.filesSavedAll} takes ok as true or false.`);
  }
  return ok;
}

const readSpaceFileKind = (value: unknown, channel: string): SpaceFileKind => {
  if (!SPACE_FILE_KINDS.includes(value as SpaceFileKind)) {
    throw new Error(
      `${channel} takes kind as one of ${SPACE_FILE_KINDS.join(', ')}, not ${JSON.stringify(value)}.`
    );
  }
  return value as SpaceFileKind;
};

/** `space-files:list {spaceUid}`. */
export function readSpaceUid(value: unknown): string {
  return text(
    record(value, IPC.spaceFilesList),
    'spaceUid',
    IPC.spaceFilesList
  );
}

/** `space-files:read {kind, uid}`. */
export function readSpaceFileRead(value: unknown): {
  kind: SpaceFileKind;
  uid: string;
} {
  const given = record(value, IPC.spaceFilesRead);
  return {
    kind: readSpaceFileKind(given.kind, IPC.spaceFilesRead),
    uid: text(given, 'uid', IPC.spaceFilesRead),
  };
}

/** `space-files:create {kind, spaceUid, name, description, workbook?}`: a spreadsheet with its first workbook. */
export function readSpaceFileCreate(value: unknown): SpaceFileCreate {
  const channel = IPC.spaceFilesCreate;
  const given = record(value, channel);
  const kind = readSpaceFileKind(given.kind, channel);
  const workbook = optionalText(given, 'workbook', channel);
  if (kind === 'spreadsheet' && !workbook) {
    throw new Error(`${channel} takes a spreadsheet's workbook, as JSON.`);
  }
  return {
    kind,
    spaceUid: text(given, 'spaceUid', channel),
    name: text(given, 'name', channel),
    description: optionalText(given, 'description', channel) ?? '',
    ...(kind === 'spreadsheet' && workbook ? { workbook } : {}),
  };
}

/** `space-files:save {kind, uid, text}`. */
export function readSpaceFileSave(value: unknown): SpaceFileSave {
  const channel = IPC.spaceFilesSave;
  const given = record(value, channel);
  return {
    kind: readSpaceFileKind(given.kind, channel),
    uid: text(given, 'uid', channel),
    text: text(given, 'text', channel),
  };
}

/** `space-files:rename {kind, uid, name, description}`. */
export function readSpaceFileRename(value: unknown): SpaceFileRename {
  const channel = IPC.spaceFilesRename;
  const given = record(value, channel);
  return {
    kind: readSpaceFileKind(given.kind, channel),
    uid: text(given, 'uid', channel),
    name: text(given, 'name', channel),
    description: optionalText(given, 'description', channel) ?? '',
  };
}

/** `item-room:door {kind, uid}`: the kind and the uid of a space's artifact. */
export function readItemRoomDoor(value: unknown): {
  kind: ItemRoomKind;
  uid: string;
} {
  const channel = IPC.itemRoomDoor;
  const kind = text(record(value, channel), 'kind', channel);
  if (!isItemRoomKind(kind)) {
    throw new Error(
      `${channel} takes kind as one of ${ITEM_ROOM_KINDS.join(', ')}, not ${JSON.stringify(kind)}.`
    );
  }
  return { kind, uid: readProductUid(value, channel) };
}

/** `session-sharing:read {address}`: a session's address, `<AGENT_ULID>:<SESSION_ULID>`. */
export function readSessionSharingAddress(value: unknown): string {
  const channel = IPC.sessionSharingRead;
  const address = text(record(value, channel), 'address', channel);
  if (!isSessionAddress(address)) {
    throw new Error(
      `${channel} takes address as <AGENT_ULID>:<SESSION_ULID>, not ${JSON.stringify(address)}.`
    );
  }
  return address;
}

/** `session-info:read {address}`: a session's address. */
export function readSessionInfoAddress(value: unknown): string {
  const channel = IPC.sessionInfoRead;
  const address = text(record(value, channel), 'address', channel);
  if (!isSessionAddress(address)) {
    throw new Error(
      `${channel} takes address as <AGENT_ULID>:<SESSION_ULID>, not ${JSON.stringify(address)}.`
    );
  }
  return address;
}

/** `session-rename:ended {address, name}`: a session's address and its new name. */
export function readSessionRename(value: unknown): {
  address: string;
  name: string;
} {
  const channel = IPC.sessionRenameEnded;
  const given = record(value, channel);
  const address = text(given, 'address', channel);
  if (!isSessionAddress(address)) {
    throw new Error(
      `${channel} takes address as <AGENT_ULID>:<SESSION_ULID>, not ${JSON.stringify(address)}.`
    );
  }
  return { address, name: text(given, 'name', channel) };
}

/** A session's address in what a `session-invites:*` channel is given. */
function inviteAddress(
  given: Record<string, unknown>,
  channel: string
): string {
  const address = text(given, 'address', channel);
  if (!isSessionAddress(address)) {
    throw new Error(
      `${channel} takes address as <AGENT_ULID>:<SESSION_ULID>, not ${JSON.stringify(address)}.`
    );
  }
  return address;
}

/** `session-invites:list {address}`: a session's address. */
export function readSessionInvitesAddress(value: unknown): string {
  const channel = IPC.sessionInvitesList;
  return inviteAddress(record(value, channel), channel);
}

/** `session-invites:make {address, client, sponsorUid, hours}`: whose agent is invited into which session, and for how long. */
export function readSessionInviteMake(value: unknown): {
  address: string;
  client: string;
  sponsorUid: string;
  hours: number;
} {
  const channel = IPC.sessionInviteMake;
  const given = record(value, channel);
  const hours = given.hours;
  if (typeof hours !== 'number' || !Number.isFinite(hours) || hours <= 0) {
    throw new Error(
      `${channel} takes hours as a number above 0, not ${JSON.stringify(hours)}.`
    );
  }
  return {
    address: inviteAddress(given, channel),
    client: text(given, 'client', channel),
    sponsorUid: typeof given.sponsorUid === 'string' ? given.sponsorUid : '',
    hours,
  };
}

/** `session-invites:revoke {address, uid}`: the session's address and the invite's ULID. */
export function readSessionInviteRevoke(value: unknown): {
  address: string;
  uid: string;
} {
  const channel = IPC.sessionInviteRevoke;
  const given = record(value, channel);
  return {
    address: inviteAddress(given, channel),
    uid: text(given, 'uid', channel),
  };
}

/** `session-sharing:save {address, sharing}`: the address and whom it is shared with, at each level. */
export function readSessionSharingSave(value: unknown): {
  address: string;
  sharing: SessionSharing;
} {
  const channel = IPC.sessionSharingSave;
  const given = record(value, channel);
  const address = text(given, 'address', channel);
  if (!isSessionAddress(address)) {
    throw new Error(
      `${channel} takes address as <AGENT_ULID>:<SESSION_ULID>, not ${JSON.stringify(address)}.`
    );
  }
  const access = record(record(given.sharing, channel).access, channel);
  return { address, sharing: sessionSharingOf({ access }) };
}

/** `sharing:services` and `sharing:closed` `{kind, uid}`: the item the Share panel shows. */
export function readSharedItem(value: unknown, channel: string): SharedItem {
  const kind = text(record(value, channel), 'kind', channel);
  if (!isSharedKind(kind)) {
    throw new Error(
      `${channel} takes kind as one of ${SHARED_KINDS.join(', ')}, not ${JSON.stringify(kind)}.`
    );
  }
  return { kind, uid: readProductUid(value, channel) };
}
