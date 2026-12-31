/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The IPC contract's readers: each channel's argument read at
 * the boundary, a wrong shape refused in a sentence naming the channel —
 * never guessed, never defaulted.
 */

import { describe, expect, it } from 'vitest';
import {
  IPC,
  readCredential,
  readCredentialName,
  readDecision,
  readFilter,
  readFolder,
  readFront,
  readHarness,
  readOpenFile,
  readOptionalFolder,
  readPlace,
  readRevealPath,
  readSave,
  readAppUid,
  readDeploymentStateChange,
  readAuditAddress,
  readHoldResolution,
  readPermissionChange,
  readProductUid,
  readSharedItem,
  readSiteOrigin,
  readSwitch,
  readAgentPath,
  readProfileNames,
  readSettingSwitch,
  readAgentsHomeAct,
  readDecksNew,
  readDecksOpen,
  readLocalJupyterEnsure,
  readFilePath,
  readFilesCreate,
  readFileSave,
  readFilesPick,
  readFilesRename,
  readSpaceFileCreate,
  readSpaceFileRead,
  readSpaceFileRename,
  readSpaceFileSave,
  readSpaceUid,
  readFilesSavedAll,
  readFilesUnsaved,
  readItemRoomDoor,
} from '../types/ipc.types';
import { fileFolderOf } from '../files';
import { readMenuState } from '../types/shell.types';

describe('the folders', () => {
  it('reads a folder, and refuses anything else', () => {
    expect(
      readFolder({ folder: '/home/ada/project' }, IPC.localRuntimeStart)
    ).toBe('/home/ada/project');
    expect(() => readFolder({}, IPC.localRuntimeStart)).toThrow(
      'local-runtime:start takes folder as a non-empty string.'
    );
    expect(() => readFolder('/x', IPC.localRuntimeStart)).toThrow(
      /takes an object/
    );
    expect(() => readFolder({ folder: '  ' }, IPC.localRuntimeStart)).toThrow(
      /non-empty/
    );
  });

  it('reads an optional folder: none, or a string', () => {
    expect(readOptionalFolder(undefined, IPC.localRuntimeStop)).toBeUndefined();
    expect(readOptionalFolder({}, IPC.localRuntimeStop)).toBeUndefined();
    expect(readOptionalFolder({ folder: '/p' }, IPC.localRuntimeStop)).toBe(
      '/p'
    );
    expect(() =>
      readOptionalFolder({ folder: 3 }, IPC.localRuntimeStop)
    ).toThrow(/as a string when given/);
  });

  it('reads a harness id', () => {
    expect(readHarness({ harness: 'claude-code' })).toBe('claude-code');
    expect(() => readHarness({ harness: '' })).toThrow(
      /harness as a non-empty/
    );
  });
});

describe('the credentials', () => {
  it('takes a name as the harness declares it, and a string value, empty allowed', () => {
    expect(readCredential({ name: 'ANTHROPIC_API_KEY', value: 'sk' })).toEqual({
      name: 'ANTHROPIC_API_KEY',
      value: 'sk',
    });
    expect(readCredential({ name: 'OPENAI_API_KEY', value: '' }).value).toBe(
      ''
    );
    expect(() =>
      readCredential({ name: 'anthropic key', value: 'sk' })
    ).toThrow(/as the harness declares it/);
    expect(() => readCredential({ name: 'X_KEY', value: 1 })).toThrow(
      /value as a string/
    );
    expect(readCredentialName({ name: 'X_KEY' })).toBe('X_KEY');
    expect(() => readCredentialName({ name: '../etc' })).toThrow(
      /as the harness declares it/
    );
  });
});

