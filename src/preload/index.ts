/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Preload script providing secure bridge between main and renderer processes.
 * Exposes electronAPI, proxyAPI, and datalayerClient to the renderer via context isolation.
 *
 * @module preload/index
 */

import type { ShieldHold } from '@datalayer/agent-server/client';
import { contextBridge, ipcRenderer } from 'electron';
// import log from 'electron-log/renderer'; // Uncomment when needed for logging

// Import types from SDK - these are compile-time only
import type {
  EnvironmentJSON,
  RuntimeJSON,
  NotebookJSON,
  SpaceJSON,
  LexicalJSON,
  UserJSON,
} from '@datalayer/agent-runtimes/lib/models';
import type {
  MenuAPI,
  MenuRendererState,
  SignInAPI,
  SignInProvider,
} from '../shared/types/shell.types';
import { IPC, type PendingApproval } from '../shared/types/ipc.types';
import type { DesktopAPI } from '../shared/types/desktopApi.types';

/**
 * Electron API for system information and menu actions.
 */
contextBridge.exposeInMainWorld('electronAPI', {
  // Get app version info
  getVersion: () => ipcRenderer.invoke('get-version'),

  // Get environment variables
  getEnv: () => ipcRenderer.invoke('get-env'),

  // Listen for menu actions
  onMenuAction: (callback: (action: string) => void) => {
    ipcRenderer.on('menu-action', (_, action) => callback(action));
  },

  // Remove menu action listener
  removeMenuActionListener: () => {
    ipcRenderer.removeAllListeners('menu-action');
  },

  // Platform info
  platform: process.platform,

  // About dialog methods
  closeAboutWindow: () => ipcRenderer.send('close-about-window'),
  openExternal: (url: string) => ipcRenderer.send('open-external', url),

  // Runtime termination notification
  notifyRuntimeTerminated: (runtimeId: string) =>
    ipcRenderer.invoke('runtime-terminated', { runtimeId }),

  // Auth state change listener
  onAuthStateChanged: (
    callback: (authState: {
      isAuthenticated: boolean;
      user: UserJSON | null;
      token: string | null;
      runUrl: string;
    }) => void
  ) => {
    ipcRenderer.on('auth-state-changed', (_, authState) => callback(authState));
  },

  // Remove auth state change listener
  removeAuthStateListener: () => {
    ipcRenderer.removeAllListeners('auth-state-changed');
  },
});

/**
 * Proxy API for HTTP and WebSocket communication with Jupyter kernels.
 */
contextBridge.exposeInMainWorld('proxyAPI', {
  // HTTP proxy
  httpRequest: (options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
  }) => ipcRenderer.invoke('proxy:http-request', options),

  // WebSocket proxy
  websocketOpen: (options: {
    url: string;
    protocol?: string;
    headers?: Record<string, string>;
    runtimeId?: string;
  }) => ipcRenderer.invoke('proxy:websocket-open', options),

  websocketSend: (options: { id: string; data: unknown }) =>
    ipcRenderer.invoke('proxy:websocket-send', options),

  websocketClose: (options: { id: string; code?: number; reason?: string }) =>
    ipcRenderer.invoke('proxy:websocket-close', options),

  websocketCloseRuntime: (options: { runtimeId: string }) =>
    ipcRenderer.invoke('proxy:websocket-close-runtime', options),

  // Listens for the events of the proxied WebSockets. Returns the stop of
  // this listener alone: each socket has its own, and one that closes
  // leaves the others listening.
  onWebSocketEvent: (
    callback: (event: {
      id: string;
      type: 'open' | 'message' | 'close' | 'error';
      data?: unknown;
      code?: number;
      reason?: string;
      error?: string;
    }) => void
  ) => {
    const listener = (
      _: unknown,
      event: Parameters<typeof callback>[0]
    ): void => callback(event);
    ipcRenderer.on('websocket-event', listener);
    return () => {
      ipcRenderer.removeListener('websocket-event', listener);
    };
  },
});

/**
 * Datalayer API for authentication, runtime management, and notebook operations.
 */
