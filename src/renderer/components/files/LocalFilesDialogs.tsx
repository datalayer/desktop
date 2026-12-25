/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the files ask the person: the title of a new file, whether a file
 * with unsaved changes is saved before it closes, a file's new name, and
 * whether a file is moved to the trash.
 *
 * @module renderer/components/files/LocalFilesDialogs
 */

import React from 'react';
import { Dialog, Text } from '@primer/react';
import {
  FILE_KIND_FACTS,
  FILES_WORDS,
  fileStemOf,
} from '../../../shared/files';
import type { LocalFilesState } from '../../hooks/useLocalFiles';
import AskTextDialog from '../sessions/AskTextDialog';

/** Props for {@link LocalFilesDialogs}. */
export interface LocalFilesDialogsProps {
  files: Pick<
    LocalFilesState,
    | 'asking'
    | 'closing'
    | 'renaming'
    | 'trashing'
    | 'answer'
    | 'confirmClose'
    | 'answerRename'
    | 'confirmTrash'
  >;
}

const LocalFilesDialogs: React.FC<LocalFilesDialogsProps> = ({ files }) => (
  <>
    {files.asking ? (
      <AskTextDialog
        question={{
          title: FILE_KIND_FACTS[files.asking].create.replace(/…$/, ''),
          label: FILE_KIND_FACTS[files.asking].titlePrompt,
          says: `${FILE_KIND_FACTS[files.asking].says} You choose where the ${FILE_KIND_FACTS[files.asking].extension} file is kept next.`,
          value: '',
          confirm: 'Create',
        }}
        onAnswer={title => void files.answer(title)}
      />
    ) : null}
    {files.closing ? (
      <Dialog
        title={FILES_WORDS.closeTitle(files.closing.name)}
        role="alertdialog"
        onClose={() => void files.confirmClose('cancel')}
        footerButtons={[
          {
            content: 'Cancel',
            onClick: () => void files.confirmClose('cancel'),
          },
          {
            content: FILES_WORDS.closeDiscard,
            buttonType: 'danger',
            onClick: () => void files.confirmClose('discard'),
          },
          {
            content: FILES_WORDS.closeSave,
            buttonType: 'primary',
            onClick: () => void files.confirmClose('save'),
          },
        ]}
      >
        <Text as="p" sx={{ m: 0 }} data-testid="file-close-confirm">
          {FILES_WORDS.closeSays(files.closing.name)}
        </Text>
      </Dialog>
    ) : null}
    {files.renaming ? (
      <AskTextDialog
        key={files.renaming.path}
        question={{
          title: FILES_WORDS.renameTitle(files.renaming.name),
          label: FILES_WORDS.renameLabel,
          says: FILES_WORDS.renameSays(
            FILE_KIND_FACTS[files.renaming.kind].extension
          ),
          value: fileStemOf(files.renaming.name),
          confirm: 'Rename',
        }}
        onAnswer={title => void files.answerRename(title)}
      />
    ) : null}
    {files.trashing ? (
      <Dialog
        title={FILES_WORDS.trashTitle(files.trashing.name)}
        role="alertdialog"
        onClose={() => void files.confirmTrash(false)}
        footerButtons={[
          {
            content: 'Cancel',
            onClick: () => void files.confirmTrash(false),
          },
          {
            content: FILES_WORDS.trash,
            buttonType: 'danger',
            onClick: () => void files.confirmTrash(true),
          },
        ]}
      >
        <Text as="p" sx={{ m: 0 }} data-testid="file-trash-confirm">
          {FILES_WORDS.trashSays(files.trashing.name)}
          {files.trashing.unsaved ? ` ${FILES_WORDS.trashUnsaved}` : ''}
        </Text>
      </Dialog>
    ) : null}
  </>
);

export default LocalFilesDialogs;
