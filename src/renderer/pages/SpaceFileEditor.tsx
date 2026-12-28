/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A deck or a spreadsheet of a Datalayer space, edited with others in its
 * room: the item's content read from the platform (`space-files:read`),
 * drawn in the editor of the file of its kind (`pages/FileEditor`'s
 * bodies: a deck's YAML in the deck editor, a workbook's JSON in the
 * spreadsheet editor), which joins the item's room (`hooks/useItemRoom`).
 *
 * - **The room.** Its door is asked once, beside the read of the item.
 *   Everybody with the item open edits one deck or one workbook: who else
 *   is there is in the editor's own bar, and the room keeps every change
 *   as it is made. Nothing is drawn outside the room — an edit made there
 *   would be one nobody else sees — and a door that refuses is said in
 *   place of the item. Somebody the item is shared with to view reads it:
 *   the header says *View only* and offers no save.
 * - **Save** (the button, ⌘S / Ctrl+S while the page shows) writes what
 *   the editor holds as the item's content on the platform
 *   (`space-files:save`): the copy its readers, the Library and agents
 *   read. A save the platform refuses is said in its own sentence, and the
 *   changes stay unsaved.
 * - **Share** opens who the item is shared with (`components/sharing`).
 * - **Back to Cloud spaces** asks first when changes are not saved: save
 *   and leave, leave without saving, or stay. The sidebar's close asks the
 *   same (`SpaceFileEditorHandle.leave`).
 * - **The window closing, the app quitting** ask too: the page joins the
 *   guard of unsaved changes the files of this machine have
 *   (`hooks/useLocalFiles`) while it is shown, and is saved by *Save all*.
 *
 * @module renderer/pages/SpaceFileEditor
 */

import {
  forwardRef,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Button,
  Dialog,
  IconButton,
  Label,
  Spinner,
  Text,
} from '@primer/react';
import { Box, Notice, type NoticeTone } from '@datalayer/primer-addons';
import { AlertIcon, ArrowLeftIcon } from '@primer/octicons-react';
import {
  SPACE_FILE_FACTS,
  type SpaceFile,
  SPACE_FILES_WORDS,
} from '../../shared/spaceFiles';
import { ITEM_ROOM_WORDS } from '../../shared/documentRoom';
import type { FileBodyHandle } from '../components/files/types';
import ShareControl from '../components/sharing/ShareControl';
import { useItemRoom } from '../hooks/useItemRoom';
import { useUnsavedGuard } from '../contexts/UnsavedGuardContext';
import { saveKeyOf } from '../hooks/useLocalFiles';
import { FILE_ICONS } from '../navigation/icons';
import { BODIES } from './FileEditor';

/** Props for {@link SpaceFileEditor}. */
export interface SpaceFileEditorProps {
  /** The deck or the spreadsheet. */
  file: SpaceFile;
  /** Back to Cloud spaces: the page is left. */
  onClose: () => void;
}

/** What the app asks of the page. */
export interface SpaceFileEditorHandle {
  /** Leaves the page as its *Back* does: asked first over unsaved changes. */
  leave: () => void;
}

/** What the platform holds of the item, as far as the page knows. */
type Read =
  | { status: 'reading' }
  | { status: 'read'; text: string }
  | { status: 'refused'; why: string };