contextBridge.exposeInMainWorld('datalayerClient', {
  // Authentication - SDK only needs token, uses default URLs
  login: (token: string) => ipcRenderer.invoke('datalayer:login', { token }),
  loginWithPassword: (runUrl: string, handle: string, password: string) =>
    ipcRenderer.invoke('datalayer:login-password', {
      runUrl,
      handle,
      password,
    }),

  logout: () => ipcRenderer.invoke('datalayer:logout'),

  // Get current auth state with user data
  getAuthState: () => ipcRenderer.invoke('datalayer:get-auth-state'),

  // API calls
  listEnvironments: () => ipcRenderer.invoke('datalayer:list-environments'),

  createRuntime: (options: {
    environmentName: string;
    type: 'notebook' | 'terminal' | 'job';
    givenName: string;
    minutesLimit: number;
  }) => ipcRenderer.invoke('datalayer:create-runtime', options),

  deleteRuntime: (runtimeId: string) =>
    ipcRenderer.invoke('datalayer:delete-runtime', runtimeId),

  terminateAllRuntimes: () =>
    ipcRenderer.invoke('datalayer:terminate-all-runtimes'),

  getRuntime: (runtimeId: string) =>
    ipcRenderer.invoke('datalayer:get-runtime', runtimeId),

  isRuntimeActive: (runtimeName: string) =>
    ipcRenderer.invoke('datalayer:is-runtime-active', runtimeName),

  listRuntimes: () => ipcRenderer.invoke('datalayer:list-runtimes'),

  // Notebooks
  listNotebooks: () => ipcRenderer.invoke('datalayer:list-notebooks'),

  createNotebook: (spaceId: string, name: string, description?: string) =>
    ipcRenderer.invoke('datalayer:create-notebook', {
      spaceId,
      name,
      description,
    }),

  updateNotebook: (uid: string, name: string, description?: string) =>
    ipcRenderer.invoke('datalayer:update-notebook', {
      uid,
      name,
      description,
    }),

  deleteSpaceItem: (spaceId: string, itemId: string) =>
    ipcRenderer.invoke('datalayer:delete-space-item', {
      spaceId,
      itemId,
    }),

  getMySpaces: () => ipcRenderer.invoke('datalayer:get-my-spaces'),

  getSpaceItems: (spaceId: string) =>
    ipcRenderer.invoke('datalayer:get-space-items', spaceId),

  getContent: (itemId: string) =>
    ipcRenderer.invoke('datalayer:get-content', itemId),

  createLexical: (spaceId: string, name: string, description: string) =>
    ipcRenderer.invoke('datalayer:create-lexical', {
      spaceId,
      name,
      description,
    }),

  updateLexical: (uid: string, name: string, description?: string) =>
    ipcRenderer.invoke('datalayer:update-lexical', {
      uid,
      name,
      description,
    }),

  // Collaboration
  getCollaborationSession: (documentId: string) =>
    ipcRenderer.invoke('datalayer:get-collaboration-session', documentId),

  getCollaborationToken: () =>
    ipcRenderer.invoke('datalayer:get-collaboration-token'),

  // User API
  whoami: () => ipcRenderer.invoke('datalayer:whoami'),

  // Configuration
  getSpacerRunUrl: () => ipcRenderer.invoke('datalayer:get-spacer-run-url'),
});

/**
 * A deployed application's agent: the person's deployments,
 * listed by the main process. No token is handed over: the main process
 * lends it to the requests of the runtimes listed.
 */
contextBridge.exposeInMainWorld('appChatAPI', {
  listDeployments: () => ipcRenderer.invoke('app-chat:list-deployments'),
  userToken: (deploymentUid: string) =>
    ipcRenderer.invoke('app-chat:user-token', deploymentUid),
});

/**
 * Sessions: the contract between the renderer and the main
 * process — the channels of `ipc.types.ts`'s `IPC`, typed for the renderer
 * in `desktopApi.types.ts`. The renderer never holds the token: the main
 * process reads the two places and lends the token where it is needed; a
 * local runtime needs none.
 */
