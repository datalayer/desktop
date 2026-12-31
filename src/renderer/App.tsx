/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * @module renderer/App
 *
 * Main React application component for the Datalayer Electron app.
 * Manages authentication and where the person is: a product picked in the
 * header's switch (Home, Agent Ready, Agent Studio, Agent Server, Spaces)
 * and one of its sections picked in its sidebar (`shared/navigation.ts`).
 * An artifact of Spaces open in its editor — a notebook, a document, a
 * deck or a spreadsheet of a cloud space, a file of this machine — is a
 * place of Spaces, with a *Back* to the section it belongs to. The menu
 * bar, the command palette (⌘K / Ctrl+K), the tray and a notification all
 * lead to the same places, through the same commands (`shared/commands.ts`).
 *
 * The files of this machine (documents, notebooks, decks, spreadsheets)
 * need no account: with nobody signed in, Spaces is shown in place of the
 * Login page once it is asked for — its files of this machine, and a file
 * opened in its editor — under a bar of the open files, and the commands
 * on the files run. Signing in or out keeps the files open, with their
 * unsaved changes: their editors are mounted at the same place of the tree
 * either way.
 */

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  lazy,
  Suspense,
} from 'react';
import { Box, ThemedProvider } from '@datalayer/primer-addons';
// import { useCoreStore } from '@datalayer/core/lib/state'; // Unused for now
import { useParallelPreload } from './hooks/usePreload';
import { useService } from './contexts/ServiceContext';
import Login from './pages/Login';
import Environments from './pages/Environments';
import LoadingScreen from './components/app/LoadingScreen';
import AppHeader from './components/app/Header';
import ShareControl from './components/sharing/ShareControl';
import AppLayout from './components/app/Layout';
import CommandPalette from './components/app/CommandPalette';
import ProductSidebar from './components/app/ProductSidebar';
import Home from './pages/Home';
import type { ReadySection } from './pages/AgentReady';
import type { ServerSection } from './pages/agentServerPage';
import type { PageIntent } from './navigation/intent';
import {
  type Command,
  commandOfAction,
  type Intent,
  runsSignedOut,
} from '../shared/commands';
import {
  CLOUD_SPACES_PLACE,
  documentPlace,
  filePlace,
  HOME_PLACE,
  LOCAL_FILES_PLACE,
  notebookPlace,
  type PlaceId,
  PROFILE_PLACE,
  RUNTIMES_PLACE,
  SESSIONS_PLACE,
  SETTINGS_PLACE,
  type PlaceMemory,
  placeOfProduct,
  placeOfSpaces,
  type ProductKey,
  productOf,
  productOfPlace,
  rememberPlace,
  sectionOfPlace,
  spaceFilePlace,
  webUrlOf,
} from '../shared/navigation';
import type { SpaceFile } from '../shared/spaceFiles';
import type { ShieldHold } from '@datalayer/agent-server/client';
import LoadingSpinner from './components/common/LoadingSpinner';
import { MENU_ACTION_EVENT } from './pages/Sessions';
import { useBroughtForward } from './hooks/useBroughtForward';
import { OPEN_SESSION_EVENT, OPEN_APPS_EVENT } from './pages/appsEvents';
import { User, NotebookData, DocumentData } from '../shared/types';
import { setupConsoleFiltering } from './utils/app';
import { logger } from './utils/logger';
import { useThemeStore } from './theme/themeStore';
import { ViewErrorBoundary } from './components/app/ViewErrorBoundary';
import RecentFiles from './components/home/RecentFiles';
import BackBar from './components/artifacts/BackBar';
import type { SpaceFileEditorHandle } from './pages/SpaceFileEditor';
import type { SpacesSection } from './pages/Spaces';
import LocalFilesDialogs from './components/files/LocalFilesDialogs';
import {
  SignedOutFilesBar,
  SignedOutFilesNotice,
} from './components/files/SignedOutFiles';
import { useLocalFiles } from './hooks/useLocalFiles';
import { UnsavedGuardContext } from './contexts/UnsavedGuardContext';

/**
 * Lazy load heavy components that aren't needed on startup.
 * This improves initial load performance.
 */
const NotebookEditor = lazy(() => import('./pages/NotebookEditor'));
const DocumentEditor = lazy(() => import('./pages/DocumentEditor'));
const Spaces = lazy(() => import('./pages/Spaces'));
const SpaceFileEditor = lazy(() => import('./pages/SpaceFileEditor'));
const Runtimes = lazy(() => import('./pages/Runtimes'));
const Sessions = lazy(() => import('./pages/Sessions'));
const Apps = lazy(() => import('./pages/Apps'));
const AgentReady = lazy(() => import('./pages/AgentReady'));
const AgentServer = lazy(() => import('./pages/AgentServer'));
const Profile = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));
const FileEditor = lazy(() => import('./pages/FileEditor'));

