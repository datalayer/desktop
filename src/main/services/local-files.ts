/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The files edited on this machine, the main process's side: a deck
 * (`.deck`), a spreadsheet (`.cells`) or a document (`.docs`) read as text
 * for the page that edits it, written back when the page saves, watched
 * while it is shown, and remembered among the recent files
 * (`recent-files.json` under the app's user data folder).
 *
 * - **Reading.** Only a file of one of the three kinds is read: a retired
 *   extension (`.dlex`, `.lexical`) or another one is refused in the
 *   sentence `shared/files.ts` writes. The format is not judged here: the
 *   page reads the text with the kind's own package.
 * - **Saving.** The text is written beside the file and renamed over it, so
 *   nothing ever reads half a file. A save says the time the page read the
 *   file at; when the disk says another, the file changed under the page
 *   and the save is refused (`changed`, or `gone`), never written over
 *   silently. The page asks again with no time once the person chose.
 * - **Watching.** A file shown is polled; a change that is not the app's
 *   own save is told to the page (`files:changed`), which reads it again
 *   or asks.
 * - **Renaming, deleting.** A file is renamed in its folder, its kind
 *   kept, never over another file; a file deleted goes to the OS's trash.
 *   Either way the watch and the recent files follow.
 * - **One at a time.** A save, a rename and a move to the trash of one file
 *   run one after the other, each from its start to its end: a save asked
 *   while the file is renamed is judged once the rename is over, at a path
 *   where the file is not any more, and never writes a text the rename
 *   then removes.
 * - **The OS.** A file double-clicked, dropped on the dock icon or given on
 *   the command line is asked of the page (`files:open-asked`), kept until
 *   the page listens. The window does not close over unsaved changes
 *   without asking: save, do not save, or stay.
 *
 * The service takes what it reads from the machine as `deps`, so the tests
 * give their own; the wiring below is Electron's.
 *
 * @module main/services/local-files
 */

import {
  mkdirSync,
  readFileSync,
  unwatchFile,
  watchFile,
  writeFileSync,
} from 'fs';
import { randomBytes } from 'crypto';
import {
  constants,
  copyFile,
  open,
  readFile,
  rename,
  rm,
  stat,
} from 'fs/promises';
import { dirname, join, resolve } from 'path';
import { app, type BrowserWindow, dialog, ipcMain, shell } from 'electron';
import log from 'electron-log/main';
import {
  FILE_EXTENSIONS,
  FILE_KIND_FACTS,
  FILE_KINDS,
  type FileKind,
  fileFolderOf,
  fileKindOf,
  fileNameOf,
  fileRefusalOf,
  FILES_WORDS,
  type RecentFile,
  recentFilesOf,
  UNSAVED_CHOICES,
  unsavedQuestionOf,
  withRecentFile,
} from '../../shared/files';
import {
  type FileChanged,
  type FileRenamed,
  type FileSave,
  type FileSaveResult,
  IPC,
  type LocalFile,
  readFilePath,
  readFilesCreate,
  readFileSave,
  readFilesPick,
  readFilesRename,
  readFilesSavedAll,
  readFilesUnsaved,
} from '../../shared/types/ipc.types';
import {
  createWindow,
  getMainWindow,
  onMainWindow,
} from '../app/window-manager';

/** The file under the app's user data folder that remembers the recent files. */
export const RECENT_FILES_FILE = 'recent-files.json';

/** The largest file read: a deck, a workbook or a document is text, far smaller. */
export const MAX_FILE_BYTES = 64 * 1024 * 1024;

/** How often a file shown is looked at again. */
export const WATCH_INTERVAL_MS = 1_000;

/** What the file system says of a path. */
export interface FileFacts {
  mtimeMs: number;
  size: number;
  isFile: boolean;
}

/** What the service reads from the machine, so the tests give their own. */
export interface LocalFilesDeps {
  /** What the file system says of a path; null when nothing is there. */
  facts: (path: string) => Promise<FileFacts | null>;
  readText: (path: string) => Promise<string>;
  /** Writes the text so that a reader sees the file before or after, never half of it. */
  writeText: (path: string, text: string) => Promise<void>;
  /** Moves a file to a path where nothing is; rejects, moving nothing, when something is there. */
  move: (from: string, to: string) => Promise<void>;
  /** Moves a file to the OS's trash. */
  trash: (path: string) => Promise<void>;
  /** Looks at a path again and again; calls back when it may have changed. Returns its stop. */
  watch: (path: string, changed: () => void) => () => void;
  /** What the recent files' file holds, parsed; undefined when there is none. */
  readRecent: () => unknown;
  writeRecent: (value: unknown) => void;
  /** The moment, ISO 8601. */
  now: () => string;
  /** Tells the OS a file was opened (its own recent documents). */
  opened: (path: string) => void;
  log: (line: string) => void;
}

/** The service. */
export interface LocalFiles {
  /** The file read, remembered and watched. */
  open(path: string): Promise<LocalFile>;
  /** The file read and nothing else: not remembered, not watched, what is known of an open file left as it is. */
  read(path: string): Promise<LocalFile>;
  /** The text written, unless the disk does not say what the page read. */
  save(save: FileSave): Promise<FileSaveResult>;
  /** The file is not shown any more: not watched. */
  close(path: string): void;
  recent(): RecentFile[];
  /** The recent files, each with when it was last written as the file system says it now; none for a file not there or not looked at. */
  listed(): Promise<RecentFile[]>;
  forget(path: string): RecentFile[];
  /** The file renamed in its folder, its kind kept; refused over another file. */
  rename(path: string, name: string): Promise<FileRenamed>;
  /** The file moved to the OS's trash: not watched and not recent any more. */
  trash(path: string): Promise<void>;
  /** The paths watched now. */
  watched(): string[];
  onChanged(listener: (change: FileChanged) => void): () => void;
  onRecentChanged(listener: () => void): () => void;
  /** Every watch stopped. */
  stop(): void;
}

/** A file is not opened or not saved: the sentence says why. */
export class LocalFileRefused extends Error {
  constructor(sentence: string) {
    super(sentence);
    this.name = 'LocalFileRefused';
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The files over the deps given.
 *
 * @param deps - The machine.
 *
 * @returns The service.
 */
export function createLocalFiles(deps: LocalFilesDeps): LocalFiles {
  // What the disk said of each file the last time the app read or wrote it.
  const known = new Map<string, number | null>();
  const watches = new Map<string, () => void>();
  // The last save, rename or trash asked of each path, while it runs or
  // waits: the next one of that path runs after it, and a watch waits for
  // it before it compares.
  const queue = new Map<string, Promise<unknown>>();
  const changedListeners = new Set<(change: FileChanged) => void>();
  const recentListeners = new Set<() => void>();

  const tell = <T>(listeners: Set<(value: T) => void>, value: T): void => {
    for (const listener of listeners) {
      try {
        listener(value);
      } catch (error) {
        deps.log(`A listener failed: ${message(error)}`);
      }
    }
  };

  const recent = (): RecentFile[] => recentFilesOf(deps.readRecent());

  const remember = (path: string): void => {
    deps.writeRecent({ files: withRecentFile(recent(), path, deps.now()) });
    deps.opened(path);
    tell(recentListeners, undefined);
  };

  /**
   * Runs one operation on the paths given once every operation asked of
   * any of them before is over, whole: nothing else of these paths runs
   * until it ends.
   */
  const inTurn = <T>(
    paths: readonly string[],
    run: () => Promise<T>
  ): Promise<T> => {
    const before = paths.map(path => queue.get(path));
    const turn = (async (): Promise<T> => {
      await Promise.all(before.map(one => one?.catch(() => undefined)));
      return run();
    })();
    const done = (): void => {
      for (const path of paths) {
        if (queue.get(path) === turn) {
          queue.delete(path);
        }
      }
    };
    for (const path of paths) {
      queue.set(path, turn);
    }
    turn.then(done, done);
    return turn;
  };

  const looked = async (path: string): Promise<void> => {
    await queue.get(path)?.catch(() => undefined);
    if (!watches.has(path)) {
      return;
    }
    const facts = await deps.facts(path);
    const mtimeMs = facts && facts.isFile ? facts.mtimeMs : null;
    if (known.get(path) === mtimeMs) {
      return;
    }
    known.set(path, mtimeMs);
    tell(changedListeners, { path, mtimeMs });
  };

  const watch = (path: string): void => {
    if (!watches.has(path)) {
      watches.set(
        path,
        deps.watch(path, () => {
          looked(path).catch(error =>
            deps.log(`${path} was not looked at: ${message(error)}`)
          );
        })
      );
    }
  };

  const unwatch = (path: string): boolean => {
    const stopWatch = watches.get(path);
    stopWatch?.();
    watches.delete(path);
    known.delete(path);
    return stopWatch !== undefined;
  };

  /** The file as it is on disk; refused when it is not there. */
  const present = async (path: string): Promise<FileFacts> => {
    const facts = await deps.facts(path);
    if (!facts || !facts.isFile) {
      throw new LocalFileRefused(FILES_WORDS.missing(fileNameOf(path)));
    }
    return facts;
  };

  const checkedKind = (path: string): FileKind => {
    const kind = fileKindOf(path);
    if (!kind) {
      throw new LocalFileRefused(fileRefusalOf(path));
    }
    return kind;
  };

  /** The file as text; refused when it is not there, a folder, or too large. */
  const readFile = async (path: string): Promise<LocalFile> => {
    const kind = checkedKind(path);
    const name = fileNameOf(path);
    const facts = await deps.facts(path);
    if (!facts) {
      throw new LocalFileRefused(FILES_WORDS.missing(name));
    }
    if (!facts.isFile) {
      throw new LocalFileRefused(`${name} is a folder, not a file.`);
    }
    if (facts.size > MAX_FILE_BYTES) {
      throw new LocalFileRefused(
        `${name} is ${Math.round(facts.size / (1024 * 1024))} MB: a ${FILE_KIND_FACTS[kind].noun} file of more than ${MAX_FILE_BYTES / (1024 * 1024)} MB is not opened.`
      );
    }
    const text = await deps.readText(path);
    return { path, name, kind, text, mtimeMs: facts.mtimeMs };
  };

  return {
    async open(path) {
      const file = await readFile(path);
      known.set(path, file.mtimeMs);
      watch(path);
      remember(path);
      return file;
    },
    read: readFile,
    async save({ path, text, mtimeMs }) {
      checkedKind(path);
      // One save of a file at a time: the second is judged after the first is written.
      return inTurn([path], async (): Promise<FileSaveResult> => {
        if (mtimeMs !== null) {
          const facts = await deps.facts(path);
          if (!facts || !facts.isFile) {
            return { saved: false, why: 'gone' };
          }
          if (facts.mtimeMs !== mtimeMs) {
            return { saved: false, why: 'changed' };
          }
        }
        await deps.writeText(path, text);
        const written = await deps.facts(path);
        if (!written) {
          throw new LocalFileRefused(
            `${fileNameOf(path)} was written and is not there: its folder may be gone.`
          );
        }
        known.set(path, written.mtimeMs);
        watch(path);
        remember(path);
        return { saved: true, mtimeMs: written.mtimeMs };
      });
    },
    close(path) {
      watches.get(path)?.();
      watches.delete(path);
      known.delete(path);
    },
    recent,
    async listed() {
      return Promise.all(
        recent().map(async one => {
          // A file that cannot be looked at (its folder closed to this
          // account) stays in the list, without when it changed.
          const facts = await deps.facts(one.path).catch(error => {
            deps.log(`${one.path} was not looked at: ${message(error)}`);
            return null;
          });
          return facts && facts.isFile
            ? { ...one, changedAt: new Date(facts.mtimeMs).toISOString() }
            : one;
        })
      );
    },
    forget(path) {
      const kept = recent().filter(one => one.path !== path);
      deps.writeRecent({ files: kept });
      tell(recentListeners, undefined);
      return kept;
    },
    async rename(path, name) {
      const kind = checkedKind(path);
      if (fileNameOf(name) !== name || fileKindOf(name) !== kind) {
        throw new LocalFileRefused(
          `${fileNameOf(path)} keeps its kind and its folder: ${name} is not a ${FILE_KIND_FACTS[kind].noun}'s name.`
        );
      }
      const to = join(dirname(path), name);
      // The file and the place it goes to are held from the look at the
      // disk to the end of the move: no save writes either meanwhile.
      return inTurn([path, to], async (): Promise<FileRenamed> => {
        const facts = await present(path);
        if (to === path) {
          return {
            path,
            name,
            mtimeMs: facts.mtimeMs,
            mtimeMsBefore: facts.mtimeMs,
          };
        }
        if (await deps.facts(to)) {
          throw new LocalFileRefused(FILES_WORDS.nameTaken(name));
        }
        const wasWatched = unwatch(path);
        try {
          await deps.move(path, to);
        } catch (error) {
          if (wasWatched) {
            known.set(path, facts.mtimeMs);
            watch(path);
          }
          throw error;
        }
        const moved = await deps.facts(to);
        if (!moved) {
          throw new LocalFileRefused(
            `${name} was renamed and is not there: its folder may be gone.`
          );
        }
        if (wasWatched) {
          known.set(to, moved.mtimeMs);
          watch(to);
        }
        // The file keeps its place among the recent ones, under its new name.
        deps.writeRecent({
          files: recent()
            .filter(one => one.path !== to)
            .map(one => (one.path === path ? { ...one, path: to, name } : one)),
        });
        deps.opened(to);
        tell(recentListeners, undefined);
        return {
          path: to,
          name,
          mtimeMs: moved.mtimeMs,
          mtimeMsBefore: facts.mtimeMs,
        };
      });
    },
    async trash(path) {
      checkedKind(path);
      return inTurn([path], async (): Promise<void> => {
        const facts = await present(path);
        const wasWatched = unwatch(path);
        try {
          await deps.trash(path);
        } catch (error) {
          if (wasWatched) {
            known.set(path, facts.mtimeMs);
            watch(path);
          }
          throw error;
        }
        deps.writeRecent({ files: recent().filter(one => one.path !== path) });
        tell(recentListeners, undefined);
      });
    },
    watched: () => [...watches.keys()],
    onChanged(listener) {
      changedListeners.add(listener);
      return () => changedListeners.delete(listener);
    },
    onRecentChanged(listener) {
      recentListeners.add(listener);
      return () => recentListeners.delete(listener);
    },
    stop() {
      for (const stopWatch of watches.values()) {
        stopWatch();
      }
      watches.clear();
      known.clear();
    },
  };
}

/**
 * The files a command line names: each argument that is not an option and
 * ends in one of the three extensions, made absolute from where the command
 * ran.
 *
 * @param argv - The arguments after the executable.
 * @param cwd - Where the command ran.
 *
 * @returns The paths.
 */
export function filesInArguments(
  argv: readonly string[],
  cwd: string
): string[] {
  return argv
    .filter(argument => !argument.startsWith('-') && fileKindOf(argument))
    .map(argument => resolve(cwd, argument));
}

/**
 * A path picked in a save dialog, of the kind asked: the kind's extension
 * is added when the person typed none of it.
 *
 * @param picked - What the dialog answered.
 * @param kind - The kind of file.
 *
 * @returns The path, ending in the kind's extension.
 */
export function pathOfKind(picked: string, kind: FileKind): string {
  return fileKindOf(picked) === kind
    ? picked
    : `${picked}${FILE_KIND_FACTS[kind].extension}`;
}

// --- the wiring ------------------------------------------------------------

const recentPath = (): string =>
  join(app.getPath('userData'), RECENT_FILES_FILE);

/** What names the file a save writes beside the file: random, so nobody puts an entry there first. */
export const besideToken = (): string => randomBytes(12).toString('hex');

/**
 * Writes beside the file, then renames over it; a file already there keeps
 * its permissions. The file beside has a name nobody can tell beforehand
 * and is created here or not at all (`wx`): an entry already there under
 * that name — a link put there to send the text elsewhere — is neither
 * written through nor removed, and the save is refused.
 *
 * @param path - The file.
 * @param text - Its new text.
 * @param token - What names the file beside.
 */
export async function writeBesideThenRename(
  path: string,
  text: string,
  token: () => string = besideToken
): Promise<void> {
  const beside = `${path}.${token()}.tmp`;
  const before = await stat(path).catch(() => null);
  const mode = before ? before.mode & 0o7777 : null;
  // Refused when anything is there: nothing of another's is touched.
  const created = await open(beside, 'wx', mode ?? 0o666);
  try {
    try {
      await created.writeFile(text, 'utf8');
      if (mode !== null) {
        await created.chmod(mode);
      }
    } finally {
      await created.close();
    }
    await rename(beside, path);
  } catch (error) {
    await rm(beside, { force: true });
    throw error;
  }
}

/**
 * Moves a file to a path where nothing is: copied there only when nothing
 * is (`COPYFILE_EXCL`), then removed from where it was. A file already
 * there is never written over.
 *
 * @param from - The file.
 * @param to - Where it goes.
 */
export async function moveWhereNothingIs(
  from: string,
  to: string
): Promise<void> {
  try {
    await copyFile(from, to, constants.COPYFILE_EXCL);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new LocalFileRefused(FILES_WORDS.nameTaken(fileNameOf(to)));
    }
    throw error;
  }
  await rm(from);
}

/** The app's service: the machine's file system, the app's user data folder. */
export const localFiles: LocalFiles = createLocalFiles({
  facts: async path => {
    try {
      const read = await stat(path);
      return { mtimeMs: read.mtimeMs, size: read.size, isFile: read.isFile() };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  },
  readText: path => readFile(path, 'utf8'),
  writeText: writeBesideThenRename,
  move: moveWhereNothingIs,
  trash: path => shell.trashItem(path),
  watch: (path, changed) => {
    const listener = (): void => changed();
    watchFile(path, { interval: WATCH_INTERVAL_MS }, listener);
    return () => unwatchFile(path, listener);
  },
  readRecent: () => {
    try {
      return JSON.parse(readFileSync(recentPath(), 'utf8'));
    } catch {
      return undefined;
    }
  },
  writeRecent: value => {
    const path = recentPath();
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(value, null, 2));
  },
  now: () => new Date().toISOString(),
  opened: path => app.addRecentDocument(path),
  log: line => log.info(`[Files] ${line}`),
});

function send(channel: string, payload?: unknown): void {
  const window = getMainWindow();
  if (window && !window.isDestroyed()) {
    window.webContents.send(channel, payload);
  }
}

/** The paths the OS asked for and the page has not been told yet. */
const asked: string[] = [];

/** Whether the page listens for `files:open-asked`. */
let pageListens = false;

/**
 * The OS, the menu or a second launch asks the app to open a file: told to
 * the page when it listens, kept for it otherwise; a file of another kind
 * is refused in a dialog saying what the app opens.
 *
 * @param path - The file's absolute path.
 */
export function askOpenFile(path: string): void {
  if (!fileKindOf(path)) {
    log.warn(`[Files] ${fileRefusalOf(path)}`);
    dialog.showErrorBox(app.getName(), fileRefusalOf(path));
    return;
  }
  const window = getMainWindow();
  if (!window || window.isDestroyed()) {
    asked.push(path);
    if (app.isReady()) {
      createWindow();
    }
    return;
  }
  if (window.isMinimized()) {
    window.restore();
  }
  window.show();
  window.focus();
  if (pageListens) {
    send(IPC.filesOpenAsked, { path });
  } else {
    asked.push(path);
  }
}

/** The names of the files with unsaved changes, as the page last said. */
let unsaved: string[] = [];

/** The person chose: the window closes whatever is unsaved. */
let closing = false;

/** The app is quitting, not only its window closing. */
let quitting = false;

function closeNow(window: BrowserWindow): void {
  closing = true;
  if (quitting) {
    app.quit();
  } else if (!window.isDestroyed()) {
    window.close();
  }
}

/** Asks before a window closes over unsaved files: save, do not save, or stay. */
function guardUnsaved(window: BrowserWindow): void {
  closing = false;
  pageListens = false;
  window.on('close', event => {
    const question = closing ? null : unsavedQuestionOf(unsaved);
    if (!question) {
      return;
    }
    event.preventDefault();
    const answer = dialog.showMessageBoxSync(window, {
      type: 'warning',
      message: question.message,
      detail: question.detail,
      buttons: question.buttons,
      defaultId: UNSAVED_CHOICES.indexOf('save'),
      cancelId: UNSAVED_CHOICES.indexOf('cancel'),
      noLink: true,
    });
    const choice = UNSAVED_CHOICES[answer] ?? 'cancel';
    if (choice === 'discard') {
      closeNow(window);
    } else if (choice === 'save') {
      // The page saves each file and answers `files:saved-all`.
      send(IPC.filesSaveAll);
    } else {
      quitting = false;
    }
  });
  window.on('closed', () => {
    unsaved = [];
    pageListens = false;
    localFiles.stop();
  });
}

/** The folder a dialog opens in: the last file's, else the person's documents. */
function dialogFolder(): string {
  const [last] = localFiles.recent();
  return last ? fileFolderOf(last.path) : app.getPath('documents');
}

const filterOf = (kind: FileKind): Electron.FileFilter => ({
  name: FILE_KIND_FACTS[kind].filter,
  extensions: [FILE_KIND_FACTS[kind].extension.slice(1)],
});

async function pickSavePath(
  kind: FileKind,
  defaultPath: string,
  title: string
): Promise<string | null> {
  const options: Electron.SaveDialogOptions = {
    title,
    defaultPath,
    filters: [filterOf(kind)],
    properties: ['createDirectory', 'showOverwriteConfirmation'],
  };
  const window = getMainWindow();
  const picked = window
    ? await dialog.showSaveDialog(window, options)
    : await dialog.showSaveDialog(options);
  return picked.canceled || !picked.filePath
    ? null
    : pathOfKind(picked.filePath, kind);
}

/**
 * Registers the files' handlers, the watch's and the recent files' events,
 * and the guard of the window's close. Called once, after the app is ready.
 */
export function registerLocalFilesIpc(): void {
  ipcMain.handle(IPC.filesOpen, async (_event, argument: unknown) =>
    localFiles.open(readFilePath(argument, IPC.filesOpen))
  );
  ipcMain.handle(IPC.filesPick, async (_event, argument: unknown) => {
    const { kind } = readFilesPick(argument);
    const options: Electron.OpenDialogOptions = {
      title: kind ? `Open a ${FILE_KIND_FACTS[kind].noun}` : 'Open a file',
      defaultPath: dialogFolder(),
      properties: ['openFile'],
      filters: kind
        ? [filterOf(kind)]
        : [
            {
              name: 'Decks, spreadsheets, boards and documents',
              extensions: [...FILE_EXTENSIONS],
            },
            ...FILE_KINDS.map(filterOf),
          ],
    };
    const window = getMainWindow();
    const picked = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options);
    const [path] = picked.filePaths;
    return picked.canceled || !path ? null : localFiles.open(path);
  });
  ipcMain.handle(IPC.filesCreate, async (_event, argument: unknown) => {
    const { kind, name, text } = readFilesCreate(argument);
    const path = await pickSavePath(
      kind,
      join(dialogFolder(), name),
      `New ${FILE_KIND_FACTS[kind].noun}`
    );
    if (!path) {
      return null;
    }
    // The dialog asked before replacing a file already there.
    await localFiles.save({ path, text, mtimeMs: null });
    return localFiles.open(path);
  });
  ipcMain.handle(IPC.filesSave, async (_event, argument: unknown) =>
    localFiles.save(readFileSave(argument))
  );
  ipcMain.handle(IPC.filesPickSaveAs, async (_event, argument: unknown) => {
    const from = readFilePath(argument, IPC.filesPickSaveAs);
    const kind = fileKindOf(from) as FileKind;
    const path = await pickSavePath(
      kind,
      from,
      `Save the ${FILE_KIND_FACTS[kind].noun} as`
    );
    return path ? { path } : null;
  });
  ipcMain.handle(IPC.filesClose, async (_event, argument: unknown) => {
    localFiles.close(readFilePath(argument, IPC.filesClose));
  });
  ipcMain.handle(IPC.filesRead, async (_event, argument: unknown) =>
    localFiles.read(readFilePath(argument, IPC.filesRead))
  );
  ipcMain.handle(IPC.filesRecent, async () => localFiles.listed());
  ipcMain.handle(IPC.filesForgetRecent, async (_event, argument: unknown) =>
    localFiles.forget(readFilePath(argument, IPC.filesForgetRecent))
  );
  ipcMain.handle(IPC.filesRename, async (_event, argument: unknown) => {
    const { path, name } = readFilesRename(argument);
    return localFiles.rename(path, name);
  });
  ipcMain.handle(IPC.filesTrash, async (_event, argument: unknown) =>
    localFiles.trash(readFilePath(argument, IPC.filesTrash))
  );
  ipcMain.handle(IPC.filesUnsaved, async (_event, argument: unknown) => {
    unsaved = readFilesUnsaved(argument);
  });
  ipcMain.handle(IPC.filesAsked, async () => {
    pageListens = true;
    return asked.splice(0);
  });
  ipcMain.handle(IPC.filesSavedAll, async (_event, argument: unknown) => {
    const window = getMainWindow();
    if (readFilesSavedAll(argument) && window) {
      unsaved = [];
      closeNow(window);
    } else {
      // A file was not saved: the window stays, the page says which.
      quitting = false;
    }
  });
  localFiles.onChanged(change => send(IPC.filesChanged, change));
  localFiles.onRecentChanged(() => send(IPC.filesRecentChanged));
  onMainWindow(guardUnsaved);
}

/**
 * What the OS asks before the app is ready, and after: a file opened with
 * the app (`open-file`, macOS), one named on the command line (Windows and
 * Linux: a double-click runs the app with the file's path), a second launch
 * (its files go to the running app, which comes forward), and the quit the
 * window's close must know of. Called at start, before `app.whenReady()`.
 *
 * @returns Whether this launch goes on: false when another one runs and was handed the files.
 */
export function followFilesTheOsAsks(): boolean {
  if (!app.requestSingleInstanceLock()) {
    return false;
  }
  app.on('open-file', (event, path) => {
    event.preventDefault();
    askOpenFile(path);
  });
  app.on('second-instance', (_event, argv, cwd) => {
    const window = getMainWindow();
    if (window && !window.isDestroyed()) {
      if (window.isMinimized()) {
        window.restore();
      }
      window.focus();
    }
    for (const path of filesInArguments(argv.slice(1), cwd)) {
      askOpenFile(path);
    }
  });
  app.on('before-quit', () => {
    quitting = true;
  });
  asked.push(...filesInArguments(process.argv.slice(1), process.cwd()));
  return true;
}
