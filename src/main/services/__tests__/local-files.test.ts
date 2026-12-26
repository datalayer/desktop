/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The files of this machine over a stand-in for the file system: only the
 * three kinds read, a retired extension refused; a file read is remembered
 * and watched; a save refused when the disk changed since the page read
 * it, written when the page says to write whatever is there; the app's own
 * save never told as a change; a change of another program told once; the
 * files a command line names. The write itself, on a real folder: beside
 * the file under a name nobody can tell, then over it; a link put where it
 * writes is neither written through nor removed.
 */

import {
  chmodSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getPath: () => '/nowhere', getName: () => 'Datalayer Desktop' },
  dialog: {},
  ipcMain: { handle: vi.fn() },
  shell: { trashItem: vi.fn() },
}));

vi.mock('electron-log/main', () => ({
  default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}));

vi.mock('../../app/window-manager', () => ({
  createWindow: vi.fn(),
  getMainWindow: () => null,
  onMainWindow: vi.fn(),
}));

import {
  besideToken,
  createLocalFiles,
  filesInArguments,
  type LocalFilesDeps,
  MAX_FILE_BYTES,
  moveWhereNothingIs,
  pathOfKind,
  writeBesideThenRename,
} from '../local-files';
import { FILES_WORDS } from '../../../shared/files';
import type { FileChanged } from '../../../shared/types/ipc.types';

interface Disk {
  files: Map<string, { text: string; mtimeMs: number; size?: number }>;
  folders: Set<string>;
  watchers: Map<string, () => void>;
  stored: { value: unknown };
  opened: string[];
  trashed: string[];
  clock: { now: number };
}

const given = (
  over: Partial<LocalFilesDeps> = {}
): { deps: LocalFilesDeps; disk: Disk } => {
  const disk: Disk = {
    files: new Map([
      ['/home/ada/talk.deck', { text: 'deck: {}\nslides: []\n', mtimeMs: 100 }],
    ]),
    folders: new Set(['/home/ada/folder.docs']),
    watchers: new Map(),
    stored: { value: undefined },
    opened: [],
    trashed: [],
    clock: { now: 1000 },
  };
  const deps: LocalFilesDeps = {
    facts: async path => {
      if (disk.folders.has(path)) {
        return { mtimeMs: 1, size: 0, isFile: false };
      }
      const file = disk.files.get(path);
      return file
        ? {
            mtimeMs: file.mtimeMs,
            size: file.size ?? file.text.length,
            isFile: true,
          }
        : null;
    },
    readText: async path => disk.files.get(path)?.text ?? '',
    writeText: async (path, text) => {
      disk.clock.now += 1;
      disk.files.set(path, { text, mtimeMs: disk.clock.now });
    },
    move: async (from, to) => {
      const file = disk.files.get(from);
      if (!file || disk.files.has(to)) {
        throw new Error('not moved');
      }
      disk.clock.now += 1;
      disk.files.delete(from);
      disk.files.set(to, { ...file, mtimeMs: disk.clock.now });
    },
    trash: async path => {
      disk.files.delete(path);
      disk.trashed.push(path);
    },
    watch: (path, changed) => {
      disk.watchers.set(path, changed);
      return () => disk.watchers.delete(path);
    },
    readRecent: () => disk.stored.value,
    writeRecent: value => {
      disk.stored.value = value;
    },
    now: () => '2026-01-01T00:00:00.000Z',
    opened: path => disk.opened.push(path),
    log: () => undefined,
    ...over,
  };
  return { deps, disk };
};

/** Lets the watch's look, which is asynchronous, finish. */
const settled = (): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, 0));