const on = (channel: string, listener: (...args: unknown[]) => void) => {
  const wrapped = (_event: unknown, ...args: unknown[]) => listener(...args);
  ipcRenderer.on(channel, wrapped);
  return () => {
    ipcRenderer.removeListener(channel, wrapped);
  };
};

const desktopAPI: DesktopAPI = {
  sessions: {
    list: filter =>
      ipcRenderer.invoke(IPC.sessionsList, filter ? { filter } : undefined),
    onChanged: callback => on(IPC.sessionsChanged, () => callback()),
  },
  localRuntime: {
    start: folder => ipcRenderer.invoke(IPC.localRuntimeStart, { folder }),
    stop: folder =>
      ipcRenderer.invoke(IPC.localRuntimeStop, folder ? { folder } : {}),
    list: () => ipcRenderer.invoke(IPC.localRuntimeList),
    folders: () => ipcRenderer.invoke(IPC.localRuntimeFolders),
    harnesses: folder =>
      ipcRenderer.invoke(IPC.localRuntimeHarnesses, folder ? { folder } : {}),
    checkHarness: harness =>
      ipcRenderer.invoke(IPC.localRuntimeCheckHarness, { harness }),
    onChanged: callback => on(IPC.localRuntimeChanged, () => callback()),
  },
  credentials: {
    set: (name, value) =>
      ipcRenderer.invoke(IPC.credentialsSet, { name, value }),
    has: name => ipcRenderer.invoke(IPC.credentialsHas, { name }),
  },
  approvals: {
    pending: () => ipcRenderer.invoke(IPC.approvalsPending),
    decide: decision => ipcRenderer.invoke(IPC.approvalsDecide, decision),
    onChanged: callback =>
      on(IPC.approvalsChanged, pending =>
        callback(Array.isArray(pending) ? (pending as PendingApproval[]) : [])
      ),
  },
  dialog: {
    openFolder: () => ipcRenderer.invoke(IPC.dialogOpenFolder),
    save: (name, text) => ipcRenderer.invoke(IPC.dialogSave, { name, text }),
    openFile: accept => ipcRenderer.invoke(IPC.dialogOpenFile, { accept }),
  },
  shell: {
    reveal: path => ipcRenderer.invoke(IPC.shellReveal, { path }),
    landing: () => ipcRenderer.invoke(IPC.shellLanding),
    onOpen: callback =>
      on(IPC.shellOpen, place => {
        if (typeof place === 'string') {
          callback(place);
        }
      }),
  },
  ready: {
    sites: () => ipcRenderer.invoke(IPC.readySites),
    addSite: url => ipcRenderer.invoke(IPC.readyAddSite, { url }),
    startAudit: siteUid => ipcRenderer.invoke(IPC.readyStartAudit, { siteUid }),
    audits: siteUid => ipcRenderer.invoke(IPC.readyAudits, { siteUid }),
    audit: uid => ipcRenderer.invoke(IPC.readyAudit, { uid }),
    localAudit: url => ipcRenderer.invoke(IPC.readyLocalAudit, { url }),
  },
  server: {
    traffic: () => ipcRenderer.invoke(IPC.serverTraffic),
    sites: () => ipcRenderer.invoke(IPC.serverSites),
    addSite: origin => ipcRenderer.invoke(IPC.serverAddSite, { origin }),
    checkSite: uid => ipcRenderer.invoke(IPC.serverCheckSite, { uid }),
    actions: () => ipcRenderer.invoke(IPC.serverActions),
    permissions: () => ipcRenderer.invoke(IPC.serverPermissions),
    setPermission: change =>
      ipcRenderer.invoke(IPC.serverSetPermission, change),
    approvals: () => ipcRenderer.invoke(IPC.serverApprovals),
    resolve: resolution => ipcRenderer.invoke(IPC.serverResolve, resolution),
    onApprovalsChanged: callback =>
      on(IPC.serverApprovalsChanged, holds =>
        callback(Array.isArray(holds) ? (holds as ShieldHold[]) : [])
      ),
  },
  settings: {
    approvalNotifications: () =>
      ipcRenderer.invoke(IPC.settingsApprovalNotifications),
    setApprovalNotifications: value =>
      ipcRenderer.invoke(IPC.settingsSetApprovalNotifications, { on: value }),
    read: () => ipcRenderer.invoke(IPC.settingsRead),
    setSwitch: (name, value) =>
      ipcRenderer.invoke(IPC.settingsSetSwitch, { name, on: value }),
    setAgentPath: path =>
      ipcRenderer.invoke(IPC.settingsSetAgentPath, { path }),
  },
  account: {
    identity: () => ipcRenderer.invoke(IPC.accountIdentity),
    profile: () => ipcRenderer.invoke(IPC.accountProfile),
    rename: names => ipcRenderer.invoke(IPC.accountRename, names),
  },
  apps: {
    list: () => ipcRenderer.invoke(IPC.appsList),
    app: uid => ipcRenderer.invoke(IPC.appsApp, { uid }),
    deployments: () => ipcRenderer.invoke(IPC.appsDeployments),
    setDeploymentState: change =>
      ipcRenderer.invoke(IPC.appsDeploymentState, change),
  },
  home: {
    agents: () => ipcRenderer.invoke(IPC.homeAgents),
    act: act => ipcRenderer.invoke(IPC.homeAgentsAct, act),
  },
  decks: {
    open: (folder, deckId) =>
      ipcRenderer.invoke(
        IPC.decksOpen,
        deckId ? { folder, deckId } : { folder }
      ),
    create: (folder, title) =>
      ipcRenderer.invoke(IPC.decksNew, { folder, title }),
    stop: folder => ipcRenderer.invoke(IPC.decksStop, folder ? { folder } : {}),
    list: () => ipcRenderer.invoke(IPC.decksList),
    onChanged: callback => on(IPC.decksChanged, () => callback()),
    openFile: path => ipcRenderer.invoke(IPC.decksOpenFile, { path }),
  },
  jupyter: {
    ensure: folder =>
      ipcRenderer.invoke(IPC.localJupyterEnsure, folder ? { folder } : {}),
  },
  files: {
    open: path => ipcRenderer.invoke(IPC.filesOpen, { path }),
    read: path => ipcRenderer.invoke(IPC.filesRead, { path }),
    pick: kind => ipcRenderer.invoke(IPC.filesPick, kind ? { kind } : {}),
    create: (kind, name, text) =>
      ipcRenderer.invoke(IPC.filesCreate, { kind, name, text }),
    save: save => ipcRenderer.invoke(IPC.filesSave, save),
    pickSaveAs: path => ipcRenderer.invoke(IPC.filesPickSaveAs, { path }),
    close: path => ipcRenderer.invoke(IPC.filesClose, { path }),
    recent: () => ipcRenderer.invoke(IPC.filesRecent),
    forgetRecent: path => ipcRenderer.invoke(IPC.filesForgetRecent, { path }),
    rename: (path, name) => ipcRenderer.invoke(IPC.filesRename, { path, name }),
    trash: path => ipcRenderer.invoke(IPC.filesTrash, { path }),
    unsaved: names => ipcRenderer.invoke(IPC.filesUnsaved, { names }),
    asked: () => ipcRenderer.invoke(IPC.filesAsked),
    savedAll: ok => ipcRenderer.invoke(IPC.filesSavedAll, { ok }),
    onChanged: callback =>
      on(IPC.filesChanged, payload => {
        const change = payload as { path?: unknown; mtimeMs?: unknown };
        if (
          change &&
          typeof change.path === 'string' &&
          (change.mtimeMs === null || typeof change.mtimeMs === 'number')
        ) {
          callback({ path: change.path, mtimeMs: change.mtimeMs });
        }
      }),
    onOpenAsked: callback =>
      on(IPC.filesOpenAsked, payload => {
        const path = (payload as { path?: unknown } | undefined)?.path;
        if (typeof path === 'string') {
          callback(path);
        }
      }),
    onSaveAll: callback => on(IPC.filesSaveAll, () => callback()),
    onRecentChanged: callback => on(IPC.filesRecentChanged, () => callback()),
  },
  spaceFiles: {
    list: spaceUid => ipcRenderer.invoke(IPC.spaceFilesList, { spaceUid }),
    create: creation => ipcRenderer.invoke(IPC.spaceFilesCreate, creation),
    read: (kind, uid) => ipcRenderer.invoke(IPC.spaceFilesRead, { kind, uid }),
    save: save => ipcRenderer.invoke(IPC.spaceFilesSave, save),
    rename: rename => ipcRenderer.invoke(IPC.spaceFilesRename, rename),
  },
  itemRoom: {
    door: (kind, uid) => ipcRenderer.invoke(IPC.itemRoomDoor, { kind, uid }),
  },
  sessionSharing: {
    read: address => ipcRenderer.invoke(IPC.sessionSharingRead, { address }),
    save: (address, sharing) =>
      ipcRenderer.invoke(IPC.sessionSharingSave, { address, sharing }),
    info: address => ipcRenderer.invoke(IPC.sessionInfoRead, { address }),
    renameEnded: (address, name) =>
      ipcRenderer.invoke(IPC.sessionRenameEnded, { address, name }),
    invites: address => ipcRenderer.invoke(IPC.sessionInvitesList, { address }),
    invite: (address, made) =>
      ipcRenderer.invoke(IPC.sessionInviteMake, { address, ...made }),
    revokeInvite: (address, uid) =>
      ipcRenderer.invoke(IPC.sessionInviteRevoke, { address, uid }),
  },
  sharing: {
    services: item => ipcRenderer.invoke(IPC.sharingServices, item),
    closed: item => ipcRenderer.invoke(IPC.sharingClosed, item),
  },
  attention: {
    front: uid => ipcRenderer.invoke(IPC.attentionFront, { uid }),
    onFocus: callback =>
      on(IPC.attentionFocus, payload => {
        const uid = (payload as { uid?: unknown } | undefined)?.uid;
        if (typeof uid === 'string') {
          callback(uid);
        }
      }),
  },
};

