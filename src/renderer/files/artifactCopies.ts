/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * An artifact copied between the two sides of Spaces.
 *
 * - **To this machine**: what a space holds of an artifact, as the text of
 *   the file of its kind — a deck's YAML and a workbook's JSON as the
 *   platform keeps them, a notebook's nbformat, a document's Lexical state
 *   under its name. A content that is not what its kind holds is refused
 *   in a sentence; nothing is written.
 * - **To a space**: a deck or a spreadsheet file created in a space with
 *   what the file holds on disk. A notebook or a document file is not
 *   copied to a space: the platform creates those empty and takes their
 *   content from their editors only.
 *
 * @module renderer/files/artifactCopies
 */

import {
  type Artifact,
  ARTIFACT_FACTS,
  ARTIFACTS_WORDS,
  type ArtifactKind,
  spaceFileKindOfArtifact,
} from '../../shared/artifacts';
import {
  parseNotebookFile,
  serializeNotebookFile,
} from '../../shared/notebookFile';
import type { SpaceFileKind } from '../../shared/spaceFiles';

/** The kinds of file of this machine a space takes a copy of. */
export const COPIED_TO_A_SPACE: readonly ArtifactKind[] = [
  'deck',
  'spreadsheet',
  'board',
];

/**
 * What a space holds of an artifact, as the text of a file of its kind.
 *
 * @param artifact - An artifact of a cloud space.
 *
 * @returns The text a new file of this machine is written with.
 */
export async function cloudArtifactText(artifact: Artifact): Promise<string> {
  const fileKind = spaceFileKindOfArtifact(artifact.kind);
  if (fileKind) {
    return window.desktopAPI.spaceFiles.read(fileKind, artifact.id);
  }
  const content = await window.datalayerClient.getContent(artifact.id);
  if (artifact.kind === 'notebook') {
    const read = parseNotebookFile(JSON.stringify(content));
    if ('refusal' in read) {
      throw new Error(ARTIFACTS_WORDS.cloud.notANotebook);
    }
    return serializeNotebookFile(read.notebook);
  }
  const { parseDocsFile, serializeDocsFile } =
    await import('@datalayer/docs/lib/embed/docsFile');
  const document = parseDocsFile(JSON.stringify(content));
  return serializeDocsFile({
    title: document.title ?? artifact.name,
    content: document.content,
  });
}

/**
 * A deck or a spreadsheet file copied to a space, as it is saved on disk.
 *
 * @param text - What the file holds.
 * @param kind - The kind of artifact the file is.
 * @param spaceUid - The space.
 * @param name - The copy's name.
 */
export async function copyTextToSpace(
  text: string,
  kind: ArtifactKind,
  spaceUid: string,
  name: string
): Promise<void> {
  const fileKind: SpaceFileKind | null = COPIED_TO_A_SPACE.includes(kind)
    ? spaceFileKindOfArtifact(kind)
    : null;
  if (!fileKind) {
    throw new Error(
      `A ${ARTIFACT_FACTS[kind].noun} file is not copied to a space.`
    );
  }
  const api = window.desktopAPI.spaceFiles;
  if (fileKind === 'spreadsheet') {
    await api.create({
      kind: fileKind,
      spaceUid,
      name,
      description: '',
      workbook: text,
    });
    return;
  }
  // A deck or a board is created from the platform's starter, then holds the file's YAML.
  const created = await api.create({
    kind: fileKind,
    spaceUid,
    name,
    description: '',
  });
  await api.save({ kind: fileKind, uid: created.uid, text });
}