function message(error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  // Electron prefixes a refusal of the main process with its channel.
  return said.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

const SpaceFileEditor = forwardRef<SpaceFileEditorHandle, SpaceFileEditorProps>(
  ({ file, onClose }, ref) => {
    const [read, setRead] = useState<Read>({ status: 'reading' });
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [leaving, setLeaving] = useState(false);
    // The room, asked once for an item, beside its read.
    const room = useItemRoom(file.kind, file.uid);
    const collaboration =
      room.state === 'room' ? room.collaboration : undefined;
    // What the room says once joined; what its door said until then.
    const [roomViewOnly, setRoomViewOnly] = useState<boolean>();
    const viewOnly = roomViewOnly ?? collaboration?.readOnly ?? false;
    const [said, setSaid] = useState<{ tone: NoticeTone; text: string } | null>(
      null
    );
    const body = useRef<FileBodyHandle>(null);
    const root = useRef<HTMLDivElement>(null);
    const dirtyNow = useRef(false);
    const busy = useRef(false);
    const facts = SPACE_FILE_FACTS[file.kind];

    useEffect(() => {
      let alive = true;
      setRead({ status: 'reading' });
      window.desktopAPI.spaceFiles.read(file.kind, file.uid).then(
        text => {
          if (alive) {
            setRead({ status: 'read', text });
          }
        },
        error => {
          if (alive) {
            setRead({ status: 'refused', why: message(error) });
          }
        }
      );
      return () => {
        alive = false;
      };
    }, [file.kind, file.uid]);

    const guard = useUnsavedGuard();
    const guardId = `space-${file.kind}-${file.uid}`;

    const markDirty = useCallback(
      (next: boolean) => {
        dirtyNow.current = next;
        setDirty(next);
        guard.setUnsaved(guardId, next);
      },
      [guard, guardId]
    );

    const write = useCallback(
      async (text: string): Promise<void> => {
        try {
          await window.desktopAPI.spaceFiles.save({
            kind: file.kind,
            uid: file.uid,
            text,
          });
        } catch (error) {
          const sentence = SPACE_FILES_WORDS.notSaved(
            file.name,
            message(error)
          );
          setSaid({ tone: 'danger', text: sentence });
          throw new Error(sentence);
        }
      },
      [file.kind, file.uid, file.name]
    );

    const save = useCallback(async (): Promise<boolean> => {
      // Only somebody who may change the item saves it.
      if (!body.current || busy.current || viewOnly) {
        return false;
      }
      busy.current = true;
      setSaving(true);
      setSaid(null);
      try {
        const written = await body.current.save();
        if (written) {
          setSaid({
            tone: 'success',
            text: SPACE_FILES_WORDS.saved(file.name),
          });
        }
        return written;
      } finally {
        busy.current = false;
        setSaving(false);
      }
    }, [file.name, viewOnly]);

    // The window does not close over this page's unsaved changes unasked,
    // from its showing to its leaving. The save asked there is the one of
    // the page as it is then.
    const saveNow = useRef(save);
    saveNow.current = save;
    useEffect(() => {
      const leave = guard.join(guardId, {
        name: file.name,
        save: () => saveNow.current(),
      });
      // Joined again (another guard, another name): what is unsaved still is.
      guard.setUnsaved(guardId, dirtyNow.current);
      return leave;
    }, [guard, guardId, file.name]);

    // The save keys are this page's while it shows: the space keeps its
    // pages mounted out of sight, and the editors listen on `window`.
    useEffect(() => {
      const onKey = (event: KeyboardEvent): void => {
        if (saveKeyOf(event) !== 'save' || !root.current?.offsetParent) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        void save();
      };
      document.addEventListener('keydown', onKey, true);
      return () => document.removeEventListener('keydown', onKey, true);
    }, [save]);

    const leave = (): void => {
      if (dirtyNow.current) {
        setLeaving(true);
      } else {
        onClose();
      }
    };

    const leaveNow = useRef(leave);
    leaveNow.current = leave;
    useImperativeHandle(ref, () => ({ leave: () => leaveNow.current() }), []);

    const confirmLeave = async (
      choice: 'save' | 'discard' | 'cancel'
    ): Promise<void> => {
      setLeaving(false);
      if (choice === 'cancel') {
        return;
      }
      if (choice === 'save' && (!(await save()) || dirtyNow.current)) {
        // Not saved, or changed while it was: the page stays and says why.
        return;
      }
      onClose();
    };

    const KindIcon = FILE_ICONS[facts.editor];
    const FileBody = BODIES[facts.editor];

    return (
      <Box
        ref={root}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
        }}
        data-testid="space-file-editor"
        data-space-file-kind={file.kind}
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
          <IconButton
            icon={ArrowLeftIcon}
            aria-label={SPACE_FILES_WORDS.back}
            size="small"
            variant="invisible"
            onClick={leave}
          />
          <Box sx={{ color: 'fg.muted', display: 'flex' }}>
            <KindIcon size={16} aria-label={facts.label} />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Text
              as="h2"
              sx={{ fontSize: 1, fontWeight: 'semibold', m: 0 }}
              data-testid="space-file-name"
            >
              {file.name}
            </Text>
            <Text sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}>
              {SPACE_FILES_WORDS.onDatalayer}
            </Text>
          </Box>
          {viewOnly ? (
            <Label variant="secondary" data-testid="space-file-view-only">
              {ITEM_ROOM_WORDS.viewOnly}
            </Label>
          ) : dirty ? (
            <Label variant="attention" data-testid="space-file-unsaved">
              {SPACE_FILES_WORDS.unsaved}
            </Label>
          ) : null}
          {viewOnly ? null : (
            <Button
              size="small"
              variant={dirty ? 'primary' : 'default'}
              disabled={saving || read.status !== 'read' || !collaboration}
              onClick={() => void save()}
            >
              {SPACE_FILES_WORDS.save}
            </Button>
          )}
          <ShareControl
            target={{ kind: file.kind, uid: file.uid, name: file.name }}
          />
        </Box>

        {said ? (
          <Notice
            key={said.text}
            tone={said.tone}
            role="status"
            data-testid="space-file-said"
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
          {read.status === 'refused' ? (
            <Notice
              tone="danger"
              icon={AlertIcon}
              data-testid="space-file-not-read"
              sx={{ m: 3 }}
            >
              {SPACE_FILES_WORDS.notRead(file.name, read.why)}
            </Notice>
          ) : null}
          {room.state === 'refused' && read.status !== 'refused' ? (
            <Notice
              tone="danger"
              icon={AlertIcon}
              data-testid="space-file-room-refused"
              sx={{ m: 3 }}
            >
              {ITEM_ROOM_WORDS.notOpened(file.kind, room.error)}
            </Notice>
          ) : null}
          {read.status === 'reading' ||
          (read.status === 'read' && room.state === 'joining') ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 4 }}>
              <Spinner size="small" />
              <Text sx={{ color: 'fg.muted' }}>
                {SPACE_FILES_WORDS.reading(file.name)}
              </Text>
            </Box>
          ) : null}
          {read.status === 'read' && collaboration ? (
            <Suspense
              fallback={
                <Box
                  sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 4 }}
                >
                  <Spinner size="small" />
                  <Text sx={{ color: 'fg.muted' }}>
                    {SPACE_FILES_WORDS.reading(file.name)}
                  </Text>
                </Box>
              }
            >
              <FileBody
                ref={body}
                text={read.text}
                fileKey={`space-${file.uid}`}
                stem={file.name}
                write={write}
                onDirty={markDirty}
                collaboration={collaboration}
                onViewOnly={setRoomViewOnly}
              />
            </Suspense>
          ) : null}
        </Box>

        {leaving ? (
          <Dialog
            title={SPACE_FILES_WORDS.leaveTitle(file.name)}
            role="alertdialog"
            onClose={() => void confirmLeave('cancel')}
            footerButtons={[
              { content: 'Cancel', onClick: () => void confirmLeave('cancel') },
              {
                content: SPACE_FILES_WORDS.leaveDiscard,
                buttonType: 'danger',
                onClick: () => void confirmLeave('discard'),
              },
              {
                content: SPACE_FILES_WORDS.leaveSave,
                buttonType: 'primary',
                onClick: () => void confirmLeave('save'),
              },
            ]}
          >
            <Text as="p" sx={{ m: 0 }} data-testid="space-file-leave-confirm">
              {SPACE_FILES_WORDS.leaveSays(file.name)}
            </Text>
          </Dialog>
        ) : null}
      </Box>
    );
  }
);

SpaceFileEditor.displayName = 'SpaceFileEditor';

export default SpaceFileEditor;