contextBridge.exposeInMainWorld('desktopAPI', desktopAPI);

/**
 * Sign-in: the main process opens IAM's provider page in
 * a sign-in window of its own and keeps the token; the renderer never sees it.
 */
const signInAPI: SignInAPI = {
  start: (provider: SignInProvider) =>
    ipcRenderer.invoke('sign-in:start', { provider }),
  onFailed: (callback: (sentence: string) => void) => {
    ipcRenderer.on('sign-in:failed', (_, sentence: string) =>
      callback(sentence)
    );
  },
  removeFailedListener: () => {
    ipcRenderer.removeAllListeners('sign-in:failed');
  },
};
contextBridge.exposeInMainWorld('signInAPI', signInAPI);

/**
 * The menu: what the renderer shows, so the entries enable.
 */
const menuAPI: MenuAPI = {
  setState: (state: MenuRendererState) =>
    ipcRenderer.invoke('menu:state', state),
};
contextBridge.exposeInMainWorld('menuAPI', menuAPI);

/**
 * Proxy API interface for HTTP and WebSocket communication.
 */
export interface ProxyAPI {
  httpRequest: (options: {
    url: string;
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
  }) => Promise<{
    status: number;
    statusText: string;
    headers: Record<string, string>;
    body: unknown;
  }>;
  websocketOpen: (options: {
    url: string;
    protocol?: string;
    headers?: Record<string, string>;
    runtimeId?: string;
  }) => Promise<{ id: string }>;
  websocketSend: (options: {
    id: string;
    data: unknown;
  }) => Promise<{ success: boolean }>;
  websocketClose: (options: {
    id: string;
    code?: number;
    reason?: string;
  }) => Promise<{ success: boolean }>;
  websocketCloseRuntime: (options: {
    runtimeId: string;
  }) => Promise<{ success: boolean }>;
  onWebSocketEvent: (
    callback: (event: {
      id: string;
      type: 'open' | 'message' | 'close' | 'error';
      data?: unknown;
      code?: number;
      reason?: string;
      error?: string;
    }) => void
  ) => () => void;
}