describe('opening a file', () => {
  it('reads a file of the three kinds, remembers it and watches it', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    const recentChanged = vi.fn();
    files.onRecentChanged(recentChanged);
    const read = await files.open('/home/ada/talk.deck');
    expect(read).toEqual({
      path: '/home/ada/talk.deck',
      name: 'talk.deck',
      kind: 'deck',
      text: 'deck: {}\nslides: []\n',
      mtimeMs: 100,
    });
    expect(files.recent().map(one => one.path)).toEqual([
      '/home/ada/talk.deck',
    ]);
    expect(disk.opened).toEqual(['/home/ada/talk.deck']);
    expect(recentChanged).toHaveBeenCalledTimes(1);
    expect(files.watched()).toEqual(['/home/ada/talk.deck']);
  });

  it('refuses a retired extension, another one, a folder, a missing or a huge file', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    await expect(files.open('/home/ada/notes.dlex')).rejects.toThrow(
      'a document file is .docs now'
    );
    await expect(files.open('/home/ada/notes.lexical')).rejects.toThrow(
      'Rename it notes.docs.'
    );
    await expect(files.open('/home/ada/talk.yaml')).rejects.toThrow(
      'is not a file the app edits'
    );
    await expect(files.open('/home/ada/folder.docs')).rejects.toThrow(
      'folder.docs is a folder, not a file.'
    );
    await expect(files.open('/home/ada/gone.cells')).rejects.toThrow(
      'gone.cells is not there any more'
    );
    disk.files.set('/home/ada/huge.cells', {
      text: '',
      mtimeMs: 1,
      size: MAX_FILE_BYTES + 1,
    });
    await expect(files.open('/home/ada/huge.cells')).rejects.toThrow(
      'a spreadsheet file of more than 64 MB is not opened'
    );
    expect(files.recent()).toEqual([]);
    expect(files.watched()).toEqual([]);
  });
});

describe('saving a file', () => {
  it('writes when the disk says what the page read, and answers the new time', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    const read = await files.open('/home/ada/talk.deck');
    const saved = await files.save({
      path: read.path,
      text: 'new',
      mtimeMs: read.mtimeMs,
    });
    expect(saved).toEqual({ saved: true, mtimeMs: 1001 });
    expect(disk.files.get(read.path)?.text).toBe('new');
  });

  it('refuses when the file changed on disk, or is gone, and writes nothing', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    const read = await files.open('/home/ada/talk.deck');
    disk.files.set(read.path, { text: 'theirs', mtimeMs: 200 });
    expect(
      await files.save({ path: read.path, text: 'mine', mtimeMs: read.mtimeMs })
    ).toEqual({ saved: false, why: 'changed' });
    expect(disk.files.get(read.path)?.text).toBe('theirs');
    disk.files.delete(read.path);
    expect(
      await files.save({ path: read.path, text: 'mine', mtimeMs: 200 })
    ).toEqual({ saved: false, why: 'gone' });
    expect(disk.files.has(read.path)).toBe(false);
  });

  it('writes whatever is there when the page gives no time: a new place, changes kept', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    disk.files.set('/home/ada/talk.deck', { text: 'theirs', mtimeMs: 200 });
    expect(
      await files.save({
        path: '/home/ada/talk.deck',
        text: 'mine',
        mtimeMs: null,
      })
    ).toMatchObject({ saved: true });
    expect(
      await files.save({
        path: '/home/ada/copy.deck',
        text: 'mine',
        mtimeMs: null,
      })
    ).toMatchObject({ saved: true });
    expect(disk.files.get('/home/ada/copy.deck')?.text).toBe('mine');
    expect(files.recent().map(one => one.name)).toEqual([
      'copy.deck',
      'talk.deck',
    ]);
    expect(files.watched().sort()).toEqual([
      '/home/ada/copy.deck',
      '/home/ada/talk.deck',
    ]);
  });

  it('refuses to write a file of another kind', async () => {
    const files = createLocalFiles(given().deps);
    await expect(
      files.save({ path: '/home/ada/notes.dlex', text: '', mtimeMs: null })
    ).rejects.toThrow('a document file is .docs now');
  });

  it('judges a second save of a file after the first is written', async () => {
    const { deps } = given();
    const files = createLocalFiles(deps);
    const read = await files.open('/home/ada/talk.deck');
    const [first, second] = await Promise.all([
      files.save({ path: read.path, text: 'one', mtimeMs: read.mtimeMs }),
      files.save({ path: read.path, text: 'two', mtimeMs: read.mtimeMs }),
    ]);
    expect(first).toMatchObject({ saved: true });
    // The page's time is the one before the first save: it is told so.
    expect(second).toEqual({ saved: false, why: 'changed' });
  });
});