/**
 * Main application component.
 * Handles authentication flow, view routing, and global state management.
 *
 * @returns The rendered application with authentication and routing logic
 */
const App: React.FC = () => {
  // Filter out noisy Jupyter React config logging
  useEffect(() => {
    const cleanup = setupConsoleFiltering();
    return cleanup;
  }, []);

  // Use AuthService for authentication state
  const authService = useService('authService');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  // Support multiple open notebooks and documents
  const [openNotebooks, setOpenNotebooks] = useState<NotebookData[]>([]);
  const [openDocuments, setOpenDocuments] = useState<DocumentData[]>([]);
  // The decks and spreadsheets of the cloud spaces open in their editor.
  const [openSpaceFiles, setOpenSpaceFiles] = useState<SpaceFile[]>([]);
  const spaceFileEditors = useRef(new Map<string, SpaceFileEditorHandle>());
  // Where the person is: Home first after sign-in; each product remembers
  // the section it was left on.
  const [place, setPlace] = useState<PlaceId>(HOME_PLACE);
  const [memory, setMemory] = useState<PlaceMemory>({ home: HOME_PLACE });
  const [intent, setIntent] = useState<PageIntent | null>(null);
  const asked = useRef(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [landing, setLanding] = useState('');
  // The calls waiting for an approval, as the main process tells them.
  const [holds, setHolds] = useState<ShieldHold[] | null>(null);
  const mac = useMemo(() => /Mac/i.test(navigator.userAgent), []);

  const product = productOfPlace(place);
  const section = sectionOfPlace(place);

  // The place in front, known at once: what is closed right after a move
  // is judged against where the move leads, before the page is drawn again.
  const placeNow = useRef(place);
  placeNow.current = place;

  /** Goes to a place; the page there is asked what the command wanted. */
  const go = useCallback((to: PlaceId, wanted?: Intent) => {
    placeNow.current = to;
    setPlace(to);
    setMemory(current => rememberPlace(current, to));
    if (wanted) {
      asked.current += 1;
      setIntent({ name: wanted, asked: asked.current });
    }
  }, []);

  // The files of this machine open in the app: each one a place of
  // Spaces; the last one closed in front leaves for the next, else for the
  // list of the files.
  const frontFileId =
    product === 'spaces' && section.startsWith('file-')
      ? section.slice('file-'.length)
      : null;
  const localFiles = useLocalFiles({
    onFront: id => go(filePlace(id)),
    onClosed: (id, remaining) => {
      if (placeNow.current === filePlace(id)) {
        go(
          remaining.length > 0 ? filePlace(remaining[0].id) : LOCAL_FILES_PLACE
        );
      }
    },
    front: () => frontFileId,
  });
  // The file last in front: where *Back to your files* leads from the
  // Login page.
  const lastFileId = useRef<string | null>(null);
  if (frontFileId) {
    lastFileId.current = frontFileId;
  }

  // The menu offers Save and Save as… while a file is in front.
  useEffect(() => {
    void window.menuAPI?.setState({ fileInFront: frontFileId !== null });
  }, [frontFileId]);

  // The notebook last in front: what an agent is given as the host's
  // page, when its spec lets it.
  const frontNotebookId = useRef<string | null>(null);
  if (section.startsWith('notebook-') && product === 'spaces') {
    frontNotebookId.current = section.slice('notebook-'.length);
  }
  const frontNotebook =
    openNotebooks.find(nb => nb.id === frontNotebookId.current) ?? null;

  const [componentsPreloaded, setComponentsPreloaded] = useState(false);
  // const { configuration } = useCoreStore(); // Unused for now

  // Handle user data from login - AuthService will update state automatically
  const handleUserDataFetched = useCallback(
    async (userData: Record<string, unknown>) => {
      logger.debug('[Auth] User data received from login:', userData);

      // AuthService onAuthStateChanged callback will update isAuthenticated and user
      // No manual state updates needed - the service handles it
      if (userData) {
        logger.debug(
          '[Auth] Login successful, auth state will update automatically'
        );
      }
    },
    []
  );

  // Preload configurations for parallel loading
  const preloadConfigs = useMemo(
    () => [
      {
        name: 'login',
        preloadFn: async () => {
          // Preload Login component resources
          // This ensures Login is ready to display instantly
          await new Promise(resolve => setTimeout(resolve, 50));
        },
      },
      {
        name: 'environments',
        preloadFn: async () => {
          // Skip preloading environments if not authenticated
          // This prevents "Server Error" when not authenticated
          if (!authService || !authService.isAuthenticated()) {
            logger.debug('Skipping environments preload - not authenticated');
            return;
          }

          // Preload Environments data in parallel with auth check
          // This way they're ready instantly when auth succeeds
          try {
            if (window.datalayerClient?.listEnvironments) {
              const environments =
                await window.datalayerClient.listEnvironments();
              logger.debug('Environments preloaded:', environments?.length);
            }
          } catch (error) {
            logger.error('Failed to preload environments:', error);
          }
        },
      },
    ],
    [authService, isAuthenticated]
  );

  const { preloadStates, startAllPreloads, isAllPreloaded } =
    useParallelPreload(preloadConfigs);

  // Initialize AuthService and listen for state changes
  useEffect(() => {
    if (!authService) {
      logger.debug('[Auth] AuthService not ready yet');
      return;
    }

    let unsubscribe: (() => void) | null = null;

    const initializeAuth = async () => {
      try {
        // Initialize auth service
        await authService.initialize();
        logger.debug('[Auth] AuthService initialized');

        // Subscribe to auth state changes
        unsubscribe = authService.onAuthStateChanged(change => {
          logger.debug('[Auth] Auth state changed:', change.current);
          setIsAuthenticated(change.current.isAuthenticated);
          setUser(change.current.user);
        });

        // Get initial auth state
        const initialState = await authService.getAuthState();
        setIsAuthenticated(initialState.isAuthenticated);
        setUser(initialState.user);
      } catch (error) {
        logger.error('[Auth] Failed to initialize AuthService:', error);
        setIsAuthenticated(false);
        setUser(null);
      } finally {
        setIsCheckingAuth(false);
      }
    };

    initializeAuth();

    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [authService]);

  // The client's own copy of the person carries no chosen avatar: read IAM's
  // whole profile once for each person signed in or restored, so the header
  // and its menu show it from launch, not only once Profile has been opened.
  const signedInUid = isAuthenticated ? user?.uid : undefined;
  useEffect(() => {
    if (!signedInUid) {
      return;
    }
    let current = true;
    window.desktopAPI.account.profile().then(
      person => {
        if (!current) {
          return;
        }
        setUser(shown =>
          shown &&
          shown.uid === signedInUid &&
          (shown.avatarIcon ?? '') !== person.avatarIcon
            ? { ...shown, avatarIcon: person.avatarIcon }
            : shown
        );
      },
      error => logger.warn('[Auth] The profile could not be read:', error)
    );
    return () => {
      current = false;
    };
  }, [signedInUid]);

  // Preload components and listen for menu actions
  useEffect(() => {
    const initializeApp = async () => {
      // Start preloading components
      await startAllPreloads();
      setComponentsPreloaded(true);
    };

    initializeApp();

    // Listen for menu actions: the latest handler, so a
    // view or a sign-out of the current render answers
    if (window.electronAPI) {
      window.electronAPI.onMenuAction((action: string) => {
        menuAction.current(action);
      });
    }

    return () => {
      if (window.electronAPI) {
        window.electronAPI.removeMenuActionListener();
      }
    };
  }, [startAllPreloads]);

  // *Open in Agent Studio* brings the person's agents to the front; a
  // session of an agent's Activity, the Sessions page.
  useEffect(() => {
    const toApps = () => go('studio/agents');
    const toSessions = () => go(SESSIONS_PLACE);
    window.addEventListener(OPEN_APPS_EVENT, toApps);
    window.addEventListener(OPEN_SESSION_EVENT, toSessions);
    return () => {
      window.removeEventListener(OPEN_APPS_EVENT, toApps);
      window.removeEventListener(OPEN_SESSION_EVENT, toSessions);
    };
  }, [go]);

  // The landing's origin: where what the app does not offer is opened.
  useEffect(() => {
    void window.desktopAPI.shell.landing().then(setLanding, () => undefined);
  }, []);

  // The tray or a notification was clicked: the app goes to that place,
  // to Sessions for a session's.
  useBroughtForward(go);

  // The calls waiting: read once signed in, then as the main process tells.
  useEffect(() => {
    if (!isAuthenticated) {
      setHolds(null);
      return;
    }
    let alive = true;
    window.desktopAPI.server.approvals().then(
      read => alive && setHolds(read),
      () => undefined
    );
    const off = window.desktopAPI.server.onApprovalsChanged(setHolds);
    return () => {
      alive = false;
      off();
    };
  }, [isAuthenticated]);

  // ⌘K / Ctrl+K opens the palette. Opening is not a toggle: the menu's
  // accelerator and this key may both answer one press.
  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() === 'k' &&
        (mac ? event.metaKey : event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mac, isAuthenticated]);

  /** Whether a remembered place is still there: a closed notebook is not. */
  const exists = (at: PlaceId): boolean => {
    const name = sectionOfPlace(at);
    if (name.startsWith('notebook-')) {
      return openNotebooks.some(nb => at === notebookPlace(nb.id));
    }
    if (name.startsWith('document-')) {
      return openDocuments.some(doc => at === documentPlace(doc.id));
    }
    if (name.startsWith('file-')) {
      return localFiles.files.some(one => at === filePlace(one.file.id));
    }
    if (
      name.startsWith('deck-') ||
      name.startsWith('spreadsheet-') ||
      name.startsWith('board-')
    ) {
      return openSpaceFiles.some(
        file => at === spaceFilePlace(file.kind, file.uid)
      );
    }
    return true;
  };

  /**
   * The switch: a product opened where the person left it; Spaces on the
   * files of this machine with nobody signed in.
   */
  const openProduct = (key: ProductKey) =>
    go(
      key === 'spaces'
        ? placeOfSpaces(memory, isAuthenticated, exists)
        : placeOfProduct(memory, key, exists)
    );

  /** Runs a command: the palette's and the menu bar's, the same. */
  const runCommand = (command: Command) => {
    const run = command.run;
    switch (run.kind) {
      case 'go':
        go(run.place, run.intent);
        break;
      case 'product':
        openProduct(run.product);
        break;
      case 'sessions':
        // The Sessions page answers these, shown first.
        go(SESSIONS_PLACE);
        window.dispatchEvent(
          new CustomEvent(MENU_ACTION_EVENT, { detail: run.action })
        );
        break;
      case 'files':
        localFiles.run(run.action, frontFileId);
        break;
      case 'web':
        if (landing) {
          window.electronAPI?.openExternal(webUrlOf(landing, run.path));
        }
        break;
      case 'sign-out':
        void handleLogout();
        break;
    }
  };

  // What the menu's entries do: a command run (`command:<id>`), the
  // palette opened, sign out; any other entry is the Sessions page's.
  // Signed out, only what needs no account: the files of this machine and
  // Spaces, which lists them.
  const menuAction = useRef<(action: string) => void>(() => undefined);
  menuAction.current = (action: string) => {
    const command = commandOfAction(action);
    if (!isAuthenticated) {
      if (command && runsSignedOut(command)) {
        runCommand(command);
      }
      return;
    }
    if (command) {
      runCommand(command);
    } else if (action === 'command-palette') {
      setPaletteOpen(true);
    } else if (action === 'sign-out') {
      void handleLogout();
    } else {
      window.dispatchEvent(
        new CustomEvent(MENU_ACTION_EVENT, { detail: action })
      );
    }
  };

  // Monitor network connectivity

  // Close a specific notebook tab
  const handleNotebookClose = useCallback(
    (notebookId: string) => {
      setOpenNotebooks(prev => {
        const filtered = prev.filter(nb => nb.id !== notebookId);

        // The one in front closed: the next one open, else the cloud spaces
        if (placeNow.current === notebookPlace(notebookId)) {
          if (filtered.length > 0) {
            go(notebookPlace(filtered[0].id));
          } else if (openDocuments.length > 0) {
            go(documentPlace(openDocuments[0].id));
          } else {
            go(CLOUD_SPACES_PLACE);
          }
        }

        return filtered;
      });
    },
    [openDocuments, go]
  );

  // Close a specific document tab
  const handleDocumentClose = useCallback(
    (documentId: string) => {
      setOpenDocuments(prev => {
        const filtered = prev.filter(doc => doc.id !== documentId);

        // The one in front closed: the next one open, else the cloud spaces
        if (placeNow.current === documentPlace(documentId)) {
          if (filtered.length > 0) {
            go(documentPlace(filtered[0].id));
          } else if (openNotebooks.length > 0) {
            go(notebookPlace(openNotebooks[0].id));
          } else {
            go(CLOUD_SPACES_PLACE);
          }
        }

        return filtered;
      });
    },
    [openNotebooks, go]
  );

  const handleLogout = async () => {
    try {
      if (authService) {
        await authService.logout();
        logger.debug('[Auth] Logged out successfully');
      }
      // Clean up app state
      setOpenNotebooks([]);
      setOpenDocuments([]);
      setOpenSpaceFiles([]);
      setPaletteOpen(false);
      // The files of this machine stay open: the one in front stays there,
      // else the first one comes forward; with none, the Login page.
      const [firstFile] = localFiles.files;
      const fileShown = localFiles.files.some(
        one => one.file.id === frontFileId
      );
      setPlace(
        fileShown && frontFileId
          ? filePlace(frontFileId)
          : firstFile
            ? filePlace(firstFile.file.id)
            : HOME_PLACE
      );
      setMemory({ home: HOME_PLACE });
    } catch (error) {
      logger.error('[Auth] Logout failed:', error);
    }
  };

  const handleNotebookSelect = useCallback(
    (notebook: NotebookData) => {
      // Opened once; brought to the front either way
      setOpenNotebooks(prev =>
        prev.some(nb => nb.id === notebook.id) ? prev : [...prev, notebook]
      );
      go(notebookPlace(notebook.id));
    },
    [go]
  );

  const handleDocumentSelect = useCallback(
    (document: DocumentData) => {
      setOpenDocuments(prev =>
        prev.some(doc => doc.id === document.id) ? prev : [...prev, document]
      );
      go(documentPlace(document.id));
    },
    [go]
  );

  // A deck or a spreadsheet of a space, opened once and brought to the front.
  const handleSpaceFileOpen = useCallback(
    (file: SpaceFile) => {
      setOpenSpaceFiles(prev =>
        prev.some(one => one.uid === file.uid) ? prev : [...prev, file]
      );
      go(spaceFilePlace(file.kind, file.uid));
    },
    [go]
  );

  // Its page was left (its unsaved changes asked about there): back to the
  // cloud spaces when it was in front.
  const handleSpaceFileClosed = useCallback(
    (file: SpaceFile) => {
      setOpenSpaceFiles(prev => prev.filter(one => one.uid !== file.uid));
      if (placeNow.current === spaceFilePlace(file.kind, file.uid)) {
        go(CLOUD_SPACES_PLACE);
      }
    },
    [go]
  );

  // An artifact renamed in its space: its sidebar row and its editor take
  // the name. The editor stays the one it is, with what it holds.
  const handleCloudArtifactRenamed = useCallback(
    (uid: string, name: string) => {
      const named = <One extends { name: string }>(
        all: One[],
        is: (one: One) => boolean
      ): One[] =>
        all.some(one => is(one) && one.name !== name)
          ? all.map(one => (is(one) ? { ...one, name } : one))
          : all;
      setOpenNotebooks(prev => named(prev, nb => nb.id === uid));
      setOpenDocuments(prev => named(prev, doc => doc.id === uid));
      setOpenSpaceFiles(prev => named(prev, file => file.uid === uid));
    },
    []
  );

  // An artifact deleted from its space is not edited any more.
  const handleCloudArtifactGone = (uid: string) => {
    if (openNotebooks.some(nb => nb.id === uid)) {
      handleNotebookClose(uid);
    }
    if (openDocuments.some(doc => doc.id === uid)) {
      handleDocumentClose(uid);
    }
    const file = openSpaceFiles.find(one => one.uid === uid);
    if (file) {
      handleSpaceFileClosed(file);
    }
  };

  // The section of Spaces shown, kept while an artifact or another product
  // is in front.
  const spacesSection = useRef<SpacesSection>('cloud');
  const spacesListed =
    place === CLOUD_SPACES_PLACE || place === LOCAL_FILES_PLACE;
  if (spacesListed) {
    spacesSection.current = place === CLOUD_SPACES_PLACE ? 'cloud' : 'local';
  }

  // The section each of the two products shows, kept while another
  // product is in front.
  const readySection = sectionOfPlace(
    placeOfProduct(memory, 'ready')
  ) as ReadySection;
  const serverSection = sectionOfPlace(
    placeOfProduct(memory, 'server')
  ) as ServerSection;

  const renderView = (): React.ReactElement => {
    // Keep all views mounted and toggle visibility to avoid remounts
    return (
      <>
        {/* Render all open notebooks */}
        {openNotebooks.map(notebook => (
          <Box
            key={`notebook-${notebook.id}`}
            sx={{
              flex: 1,
              display: place === notebookPlace(notebook.id) ? 'flex' : 'none',
              flexDirection: 'column',
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <BackBar
              place={notebookPlace(notebook.id)}
              onPlace={go}
              actions={
                <ShareControl
                  target={{
                    kind: 'notebook',
                    uid: notebook.id,
                    name: notebook.name,
                  }}
                />
              }
            />
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <ViewErrorBoundary view="A notebook">
                <Suspense
                  fallback={
                    <LoadingSpinner
                      variant="fullscreen"
                      message="Loading notebook editor..."
                    />
                  }
                >
                  <NotebookEditor notebookId={notebook.id} />
                </Suspense>
              </ViewErrorBoundary>
            </Box>
          </Box>
        ))}

        {/* Render all open documents */}
        {openDocuments.map(document => (
          <Box
            key={`document-${document.id}`}
            sx={{
              flex: 1,
              display: place === documentPlace(document.id) ? 'flex' : 'none',
              flexDirection: 'column',
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <BackBar
              place={documentPlace(document.id)}
              onPlace={go}
              actions={
                <ShareControl
                  target={{
                    kind: 'document',
                    uid: document.id,
                    name: document.name,
                  }}
                />
              }
            />
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <ViewErrorBoundary view="A document">
                <Suspense
                  fallback={
                    <LoadingSpinner
                      variant="inline"
                      message="Loading document editor..."
                    />
                  }
                >
                  <DocumentEditor
                    selectedDocument={document}
                    onClose={() => handleDocumentClose(document.id)}
                  />
                </Suspense>
              </ViewErrorBoundary>
            </Box>
          </Box>
        ))}

        {/* The decks and spreadsheets of the cloud spaces, each in the
            editor of its kind; its own header leads back */}
        {openSpaceFiles.map(file => (
          <Box
            key={`space-file-${file.uid}`}
            sx={{
              flex: 1,
              display:
                place === spaceFilePlace(file.kind, file.uid) ? 'flex' : 'none',
              flexDirection: 'column',
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <ViewErrorBoundary view={file.name}>
              <Suspense
                fallback={
                  <LoadingSpinner
                    variant="inline"
                    message={`Loading ${file.name}...`}
                  />
                }
              >
                <SpaceFileEditor
                  ref={handle => {
                    if (handle) {
                      spaceFileEditors.current.set(file.uid, handle);
                    } else {
                      spaceFileEditors.current.delete(file.uid);
                    }
                  }}
                  file={file}
                  onClose={() => handleSpaceFileClosed(file)}
                />
              </Suspense>
            </ViewErrorBoundary>
          </Box>
        ))}

        {/* The files of this machine: a deck, a spreadsheet, a document or
            a notebook, each in the editor of its kind */}
        {localFiles.files.map(({ file, opened }) => (
          <Box
            key={`file-${file.id}`}
            sx={{
              flex: 1,
              display: place === filePlace(file.id) ? 'flex' : 'none',
              flexDirection: 'column',
              minHeight: 0,
              overflow: 'hidden',
            }}
          >
            <BackBar place={filePlace(file.id)} onPlace={go} />
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <ViewErrorBoundary view={file.name}>
                <Suspense
                  fallback={
                    <LoadingSpinner
                      variant="inline"
                      message={`Loading ${file.name}...`}
                    />
                  }
                >
                  <FileEditor
                    ref={handle => localFiles.handle(file.id, handle)}
                    file={file}
                    opened={opened}
                    onDirty={unsaved => localFiles.setUnsaved(file.id, unsaved)}
                    onMoved={path => localFiles.moved(file.id, path)}
                    onRename={() => localFiles.askRename(file.path)}
                    onTrash={() => localFiles.askTrash(file.path)}
                    taken={path => localFiles.holds(path, file.id)}
                  />
                </Suspense>
              </ViewErrorBoundary>
            </Box>
          </Box>
        ))}

        {/* Home: the score, the steps, the traffic, the three products */}
        <Box
          sx={{
            display: place === HOME_PLACE ? 'block' : 'none',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <ViewErrorBoundary view="Home">
            <Home
              isAuthenticated={isAuthenticated}
              active={place === HOME_PLACE}
              waiting={holds?.length}
              onPlace={go}
              onProduct={openProduct}
              files={
                <RecentFiles
                  active={place === HOME_PLACE}
                  said={localFiles.said}
                  onOpen={path => void localFiles.openPath(path)}
                  onAll={() => go(LOCAL_FILES_PLACE)}
                />
              }
              onNewFile={localFiles.ask}
            />
          </ViewErrorBoundary>
        </Box>

        {/* Profile: who is signed in */}
        <Box
          sx={{
            display: place === PROFILE_PLACE ? 'block' : 'none',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <ViewErrorBoundary view="Profile">
            <Suspense
              fallback={
                <LoadingSpinner variant="inline" message="Loading Profile..." />
              }
            >
              <Profile
                isAuthenticated={isAuthenticated}
                active={place === PROFILE_PLACE}
                onRead={person =>
                  // IAM's whole profile carries the chosen avatar, which
                  // the client's own copy of the person does not.
                  setUser(current =>
                    current && (current.avatarIcon ?? '') !== person.avatarIcon
                      ? { ...current, avatarIcon: person.avatarIcon }
                      : current
                  )
                }
                onRenamed={person =>
                  setUser(current =>
                    current
                      ? {
                          ...current,
                          firstName: person.firstName,
                          lastName: person.lastName,
                          displayName: person.displayName,
                        }
                      : current
                  )
                }
              />
            </Suspense>
          </ViewErrorBoundary>
        </Box>

        {/* Settings: what the app keeps on this machine */}
        <Box
          sx={{
            display: place === SETTINGS_PLACE ? 'block' : 'none',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <ViewErrorBoundary view="Settings">
            <Suspense
              fallback={
                <LoadingSpinner
                  variant="inline"
                  message="Loading Settings..."
                />
              }
            >
              <Settings
                isAuthenticated={isAuthenticated}
                active={place === SETTINGS_PLACE}
              />
            </Suspense>
          </ViewErrorBoundary>
        </Box>

        {/* Agent Ready: a website audited on Datalayer or on this
            machine, its score, its fixes, its past audits */}
        <Box
          sx={{
            display: product === 'ready' ? 'block' : 'none',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <ViewErrorBoundary view="Agent Ready">
            <Suspense
              fallback={
                <LoadingSpinner
                  variant="inline"
                  message="Loading Agent Ready..."
                />
              }
            >
              <AgentReady
                isAuthenticated={isAuthenticated}
                section={readySection}
                intent={intent}
                onAudit={() => go('ready/audit', 'audit-website')}
              />
            </Suspense>
          </ViewErrorBoundary>
        </Box>

        {/* Agent Server: traffic, websites, actions, permissions and
            approvals; its sessions and runtimes have views of their own */}
        <Box
          sx={{
            display:
              product === 'server' &&
              place !== SESSIONS_PLACE &&
              place !== RUNTIMES_PLACE
                ? 'block'
                : 'none',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <ViewErrorBoundary view="Agent Server">
            <Suspense
              fallback={
                <LoadingSpinner
                  variant="inline"
                  message="Loading Agent Server..."
                />
              }
            >
              <AgentServer
                isAuthenticated={isAuthenticated}
                section={serverSection}
                intent={intent}
                waiting={holds}
              />
            </Suspense>
          </ViewErrorBoundary>
        </Box>

        {/* Agent Studio's agents, native: the person's agents, Build,
            Try, Activity and Deployments */}
        <Box
          sx={{
            display: place === 'studio/agents' ? 'block' : 'none',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <ViewErrorBoundary view="Your agents">
            <Suspense
              fallback={
                <LoadingSpinner
                  variant="inline"
                  message="Loading Agent Studio..."
                />
              }
            >
              <Apps isAuthenticated={isAuthenticated} user={user} />
            </Suspense>
          </ViewErrorBoundary>
        </Box>

        {/* Spaces: the artifacts of the cloud spaces and of this machine */}
        <Box
          sx={{
            display: spacesListed ? 'block' : 'none',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <ViewErrorBoundary view="Spaces">
            <Suspense
              fallback={
                <LoadingSpinner variant="inline" message="Loading Spaces..." />
              }
            >
              <Spaces
                section={spacesSection.current}
                active={spacesListed}
                isAuthenticated={isAuthenticated}
                files={localFiles}
                onNotebook={handleNotebookSelect}
                onDocument={handleDocumentSelect}
                onSpaceFile={handleSpaceFileOpen}
                onCopyToMachine={localFiles.createWith}
                onGone={handleCloudArtifactGone}
                onRenamed={handleCloudArtifactRenamed}
                onSignIn={() => go(HOME_PLACE)}
              />
            </Suspense>
          </ViewErrorBoundary>
        </Box>

        {/* Runtimes view */}
        <Box
          sx={{
            display: place === RUNTIMES_PLACE ? 'block' : 'none',
            height: '100%',
            overflow: 'visible',
          }}
        >
          <ViewErrorBoundary view="Running agents">
            <Suspense
              fallback={
                <LoadingSpinner
                  variant="inline"
                  message="Loading runtimes..."
                />
              }
            >
              <Runtimes isAuthenticated={isAuthenticated} />
            </Suspense>
          </ViewErrorBoundary>
        </Box>

        {/* Sessions: the person's sessions on Datalayer and on this
            machine, the chat beside them */}
        <Box
          sx={{
            display: place === SESSIONS_PLACE ? 'block' : 'none',
            height: '100%',
            overflow: 'hidden',
          }}
        >
          <ViewErrorBoundary view="Sessions">
            <Suspense
              fallback={
                <LoadingSpinner
                  variant="inline"
                  message="Loading sessions..."
                />
              }
            >
              <Sessions
                isAuthenticated={isAuthenticated}
                user={user}
                frontNotebook={frontNotebook}
              />
            </Suspense>
          </ViewErrorBoundary>
        </Box>

        {/* Environments view */}
        <Box
          sx={{
            display: place === 'studio/environments' ? 'block' : 'none',
            height: '100%',
            overflow: 'visible',
          }}
        >
          <ViewErrorBoundary view="Environments">
            <Environments />
          </ViewErrorBoundary>
        </Box>
      </>
    );
  };

  // Show loading state while checking authentication or preloading
  if (isCheckingAuth || !componentsPreloaded) {
    return (
      <LoadingScreen
        isCheckingAuth={isCheckingAuth}
        isReconnecting={false}
        isPreloading={!isAllPreloaded}
        preloadStates={preloadStates}
      />
    );
  }

  // Render both login and main app, control visibility based on auth state
  // This enables instant switching without remounting components. Signed
  // out, Spaces is shown in place of the Login page — its two sections, or
  // a file of this machine in its editor — under the bar of the open
  // files.
  const openFileRows = localFiles.files.map(({ file }) => ({
    id: file.id,
    name: file.name,
    description: file.path,
    kind: file.kind,
    unsaved: localFiles.unsaved.has(file.id),
  }));
  const spacesAlone =
    !isAuthenticated &&
    (spacesListed || openFileRows.some(one => one.id === frontFileId));
  const showLogin = !isAuthenticated && !spacesAlone;
  const showMainApp = isAuthenticated || spacesAlone;
  const backToFiles = () => {
    const back =
      localFiles.files.find(one => one.file.id === lastFileId.current) ??
      localFiles.files[0];
    if (back) {
      go(filePlace(back.file.id));
    }
  };

  // App.tsx refactoring completed successfully - clean component composition achieved
  return (
    <UnsavedGuardContext.Provider value={localFiles.guard}>
      {/* Login view - preloaded and visibility controlled */}
      <Box
        sx={{
          display: showLogin ? 'block' : 'none',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: showLogin ? 10 : -1,
        }}
      >
        <ThemedProvider useStore={useThemeStore}>
          <Login onUserDataFetched={handleUserDataFetched} shown={showLogin} />
          {showLogin ? (
            <SignedOutFilesNotice
              open={openFileRows.length}
              said={localFiles.said}
              onBack={backToFiles}
            />
          ) : null}
        </ThemedProvider>
      </Box>

      {/* Main app view - preloaded and visibility controlled */}
      <Box
        sx={{
          display: showMainApp ? 'flex' : 'none',
          flexDirection: 'column',
          height: '100vh',
          visibility: showMainApp ? 'visible' : 'hidden',
        }}
      >
        <AppLayout>
          {/* The header and the sidebar are the account's; the main area
              below keeps its place in the tree signed in or out, so an
              open file's editor is never mounted again. */}
          {isAuthenticated ? (
            <AppHeader
              product={product}
              onProduct={openProduct}
              onPalette={() => setPaletteOpen(true)}
              mac={mac}
              isAuthenticated={isAuthenticated}
              user={user}
              onProfile={() => go(PROFILE_PLACE)}
              onSettings={() => go(SETTINGS_PLACE)}
              onLogout={handleLogout}
            />
          ) : (
            <SignedOutFilesBar
              files={openFileRows}
              frontId={frontFileId}
              said={localFiles.said}
              onFront={id => go(filePlace(id))}
              onClose={localFiles.close}
              onPick={() => void localFiles.pick()}
              onSignIn={() => go(HOME_PLACE)}
            />
          )}

          <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
            {isAuthenticated ? (
              <ProductSidebar
                product={product}
                place={place}
                onPlace={go}
                waiting={holds?.length ?? 0}
                landing={landing}
                openNotebooks={openNotebooks}
                openDocuments={openDocuments}
                openSpaceFiles={openSpaceFiles}
                openFiles={openFileRows}
                onNotebookClose={handleNotebookClose}
                onDocumentClose={handleDocumentClose}
                onSpaceFileClose={file => {
                  // Its page comes forward and asks over unsaved changes.
                  go(spaceFilePlace(file.kind, file.uid));
                  spaceFileEditors.current.get(file.uid)?.leave();
                }}
                onFileClose={localFiles.close}
              />
            ) : null}
            <Box
              as="main"
              aria-label={productOf(product).label}
              sx={{
                flex: 1,
                minWidth: 0,
                overflow: 'hidden',
                position: 'relative',
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {renderView()}
            </Box>
          </Box>
          <CommandPalette
            open={paletteOpen && isAuthenticated}
            onClose={() => setPaletteOpen(false)}
            onRun={command => {
              setPaletteOpen(false);
              runCommand(command);
            }}
            mac={mac}
          />
          <LocalFilesDialogs files={localFiles} />
        </AppLayout>
      </Box>
    </UnsavedGuardContext.Provider>
  );
};

export default App;