/**
 * Electron API interface for system and application information.
 */
export interface ElectronAPI {
  getVersion: () => Promise<{
    electron: string;
    node: string;
    chrome: string;
    app: string;
  }>;
  getEnv: () => Promise<{
    DATALAYER_RUN_URL: string;
    DATALAYER_TOKEN: string;
  }>;
  onMenuAction: (callback: (action: string) => void) => void;
  removeMenuActionListener: () => void;
  platform: NodeJS.Platform;
  closeAboutWindow: () => void;
  openExternal: (url: string) => void;
  onAuthStateChanged: (
    callback: (authState: {
      isAuthenticated: boolean;
      user: UserJSON | null;
      token: string | null;
      runUrl: string;
    }) => void
  ) => void;
  removeAuthStateListener: () => void;
}

/**
 * Datalayer IPC Bridge API interface.
 * Provides methods for interacting with the Datalayer SDK via IPC.
 */
export interface DatalayerIPCClient {
  // Authentication methods - return void on success, throw on error
  login: (token: string) => Promise<void>;
  /** A handle and a password, exchanged for a token by the main process. */
  loginWithPassword: (
    runUrl: string,
    handle: string,
    password: string
  ) => Promise<{
    isAuthenticated: boolean;
    user: UserJSON | null;
    token: string | null;
    runUrl: string;
  }>;
  logout: () => Promise<void>;