describe('watching a file', () => {
  it('never tells the app’s own save as a change', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    const changes: FileChanged[] = [];
    files.onChanged(change => changes.push(change));
    const read = await files.open('/home/ada/talk.deck');
    const saving = files.save({
      path: read.path,
      text: 'mine',
      mtimeMs: read.mtimeMs,
    });
    // The watch fires while the save is under way, and after.
    disk.watchers.get(read.path)?.();
    await saving;
    disk.watchers.get(read.path)?.();
    await settled();
    expect(changes).toEqual([]);
  });

  it('tells a change of another program once, and a file gone', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    const changes: FileChanged[] = [];
    files.onChanged(change => changes.push(change));
    const read = await files.open('/home/ada/talk.deck');
    disk.files.set(read.path, { text: 'theirs', mtimeMs: 300 });
    disk.watchers.get(read.path)?.();
    disk.watchers.get(read.path)?.();
    await settled();
    expect(changes).toEqual([{ path: read.path, mtimeMs: 300 }]);
    disk.files.delete(read.path);
    disk.watchers.get(read.path)?.();
    await settled();
    expect(changes[1]).toEqual({ path: read.path, mtimeMs: null });
  });

  it('stops once the file is closed', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    await files.open('/home/ada/talk.deck');
    files.close('/home/ada/talk.deck');
    expect(files.watched()).toEqual([]);
    expect(disk.watchers.size).toBe(0);
  });
});

describe('the recent files', () => {
  it('forget one, and tell the list changed', async () => {
    const { deps } = given();
    const files = createLocalFiles(deps);
    await files.open('/home/ada/talk.deck');
    const changed = vi.fn();
    files.onRecentChanged(changed);
    expect(files.forget('/home/ada/talk.deck')).toEqual([]);
    expect(files.recent()).toEqual([]);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('are listed with when each was last written; one not there any more without', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    await files.open('/home/ada/talk.deck');
    expect(await files.listed()).toEqual([
      {
        path: '/home/ada/talk.deck',
        name: 'talk.deck',
        kind: 'deck',
        openedAt: '2026-01-01T00:00:00.000Z',
        changedAt: new Date(100).toISOString(),
      },
    ]);
    disk.files.delete('/home/ada/talk.deck');
    expect(await files.listed()).toEqual([
      {
        path: '/home/ada/talk.deck',
        name: 'talk.deck',
        kind: 'deck',
        openedAt: '2026-01-01T00:00:00.000Z',
      },
    ]);
  });

  it('lists a file that cannot be looked at, without when it changed', async () => {
    const { deps, disk } = given();
    disk.files.set('/home/ada/closed/notes.docs', { text: '{}', mtimeMs: 50 });
    const files = createLocalFiles(deps);
    await files.open('/home/ada/closed/notes.docs');
    await files.open('/home/ada/talk.deck');
    const facts = deps.facts;
    deps.facts = async path => {
      if (path.startsWith('/home/ada/closed/')) {
        throw new Error('EACCES: permission denied');
      }
      return facts(path);
    };

    const listed = await files.listed();

    expect(listed.map(one => [one.name, one.changedAt])).toEqual([
      ['talk.deck', new Date(100).toISOString()],
      ['notes.docs', undefined],
    ]);
  });
});

describe('reading a file and nothing else', () => {
  it('answers the file, remembers nothing and watches nothing', async () => {
    const { deps } = given();
    const files = createLocalFiles(deps);

    const read = await files.read('/home/ada/talk.deck');

    expect(read).toMatchObject({
      path: '/home/ada/talk.deck',
      name: 'talk.deck',
      kind: 'deck',
      mtimeMs: 100,
    });
    expect(files.recent()).toEqual([]);
    expect(files.watched()).toEqual([]);
  });

  it('leaves a change of an open file to be told', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    const changes: FileChanged[] = [];
    files.onChanged(change => changes.push(change));
    const open = await files.open('/home/ada/talk.deck');
    // Another program writes the file; it is read before the watch looks.
    disk.files.set(open.path, { text: 'theirs', mtimeMs: 300 });

    const read = await files.read(open.path);
    disk.watchers.get(open.path)?.();
    await settled();

    expect(read.text).toBe('theirs');
    expect(changes).toEqual([{ path: open.path, mtimeMs: 300 }]);
  });

  it('refuses a file that is not there', async () => {
    const { deps } = given();
    const files = createLocalFiles(deps);
    await expect(files.read('/home/ada/none.deck')).rejects.toThrow(
      FILES_WORDS.missing('none.deck')
    );
  });
});

