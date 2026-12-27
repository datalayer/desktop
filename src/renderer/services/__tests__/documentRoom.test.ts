/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of a space's document in the renderer: the door asked once
 * through the main process, its answer made the room's options, the
 * room's own token (never the person's) handed to the room, the door asked
 * again only when the room renews its token, and left alone once it
 * refused for good.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DocumentRoomRefusal,
  documentRoomUserOf,
  openDocumentRoom,
} from '../documentRoom';

const DOOR_URL = 'https://spacer.example/api/spacer/v1/sync/document/d1';

const door = vi.fn();
const getAuthState = vi.fn();

const answer = (token: string, access: 'update' | 'view' = 'update') => ({
  ok: true as const,
  doorUrl: DOOR_URL,
  door: { endpoint: '/api/spacer/v1/sync', kind: 'document', token, access },
});

beforeEach(() => {
  door.mockReset().mockResolvedValue(answer('room-1'));
  getAuthState.mockReset().mockResolvedValue({
    isAuthenticated: true,
    token: 'person-token',
    runUrl: 'https://spacer.example',
    user: { uid: 'u1', firstName: 'Ada', lastName: 'Lovelace' },
  });
  Object.assign(window, {
    desktopAPI: { documentRoom: { door } },
    datalayerClient: { getAuthState },
  });
});

describe('the room of a document', () => {
  it('asks the door once and answers the room on the door’s host', async () => {
    const room = await openDocumentRoom('d1');

    expect(door).toHaveBeenCalledTimes(1);
    expect(door).toHaveBeenCalledWith('d1');
    expect(room.url).toBe('wss://spacer.example/api/spacer/v1/sync');
    expect(room.id).toBe('d1');
    expect(room.readOnly).toBe(false);
    expect(room.user).toMatchObject({ id: 'u1', name: 'Ada Lovelace' });
    expect(room.user?.color).toMatch(/^#|^rgb|^hsl|^var/);
  });

  it('gives the room the token of the first answer, then asks the door at each renewal', async () => {
    const room = await openDocumentRoom('d1');
    const token = room.token as () => Promise<string>;

    expect(await token()).toBe('room-1');
    expect(door).toHaveBeenCalledTimes(1);

    door.mockResolvedValue(answer('room-2'));
    expect(await token()).toBe('room-2');
    expect(door).toHaveBeenCalledTimes(2);
    // The person's token is never the room's.
    expect(JSON.stringify(room)).not.toContain('person-token');
  });

  it('opens a view-only room read-only', async () => {
    door.mockResolvedValue(answer('room-1', 'view'));

    expect((await openDocumentRoom('d1')).readOnly).toBe(true);
  });

  it('says a refusal as the door said it', async () => {
    door.mockResolvedValue({
      ok: false,
      status: 403,
      message: 'You do not have access to this document.',
    });

    await expect(openDocumentRoom('d1')).rejects.toMatchObject({
      name: 'DocumentRoomRefusal',
      status: 403,
      message: 'You do not have access to this document.',
    });
  });

  it('refuses an answer that is not a document room', async () => {
    door.mockResolvedValue({
      ok: true,
      doorUrl: DOOR_URL,
      door: { endpoint: '/x', kind: 'deck', token: 't', access: 'update' },
    });

    await expect(openDocumentRoom('d1')).rejects.toThrow(
      'The door opens a deck, not a document.'
    );
  });

  it('leaves alone a door that refused for good at a renewal, and tells it once', async () => {
    const onRefused = vi.fn();
    const room = await openDocumentRoom('d1', { onRefused });
    const token = room.token as () => Promise<string>;
    await token();

    door.mockResolvedValue({ ok: false, status: 403, message: 'No access.' });
    await expect(token()).rejects.toBeInstanceOf(DocumentRoomRefusal);
    await expect(token()).rejects.toBeInstanceOf(DocumentRoomRefusal);

    expect(door).toHaveBeenCalledTimes(2);
    expect(onRefused).toHaveBeenCalledTimes(1);
  });

  it('asks again a door that could not be reached', async () => {
    const onRefused = vi.fn();
    const room = await openDocumentRoom('d1', { onRefused });
    const token = room.token as () => Promise<string>;
    await token();

    door.mockResolvedValue({ ok: false, status: 0, message: 'Offline.' });
    await expect(token()).rejects.toThrow('Offline.');
    door.mockResolvedValue(answer('room-3'));
    expect(await token()).toBe('room-3');
    expect(onRefused).not.toHaveBeenCalled();
  });

  it('refuses when nobody is signed in', async () => {
    getAuthState.mockResolvedValue({
      isAuthenticated: false,
      token: null,
      runUrl: '',
      user: null,
    });

    await expect(openDocumentRoom('d1')).rejects.toMatchObject({
      status: 401,
    });
  });
});

describe('who the person is in a room', () => {
  it('is their uid, their name and a colour made from the uid', () => {
    const ada = documentRoomUserOf({ uid: 'u1', handle: 'ada' });

    expect(ada).toMatchObject({ id: 'u1', name: 'ada' });
    expect(documentRoomUserOf({ uid: 'u1', displayName: 'Ada' })?.color).toBe(
      ada?.color
    );
    expect(
      documentRoomUserOf({ uid: 'u1', avatarUrl: 'https://a/b.png' })?.avatarUrl
    ).toBe('https://a/b.png');
    expect(documentRoomUserOf(null)).toBeUndefined();
    expect(documentRoomUserOf({ handle: 'ada' })).toBeUndefined();
  });
});
