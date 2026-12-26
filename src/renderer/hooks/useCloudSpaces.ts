/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The cloud spaces of the signed-in account, for Spaces: the account's
 * spaces, the one picked, and the artifacts it holds — read when the page
 * first shows, each time it comes back to the front, every minute while it
 * is there, and when the person asks. While no space is picked (the spaces
 * were not read, or the account had none), asking reads the spaces again.
 * An artifact is created, renamed and
 * deleted through the route of its kind (the client's for a notebook and a
 * document, the space files' for a deck and a spreadsheet), and the space
 * is read again after each, unless another space was picked meanwhile.
 *
 * A refusal is said in the platform's own sentence. The hook is mounted
 * only while somebody is signed in.
 *
 * @module renderer/hooks/useCloudSpaces
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type Artifact,
  ARTIFACT_FACTS,
  type ArtifactKind,
  ARTIFACTS_WORDS,
  spaceFileKindOfArtifact,
} from '../../shared/artifacts';
import type { SpaceInfo } from '../../shared/types';
import { starterTextOf } from '../files/starters';
import {
  defaultSpaceOf,
  readSpaceArtifacts,
  readSpaces,
  saidOf,
} from '../utils/spaces';

/** How often the space in front is read again. */
export const CLOUD_REFRESH_MS = 60_000;

/** The cloud spaces and what is done in them. */
export interface CloudSpacesState {
  /** The account's spaces; null until they are read. */
  spaces: readonly SpaceInfo[] | null;
  /** The space picked; null when the account has none, or before the read. */
  space: SpaceInfo | null;
  /** What the space holds; null while it is read the first time. */
  artifacts: readonly Artifact[] | null;
  /** The space is being read again. */
  refreshing: boolean;
  /** Why the last read or action was refused; `''` for nothing. */
  problem: string;
  pick: (uid: string) => void;
  refresh: () => Promise<void>;
  /** Creates an artifact in the space picked. Answers whether it was. */
  create: (kind: ArtifactKind, name: string) => Promise<boolean>;
  /** Renames an artifact. Answers whether it was. */
  rename: (artifact: Artifact, name: string) => Promise<boolean>;
  /** Deletes an artifact from the space picked. Answers whether it was. */
  remove: (artifact: Artifact) => Promise<boolean>;
  /** Says a refusal of something done beside the hook (a copy). */
  refuse: (sentence: string) => void;
}

/**
 * The cloud spaces of the signed-in account.
 *
 * @param active - Whether the page is in front.
 *
 * @returns The spaces, the artifacts of the one picked, and the actions.
 */