describe('renaming a file', () => {
  it('renames it in its folder; the watch and the recent files follow', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    disk.files.set('/home/ada/notes.docs', { text: '{}', mtimeMs: 50 });
    await files.open('/home/ada/notes.docs');
    await files.open('/home/ada/talk.deck');
    const changed = vi.fn();
    const recentChanged = vi.fn();
    files.onChanged(changed);
    files.onRecentChanged(recentChanged);

    const renamed = await files.rename('/home/ada/talk.deck', 'keynote.deck');

    expect(renamed).toEqual({
      path: '/home/ada/keynote.deck',
      name: 'keynote.deck',
      mtimeMs: 1001,
      mtimeMsBefore: 100,
    });
    expect(disk.files.has('/home/ada/talk.deck')).toBe(false);
    expect(disk.files.get('/home/ada/keynote.deck')?.text).toBe(
      'deck: {}\nslides: []\n'
    );
    expect(files.watched().sort()).toEqual([
      '/home/ada/keynote.deck',
      '/home/ada/notes.docs',
    ]);
    // It keeps its place among the recent files.
    expect(files.recent().map(one => one.name)).toEqual([
      'keynote.deck',
      'notes.docs',
    ]);
    expect(recentChanged).toHaveBeenCalledTimes(1);
    // The app's own rename is no change of another program.
    disk.watchers.get('/home/ada/keynote.deck')?.();
    await settled();
    expect(changed).not.toHaveBeenCalled();
    // A save of what the page read still passes.
    expect(
      await files.save({
        path: renamed.path,
        text: 'v2',
        mtimeMs: renamed.mtimeMs,
      })
    ).toMatchObject({ saved: true });
  });

  it('never renames over another file, and keeps watching the file', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    disk.files.set('/home/ada/other.deck', { text: 'theirs', mtimeMs: 7 });
    await files.open('/home/ada/talk.deck');
    await expect(
      files.rename('/home/ada/talk.deck', 'other.deck')
    ).rejects.toThrow(
      'There is already a file named other.deck in this folder: nothing was renamed.'
    );
    expect(disk.files.get('/home/ada/other.deck')?.text).toBe('theirs');
    expect(disk.files.has('/home/ada/talk.deck')).toBe(true);
    expect(files.watched()).toEqual(['/home/ada/talk.deck']);
  });

  it('keeps the kind and the folder', async () => {
    const files = createLocalFiles(given().deps);
    await expect(
      files.rename('/home/ada/talk.deck', 'talk.docs')
    ).rejects.toThrow('talk.deck keeps its kind and its folder');
    await expect(
      files.rename('/home/ada/talk.deck', '../talk.deck')
    ).rejects.toThrow('talk.deck keeps its kind and its folder');
  });

  it('says a file that is not there, and answers the same name as it is', async () => {
    const files = createLocalFiles(given().deps);
    await expect(
      files.rename('/home/ada/gone.deck', 'here.deck')
    ).rejects.toThrow('gone.deck is not there any more');
    expect(await files.rename('/home/ada/talk.deck', 'talk.deck')).toEqual({
      path: '/home/ada/talk.deck',
      name: 'talk.deck',
      mtimeMs: 100,
      mtimeMsBefore: 100,
    });
  });

  it('answers what the disk said before the move: a file another program wrote is told from one unchanged', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    const read = await files.open('/home/ada/talk.deck');
    // Another program writes the file; the watch has not looked yet.
    disk.files.set('/home/ada/talk.deck', { text: 'theirs', mtimeMs: 250 });
    const renamed = await files.rename('/home/ada/talk.deck', 'keynote.deck');
    expect(renamed.mtimeMsBefore).toBe(250);
    expect(renamed.mtimeMsBefore).not.toBe(read.mtimeMs);
    expect(disk.files.get('/home/ada/keynote.deck')?.text).toBe('theirs');
  });

  it('holds the file for the whole rename: a save asked meanwhile is judged after it, and writes nothing the rename removes', async () => {
    let moving: (() => void) | undefined;
    const { deps, disk } = given();
    const move = deps.move;
    const writeText = vi.fn(deps.writeText);
    deps.writeText = writeText;
    // The move as the machine does it: the copy, a wait, then the removal.
    deps.move = async (from, to) => {
      await new Promise<void>(resolve => {
        moving = resolve;
      });
      await move(from, to);
    };
    const files = createLocalFiles(deps);
    await files.open('/home/ada/talk.deck');

    const renaming = files.rename('/home/ada/talk.deck', 'keynote.deck');
    await vi.waitFor(() => expect(moving).toBeDefined());
    // Asked while the file is moved: a save of what the page read, and one
    // of whatever is there at the place the file goes to.
    const saving = files.save({
      path: '/home/ada/talk.deck',
      text: 'newer',
      mtimeMs: 100,
    });
    const savingThere = files.save({
      path: '/home/ada/keynote.deck',
      text: 'there',
      mtimeMs: null,
    });
    await settled();
    expect(writeText).not.toHaveBeenCalled();

    moving?.();
    expect(await renaming).toMatchObject({ path: '/home/ada/keynote.deck' });
    // The file is not at its old path any more: the save says so, and the
    // page goes on at the new one with its text.
    expect(await saving).toEqual({ saved: false, why: 'gone' });
    expect(disk.files.has('/home/ada/talk.deck')).toBe(false);
    expect(await savingThere).toMatchObject({ saved: true });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(disk.files.get('/home/ada/keynote.deck')?.text).toBe('there');
  });

  it('runs a rename asked during a save after the save: the text saved is the one renamed', async () => {
    let writing: (() => void) | undefined;
    const { deps, disk } = given();
    const writeText = deps.writeText;
    deps.writeText = async (path, text) => {
      await new Promise<void>(resolve => {
        writing = resolve;
      });
      await writeText(path, text);
    };
    const files = createLocalFiles(deps);
    const saving = files.save({
      path: '/home/ada/talk.deck',
      text: 'newer',
      mtimeMs: 100,
    });
    const renaming = files.rename('/home/ada/talk.deck', 'keynote.deck');
    const trashing = files.trash('/home/ada/keynote.deck');
    await vi.waitFor(() => expect(writing).toBeDefined());
    expect(disk.files.has('/home/ada/keynote.deck')).toBe(false);
    writing?.();
    expect(await saving).toMatchObject({ saved: true });
    expect(await renaming).toMatchObject({ mtimeMsBefore: 1001 });
    // The trash asked of the new place ran after the rename that made it.
    await trashing;
    expect(disk.trashed).toEqual(['/home/ada/keynote.deck']);
    expect(disk.files.size).toBe(0);
  });

  it('watches the file again when the move fails', async () => {
    const { deps } = given({
      move: async () => {
        throw new Error('the disk said no');
      },
    });
    const files = createLocalFiles(deps);
    await files.open('/home/ada/talk.deck');
    await expect(
      files.rename('/home/ada/talk.deck', 'keynote.deck')
    ).rejects.toThrow('the disk said no');
    expect(files.watched()).toEqual(['/home/ada/talk.deck']);
    expect(files.recent().map(one => one.name)).toEqual(['talk.deck']);
  });

  it('on a real folder, moves the file and writes over nothing', async () => {
    const at = mkdtempSync(join(tmpdir(), 'local-files-'));
    writeFileSync(join(at, 'talk.deck'), 'mine');
    writeFileSync(join(at, 'other.deck'), 'theirs');
    await expect(
      moveWhereNothingIs(join(at, 'talk.deck'), join(at, 'other.deck'))
    ).rejects.toThrow('There is already a file named other.deck');
    expect(readFileSync(join(at, 'other.deck'), 'utf8')).toBe('theirs');
    await moveWhereNothingIs(join(at, 'talk.deck'), join(at, 'keynote.deck'));
    expect(readdirSync(at).sort()).toEqual(['keynote.deck', 'other.deck']);
    expect(readFileSync(join(at, 'keynote.deck'), 'utf8')).toBe('mine');
  });
});

