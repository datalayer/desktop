/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's way to a new artifact: a split button whose main part creates the
 * current kind (*New document* first) and whose menu picks another kind and
 * creates it at once, the picked kind staying current for the next press.
 *
 * It creates as Spaces' *New* does on this machine: the file kind handed to
 * `onNew` is asked its title, then where it is kept, then opened
 * (`hooks/useLocalFiles`' `ask`). No account needed.
 *
 * @module renderer/components/home/NewArtifactButton
 */

import React, { memo, useState } from 'react';
import { SplitButton, type SplitButtonOption } from '@datalayer/primer-addons';
import {
  ARTIFACT_FACTS,
  ARTIFACT_KINDS,
  type ArtifactKind,
} from '../../../shared/artifacts';
import type { FileKind } from '../../../shared/files';
import { FILE_ICONS } from '../../navigation/icons';

/** The kinds, in the order the menu offers them: the one order of every list of kinds. */
export const HOME_NEW_KINDS: readonly ArtifactKind[] = ARTIFACT_KINDS;

/** The menu's choices: built once, the same for every render. */
const OPTIONS: readonly SplitButtonOption<ArtifactKind>[] = HOME_NEW_KINDS.map(
  kind => ({
    value: kind,
    label: ARTIFACT_FACTS[kind].label,
    icon: FILE_ICONS[ARTIFACT_FACTS[kind].file],
  })
);

/** Props for {@link NewArtifactButton}. */
export interface NewArtifactButtonProps {
  /** Creates a file of this kind: asks its title, then where it goes. */
  onNew: (kind: FileKind) => void;
}

const NewArtifactButton: React.FC<NewArtifactButtonProps> = ({ onNew }) => {
  const [kind, setKind] = useState<ArtifactKind>(HOME_NEW_KINDS[0]);
  const create = (chosen: ArtifactKind) => onNew(ARTIFACT_FACTS[chosen].file);
  return (
    <SplitButton<ArtifactKind>
      options={OPTIONS}
      value={kind}
      size="small"
      aria-label="New artifact"
      menuLabel="Choose what to create"
      onRun={create}
      onPick={chosen => {
        setKind(chosen);
        create(chosen);
      }}
    >
      {ARTIFACT_FACTS[kind].create}
    </SplitButton>
  );
};

export default memo(NewArtifactButton);
