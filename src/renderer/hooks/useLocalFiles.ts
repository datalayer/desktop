/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The files of this machine open in the app: decks, spreadsheets and
 * documents, each on its own page (`pages/FileEditor`). The hook holds the
 * list and what every way in shares — Spaces' *This machine*, Home's
 * recent files, the menu bar, the command palette, a file the OS asked
 * for:
 *
 * - a file opened by its path, picked in the OS dialog, or created from a
 *   title (its text from its package's starter, written where the person
 *   chose); one already open is brought forward, not opened twice;
 * - which files hold unsaved changes, told to the main process so the
 *   window does not close over them unasked, and saved when the person
 *   chose *Save all* there — answered only once every file is written and
 *   none holds a change made meanwhile;
 * - an editor of something that is no file of this machine (a deck or a
 *   spreadsheet of a space, `pages/SpaceFileEditor`) joins the same guard
 *   while it is shown (`UnsavedGuard`, `contexts/UnsavedGuardContext`): its
 *   unsaved changes are asked about before the window closes and saved by
 *   *Save all*, as a file's are;
 * - a file closed: asked first when it holds unsaved changes, and not
 *   watched any more;
 * - a file renamed in its folder or moved to the trash, open or not: its
 *   new name is asked, the trash is confirmed; an open file's page goes on
 *   at the new name, and one moved to the trash is closed;
 * - the save keys (⌘S / Ctrl+S, with Shift for *Save as…*): the file in
 *   front is saved, and no other one — every open file stays mounted, and
 *   the editors' own listeners on `window` would each save theirs.
 *
 * They are the machine's, not the account's: they are opened, edited and
 * saved signed out too, and signing out keeps them open.
 *
 * @module renderer/hooks/useLocalFiles
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FilesAction } from '../../shared/commands';
import {
  type FileKind,
  fileIdOf,
  fileKindOf,
  fileNameFromTitle,
  fileNameOf,
  FILES_WORDS,
} from '../../shared/files';
import type { LocalFile } from '../../shared/types/ipc.types';
import { starterTextOf } from '../files/starters';
import type { FileEditorHandle, OpenFile } from '../pages/FileEditor';

/** A file open in the app, with what was read when it was opened. */
export interface OpenedFile {
  file: OpenFile;
  opened: LocalFile;
}

/** What the app does when the open files change. */
export interface LocalFilesHost {
  /** A file was opened or asked for again: its page comes forward. */
  onFront: (id: string) => void;
  /** A file was closed; the files still open, in order. */
  onClosed: (id: string, remaining: readonly OpenFile[]) => void;
  /** The file in front now; null when another page is. */
  front: () => string | null;
}

/**
 * What a key asks of the file in front: ⌘S / Ctrl+S saves, with Shift it
 * saves as. Either modifier on any OS, as the editors' own listeners read
 * it.
 *
 * @param event - The key pressed.
 *
 * @returns The action, or null for another key.
 */
export function saveKeyOf(
  event: Pick<
    KeyboardEvent,
    'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'
  >
): 'save' | 'save-as' | null {
  if (
    !(event.metaKey || event.ctrlKey) ||
    event.altKey ||
    event.key.toLowerCase() !== 's'
  ) {
    return null;
  }
  return event.shiftKey ? 'save-as' : 'save';
}

/** An editor that is no file of this machine, as the unsaved guard knows it. */
export interface UnsavedGuest {
  /** What the window's question names it. */
  name: string;
  /** Saves what it holds. Answers whether it was written. */
  save: () => Promise<boolean>;
}

/** What an editor asks of the guard of unsaved changes: the window does not close over them unasked. */
export interface UnsavedGuard {
  /** An editor is shown, under an id of its own. Returns its leaving: its unsaved changes are not asked about any more. */
  join: (id: string, guest: UnsavedGuest) => () => void;
  /** Whether the editor of an id holds unsaved changes now. */
  setUnsaved: (id: string, unsaved: boolean) => void;
}

