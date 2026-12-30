/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the preload exposes as `window.desktopAPI`: the sessions contract
 * (`ipc.types.ts`) as the renderer calls it — each channel a
 * typed function, each event a subscription that returns its own removal.
 * The channels, their shapes and the readers at the boundary are the
 * contract's; this is the renderer's handle on them.
 *
 * @module types/desktopApi
 */

import type {
  ReadyAudit,
  ReadyAuditSummary,
  ReadySite,
} from '@datalayer/agent-ready/client';
import type {
  ServerTraffic,
  ShieldHold,
  ShieldToolInventory,
  ShieldToolPermissionChange,
  ShieldToolPermissions,
  Site,
} from '@datalayer/agent-server/client';
import type { HoldResolution, PermissionChange } from '../server';
import type { HarnessFacts } from '@datalayer/agent-runtimes/lib/portable/localRuntime';
import type { LocalJupyterInfo } from '../kernelSources';
import type { ItemRoomDoorAnswer, ItemRoomKind } from '../documentRoom';
import type { SharedItem, SharingServices } from '../sharing';
import type { SessionInvite } from '@datalayer/agent-runtimes/lib/portable/teamMentions';
import type { SessionSharing, SessionSharingRead } from '../sessionSharing';
import type {
  SessionFilter,
  SessionPlace,
} from '@datalayer/agent-runtimes/lib/portable/sessionList';
import type {
  AgentsHomeAct,
  AgentsHomeRead,
  ApprovalDecided,
  DecksServerInfo,
  FileChanged,
  FileKind,
  FileRenamed,
  FileSave,
  FileSaveResult,
  LocalFile,
  RecentFile,
  SpaceFile,
  SpaceFileCreate,
  SpaceFileKind,
  SpaceFileRename,
  SpaceFileSave,
  ApprovalDecision,
  FileOpened,
  FileSaved,
  FolderPicked,
  HarnessCheckResult,
  LocalRuntimeInfo,
  PendingApproval,
  RememberedFolders,
  SessionsListed,
  AppDocument,
  AppsListed,
  AppDeployment,
  DeploymentStateChange,
} from './ipc.types';

import type {
  AgentFound,
  DesktopSettings,
  Identity,
  Profile,
  ProfileNames,
  SettingSwitch,
} from '../account';

/** A subscription's removal. */
export type Unsubscribe = () => void;