describe('deleting a file', () => {
  it('moves it to the trash: not watched and not recent any more', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    await files.open('/home/ada/talk.deck');
    const recentChanged = vi.fn();
    files.onRecentChanged(recentChanged);
    await files.trash('/home/ada/talk.deck');
    expect(disk.trashed).toEqual(['/home/ada/talk.deck']);
    expect(files.watched()).toEqual([]);
    expect(files.recent()).toEqual([]);
    expect(recentChanged).toHaveBeenCalledTimes(1);
  });

  it('trashes only a file of the three kinds that is there', async () => {
    const { deps, disk } = given();
    const files = createLocalFiles(deps);
    await expect(files.trash('/etc/passwd')).rejects.toThrow(
      'is not a file the app edits'
    );
    await expect(files.trash('/home/ada/gone.deck')).rejects.toThrow(
      'gone.deck is not there any more'
    );
    await expect(files.trash('/home/ada/folder.docs')).rejects.toThrow(
      'folder.docs is not there any more'
    );
    expect(disk.trashed).toEqual([]);
  });

  it('keeps the file watched and recent when the trash refuses it', async () => {
    const { deps } = given({
      trash: async () => {
        throw new Error('no trash here');
      },
    });
    const files = createLocalFiles(deps);
    await files.open('/home/ada/talk.deck');
    await expect(files.trash('/home/ada/talk.deck')).rejects.toThrow(
      'no trash here'
    );
    expect(files.watched()).toEqual(['/home/ada/talk.deck']);
    expect(files.recent()).toHaveLength(1);
  });
});