  // Auth state - returns complete auth state with user data
  getAuthState: () => Promise<{
    isAuthenticated: boolean;
    user: UserJSON | null;
    token: string | null;
    runUrl: string;
  }>;

  // Environment and runtime methods - return SDK JSON types directly
  listEnvironments: () => Promise<
    Array<
      EnvironmentJSON & {
        icon?: string;
        resources?: Record<string, unknown>;
        language?: string;
        dockerImage?: string;
        tags?: string[];
      }
    >
  >;
  createRuntime: (options: {
    environmentName: string;
    type: 'notebook' | 'terminal' | 'job';
    givenName: string;
    minutesLimit: number;
  }) => Promise<RuntimeJSON>;
  deleteRuntime: (runtimeName: string) => Promise<void>;
  terminateAllRuntimes: () => Promise<PromiseSettledResult<void>[]>;
  getRuntime: (runtimeId: string) => Promise<RuntimeJSON>;
  listRuntimes: () => Promise<RuntimeJSON[]>;

  // Special runtime method with custom return type
  isRuntimeActive: (runtimeName: string) => Promise<{
    isActive: boolean;
    runtime?: RuntimeJSON;
  }>;

  // Notebook/Space methods - return SDK JSON types directly
  listNotebooks: () => Promise<NotebookJSON[]>;
  createNotebook: (
    spaceId: string,
    name: string,
    description?: string
  ) => Promise<NotebookJSON>;
  updateNotebook: (
    uid: string,
    name: string,
    description?: string
  ) => Promise<NotebookJSON>;
  deleteSpaceItem: (spaceId: string, itemId: string) => Promise<void>;
  getMySpaces: () => Promise<SpaceJSON[]>;
  getSpaceItems: (
    spaceId: string
  ) => Promise<Array<NotebookJSON | LexicalJSON>>;
  getContent: (itemId: string) => Promise<unknown>;
  createLexical: (
    spaceId: string,
    name: string,
    description: string
  ) => Promise<LexicalJSON>;
  updateLexical: (
    uid: string,
    name: string,
    description?: string
  ) => Promise<LexicalJSON>;

  // Collaboration methods
  getCollaborationSession: (documentId: string) => Promise<string>; // Returns session ID directly
  getCollaborationToken: () => Promise<{
    runUrl: string;
    token?: string;
    isAuthenticated: boolean;
  }>;

  // User methods
  whoami: () => Promise<UserJSON>;
}

/**
 * Global window interface extensions.
 */
declare global {
  interface Window {
    electronAPI: ElectronAPI;
    datalayerClient: DatalayerIPCClient;
    proxyAPI: ProxyAPI;
    /** The sessions contract. */
    desktopAPI: DesktopAPI;
  }
}