describe('the list and the places', () => {
  it('narrows nothing without a filter, and refuses a state or a place that is none', () => {
    expect(readFilter(undefined)).toEqual({
      app: '',
      state: '',
      name: '',
      place: '',
    });
    expect(readFilter({ filter: { state: 'paused', place: 'local' } })).toEqual(
      {
        app: '',
        name: '',
        state: 'paused',
        place: 'local',
      }
    );
    expect(readFilter({ app: 'desk', name: 'Fix' })).toMatchObject({
      app: 'desk',
      name: 'Fix',
    });
    expect(() => readFilter({ state: 'stopped' })).toThrow(
      'sessions:list narrows to a state of open, paused or ended, not "stopped".'
    );
    expect(() => readFilter({ place: 'phone' })).toThrow(
      /place of datalayer or local/
    );
  });

  it('reads a place, the local one with a loopback url', () => {
    expect(readPlace({ kind: 'datalayer' }, IPC.approvalsDecide)).toEqual({
      kind: 'datalayer',
    });
    expect(
      readPlace(
        {
          kind: 'local',
          folder: '/p',
          folderName: 'p',
          url: 'http://127.0.0.1:41231',
        },
        IPC.approvalsDecide
      )
    ).toEqual({
      kind: 'local',
      folder: '/p',
      folderName: 'p',
      url: 'http://127.0.0.1:41231',
    });
    expect(() =>
      readPlace(
        {
          kind: 'local',
          folder: '/p',
          folderName: 'p',
          url: 'https://evil.example',
        },
        IPC.approvalsDecide
      )
    ).toThrow(/url as http:\/\/127\.0\.0\.1:<port>/);
    expect(() => readPlace({ kind: 'phone' }, IPC.approvalsDecide)).toThrow(
      /kind datalayer or local/
    );
  });
});

describe('the decisions', () => {
  it('reads a decision of approve or reject with its place, the note when given', () => {
    expect(
      readDecision({
        place: { kind: 'datalayer' },
        id: 'a1',
        decision: 'approve',
      })
    ).toEqual({ place: { kind: 'datalayer' }, id: 'a1', decision: 'approve' });
    expect(
      readDecision({
        place: { kind: 'datalayer' },
        id: 'a1',
        decision: 'reject',
        note: 'not now',
      }).note
    ).toBe('not now');
    expect(() =>
      readDecision({
        place: { kind: 'datalayer' },
        id: 'a1',
        decision: 'maybe',
      })
    ).toThrow(
      'approvals:decide takes a decision of approve or reject, not "maybe".'
    );
    expect(() =>
      readDecision({ place: { kind: 'datalayer' }, decision: 'approve' })
    ).toThrow(/id as a non-empty/);
  });
});

