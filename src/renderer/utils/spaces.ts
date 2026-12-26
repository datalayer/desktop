/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The cloud spaces of the signed-in account, read for Spaces: the spaces
 * as the client answers them, the one a page opens on, and what a space
 * holds as artifacts — its notebooks and documents (the client's items)
 * and its decks and spreadsheets (the space files' own route), each under
 * its kind. An item of a kind the app does not edit is left out.
 *
 * @module renderer/utils/spaces
 */

import type { SpaceJSON } from '@datalayer/agent-runtimes/lib/models';
import { type Artifact, artifactKindOfItem } from '../../shared/artifacts';
import type { SpaceFile } from '../../shared/spaceFiles';
import type { SpaceInfo } from '../../shared/types';

/** What was refused, in its own sentence, without the channel Electron prefixes it with. */
export function saidOf(error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  return said.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

/** A space as the client answers it: a model, its JSON, or the platform's own record. */
interface SpaceAnswer {
  uid?: string;
  id?: string;
  name?: string;
  handle?: string;
  variant?: string;
  toJSON?: () => SpaceJSON;
  rawData?: () => {
    uid?: string;
    name_t?: string;
    handle_s?: string;
    variant_s?: string;
  };
}

/**
 * A space from what the client answers.
 *
 * @param answer - One space of `getMySpaces`.
 *
 * @returns Its uid, its name, its handle and its variant.
 */
export function spaceInfoOf(answer: unknown): SpaceInfo {
  const model = (answer ?? {}) as SpaceAnswer;
  const json =
    typeof model.toJSON === 'function'
      ? model.toJSON()
      : (model as unknown as SpaceJSON);
  const raw = typeof model.rawData === 'function' ? model.rawData() : undefined;
  const uid = String(json?.uid || model.uid || model.id || raw?.uid || '');
  return {
    id: uid,
    uid,
    name: json?.name || model.name || raw?.name_t || '',
    handle: json?.handle || model.handle || raw?.handle_s,
    variant: json?.variant || model.variant || raw?.variant_s,
  };
}

/**
 * The space a page opens on: the account's library or default space, else
 * the first one.
 *
 * @param spaces - The account's spaces.
 *
 * @returns The space; null when the account has none.
 */
export function defaultSpaceOf(spaces: readonly SpaceInfo[]): SpaceInfo | null {
  return (
    spaces.find(space => {
      const name = (space.name || '').toLowerCase();
      const handle = (space.handle || '').toLowerCase();
      return (
        handle.includes('library') ||
        handle.includes('default') ||
        name.includes('library') ||
        name.includes('default') ||
        name.includes('workspace')
      );
    }) ??
    spaces[0] ??
    null
  );
}

/** An item of a space as the client lists it. */
interface SpaceItemAnswer {
  id?: string;
  uid?: string;
  name?: string;
  description?: string;
  type?: string;
  updatedAt?: string;
}

/**
 * A notebook or a document of a space as an artifact.
 *
 * @param item - An item of `getSpaceItems`.
 * @param space - The space it is in.
 *
 * @returns The artifact; null for an item of a kind the app does not edit, or one with no uid.
 */
export function artifactOfItem(
  item: unknown,
  space: SpaceInfo
): Artifact | null {
  const answer = (item ?? {}) as SpaceItemAnswer;
  const kind = artifactKindOfItem(answer.type);
  const id = answer.uid || answer.id;
  if (!kind || !id) {
    return null;
  }
  return {
    id,
    kind,
    name: answer.name ?? '',
    where: space.name,
    description: answer.description ?? '',
    ...(answer.updatedAt ? { changedAt: answer.updatedAt } : {}),
  };
}

/** A deck or a spreadsheet of a space as an artifact. */
export const artifactOfSpaceFile = (
  file: SpaceFile,
  space: SpaceInfo
): Artifact => ({
  id: file.uid,
  kind: file.kind,
  name: file.name,
  where: space.name,
  description: file.description,
});

/** The spaces of the signed-in account. */
export async function readSpaces(): Promise<SpaceInfo[]> {
  const answered = await window.datalayerClient.getMySpaces();
  return (answered ?? []).map(spaceInfoOf).filter(space => space.uid);
}

/**
 * What a space holds: its notebooks and documents as the client lists
 * them, its decks and spreadsheets by their own route.
 *
 * @param space - The space.
 *
 * @returns Its artifacts.
 */
export async function readSpaceArtifacts(
  space: SpaceInfo
): Promise<Artifact[]> {
  const uid = space.uid ?? space.id;
  const [items, files] = await Promise.all([
    window.datalayerClient.getSpaceItems(uid),
    window.desktopAPI.spaceFiles.list(uid),
  ]);
  return [
    ...(items ?? [])
      .map(item => artifactOfItem(item, space))
      .filter((one): one is Artifact => one !== null),
    ...files.map(file => artifactOfSpaceFile(file, space)),
  ];
}