export function useCloudSpaces(active: boolean): CloudSpacesState {
  const [spaces, setSpaces] = useState<readonly SpaceInfo[] | null>(null);
  const [space, setSpace] = useState<SpaceInfo | null>(null);
  const [artifacts, setArtifacts] = useState<readonly Artifact[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [problem, setProblem] = useState('');
  // The read asked last: an answer of an earlier one (another space) is dropped.
  const asked = useRef(0);
  const spaceNow = useRef<SpaceInfo | null>(null);
  spaceNow.current = space;

  const read = useCallback(async (of: SpaceInfo, quiet: boolean) => {
    asked.current += 1;
    const mine = asked.current;
    if (!quiet) {
      setRefreshing(true);
    }
    try {
      const held = await readSpaceArtifacts(of);
      if (mine === asked.current) {
        setArtifacts(held);
        setProblem('');
      }
    } catch (error) {
      if (mine === asked.current && !quiet) {
        setArtifacts(before => before ?? []);
        setProblem(ARTIFACTS_WORDS.cloud.notRead(of.name, saidOf(error)));
      }
    } finally {
      if (mine === asked.current) {
        setRefreshing(false);
      }
    }
  }, []);

  // Reads the spaces, then the one the page opens on. One read at a time:
  // asked again while under way, it answers the read under way.
  const loading = useRef<Promise<void> | null>(null);
  const loaded = useRef(false);
  const load = useCallback((): Promise<void> => {
    if (loading.current) {
      return loading.current;
    }
    const under = (async () => {
      try {
        const mine = await readSpaces();
        const first = defaultSpaceOf(mine);
        loaded.current = true;
        spaceNow.current = first;
        setSpaces(mine);
        setSpace(first);
        if (first) {
          await read(first, false);
        } else {
          setArtifacts([]);
          setProblem('');
        }
      } catch (error) {
        setSpaces([]);
        setArtifacts([]);
        setProblem(ARTIFACTS_WORDS.cloud.spacesNotRead(saidOf(error)));
      } finally {
        loading.current = null;
      }
    })();
    loading.current = under;
    return under;
  }, [read]);

  // The spaces, when the page first shows; again when it comes back to the
  // front after a read that failed.
  useEffect(() => {
    if (active && !loaded.current) {
      void load();
    }
  }, [active, load]);

  // Back in front: read again, and every minute while there. A read that
  // fails then keeps what is shown.
  const shown = useRef(false);
  useEffect(() => {
    if (!active) {
      shown.current = false;
      return undefined;
    }
    if (!shown.current && spaceNow.current) {
      void read(spaceNow.current, true);
    }
    shown.current = true;
    const timer = setInterval(() => {
      if (spaceNow.current) {
        void read(spaceNow.current, true);
      }
    }, CLOUD_REFRESH_MS);
    return () => clearInterval(timer);
  }, [active, read]);

  const pick = useCallback(
    (uid: string) => {
      const picked = spaces?.find(one => one.uid === uid);
      if (!picked || picked.uid === spaceNow.current?.uid) {
        return;
      }
      spaceNow.current = picked;
      setSpace(picked);
      setArtifacts(null);
      void read(picked, false);
    },
    [spaces, read]
  );

  // The space picked is read again; with none picked, the spaces are.
  const refresh = useCallback(async () => {
    if (spaceNow.current) {
      await read(spaceNow.current, false);
    } else {
      await load();
    }
  }, [read, load]);

  /** Does one action in the space picked, then reads that space again while it is still the one picked. */
  const act = useCallback(
    async (
      work: (spaceUid: string) => Promise<void>,
      refused: (why: string) => string
    ): Promise<boolean> => {
      const at = spaceNow.current;
      if (!at?.uid) {
        throw new Error('No space is picked.');
      }
      setProblem('');
      try {
        await work(at.uid);
      } catch (error) {
        setProblem(refused(saidOf(error)));
        return false;
      }
      // Another space picked meanwhile is the one shown: this one is not
      // read over it.
      if (spaceNow.current?.uid === at.uid) {
        await read(at, false);
      }
      return true;
    },
    [read]
  );

  const create = useCallback(
    (kind: ArtifactKind, name: string) =>
      act(
        async spaceUid => {
          const fileKind = spaceFileKindOfArtifact(kind);
          if (kind === 'notebook') {
            await window.datalayerClient.createNotebook(spaceUid, name, '');
          } else if (kind === 'document') {
            await window.datalayerClient.createLexical(spaceUid, name, '');
          } else if (fileKind) {
            // A deck starts from the platform's starter; a spreadsheet from
            // its first workbook, the one a new file of this machine holds.
            await window.desktopAPI.spaceFiles.create({
              kind: fileKind,
              spaceUid,
              name,
              description: '',
              ...(fileKind === 'spreadsheet'
                ? {
                    workbook: await starterTextOf(
                      ARTIFACT_FACTS[kind].file,
                      name
                    ),
                  }
                : {}),
            });
          }
        },
        why => ARTIFACTS_WORDS.cloud.notCreated(name, why)
      ),
    [act]
  );

  const rename = useCallback(
    (artifact: Artifact, name: string) =>
      act(
        async () => {
          const description = artifact.description ?? '';
          const fileKind = spaceFileKindOfArtifact(artifact.kind);
          if (fileKind) {
            await window.desktopAPI.spaceFiles.rename({
              kind: fileKind,
              uid: artifact.id,
              name,
              description,
            });
          } else if (artifact.kind === 'notebook') {
            await window.datalayerClient.updateNotebook(
              artifact.id,
              name,
              description
            );
          } else {
            await window.datalayerClient.updateLexical(
              artifact.id,
              name,
              description
            );
          }
        },
        why => ARTIFACTS_WORDS.cloud.notRenamed(artifact.name, why)
      ),
    [act]
  );

  const remove = useCallback(
    (artifact: Artifact) =>
      act(
        spaceUid =>
          window.datalayerClient.deleteSpaceItem(spaceUid, artifact.id),
        why => ARTIFACTS_WORDS.cloud.notDeleted(artifact.name, why)
      ),
    [act]
  );

  return useMemo(
    () => ({
      spaces,
      space,
      artifacts,
      refreshing,
      problem,
      pick,
      refresh,
      create,
      rename,
      remove,
      refuse: setProblem,
    }),
    [
      spaces,
      space,
      artifacts,
      refreshing,
      problem,
      pick,
      refresh,
      create,
      rename,
      remove,
    ]
  );
}
