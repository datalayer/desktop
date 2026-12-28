/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A notebook of a space, edited with others in its room: the door is asked
 * once when the notebook opens (`hooks/useItemRoom`), and the notebook
 * joins with the answer through the Loro provider of
 * `@datalayer/jupyter-react` — one websocket, cell changes sent as the few
 * operations that make them, the others' carets in the cells. Somebody the
 * notebook is shared with to view reads it; a door that refuses is said in
 * place of the notebook.
 *
 * Its code runs where the toolbar says (`hooks/useKernelSource`) — the
 * live cloud runtime started last by default, Pyodide in the app or this
 * machine when picked. The notebook is rebuilt when the source changes and
 * joins the same room again through the same provider.
 *
 * @module renderer/pages/NotebookEditor
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Label, Spinner, Text } from '@primer/react';
import { Box, Notice } from '@datalayer/primer-addons';
import {
  Notebook,
  CellSidebarExtension,
  CellSidebarButton,
  createCollaborationProvider,
  type ICollaborationProvider,
} from '@datalayer/jupyter-react';
import { ITEM_ROOM_WORDS } from '../../shared/documentRoom';
import { useItemRoom } from '../hooks/useItemRoom';
import { RuntimeToolbar } from '../components/runtime/RuntimeToolbar';
import { KernelSourceNotice } from '../components/runtime/KernelSourceNotice';
import { NotebookControls } from '../components/notebook/NotebookControls';
import { useSpaceKernelSource } from '../hooks/useKernelSource';
import { useNotebookHeight } from '../hooks/useNotebookHeight';

interface NotebookEditorProps {
  notebookId: string;
}

/** Where a notebook stands with its room, as far as the page says it. */
interface NotebookRoomStanding {
  /**
   * The room lets this connection view only, as it last said; undefined
   * until it has said anything: the door's word holds until then.
   */
  viewOnly?: boolean;
  /** Why the room is not joined, said until it is synced again. */
  problem?: string;
}

const NO_STANDING: NotebookRoomStanding = {};

/** What a room's error says to the person: `<code>: <sentence>` is its sentence. */
export function notebookRoomProblem(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/^open_elsewhere\b/.test(message)) {
    return ITEM_ROOM_WORDS.openElsewhere;
  }
  return (
    message.replace(/^[a-z_]+:\s+/, '') ||
    'The room of this notebook cannot be joined.'
  );
}

/**
 * Where a notebook stands with its room: told by the provider when the
 * room's word changes — view only, an error, synced again — never on an
 * edit or a caret.
 */
function useNotebookRoomStanding(
  provider: ICollaborationProvider | undefined
): NotebookRoomStanding {
  const [standing, setStanding] = useState<{
    provider: ICollaborationProvider;
    value: NotebookRoomStanding;
  }>();
  useEffect(() => {
    if (!provider) {
      return;
    }
    const tell = (change: Partial<NotebookRoomStanding>) =>
      setStanding(held => ({
        provider,
        value: {
          ...(held?.provider === provider ? held.value : NO_STANDING),
          ...change,
        },
      }));
    const onReadOnly = (_: unknown, viewOnly: boolean) => tell({ viewOnly });
    const onSynced = (_: unknown, synced: boolean) => {
      if (synced) {
        tell({ viewOnly: provider.readOnly, problem: undefined });
      }
    };
    const onError = (_: unknown, error: Error) =>
      tell({ problem: notebookRoomProblem(error) });
    const { readOnlyChanged, syncStateChanged, errorOccurred } =
      provider.events;
    readOnlyChanged.connect(onReadOnly);
    syncStateChanged.connect(onSynced);
    errorOccurred.connect(onError);
    return () => {
      readOnlyChanged.disconnect(onReadOnly);
      syncStateChanged.disconnect(onSynced);
      errorOccurred.disconnect(onError);
    };
  }, [provider]);
  return standing && standing.provider === provider
    ? standing.value
    : NO_STANDING;
}

/**
 * The editor of a space's notebook.
 */