/** A file a question is asked about. */
export interface FileAsked {
  path: string;
  name: string;
  kind: FileKind;
}

const fileAskedOf = (path: string): FileAsked | null => {
  const kind = fileKindOf(path);
  return kind ? { path, name: fileNameOf(path), kind } : null;
};

/** The open files and what is done with them. */
export interface LocalFilesState {
  files: readonly OpenedFile[];
  /** The ids of the files with unsaved changes. */
  unsaved: ReadonlySet<string>;
  /** Why the last open or creation was refused; `''` for nothing. */
  said: string;
  /** The kind whose new file's title is being asked; null otherwise. */
  asking: FileKind | null;
  /** The file whose close is being confirmed; null otherwise. */
  closing: OpenFile | null;
  /** The file whose new name is being asked; null otherwise. */
  renaming: FileAsked | null;
  /** The file whose move to the trash is being confirmed; null otherwise. */
  trashing: (FileAsked & { unsaved: boolean }) | null;
  openPath: (path: string) => Promise<void>;
  pick: (kind?: FileKind) => Promise<void>;
  /** Asks the title of a new file of a kind. */
  ask: (kind: FileKind) => void;
  /** The title asked: the file created; undefined declines. */
  answer: (title: string | undefined) => Promise<void>;
  /**
   * A new file written with a given text (a copy of an artifact of a
   * space): the person chooses where, and the file opens. A refusal is
   * thrown to the one who asked.
   */
  createWith: (kind: FileKind, title: string, text: string) => Promise<void>;
  /** Closes a file; asks first when it holds unsaved changes. */
  close: (id: string) => void;
  /** The close asked about: saved then closed, closed as it is, or kept open. */
  confirmClose: (choice: 'save' | 'discard' | 'cancel') => Promise<void>;
  /** Asks the new name of a file, open or not. */
  askRename: (path: string) => void;
  /** The name asked: the file renamed in its folder; undefined declines. */
  answerRename: (title: string | undefined) => Promise<void>;
  /** Asks before a file, open or not, is moved to the trash. */
  askTrash: (path: string) => void;
  /** The trash asked about: the file moved there and closed, or kept. */
  confirmTrash: (move: boolean) => Promise<void>;
  setUnsaved: (id: string, unsaved: boolean) => void;
  /** The guard as another editor than a file's joins it. */
  guard: UnsavedGuard;
  /** *Save as…* wrote a file elsewhere. */
  moved: (id: string, path: string) => void;
  /** Whether another open file than `butId` is the one at `path`. */
  holds: (path: string, butId: string) => boolean;
  /** Keeps the page's handle of a file, for Save from the menu and *Save all*. */
  handle: (id: string, handle: FileEditorHandle | null) => void;
  /** Runs a command on the files: the menu's, the palette's. */
  run: (action: FilesAction, frontId: string | null) => void;
}

