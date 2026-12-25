/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The decks and the spreadsheets of a space — the main process's side.
 * They are items of the space the client's own methods do not list or
 * read: the routes are `@datalayer/core`'s (`api/spacer/spaceFiles`),
 * called here with the token this process holds, and handed over IPC
 * (`space-files:*`): listed, created, read, saved and renamed. An item is
 * deleted as any item of a space is (`datalayer:delete-space-item`). No
 * renderer holds the token.
 *
 * A refusal is said in the platform's own sentence: the page shows it as
 * it is. `SpaceFilesDeps` takes the token, Spacer's address and the routes
 * so the tests run without Electron or the network.
 *
 * @module main/services/space-files
 */

import { ipcMain } from 'electron';
import log from 'electron-log/main';
import {
  createSpaceFile,
  listSpaceFiles,
  readSpaceFile,
  renameSpaceFile,
  saveSpaceFile,
} from '@datalayer/core/lib/api/spacer/spaceFiles';
import type { SpacerClientOptions } from '@datalayer/core/lib/api/spacer/request';
import {
  type SpaceFile,
  type SpaceFileCreate,
  type SpaceFileKind,
  type SpaceFileRename,
  type SpaceFileSave,
  SPACE_FILES_WORDS,
} from '../../shared/spaceFiles';
import {
  IPC,
  readSpaceFileCreate,
  readSpaceFileRead,
  readSpaceFileRename,
  readSpaceFileSave,
  readSpaceUid,
} from '../../shared/types/ipc.types';
import { sdkBridge } from './datalayer-sdk-bridge';

/** Spacer's routes for a space's decks and spreadsheets, as core gives them. */
export interface SpaceFileRoutes {
  list: typeof listSpaceFiles;
  create: typeof createSpaceFile;
  read: typeof readSpaceFile;
  save: typeof saveSpaceFile;
  rename: typeof renameSpaceFile;
}

/** What the calls need of the world. */
export interface SpaceFilesDeps {
  /** The token, or null when nobody is signed in. */
  token: () => string | null;
  /** Spacer's address; core's own when the client is given none. */
  spacerUrl: () => string | undefined;
  routes: SpaceFileRoutes;
}

/**
 * The calls on a space's decks and spreadsheets, over the given world.
 *
 * @param deps - The token, Spacer's address, the routes.
 *
 * @returns The calls.
 */
export function spaceFileCalls(deps: SpaceFilesDeps) {
  /** Who asks, where: refused when nobody is signed in. */
  const at = (): SpacerClientOptions => {
    const token = deps.token();
    if (!token) {
      throw new Error(SPACE_FILES_WORDS.signedOut);
    }
    return { baseUrl: deps.spacerUrl(), token };
  };
  return {
    /** The decks and the spreadsheets of a space. */
    list: async (spaceUid: string): Promise<SpaceFile[]> =>
      deps.routes.list(at(), spaceUid),
    /** A deck or a spreadsheet created in a space. */
    create: async (creation: SpaceFileCreate): Promise<SpaceFile> =>
      deps.routes.create(at(), creation),
    /** A deck's YAML or a workbook's JSON. */
    read: async (kind: SpaceFileKind, uid: string): Promise<string> =>
      deps.routes.read(at(), kind, uid),
    /** The content saved, whole. */
    save: async ({ kind, uid, text }: SpaceFileSave): Promise<void> =>
      deps.routes.save(at(), kind, uid, text),
    /** A deck or a spreadsheet renamed. */
    rename: async ({
      kind,
      uid,
      name,
      description,
    }: SpaceFileRename): Promise<void> =>
      deps.routes.rename(at(), kind, uid, name, description),
  };
}

/** The app's calls: the SDK bridge's token and Spacer address, core's routes. */
export const spaceFiles = spaceFileCalls({
  token: () =>
    sdkBridge.isAuthenticated() ? sdkBridge.getConfig().token || null : null,
  spacerUrl: () => sdkBridge.getConfig().spacerUrl,
  routes: {
    list: listSpaceFiles,
    create: createSpaceFile,
    read: readSpaceFile,
    save: saveSpaceFile,
    rename: renameSpaceFile,
  },
});

/** Registers the `space-files:*` handlers. Called once, after the app is ready. */
export function registerSpaceFilesIpc(): void {
  const logged = <T>(what: string, work: () => Promise<T>): Promise<T> =>
    work().catch(error => {
      log.warn(`[Space files] ${what}:`, {
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    });
  ipcMain.handle(IPC.spaceFilesList, (_event, argument: unknown) => {
    const spaceUid = readSpaceUid(argument);
    return logged('listed', () => spaceFiles.list(spaceUid));
  });
  ipcMain.handle(IPC.spaceFilesCreate, (_event, argument: unknown) => {
    const creation = readSpaceFileCreate(argument);
    return logged('created', () => spaceFiles.create(creation));
  });
  ipcMain.handle(IPC.spaceFilesRead, (_event, argument: unknown) => {
    const { kind, uid } = readSpaceFileRead(argument);
    return logged('read', () => spaceFiles.read(kind, uid));
  });
  ipcMain.handle(IPC.spaceFilesSave, (_event, argument: unknown) => {
    const save = readSpaceFileSave(argument);
    return logged('saved', () => spaceFiles.save(save));
  });
  ipcMain.handle(IPC.spaceFilesRename, (_event, argument: unknown) => {
    const rename = readSpaceFileRename(argument);
    return logged('renamed', () => spaceFiles.rename(rename));
  });
}