export interface DesktopAPI {
  sessions: {
    /** `sessions:list {filter?}`: the two places merged. */
    list: (filter?: SessionFilter) => Promise<SessionsListed>;
    /** `sessions:changed`: something changed that the list should show again. */
    onChanged: (callback: () => void) => Unsubscribe;
  };
  localRuntime: {
    /** `local-runtime:start {folder}`: the folder's runtime, started when it is not running. */
    start: (folder: string) => Promise<LocalRuntimeInfo>;
    /** `local-runtime:stop {folder?}`: that folder's runtime, or every runtime. */
    stop: (folder?: string) => Promise<void>;
    /** `local-runtime:list`: the runtimes running now. */
    list: () => Promise<LocalRuntimeInfo[]>;
    /** `local-runtime:folders`: the last ten folders worked in, the last one first. */
    folders: () => Promise<RememberedFolders>;
    /** `local-runtime:harnesses {folder?}`: the catalogue from a running runtime. */
    harnesses: (folder?: string) => Promise<HarnessFacts[]>;
    /** `local-runtime:check-harness {harness}`: what the machine has for it. */
    checkHarness: (harness: string) => Promise<HarnessCheckResult>;
    /** `local-runtime:changed`: a local runtime started or stopped. */
    onChanged: (callback: () => void) => Unsubscribe;
  };
  credentials: {
    /** `credentials:set {name, value}`: kept in the app's keychain; an empty value forgets it. */
    set: (name: string, value: string) => Promise<void>;
    /** `credentials:has {name}`: whether the keychain holds it, never the value. */
    has: (name: string) => Promise<boolean>;
  };
  approvals: {
    /** `approvals:pending`: what waits for the person, both places. */
    pending: () => Promise<PendingApproval[]>;
    /** `approvals:decide`: the decision sent to the place's one way. */
    decide: (decision: ApprovalDecision) => Promise<ApprovalDecided>;
    /** `approvals:changed`: the pending list changed; the payload is the new list. */
    onChanged: (callback: (pending: PendingApproval[]) => void) => Unsubscribe;
  };
  dialog: {
    /** `dialog:open-folder`: the OS folder picker; null when declined. */
    openFolder: () => Promise<FolderPicked | null>;
    /** `dialog:save {name, text}`: the OS save dialog, the text written; null when declined. */
    save: (name: string, text: string) => Promise<FileSaved | null>;
    /** `dialog:open-file {accept}`: the OS open dialog, the file read as text; null when declined. */
    openFile: (accept: string[]) => Promise<FileOpened | null>;
  };
  shell: {
    /** `shell:reveal {path}`: the file or folder shown in the OS's file browser. */
    reveal: (path: string) => Promise<void>;
    /** `shell:landing`: the landing's origin, where what the app does not offer is opened. */
    landing: () => Promise<string>;
    /** `shell:open`: the tray or a notification was clicked; the app goes to that place. */
    onOpen: (callback: (place: string) => void) => Unsubscribe;
  };
  ready: {
    /** `ready:sites`: the person's websites, each with its newest audit. */
    sites: () => Promise<ReadySite[]>;
    /** `ready:add-site {url}`: a website added to the person's own. */
    addSite: (url: string) => Promise<ReadySite>;
    /** `ready:start-audit {siteUid}`: an audit started on Datalayer. */
    startAudit: (siteUid: string) => Promise<ReadyAuditSummary>;
    /** `ready:audits {siteUid}`: a website's audits, newest first. */
    audits: (siteUid: string) => Promise<ReadyAuditSummary[]>;
    /** `ready:audit {uid}`: one audit in full. */
    audit: (uid: string) => Promise<ReadyAudit>;
    /** `ready:local-audit {url}`: an audit run on this machine; nothing asked of Datalayer. */
    localAudit: (url: string) => Promise<ReadyAudit>;
  };
  server: {
    /** `server:traffic`: what reached the person's published agents. */
    traffic: () => Promise<ServerTraffic>;
    /** `server:sites`: the person's websites an Agent Server serves. */
    sites: () => Promise<Site[]>;
    /** `server:add-site {origin}`: a website added, with the record that proves its domain. */
    addSite: (origin: string) => Promise<Site>;
    /** `server:check-site {uid}`: its domain checked now. */
    checkSite: (uid: string) => Promise<Site>;
    /** `server:actions`: the actions an agent reaches, with the Shield's decision of each. */
    actions: () => Promise<ShieldToolInventory>;
    /** `server:permissions`: the person's own permissions. */
    permissions: () => Promise<ShieldToolPermissions>;
    /** `server:set-permission`: one action allowed, asked about or denied; `inherit` clears it. */
    setPermission: (
      change: PermissionChange
    ) => Promise<ShieldToolPermissionChange>;
    /** `server:approvals`: the calls that wait for a person. */
    approvals: () => Promise<ShieldHold[]>;
    /** `server:resolve`: a waiting call allowed or denied. */
    resolve: (resolution: HoldResolution) => Promise<void>;
    /** `server:approvals-changed`: the calls waiting changed; the payload is the new list. */
    onApprovalsChanged: (
      callback: (holds: ShieldHold[]) => void
    ) => Unsubscribe;
  };
  settings: {
    /** `settings:approval-notifications`: whether a call that comes to wait is notified. */
    approvalNotifications: () => Promise<boolean>;
    /** `settings:set-approval-notifications {on}`: turns that notification on or off. */
    setApprovalNotifications: (on: boolean) => Promise<void>;
    /** `settings:read`: what the app keeps on this machine. */
    read: () => Promise<DesktopSettings>;
    /** `settings:set-switch {name, on}`: one switch of `settings.json` turned. */
    setSwitch: (name: SettingSwitch, on: boolean) => Promise<void>;
    /** `settings:set-agent-path {path}`: where `agent` is (empty: found by the app); `agent` judged again. */
    setAgentPath: (path: string) => Promise<AgentFound>;
  };
  account: {
    /**
     * `account:identity`: who is signed in, from what the main process
     * holds — their uid, name, handle, email and picture, never their
     * token. No request leaves the app for it.
     */
    identity: () => Promise<Identity>;
    /** `account:profile`: who is signed in, with their organizations and teams. */
    profile: () => Promise<Profile>;
    /** `account:rename {firstName, lastName}`: the name changed at IAM, the person read again. */
    rename: (names: ProfileNames) => Promise<Profile>;
  };
  apps: {
    /** `apps:list`: the person's applications, newest first, and the landing's origin. */
    list: () => Promise<AppsListed>;
    /** `apps:app {uid}`: one application's Appspec, or why it has none. */
    app: (uid: string) => Promise<AppDocument>;
    /** `apps:deployments`: the person's deployments at ai-agents. */
    deployments: () => Promise<AppDeployment[]>;
    /** `apps:deployment-state`: a deployment paused or resumed, for one exact version. */
    setDeploymentState: (
      change: DeploymentStateChange
    ) => Promise<AppDeployment>;
  };
  home: {
    /** `home:agents`: the person's agents and sessions, as Home lists them. */
    agents: () => Promise<AgentsHomeRead>;
    /** `home:agents-act`: a row's pause, resume or removal (confirmed first), then the lists read again. */
    act: (act: AgentsHomeAct) => Promise<AgentsHomeRead>;
  };
  decks: {
    /** `decks:open {folder, deckId?}`: the folder's decks server, started when it is not running; its window on the decks or one deck. */
    open: (folder: string, deckId?: string) => Promise<DecksServerInfo>;
    /** `decks:new {folder, title}`: a starter deck made from the title, opened. */
    create: (folder: string, title: string) => Promise<DecksServerInfo>;
    /** `decks:stop {folder?}`: that folder's decks server, or every one. */
    stop: (folder?: string) => Promise<void>;
    /** `decks:list`: the decks servers running now. */
    list: () => Promise<DecksServerInfo[]>;
    /** `decks:changed`: a decks server started or stopped. */
    onChanged: (callback: () => void) => Unsubscribe;
    /** `decks:open-file {path}`: the decks server of a `.deck` file's folder, that folder as its store; its window on that deck. */
    openFile: (path: string) => Promise<DecksServerInfo>;
  };
  jupyter: {
    /** `jupyter:ensure {folder?}`: the Jupyter server of this machine for a folder, started when it is not running; refused in a sentence when no Python has Jupyter. */
    ensure: (folder?: string) => Promise<LocalJupyterInfo>;
  };
  files: {
    /** `files:open {path}`: a `.deck`, `.cells` or `.docs` file read, remembered as recent, watched. */
    open: (path: string) => Promise<LocalFile>;
    /** `files:read {path}`: a file read and nothing else: not remembered as recent, not watched. */
    read: (path: string) => Promise<LocalFile>;
    /** `files:pick {kind?}`: the OS open dialog; the file opened, or null when declined. */
    pick: (kind?: FileKind) => Promise<LocalFile | null>;
    /** `files:create {kind, name, text}`: the OS save dialog; the new file written and opened, or null when declined. */
    create: (
      kind: FileKind,
      name: string,
      text: string
    ) => Promise<LocalFile | null>;
    /** `files:save`: the text written, unless the file changed on disk since `mtimeMs`. */
    save: (save: FileSave) => Promise<FileSaveResult>;
    /** `files:pick-save-as {path}`: another place for the file, of the same kind; nothing written. */
    pickSaveAs: (path: string) => Promise<{ path: string } | null>;
    /** `files:close {path}`: the file is not shown any more. */
    close: (path: string) => Promise<void>;
    /** `files:recent`: the files opened or saved lately. */
    recent: () => Promise<RecentFile[]>;
    /** `files:forget-recent {path}`: one dropped from the recent files. */
    forgetRecent: (path: string) => Promise<RecentFile[]>;
    /** `files:rename {path, name}`: the file renamed in its folder, its kind kept; refused over another file. */
    rename: (path: string, name: string) => Promise<FileRenamed>;
    /** `files:trash {path}`: the file moved to the OS's trash. */
    trash: (path: string) => Promise<void>;
    /** `files:unsaved {names}`: the files with unsaved changes now. */
    unsaved: (names: string[]) => Promise<void>;
    /** `files:asked`: the paths the OS asked for before the page listened; given once. */
    asked: () => Promise<string[]>;
    /** `files:saved-all {ok}`: the answer to `files:save-all`. */
    savedAll: (ok: boolean) => Promise<void>;
    /** `files:changed`: a file shown changed on disk, or is gone. */
    onChanged: (callback: (change: FileChanged) => void) => Unsubscribe;
    /** `files:open-asked {path}`: the OS asked the app to open a file. */
    onOpenAsked: (callback: (path: string) => void) => Unsubscribe;
    /** `files:save-all`: the window is closing and the person chose to save. */
    onSaveAll: (callback: () => void) => Unsubscribe;
    /** `files:recent-changed`: the recent files changed. */
    onRecentChanged: (callback: () => void) => Unsubscribe;
  };
  spaceFiles: {
    /** `space-files:list {spaceUid}`: the decks and the spreadsheets of a space. */
    list: (spaceUid: string) => Promise<SpaceFile[]>;
    /** `space-files:create`: a deck from the platform's starter, a spreadsheet from its first workbook. */
    create: (creation: SpaceFileCreate) => Promise<SpaceFile>;
    /** `space-files:read {kind, uid}`: a deck's YAML or a workbook's JSON. */
    read: (kind: SpaceFileKind, uid: string) => Promise<string>;
    /** `space-files:save`: the content saved whole; rejects with the platform's sentence when it refuses. */
    save: (save: SpaceFileSave) => Promise<void>;
    /** `space-files:rename`: a deck or a spreadsheet renamed. */
    rename: (rename: SpaceFileRename) => Promise<void>;
  };
  itemRoom: {
    /**
     * `item-room:door {kind, uid}`: the door of the room of a space's
     * document, deck, spreadsheet or notebook, asked by the main process
     * with the token it holds. Answers where the room is, the room's own
     * token and the access, or how the door refused.
     */
    door: (kind: ItemRoomKind, uid: string) => Promise<ItemRoomDoorAnswer>;
  };
  sessionSharing: {
    /**
     * `session-sharing:read {address}`: who a session on Datalayer is for
     * and shared with, and the names of the people it names, read by the
     * main process with the token it holds (two requests at most). Answers
     * how it was refused rather than rejecting.
     */
    read: (address: string) => Promise<SessionSharingRead>;
    /** `session-sharing:save {address, sharing}`: saved whole; rejects with the service's sentence. */
    save: (address: string, sharing: SessionSharing) => Promise<void>;
    /** `session-info:read {address}`: its information as ai-agents answers it, for agent-runtimes' `sessionInfoOf`. */
    info: (address: string) => Promise<unknown>;
    /** `session-rename:ended {address, name}`: an ended session renamed at ai-agents; the name kept. */
    renameEnded: (address: string, name: string) => Promise<string>;
    /** `session-invites:list {address}`: the session's invites, in one read. */
    invites: (address: string) => Promise<SessionInvite[]>;
    /** `session-invites:make {address, client, sponsorUid, hours}`: an invite and its code, said this once; rejects with the service's sentence. */
    invite: (
      address: string,
      made: { client: string; sponsorUid: string; hours: number }
    ) => Promise<{ invite: SessionInvite; code: string }>;
    /** `session-invites:revoke {address, uid}`: the invite, revoked. */
    revokeInvite: (address: string, uid: string) => Promise<SessionInvite>;
  };
  sharing: {
    /**
     * `sharing:services {kind, uid}`: the Share panel opens on an item.
     * Answers Spacer's and IAM's addresses, where the panel keeps the
     * sharing of the item and finds the people to name; from then the
     * main process signs the sharing of that item and of no other.
     * Rejects when nobody is signed in. No request leaves the app for it.
     */
    services: (item: SharedItem) => Promise<SharingServices>;
    /** `sharing:closed {kind, uid}`: the panel of that item closed; its sharing is signed no longer. */
    closed: (item: SharedItem) => Promise<void>;
  };
  attention: {
    /** `attention:front {uid}`: the session the chat shows now, or null — never notified. */
    front: (uid: string | null) => Promise<void>;
    /** `attention:focus {uid}`: a notification or the tray was clicked; the page opens that session. */
    onFocus: (callback: (uid: string) => void) => Unsubscribe;
  };
}

/** The place a session's approvals and verbs name: re-exported for the renderer. */
export type { SessionPlace };