describe('writing beside the file, then over it', () => {
  const folder = (): string => mkdtempSync(join(tmpdir(), 'local-files-'));

  it('replaces the text, keeps the file’s permissions and leaves nothing beside it', async () => {
    const at = folder();
    const path = join(at, 'talk.deck');
    writeFileSync(path, 'v1');
    chmodSync(path, 0o600);
    await writeBesideThenRename(path, 'v2');
    expect(readFileSync(path, 'utf8')).toBe('v2');
    expect(statSync(path).mode & 0o777).toBe(0o600);
    await writeBesideThenRename(join(at, 'new.deck'), 'v1');
    expect(readdirSync(at).sort()).toEqual(['new.deck', 'talk.deck']);
  });

  it('names the file beside as nobody can tell beforehand', async () => {
    const [one, other] = [besideToken(), besideToken()];
    expect(one).toMatch(/^[0-9a-f]{24}$/);
    expect(other).not.toBe(one);
    const at = folder();
    const path = join(at, 'talk.deck');
    const names: string[] = [];
    await writeBesideThenRename(path, 'v1', () => {
      names.push(...readdirSync(at));
      return 'told';
    });
    // The name asked is the one used: nothing else is left behind.
    expect(names).toEqual([]);
    expect(readdirSync(at)).toEqual(['talk.deck']);
  });

  it('writes through no link put where it writes, and removes nothing it did not create', async () => {
    const at = folder();
    const path = join(at, 'talk.deck');
    const elsewhere = join(at, 'elsewhere.txt');
    writeFileSync(path, 'v1');
    writeFileSync(elsewhere, 'not yours');
    symlinkSync(elsewhere, `${path}.guessed.tmp`);
    await expect(
      writeBesideThenRename(path, 'v2', () => 'guessed')
    ).rejects.toMatchObject({ code: 'EEXIST' });
    expect(readFileSync(elsewhere, 'utf8')).toBe('not yours');
    expect(readFileSync(path, 'utf8')).toBe('v1');
    expect(lstatSync(`${path}.guessed.tmp`).isSymbolicLink()).toBe(true);
  });
});

describe('what the OS asks', () => {
  it('finds the files a command line names, absolute, and nothing else', () => {
    expect(
      filesInArguments(
        ['.', '--inspect=5858', 'talk.deck', '/abs/notes.docs', 'x.dlex'],
        '/home/ada'
      )
    ).toEqual(['/home/ada/talk.deck', '/abs/notes.docs']);
  });

  it('ends a path picked for a kind with that kind’s extension', () => {
    expect(pathOfKind('/a/talk.deck', 'deck')).toBe('/a/talk.deck');
    expect(pathOfKind('/a/talk', 'deck')).toBe('/a/talk.deck');
    expect(pathOfKind('/a/talk.yaml', 'deck')).toBe('/a/talk.yaml.deck');
    expect(pathOfKind('/a/talk.docs', 'cells')).toBe('/a/talk.docs.cells');
  });
});