describe('the dialogs, the shell, Apps, the front', () => {
  it('saves under a file name, never a path', () => {
    expect(readSave({ name: 'e67a.session.jsonl', text: '{}' })).toEqual({
      name: 'e67a.session.jsonl',
      text: '{}',
    });
    expect(() => readSave({ name: '../x.jsonl', text: '' })).toThrow(
      /a file name, not a path/
    );
    expect(() => readSave({ name: 'x', text: 1 })).toThrow(/text as a string/);
  });

  it('opens a file of the accepted extensions', () => {
    expect(readOpenFile({ accept: ['jsonl', '.yaml'] })).toEqual({
      accept: ['jsonl', 'yaml'],
    });
    expect(() => readOpenFile({ accept: [] })).toThrow(/list of extensions/);
    expect(() => readOpenFile({ accept: ['*'] })).toThrow(/list of extensions/);
  });

  it('reveals an absolute path only', () => {
    expect(readRevealPath({ path: '/home/ada/project' })).toBe(
      '/home/ada/project'
    );
    expect(readRevealPath({ path: 'C:\\Users\\ada' })).toBe('C:\\Users\\ada');
    expect(() => readRevealPath({ path: 'project' })).toThrow(/absolute path/);
  });

  it('reads an agent of Agent Studio by uid, never a path', () => {
    expect(readAppUid({ uid: 'app-1' })).toBe('app-1');
    expect(() => readAppUid({ uid: '../x' })).toThrow(/an agent's uid/);
    expect(() => readAppUid({})).toThrow(/uid/);
  });

  it('changes one exact version of a deployment, live or paused', () => {
    expect(
      readDeploymentStateChange({ uid: 'dep-1', version: 3, state: 'paused' })
    ).toEqual({ uid: 'dep-1', version: 3, state: 'paused' });
    expect(() =>
      readDeploymentStateChange({ uid: 'dep-1', version: 0, state: 'live' })
    ).toThrow(/one exact version/);
    expect(() =>
      readDeploymentStateChange({ uid: 'dep-1', version: 2, state: 'gone' })
    ).toThrow(/live or paused/);
    expect(() =>
      readDeploymentStateChange({ uid: 'a/b', version: 2, state: 'live' })
    ).toThrow(/a deployment's uid/);
  });

  it('reads the session in front, or none', () => {
    expect(readFront({ uid: 'e67a' })).toBe('e67a');
    expect(readFront({ uid: null })).toBeNull();
    expect(readFront({})).toBeNull();
    expect(() => readFront({ uid: 7 })).toThrow(/uid as a non-empty/);
  });

  it('reads a uid of Agent Ready or Agent Server, never a path', () => {
    expect(readProductUid({ uid: '01JABC' }, IPC.readyAudit)).toBe('01JABC');
    expect(readProductUid({ siteUid: 's-1' }, IPC.readyAudits, 'siteUid')).toBe(
      's-1'
    );
    expect(() => readProductUid({ uid: '../x' }, IPC.readyAudit)).toThrow(
      /ready:audit takes uid as a uid/
    );
    expect(() => readProductUid({}, IPC.serverCheckSite)).toThrow(/uid/);
  });

  it('reads the address an audit takes, and the origin a website is added by', () => {
    expect(readAuditAddress({ url: 'example.com' }, IPC.readyLocalAudit)).toBe(
      'https://example.com'
    );
    expect(() =>
      readAuditAddress(
        { url: 'https://example.com/$(id)' },
        IPC.readyLocalAudit
      )
    ).toThrow(/An audit takes a website’s address/);
    expect(() => readAuditAddress({}, IPC.readyAddSite)).toThrow(
      /ready:add-site takes url/
    );
    expect(readSiteOrigin({ origin: 'https://example.com/shop' })).toBe(
      'https://example.com'
    );
    expect(() => readSiteOrigin({ origin: 'http://example.com' })).toThrow(
      /A website is added by its address/
    );
  });

  it('reads a permission’s change: allow, ask, deny or inherit', () => {
    const change = {
      level: 'personal',
      subject: 'u1',
      tool: 'send_mail',
      decision: 'inherit',
    };
    expect(readPermissionChange(change)).toEqual(change);
    expect(() =>
      readPermissionChange({ ...change, decision: 'maybe' })
    ).toThrow(/allow, ask, deny or inherit/);
    expect(() =>
      readPermissionChange({ ...change, level: 'everyone' })
    ).toThrow(/personal, team or organization/);
    expect(() => readPermissionChange({ ...change, tool: '' })).toThrow(
      /tool as a non-empty/
    );
  });

  it('reads a waiting call settled: allow or deny, a note when given', () => {
    expect(readHoldResolution({ id: 'h1', outcome: 'allow' })).toEqual({
      id: 'h1',
      outcome: 'allow',
    });
    expect(
      readHoldResolution({ id: 'h1', outcome: 'deny', note: 'Not today' })
    ).toEqual({ id: 'h1', outcome: 'deny', note: 'Not today' });
    expect(() => readHoldResolution({ id: 'h1', outcome: 'approve' })).toThrow(
      /allow or deny/
    );
    expect(() => readHoldResolution({ id: 'a/b', outcome: 'deny' })).toThrow(
      /id as a uid/
    );
  });

  it('reads a switch of the settings: on or off, nothing else', () => {
    expect(readSwitch({ on: false }, 'settings:x')).toBe(false);
    expect(readSwitch({ on: true }, 'settings:x')).toBe(true);
    expect(() => readSwitch({ on: 'yes' }, 'settings:x')).toThrow(
      'settings:x takes on as true or false.'
    );
    expect(() => readSwitch(undefined, 'settings:x')).toThrow();
  });
});

describe('the account and the settings', () => {
  it('reads a switch by its name, and refuses another name or no value', () => {
    expect(readSettingSwitch({ name: 'attentionSound', on: true })).toEqual({
      name: 'attentionSound',
      on: true,
    });
    expect(
      readSettingSwitch({ name: 'approvalNotifications', on: false })
    ).toEqual({ name: 'approvalNotifications', on: false });
    expect(() => readSettingSwitch({ name: 'agentPath', on: true })).toThrow(
      'settings:set-switch takes name as one of approvalNotifications, attentionSound.'
    );
    expect(() => readSettingSwitch({ name: 'attentionSound' })).toThrow(
      /takes on as true or false/
    );
  });

  it('reads the path of agent, trimmed, empty to let the app find it', () => {
    expect(readAgentPath({ path: '  /opt/bin/agent ' })).toBe('/opt/bin/agent');
    expect(readAgentPath({ path: '' })).toBe('');
    expect(() => readAgentPath({})).toThrow(
      'settings:set-agent-path takes path as a string.'
    );
  });

  it('reads a first and a last name, and refuses an empty one', () => {
    expect(
      readProfileNames({ firstName: 'Ada', lastName: 'Lovelace' })
    ).toEqual({ firstName: 'Ada', lastName: 'Lovelace' });
    expect(() => readProfileNames({ firstName: 'Ada' })).toThrow(
      'account:rename takes lastName as a non-empty string.'
    );
  });
});

describe("Home's agents and sessions", () => {
  it('reads an agent verb by uid and a session verb by key', () => {
    expect(
      readAgentsHomeAct({ target: 'agent', uid: 'r1', action: 'pause' })
    ).toEqual({ target: 'agent', uid: 'r1', action: 'pause' });
    expect(
      readAgentsHomeAct({
        target: 'session',
        key: 'datalayer:01J',
        action: 'remove',
      })
    ).toEqual({ target: 'session', key: 'datalayer:01J', action: 'remove' });
  });

  it('refuses what the main process does not do: open and new session are the page’s', () => {
    expect(() =>
      readAgentsHomeAct({ target: 'session', key: 'k', action: 'open' })
    ).toThrow('home:agents-act takes action as one of pause, resume, remove');
    expect(() =>
      readAgentsHomeAct({ target: 'runtime', uid: 'r1', action: 'pause' })
    ).toThrow('home:agents-act takes target as agent or session');
    expect(() =>
      readAgentsHomeAct({ target: 'agent', action: 'pause' })
    ).toThrow('uid');
  });
});

describe('the decks', () => {
  it('reads a folder with or without a deck', () => {
    expect(readDecksOpen({ folder: '/p' })).toEqual({ folder: '/p' });
    expect(readDecksOpen({ folder: '/p', deckId: 'q1' })).toEqual({
      folder: '/p',
      deckId: 'q1',
    });
    expect(() => readDecksOpen({})).toThrow('folder');
  });

  it('takes a title that names a deck', () => {
    expect(readDecksNew({ folder: '/p', title: '  Q1 review ' })).toEqual({
      folder: '/p',
      title: 'Q1 review',
    });
    expect(() => readDecksNew({ folder: '/p', title: '—' })).toThrow(
      'decks:new takes a title with a letter or a digit'
    );
  });
});

describe('the files of this machine', () => {
  it('reads an absolute path of one of the three kinds', () => {
    expect(readFilePath({ path: '/home/ada/talk.deck' }, IPC.filesOpen)).toBe(
      '/home/ada/talk.deck'
    );
    expect(readFilePath({ path: 'C:\\a\\b.cells' }, IPC.filesOpen)).toBe(
      'C:\\a\\b.cells'
    );
    expect(() => readFilePath({ path: 'talk.deck' }, IPC.filesOpen)).toThrow(
      'files:open takes an absolute path'
    );
    expect(() => readFilePath({ path: 'talk.deck' }, IPC.filesRead)).toThrow(
      'files:read takes an absolute path'
    );
    expect(() => readFilePath({}, IPC.filesOpen)).toThrow(
      'files:open takes path as a non-empty string.'
    );
  });

  it('refuses a retired extension and any other, in the sentence the person reads', () => {
    expect(() =>
      readFilePath({ path: '/home/ada/notes.dlex' }, IPC.filesOpen)
    ).toThrow('a document file is .docs now');
    expect(() =>
      readFilePath({ path: '/home/ada/notes.lexical' }, IPC.filesSave)
    ).toThrow('Rename it notes.docs.');
    expect(() => readFilePath({ path: '/etc/passwd' }, IPC.filesOpen)).toThrow(
      'is not a file the app edits'
    );
  });

  it('picks one kind, or the three', () => {
    expect(readFilesPick(undefined)).toEqual({});
    expect(readFilesPick({})).toEqual({});
    expect(readFilesPick({ kind: 'cells' })).toEqual({ kind: 'cells' });
    expect(readFilesPick({ kind: 'board' })).toEqual({ kind: 'board' });
    expect(() => readFilesPick({ kind: 'dlex' })).toThrow(
      'files:pick takes kind as one of deck, cells, board, docs'
    );
  });

  it('creates a file under a name of its kind, never a path', () => {
    expect(
      readFilesCreate({ kind: 'deck', name: 'Q4.deck', text: 'deck: {}' })
    ).toEqual({ kind: 'deck', name: 'Q4.deck', text: 'deck: {}' });
    expect(() =>
      readFilesCreate({ kind: 'deck', name: '../Q4.deck', text: '' })
    ).toThrow('takes a file name, not a path');
    expect(() =>
      readFilesCreate({ kind: 'deck', name: 'Q4.docs', text: '' })
    ).toThrow('takes a name of the kind asked (deck)');
    expect(() => readFilesCreate({ kind: 'deck', name: 'Q4.deck' })).toThrow(
      'files:create takes text as a string.'
    );
  });

  it('saves with the time the file was read at, or null', () => {
    expect(
      readFileSave({ path: '/a/n.docs', text: '{}', mtimeMs: 12.5 })
    ).toEqual({ path: '/a/n.docs', text: '{}', mtimeMs: 12.5 });
    expect(
      readFileSave({ path: '/a/n.docs', text: '', mtimeMs: null })
    ).toEqual({ path: '/a/n.docs', text: '', mtimeMs: null });
    expect(() => readFileSave({ path: '/a/n.docs', text: '' })).toThrow(
      'files:save takes mtimeMs'
    );
    expect(() =>
      readFileSave({ path: '/a/n.docs', text: 3, mtimeMs: null })
    ).toThrow('files:save takes text as a string.');
    expect(() =>
      readFileSave({ path: '/a/n.txt', text: '', mtimeMs: null })
    ).toThrow('is not a file the app edits');
  });

  it('reads the unsaved files’ names and the answer to save all', () => {
    expect(readFilesUnsaved({ names: [] })).toEqual([]);
    expect(readFilesUnsaved({ names: ['talk.deck'] })).toEqual(['talk.deck']);
    expect(() => readFilesUnsaved({ names: [''] })).toThrow(
      'files:unsaved takes names as a list of file names.'
    );
    expect(readFilesSavedAll({ ok: true })).toBe(true);
    expect(() => readFilesSavedAll({})).toThrow(
      'files:saved-all takes ok as true or false.'
    );
  });
});

describe('renaming a file of this machine, and its trash', () => {
  it('renames under a file name of the file’s own kind, never a path', () => {
    expect(
      readFilesRename({ path: '/home/ada/talk.deck', name: 'keynote.deck' })
    ).toEqual({ path: '/home/ada/talk.deck', name: 'keynote.deck' });
    expect(() =>
      readFilesRename({ path: '/home/ada/talk.deck', name: '../keynote.deck' })
    ).toThrow('files:rename takes a file name, not a path');
    expect(() =>
      readFilesRename({ path: '/home/ada/talk.deck', name: 'talk.docs' })
    ).toThrow("files:rename keeps the file's kind (deck)");
    expect(() =>
      readFilesRename({ path: 'talk.deck', name: 'keynote.deck' })
    ).toThrow('files:rename takes an absolute path');
    expect(() => readFilesRename({ path: '/home/ada/talk.deck' })).toThrow(
      'files:rename takes name as a non-empty string.'
    );
  });

  it('trashes only a file of the kinds, by its absolute path', () => {
    expect(readFilePath({ path: '/home/ada/talk.deck' }, IPC.filesTrash)).toBe(
      '/home/ada/talk.deck'
    );
    expect(() => readFilePath({ path: '/etc/passwd' }, IPC.filesTrash)).toThrow(
      'is not a file the app edits'
    );
  });
});

describe('the decks and the spreadsheets of a space', () => {
  it('lists by the space', () => {
    expect(readSpaceUid({ spaceUid: 'sp' })).toBe('sp');
    expect(() => readSpaceUid({})).toThrow(
      'space-files:list takes spaceUid as a non-empty string.'
    );
  });

  it('reads a deck or a spreadsheet, and no other kind', () => {
    expect(readSpaceFileRead({ kind: 'deck', uid: 'd1' })).toEqual({
      kind: 'deck',
      uid: 'd1',
    });
    expect(() => readSpaceFileRead({ kind: 'notebook', uid: 'n1' })).toThrow(
      'space-files:read takes kind as one of spreadsheet, deck, board, not "notebook".'
    );
    expect(() => readSpaceFileRead({ kind: 'deck' })).toThrow(
      'space-files:read takes uid as a non-empty string.'
    );
  });

  it('creates a deck with no content, a spreadsheet with its workbook', () => {
    expect(
      readSpaceFileCreate({ kind: 'deck', spaceUid: 'sp', name: 'Roadmap' })
    ).toEqual({
      kind: 'deck',
      spaceUid: 'sp',
      name: 'Roadmap',
      description: '',
    });
    expect(
      readSpaceFileCreate({
        kind: 'deck',
        spaceUid: 'sp',
        name: 'Roadmap',
        workbook: '{}',
      })
    ).not.toHaveProperty('workbook');
    expect(
      readSpaceFileCreate({
        kind: 'spreadsheet',
        spaceUid: 'sp',
        name: 'Budget',
        description: 'Q1',
        workbook: '{"sheets":[]}',
      })
    ).toEqual({
      kind: 'spreadsheet',
      spaceUid: 'sp',
      name: 'Budget',
      description: 'Q1',
      workbook: '{"sheets":[]}',
    });
    expect(() =>
      readSpaceFileCreate({ kind: 'spreadsheet', spaceUid: 'sp', name: 'B' })
    ).toThrow("space-files:create takes a spreadsheet's workbook, as JSON.");
    expect(() => readSpaceFileCreate({ kind: 'deck', name: 'R' })).toThrow(
      'space-files:create takes spaceUid as a non-empty string.'
    );
  });

  it('saves a text and renames with a name', () => {
    expect(
      readSpaceFileSave({ kind: 'deck', uid: 'd1', text: 'slides: []' })
    ).toEqual({ kind: 'deck', uid: 'd1', text: 'slides: []' });
    expect(() => readSpaceFileSave({ kind: 'deck', uid: 'd1' })).toThrow(
      'space-files:save takes text as a non-empty string.'
    );
    expect(
      readSpaceFileRename({ kind: 'spreadsheet', uid: 's1', name: 'Costs' })
    ).toEqual({
      kind: 'spreadsheet',
      uid: 's1',
      name: 'Costs',
      description: '',
    });
    expect(() =>
      readSpaceFileRename({ kind: 'spreadsheet', uid: 's1', name: ' ' })
    ).toThrow('space-files:rename takes name as a non-empty string.');
  });
});

describe('what the page tells the menu', () => {
  it('reads the parts said, and leaves the others out', () => {
    expect(readMenuState({ fileInFront: true })).toEqual({ fileInFront: true });
    expect(readMenuState({ sessionInFront: false })).toEqual({
      sessionInFront: false,
    });
    expect(readMenuState({})).toEqual({});
    expect(() => readMenuState({ fileInFront: 'yes' })).toThrow(
      'menu:state takes fileInFront as true or false.'
    );
    expect(() => readMenuState(null)).toThrow('menu:state takes an object');
  });
});

describe('the kernels of this machine', () => {
  it('reads a folder to start in, absolute, or none', () => {
    expect(readLocalJupyterEnsure({})).toEqual({});
    expect(readLocalJupyterEnsure({ folder: '/home/ada/work' })).toEqual({
      folder: '/home/ada/work',
    });
    // The folder of a file at a root, as `fileFolderOf` cuts it.
    for (const file of ['C:\\analysis.ipynb', '/analysis.ipynb']) {
      const folder = fileFolderOf(file);
      expect(readLocalJupyterEnsure({ folder })).toEqual({ folder });
    }
    expect(() => readLocalJupyterEnsure({ folder: 'C:' })).toThrow(
      'jupyter:ensure takes an absolute folder, not "C:".'
    );
    expect(() => readLocalJupyterEnsure({ folder: 'work' })).toThrow(
      'jupyter:ensure takes an absolute folder, not "work".'
    );
    expect(() => readLocalJupyterEnsure(null)).toThrow(
      'jupyter:ensure takes an object'
    );
  });
});

describe('the room of an artifact', () => {
  it('reads the kind and the uid of the artifact whose door is asked', () => {
    expect(readItemRoomDoor({ kind: 'document', uid: '01JDOC' })).toEqual({
      kind: 'document',
      uid: '01JDOC',
    });
    for (const kind of ['deck', 'spreadsheet', 'notebook']) {
      expect(readItemRoomDoor({ kind, uid: '01JART' })).toEqual({
        kind,
        uid: '01JART',
      });
    }
    expect(() => readItemRoomDoor({ kind: 'space', uid: '01JDOC' })).toThrow(
      'item-room:door takes kind as one of document, deck, spreadsheet, notebook, board, not "space".'
    );
    expect(() => readItemRoomDoor({ kind: 'deck', uid: '../x' })).toThrow(
      'item-room:door takes uid as a uid'
    );
    expect(() => readItemRoomDoor({ kind: 'deck' })).toThrow(
      'item-room:door takes uid as a non-empty string.'
    );
    expect(() => readItemRoomDoor('01JDOC')).toThrow(
      'item-room:door takes an object'
    );
  });
});

describe('the item the Share panel shows', () => {
  it('reads a kind that is shared and a uid, and refuses anything else', () => {
    for (const kind of [
      'notebook',
      'document',
      'deck',
      'spreadsheet',
      'space',
    ]) {
      expect(
        readSharedItem({ kind, uid: '01JART' }, 'sharing:services')
      ).toEqual({ kind, uid: '01JART' });
    }
    // Only the kind and the uid are kept.
    expect(
      readSharedItem({ kind: 'deck', uid: '01J', name: 'x' }, 'sharing:closed')
    ).toEqual({ kind: 'deck', uid: '01J' });
    expect(() =>
      readSharedItem({ kind: 'team', uid: '01J' }, 'sharing:services')
    ).toThrow(
      'sharing:services takes kind as one of notebook, document, deck, spreadsheet, board, space, not "team".'
    );
    expect(() =>
      readSharedItem({ kind: 'deck', uid: '../x' }, 'sharing:services')
    ).toThrow('sharing:services takes uid as a uid');
    expect(() => readSharedItem(undefined, 'sharing:services')).toThrow(
      'sharing:services takes an object'
    );
  });
});