const NotebookEditor: React.FC<NotebookEditorProps> = ({ notebookId }) => {
  const kernelSource = useSpaceKernelSource();
  const { manager: serviceManager, ready: serviceManagerReady } = kernelSource;

  // The room, asked once for a notebook; the provider, made once for a room.
  const room = useItemRoom('notebook', notebookId);
  const collaboration = room.state === 'room' ? room.collaboration : undefined;
  const collaborationProvider = useMemo<ICollaborationProvider | undefined>(
    () =>
      collaboration
        ? createCollaborationProvider({
            backend: 'loro',
            room: ({ documentId }) => {
              if (documentId !== collaboration.id) {
                throw new Error(
                  `The room of the notebook ${collaboration.id} was asked for the notebook ${documentId}.`
                );
              }
              const { url, id, token, readOnly } = collaboration;
              return { url, id, token, readOnly };
            },
            user: collaboration.user,
          })
        : undefined,
    [collaboration]
  );
  useEffect(
    () => () => {
      // The room is left with the page. Not disposed: an effect run twice
      // is given the same provider again.
      collaborationProvider?.disconnect();
    },
    [collaborationProvider]
  );
  const standing = useNotebookRoomStanding(collaborationProvider);
  // The room's latest word, once it has one: a person let in to view and
  // then given the edit is no longer held to the door's first answer.
  const viewOnly = standing.viewOnly ?? collaboration?.readOnly ?? false;
  // Run was asked with nowhere to run: the picker is shown to.
  const [asked, setAsked] = useState(false);
  const picker = useRef<HTMLSelectElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const askSource = () => {
    setAsked(true);
    picker.current?.focus();
  };

  useNotebookHeight(containerRef, notebookId);

  const toolbar = (
    <Box sx={{ flexShrink: 0 }}>
      <RuntimeToolbar
        source={kernelSource.source}
        onSourceSelected={kernelSource.pick}
        selectRef={picker}
        leftContent={
          <NotebookControls
            notebookId={notebookId}
            connected={serviceManagerReady}
            onPickSource={askSource}
          />
        }
      />
      <KernelSourceNotice state={kernelSource} asked={asked} />
      {viewOnly ? (
        <Box sx={{ px: 3, py: 1 }}>
          <Label variant="secondary" data-testid="notebook-view-only">
            {ITEM_ROOM_WORDS.viewOnly}
          </Label>
        </Box>
      ) : null}
      {standing.problem && room.state === 'room' ? (
        // Why the room is not joined: it joins by itself once it can.
        <Notice
          tone="attention"
          sx={{ mx: 3, my: 1 }}
          data-testid="notebook-room-problem"
        >
          {standing.problem}
        </Notice>
      ) : null}
    </Box>
  );

  const frame = {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
    minHeight: 0,
    overflow: 'hidden',
  } as const;

  // The door refused: said in place of the notebook.
  if (room.state === 'refused') {
    return (
      <Box sx={frame}>
        <Notice tone="danger" sx={{ m: 3 }} data-testid="notebook-room-refused">
          {ITEM_ROOM_WORDS.notOpened('notebook', room.error)}
        </Notice>
      </Box>
    );
  }

  // The door is being asked: nothing is drawn of a notebook without its room.
  if (!collaborationProvider) {
    return (
      <Box sx={frame}>
        {toolbar}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 4 }}>
          <Spinner size="small" />
          <Text sx={{ color: 'fg.muted' }}>
            {ITEM_ROOM_WORDS.joining('notebook')}
          </Text>
        </Box>
      </Box>
    );
  }

  // The source is starting: the notebook is drawn with its manager.
  if (!serviceManager) {
    return (
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {toolbar}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      {toolbar}

      {/* The notebook: rebuilt when its source changes */}
      <Box
        ref={containerRef}
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          minHeight: 0,
        }}
      >
        <Notebook
          key={`notebook-${notebookId}-${kernelSource.key}`}
          id={notebookId}
          height="100%"
          maxHeight="100%"
          serviceManager={serviceManager}
          collaborationProvider={collaborationProvider}
          readonly={viewOnly}
          cellSidebarMargin={120}
          startDefaultKernel={serviceManagerReady}
          extensions={[
            new CellSidebarExtension({ factory: CellSidebarButton }),
          ]}
        />
      </Box>
    </Box>
  );
};

export default NotebookEditor;
