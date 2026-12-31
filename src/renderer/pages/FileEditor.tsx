/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A file of this machine, edited: a deck (`.deck`), a spreadsheet
 * (`.cells`), a document (`.docs`) or a notebook (`.ipynb`), in the editor
 * of its kind
 * (`components/files/*FileBody`, each its package's own editor, fetched
 * when a file of that kind is first opened).
 *
 * The page holds what they have in common:
 *
 * - **Save** writes the file where it is; **Save as…** asks another place
 *   of the same kind and goes on there — never the place of another file
 *   open in the app. The main process writes
 *   (`files:save`), and refuses when the file changed on disk since it was
 *   read: nothing is written over silently.
 * - **A change on disk** (another program, the decks server, a pull) is
 *   read again at once when the page holds no unsaved change — none when
 *   the change is told, and none still when the read comes back; with
 *   unsaved changes the person chooses: *Reload from disk*, or *Keep my changes*
 *   (the next save replaces what is on disk). A file moved or deleted says
 *   so; saving writes it again.
 * - The file is watched from its opening to its closing; the list of open
 *   files (`hooks/useLocalFiles`) ends the watch, not this page's unmount.
 * - **Rename…** and **Move to the trash** ask the app (`hooks/useLocalFiles`),
 *   which renames the file in its folder or moves it to the OS's trash; a
 *   file renamed stays open, its unsaved changes kept. A rename is no
 *   read: a file another program wrote before it was renamed is still a
 *   change on disk at its new name, asked about as any other.
 * - A deck is also opened **with the deck agent**: the managed decks server
 *   of the file's folder, in its own window.
 *
 * @module renderer/pages/FileEditor
 */

import React, {
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Button, IconButton, Label, Spinner, Text } from '@primer/react';
import { Box, Notice, type NoticeTone } from '@datalayer/primer-addons';
import {
  AgentIcon,
  AlertIcon,
  FileDirectoryIcon,
  PencilIcon,
  TrashIcon,
} from '@primer/octicons-react';
import {
  type FileKind,
  fileFolderOf,
  fileNameOf,
  fileStemOf,
  FILES_WORDS,
} from '../../shared/files';
import type { FileRenamed, LocalFile } from '../../shared/types/ipc.types';
import type { FileBodyHandle, FileBodyProps } from '../components/files/types';
import { FILE_ICONS } from '../navigation/icons';
import { installDeckPlugins } from '../plugins/desktopReactor';

/** A file open in the app. */
export interface OpenFile {
  /** Its place's id: the same while it is open, also once *Save as…* moved it. */
  id: string;
  path: string;
  name: string;
  kind: FileKind;
}

/** What the app asks of an open file's page. */
export interface FileEditorHandle {
  /** Saves the file where it is. Answers whether it was written. */
  save: () => Promise<boolean>;
  /** Asks another place and saves there. Answers whether it was written. */
  saveAs: () => Promise<boolean>;
  /** The file was renamed in its folder: the page goes on there, its unsaved changes kept. */
  renamed: (renamed: FileRenamed) => void;
  /** Something asked of the file was refused: the page says the sentence. */
  refused: (sentence: string) => void;
}

/** Props for {@link FileEditor}. */
export interface FileEditorProps {
  file: OpenFile;
  /** What the main process read when the file was opened. */
  opened: LocalFile;
  /** Told when the file comes to hold unsaved changes, and when it holds none. */
  onDirty: (dirty: boolean) => void;
  /** *Save as…* wrote the file elsewhere: it is that file from now on. */
  onMoved: (path: string) => void;
  /** Asks the file's new name. */
  onRename: () => void;
  /** Asks before the file is moved to the trash. */
  onTrash: () => void;
  /** Whether another file open in the app is the one at a path: *Save as…* does not write there. */
  taken: (path: string) => boolean;
}

type Body = React.LazyExoticComponent<
  React.ForwardRefExoticComponent<
    FileBodyProps & React.RefAttributes<FileBodyHandle>
  >
>;