function message(error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  // Electron prefixes a refusal of the main process with its channel.
  return said.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

/**
 * The open files of this machine.
 *
 * @param host - What the app does when a file comes forward or is closed.
 *
 * @returns The files and their actions.
 */
export function useLocalFiles(host: LocalFilesHost): LocalFilesState {
  const [files, setFiles] = useState<readonly OpenedFile[]>([]);
  const [unsaved, setUnsavedIds] = useState<ReadonlySet<string>>(new Set());
  const [said, setSaid] = useState('');
  const [asking, setAsking] = useState<FileKind | null>(null);
  const [closing, setClosing] = useState<OpenFile | null>(null);
  const [renaming, setRenaming] = useState<FileAsked | null>(null);
  const [trashing, setTrashing] = useState<
    (FileAsked & { unsaved: boolean }) | null
  >(null);
  const handles = useRef(new Map<string, FileEditorHandle>());
  // The editors that are no file of this machine, while they are shown.
  const guests = useRef(new Map<string, UnsavedGuest>());
  // The files with unsaved changes as their pages last said, known at once:
  // what a save is checked against when it comes back.
  const dirty = useRef(new Set<string>());
  // The files a Save or a Save as… of the menu or the keys is under way for.
  const busy = useRef(new Set<string>());
  // What the OS asked for before the page listened: asked once, also when
  // the effect is replayed, since the main process forgets it once told.
  const askedFirst = useRef<Promise<string[]> | null>(null);
  const askedTaken = useRef(false);
  const now = useRef({ files, unsaved, host });
  now.current = { files, unsaved, host };

  const show = useCallback((read: LocalFile) => {
    const open = now.current.files;
    const already = open.find(one => one.file.path === read.path);
    if (already) {
      now.current.host.onFront(already.file.id);
      return;
    }
    let id = fileIdOf(read.path);
    while (open.some(one => one.file.id === id)) {
      id = `${id}x`;
    }
    const file: OpenFile = {
      id,
      path: read.path,
      name: read.name,
      kind: read.kind,
    };
    const next = [...open, { file, opened: read }];
    now.current = { ...now.current, files: next };
    setFiles(next);
    now.current.host.onFront(id);
  }, []);

  const openPath = useCallback(
    async (path: string) => {
      const already = now.current.files.find(one => one.file.path === path);
      if (already) {
        now.current.host.onFront(already.file.id);
        return;
      }
      setSaid('');
      try {
        show(await window.desktopAPI.files.open(path));
      } catch (error) {
        setSaid(message(error));
      }
    },
    [show]
  );

  const pick = useCallback(
    async (kind?: FileKind) => {
      setSaid('');
      try {
        const read = await window.desktopAPI.files.pick(kind);
        if (read) {
          show(read);
        }
      } catch (error) {
        setSaid(message(error));
      }
    },
    [show]
  );

  const answer = useCallback(
    async (title: string | undefined) => {
      const kind = asking;
      setAsking(null);
      const named = title?.trim();
      if (!kind || !named) {
        return;
      }
      setSaid('');
      try {
        const read = await window.desktopAPI.files.create(
          kind,
          fileNameFromTitle(named, kind),
          await starterTextOf(kind, named)
        );
        if (read) {
          show(read);
        }
      } catch (error) {
        setSaid(message(error));
      }
    },
    [asking, show]
  );

  const createWith = useCallback(
    async (kind: FileKind, title: string, text: string) => {
      const read = await window.desktopAPI.files.create(
        kind,
        fileNameFromTitle(title, kind),
        text
      );
      if (read) {
        show(read);
      }
    },
    [show]
  );

  const remove = useCallback((id: string) => {
    const closed = now.current.files.find(one => one.file.id === id);
    if (closed) {
      // Not shown any more: not watched.
      void window.desktopAPI.files.close(closed.file.path);
    }
    dirty.current.delete(id);
    const remaining = now.current.files.filter(one => one.file.id !== id);
    now.current = { ...now.current, files: remaining };
    setFiles(remaining);
    setUnsavedIds(before => {
      if (!before.has(id)) {
        return before;
      }
      const next = new Set(before);
      next.delete(id);
      return next;
    });
    handles.current.delete(id);
    now.current.host.onClosed(
      id,
      remaining.map(one => one.file)
    );
  }, []);

  const close = useCallback(
    (id: string) => {
      const found = now.current.files.find(one => one.file.id === id);
      if (!found) {
        return;
      }
      if (now.current.unsaved.has(id)) {
        setClosing(found.file);
      } else {
        remove(id);
      }
    },
    [remove]
  );

  const confirmClose = useCallback(
    async (choice: 'save' | 'discard' | 'cancel') => {
      const file = closing;
      setClosing(null);
      if (!file || choice === 'cancel') {
        return;
      }
      if (choice === 'save') {
        const written = await handles.current.get(file.id)?.save();
        if (!written || dirty.current.has(file.id)) {
          // Not written, or changed while it was: the file stays open, its
          // page says which.
          now.current.host.onFront(file.id);
          return;
        }
      }
      remove(file.id);
    },
    [closing, remove]
  );

  const setUnsaved = useCallback((id: string, unsavedNow: boolean) => {
    if (unsavedNow) {
      dirty.current.add(id);
    } else {
      dirty.current.delete(id);
    }
    setUnsavedIds(before => {
      if (before.has(id) === unsavedNow) {
        return before;
      }
      const next = new Set(before);
      if (unsavedNow) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);

  const join = useCallback(
    (id: string, guest: UnsavedGuest) => {
      if (
        guests.current.has(id) ||
        now.current.files.some(one => one.file.id === id)
      ) {
        throw new Error(`An editor is already open under the id ${id}.`);
      }
      guests.current.set(id, guest);
      return () => {
        guests.current.delete(id);
        setUnsaved(id, false);
      };
    },
    [setUnsaved]
  );

  const guard = useMemo<UnsavedGuard>(
    () => ({ join, setUnsaved }),
    [join, setUnsaved]
  );

  const moved = useCallback((id: string, path: string) => {
    const kind = fileKindOf(path);
    if (!kind) {
      return;
    }
    const next = now.current.files.map(one =>
      one.file.id === id
        ? { ...one, file: { id, path, name: fileNameOf(path), kind } }
        : one
    );
    now.current = { ...now.current, files: next };
    setFiles(next);
  }, []);

  /** A sentence about a file: on its page when it is open, else where the files are listed. */
  const say = useCallback((path: string, sentence: string) => {
    const open = now.current.files.find(one => one.file.path === path);
    const page = open ? handles.current.get(open.file.id) : undefined;
    if (page) {
      page.refused(sentence);
    } else {
      setSaid(sentence);
    }
  }, []);

  const askRename = useCallback((path: string) => {
    setRenaming(fileAskedOf(path));
  }, []);

  const answerRename = useCallback(
    async (title: string | undefined) => {
      const file = renaming;
      setRenaming(null);
      const named = title?.trim();
      if (!file || !named) {
        return;
      }
      const name = fileNameFromTitle(named, file.kind);
      if (name === file.name) {
        return;
      }
      setSaid('');
      try {
        const renamed = await window.desktopAPI.files.rename(file.path, name);
        const open = now.current.files.find(one => one.file.path === file.path);
        if (open) {
          // The page goes on at the new name: its next save writes there.
          handles.current.get(open.file.id)?.renamed(renamed);
          moved(open.file.id, renamed.path);
        }
      } catch (error) {
        say(file.path, message(error));
      }
    },
    [renaming, moved, say]
  );

  const askTrash = useCallback((path: string) => {
    const file = fileAskedOf(path);
    const open = now.current.files.find(one => one.file.path === path);
    setTrashing(
      file
        ? {
            ...file,
            unsaved: open ? now.current.unsaved.has(open.file.id) : false,
          }
        : null
    );
  }, []);

  const confirmTrash = useCallback(
    async (move: boolean) => {
      const file = trashing;
      setTrashing(null);
      if (!file || !move) {
        return;
      }
      setSaid('');
      try {
        await window.desktopAPI.files.trash(file.path);
      } catch (error) {
        say(file.path, message(error));
        return;
      }
      const open = now.current.files.find(one => one.file.path === file.path);
      if (open) {
        remove(open.file.id);
      }
    },
    [trashing, remove, say]
  );

  const holds = useCallback(
    (path: string, butId: string) =>
      now.current.files.some(
        one => one.file.path === path && one.file.id !== butId
      ),
    []
  );

  const handle = useCallback((id: string, given: FileEditorHandle | null) => {
    if (given) {
      handles.current.set(id, given);
    } else {
      handles.current.delete(id);
    }
  }, []);

  const run = useCallback(
    (action: FilesAction, frontId: string | null) => {
      switch (action.act) {
        case 'new':
          setAsking(action.file);
          return;
        case 'open':
          void pick();
          return;
        case 'save':
        case 'save-as': {
          const page = frontId ? handles.current.get(frontId) : undefined;
          // One at a time a file: the keys and the menu's shortcut may both
          // answer one press.
          if (!frontId || !page || busy.current.has(frontId)) {
            return;
          }
          busy.current.add(frontId);
          const asked = action.act === 'save' ? page.save() : page.saveAs();
          void asked
            .catch(() => false)
            .finally(() => busy.current.delete(frontId));
          return;
        }
        case 'rename':
        case 'trash': {
          const front = now.current.files.find(one => one.file.id === frontId);
          if (!front) {
            setSaid(FILES_WORDS.noFileInFront);
            return;
          }
          if (action.act === 'rename') {
            askRename(front.file.path);
          } else {
            askTrash(front.file.path);
          }
          return;
        }
      }
    },
    [pick, askRename, askTrash]
  );

  // The save keys are the app's while a file is open: the file in front is
  // saved (or saved as), and the press goes no further up — the editors
  // listen on `window`, the hidden ones too.
  const anyOpen = files.length > 0;
  useEffect(() => {
    if (!anyOpen) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent): void => {
      const act = saveKeyOf(event);
      if (!act) {
        return;
      }
      event.stopPropagation();
      const frontId = now.current.host.front();
      if (frontId) {
        event.preventDefault();
        run({ act }, frontId);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [anyOpen, run]);

  // The main process is told what holds unsaved changes, the files and
  // the other editors: its window does not close over them unasked.
  useEffect(() => {
    const names = [
      ...files
        .filter(one => unsaved.has(one.file.id))
        .map(one => one.file.name),
      ...[...guests.current]
        .filter(([id]) => unsaved.has(id))
        .map(([, guest]) => guest.name),
    ];
    void window.desktopAPI.files.unsaved(names);
  }, [files, unsaved]);

  // What the OS asked for before the page listened, then as it asks; and
  // *Save all*, chosen as the window closes.
  useEffect(() => {
    const api = window.desktopAPI.files;
    let alive = true;
    askedFirst.current ??= api.asked();
    void askedFirst.current.then(paths => {
      if (alive && !askedTaken.current) {
        askedTaken.current = true;
        for (const path of paths) {
          void openPath(path);
        }
      }
    });
    const offAsked = api.onOpenAsked(path => void openPath(path));
    const offSaveAll = api.onSaveAll(() => {
      const ids = [...dirty.current];
      void Promise.all(
        ids.map(async id => {
          try {
            const page = handles.current.get(id) ?? guests.current.get(id);
            return (await page?.save()) ?? false;
          } catch {
            return false;
          }
        })
      ).then(written =>
        // Written, each of them, and nothing changed meanwhile: a file
        // edited during the write, or after the list was taken, keeps the
        // window open.
        api.savedAll(written.every(Boolean) && dirty.current.size === 0)
      );
    });
    return () => {
      alive = false;
      offAsked();
      offSaveAll();
    };
  }, [openPath]);

  return useMemo(
    () => ({
      files,
      unsaved,
      said,
      asking,
      closing,
      renaming,
      trashing,
      openPath,
      pick,
      ask: setAsking,
      answer,
      createWith,
      close,
      confirmClose,
      askRename,
      answerRename,
      askTrash,
      confirmTrash,
      setUnsaved,
      guard,
      moved,
      holds,
      handle,
      run,
    }),
    [
      files,
      unsaved,
      said,
      asking,
      closing,
      renaming,
      trashing,
      openPath,
      pick,
      answer,
      createWith,
      close,
      confirmClose,
      askRename,
      answerRename,
      askTrash,
      confirmTrash,
      setUnsaved,
      guard,
      moved,
      holds,
      handle,
      run,
    ]
  );
}