/** The editor of each kind, fetched when first shown: also the editor of a space's deck, spreadsheet or board (`pages/SpaceFileEditor`). */
export const BODIES: Record<FileKind, Body> = {
  deck: lazy(async () => {
    // The toolbar's buttons are contributions: there before the editor draws.
    await installDeckPlugins();
    return import('../components/files/DeckFileBody');
  }),
  cells: lazy(() => import('../components/files/CellsFileBody')),
  board: lazy(() => import('../components/files/BoardFileBody')),
  docs: lazy(() => import('../components/files/DocsFileBody')),
  ipynb: lazy(() => import('../components/files/NotebookFileBody')),
};

/** What the disk holds, against what the page read. */
type Disk = 'same' | 'changed' | 'gone';

function message(error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  // Electron prefixes a refusal of the main process with its channel.
  return said.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

const FileEditor = forwardRef<FileEditorHandle, FileEditorProps>(
  ({ file, opened, onDirty, onMoved, onRename, onTrash, taken }, ref) => {
    const [read, setRead] = useState({ text: opened.text, revision: 0 });
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [disk, setDisk] = useState<Disk>('same');
    const [said, setSaid] = useState<{ tone: NoticeTone; text: string } | null>(
      null
    );
    const body = useRef<FileBodyHandle>(null);
    // Where a save goes, and what the disk said of it when it was last read
    // or written; null writes whatever is there.
    const target = useRef<{ path: string; mtimeMs: number | null }>({
      path: opened.path,
      mtimeMs: opened.mtimeMs,
    });
    const dirtyNow = useRef(false);
    const told = useRef(onDirty);
    told.current = onDirty;
    const moved = useRef(onMoved);
    moved.current = onMoved;
    const takenNow = useRef(taken);
    takenNow.current = taken;

    const markDirty = useCallback((next: boolean) => {
      if (dirtyNow.current !== next) {
        dirtyNow.current = next;
        setDirty(next);
        told.current(next);
      }
    }, []);

    /**
     * Reads the file again. `whenClean` is the reload nobody asked for: it
     * shows what was read only when the page still is at that file and
     * still holds no unsaved change once the read is back; a change made
     * meanwhile is kept, and the person chooses.
     */
    const reload = useCallback(
      async (whenClean: boolean): Promise<'read' | 'kept' | 'refused'> => {
        const asked = target.current.path;
        let again: LocalFile;
        try {
          again = await window.desktopAPI.files.open(asked);
        } catch (error) {
          setSaid({ tone: 'danger', text: message(error) });
          return 'refused';
        }
        if (target.current.path !== asked) {
          // Saved elsewhere meanwhile: the page is that file now, and the
          // one read is not shown any more.
          void window.desktopAPI.files.close(asked);
          return 'kept';
        }
        if (whenClean && dirtyNow.current) {
          setDisk('changed');
          return 'kept';
        }
        target.current = { path: again.path, mtimeMs: again.mtimeMs };
        setRead(before => ({
          text: again.text,
          revision: before.revision + 1,
        }));
        markDirty(false);
        setDisk('same');
        return 'read';
      },
      [markDirty]
    );

    /**
     * The disk holds another text than the page read: read again when
     * nothing here is unsaved, else the person chooses.
     */
    const changedOnDisk = useCallback(() => {
      if (dirtyNow.current) {
        setDisk('changed');
        return;
      }
      const name = fileNameOf(target.current.path);
      void reload(true).then(done => {
        if (done === 'read') {
          setSaid({ tone: 'accent', text: FILES_WORDS.reloaded(name) });
        }
      });
    }, [reload]);

    // The file changed on disk, or is gone.
    useEffect(
      () =>
        window.desktopAPI.files.onChanged(change => {
          const at = target.current;
          if (change.path !== at.path || change.mtimeMs === at.mtimeMs) {
            return;
          }
          if (change.mtimeMs === null) {
            // Saving writes it again where it was.
            target.current = { path: at.path, mtimeMs: null };
            setDisk('gone');
            return;
          }
          changedOnDisk();
        }),
      [changedOnDisk]
    );

    const write = useCallback(async (text: string): Promise<void> => {
      const { path, mtimeMs } = target.current;
      let result;
      try {
        result = await window.desktopAPI.files.save({ path, text, mtimeMs });
      } catch (error) {
        setSaid({ tone: 'danger', text: message(error) });
        throw new Error(message(error));
      }
      const now = target.current.path;
      if (now !== path) {
        // The page moved to another path while the save was out (a rename,
        // a *Save as…*): the answer is about a file the page left, and is
        // neither where the next save goes nor what the disk is said to
        // hold. The body keeps its changes unsaved, for a save at the path
        // of now.
        const sentence = FILES_WORDS.renamedMeanwhile(fileNameOf(now));
        setSaid({ tone: 'danger', text: sentence });
        throw new Error(sentence);
      }
      if (!result.saved) {
        if (result.why === 'gone') {
          target.current = { path, mtimeMs: null };
        }
        setDisk(result.why);
        throw new Error(FILES_WORDS.refused(fileNameOf(path), result.why));
      }
      target.current = { path, mtimeMs: result.mtimeMs };
      setDisk('same');
    }, []);

    const save = useCallback(async (): Promise<boolean> => {
      if (!body.current) {
        return false;
      }
      setSaving(true);
      setSaid(null);
      try {
        const written = await body.current.save();
        if (written) {
          setSaid({
            tone: 'success',
            text: FILES_WORDS.saved(fileNameOf(target.current.path)),
          });
        }
        return written;
      } finally {
        setSaving(false);
      }
    }, []);

    const saveAs = useCallback(async (): Promise<boolean> => {
      const before = target.current;
      let picked: { path: string } | null;
      try {
        picked = await window.desktopAPI.files.pickSaveAs(before.path);
      } catch (error) {
        setSaid({ tone: 'danger', text: message(error) });
        return false;
      }
      if (!picked) {
        return false;
      }
      if (picked.path !== before.path && takenNow.current(picked.path)) {
        // Two pages on one file would each write over the other.
        setSaid({
          tone: 'danger',
          text: FILES_WORDS.openElsewhere(fileNameOf(picked.path)),
        });
        return false;
      }
      // The dialog asked before replacing a file already there.
      target.current = { path: picked.path, mtimeMs: null };
      const written = await save();
      if (!written) {
        target.current = before;
        return false;
      }
      if (picked.path !== before.path) {
        void window.desktopAPI.files.close(before.path);
        moved.current(picked.path);
      }
      return true;
    }, [save]);

    const renamed = useCallback(
      (to: FileRenamed) => {
        const at = target.current;
        setSaid({
          tone: 'success',
          text: FILES_WORDS.renamed(fileNameOf(at.path), to.name),
        });
        if (at.mtimeMs === null) {
          // The person chose to write whatever is there: still so.
          target.current = { path: to.path, mtimeMs: null };
          return;
        }
        if (to.mtimeMsBefore === at.mtimeMs) {
          // The file renamed is the one the page read.
          target.current = { path: to.path, mtimeMs: to.mtimeMs };
          return;
        }
        // Another program wrote the file before it was renamed: the page
        // keeps the time it read, so a save is refused until the person
        // chose, and a change on disk shown stays shown.
        target.current = { path: to.path, mtimeMs: at.mtimeMs };
        changedOnDisk();
      },
      [changedOnDisk]
    );

    const refused = useCallback((sentence: string) => {
      setSaid({ tone: 'danger', text: sentence });
    }, []);

    useImperativeHandle(ref, () => ({ save, saveAs, renamed, refused }), [
      save,
      saveAs,
      renamed,
      refused,
    ]);

    const withAgent = async () => {
      setSaid({ tone: 'neutral', text: FILES_WORDS.withAgentSays });
      try {
        const server = await window.desktopAPI.decks.openFile(file.path);
        setSaid({
          tone: 'success',
          text: `${file.name} is open with the deck agent, on the decks server of ${server.folderName}.`,
        });
      } catch (error) {
        setSaid({ tone: 'danger', text: message(error) });
      }
    };

    const KindIcon = FILE_ICONS[file.kind];
    const FileBody = BODIES[file.kind];

    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
        }}
        data-testid="file-editor"
        data-file-kind={file.kind}
      >
        <Box
          as="header"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            px: 3,
            py: 2,
            borderBottom: '1px solid',
            borderColor: 'border.muted',
          }}
        >
          <Box sx={{ color: 'fg.muted', display: 'flex' }}>
            <KindIcon size={16} />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Text
              as="h2"
              sx={{ fontSize: 1, fontWeight: 'semibold', m: 0 }}
              data-testid="file-name"
            >
              {file.name}
            </Text>
            <Text
              sx={{
                display: 'block',
                fontSize: 0,
                color: 'fg.muted',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={file.path}
            >
              {fileFolderOf(file.path)}
            </Text>
          </Box>
          {dirty ? (
            <Label variant="attention" data-testid="file-unsaved">
              {FILES_WORDS.unsaved}
            </Label>
          ) : null}
          {file.kind === 'deck' ? (
            <Button
              size="small"
              leadingVisual={AgentIcon}
              disabled={dirty || saving}
              title={FILES_WORDS.withAgentSays}
              onClick={() => void withAgent()}
            >
              {FILES_WORDS.withAgent}
            </Button>
          ) : null}
          <IconButton
            icon={FileDirectoryIcon}
            aria-label={FILES_WORDS.reveal}
            size="small"
            variant="invisible"
            onClick={() => void window.desktopAPI.shell.reveal(file.path)}
          />
          <IconButton
            icon={PencilIcon}
            aria-label={FILES_WORDS.rename}
            size="small"
            variant="invisible"
            disabled={saving}
            onClick={onRename}
          />
          <IconButton
            icon={TrashIcon}
            aria-label={FILES_WORDS.trash}
            size="small"
            variant="invisible"
            disabled={saving}
            onClick={onTrash}
          />
          <Button size="small" disabled={saving} onClick={() => void saveAs()}>
            {FILES_WORDS.saveAs}
          </Button>
          <Button
            size="small"
            variant={dirty ? 'primary' : 'default'}
            disabled={saving}
            onClick={() => void save()}
          >
            {FILES_WORDS.save}
          </Button>
        </Box>

        {disk === 'changed' ? (
          <Notice
            tone="attention"
            icon={AlertIcon}
            data-testid="file-changed"
            sx={{ m: 2 }}
            actions={
              <>
                <Button size="small" onClick={() => void reload(false)}>
                  {FILES_WORDS.reload}
                </Button>
                <Button
                  size="small"
                  onClick={() => {
                    target.current = {
                      path: target.current.path,
                      mtimeMs: null,
                    };
                    setDisk('same');
                  }}
                >
                  {FILES_WORDS.keepMine}
                </Button>
              </>
            }
          >
            {FILES_WORDS.changed(file.name)}
          </Notice>
        ) : null}
        {disk === 'gone' ? (
          <Notice
            tone="attention"
            icon={AlertIcon}
            data-testid="file-gone"
            sx={{ m: 2 }}
          >
            {FILES_WORDS.gone(file.name)}
          </Notice>
        ) : null}
        {said ? (
          <Notice
            key={said.text}
            tone={said.tone}
            role="status"
            data-testid="file-said"
            sx={{ m: 2 }}
            onDismiss={() => setSaid(null)}
          >
            {said.text}
          </Notice>
        ) : null}

        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <Suspense
            fallback={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 4 }}>
                <Spinner size="small" />
                <Text sx={{ color: 'fg.muted' }}>
                  {FILES_WORDS.loading(file.name)}
                </Text>
              </Box>
            }
          >
            <FileBody
              key={read.revision}
              ref={body}
              text={read.text}
              fileKey={file.id}
              stem={fileStemOf(file.name)}
              folder={fileFolderOf(file.path)}
              write={write}
              onDirty={markDirty}
            />
          </Suspense>
        </Box>
      </Box>
    );
  }
);
FileEditor.displayName = 'FileEditor';

export default FileEditor;
