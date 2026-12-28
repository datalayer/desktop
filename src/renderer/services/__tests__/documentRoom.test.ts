/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The room of a space's artifact in the renderer: the door asked once
 * through the main process, for the kind of the artifact, its answer made
 * the room's options, the room's own token (never the person's) handed to
 * the room, the door asked again only when the room renews its token, and
 * left alone once it refused for good.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemRoomRefusal, itemRoomUserOf, openItemRoom } from '../documentRoom';

const DOOR_URL = 'https://spacer.example/api/spacer/v1/sync/document/d1';

const door = vi.fn();
const identity = vi.fn();

const answer = (token: string, access: 'update' | 'view' = 'update') => ({
  ok: true as const,
  doorUrl: DOOR_URL,
  door: { endpoint: '/api/spacer/v1/sync', kind: 'document', token, access },
});

beforeEach(() => {
  door.mockReset().mockResolvedValue(answer('room-1'));
  identity.mockReset().mockResolvedValue({
    signedIn: true,
    person: {
      uid: 'u1',
      displayName: 'Ada Lovelace',
      handle: 'ada',
      email: 'ada@example.com',
      avatarUrl: '',
    },
  });
  Object.assign(window, {
    desktopAPI: { itemRoom: { door }, account: { identity } },
  });
});

describe('the room of a document', () => {
  it('asks the door once and answers the room on the door’s host', async () => {
    const room = await openItemRoom('document', 'd1');

    expect(door).toHaveBeenCalledTimes(1);
    expect(door).toHaveBeenCalledWith('document', 'd1');
    expect(room.url).toBe('wss://spacer.example/api/spacer/v1/sync');
    expect(room.id).toBe('d1');
    expect(room.readOnly).toBe(false);
    expect(room.user).toMatchObject({ id: 'u1', name: 'Ada Lovelace' });
    expect(room.user?.color).toMatch(/^#|^rgb|^hsl|^var/);
    // Who the person is was asked once, of the answer that has no token.
    expect(identity).toHaveBeenCalledTimes(1);
  });

  it('gives the room the token of the first answer, then asks the door at each renewal', async () => {
    const room = await openItemRoom('document', 'd1');
    const token = room.token;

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

    expect((await openItemRoom('document', 'd1')).readOnly).toBe(true);
  });

  it('says a refusal as the door said it', async () => {
    door.mockResolvedValue({
      ok: false,
      status: 403,
      message: 'You do not have access to this document.',
    });

    await expect(openItemRoom('document', 'd1')).rejects.toMatchObject({
      name: 'ItemRoomRefusal',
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

    await expect(openItemRoom('document', 'd1')).rejects.toThrow(
      'The door opens a deck, not a document.'
    );
  });

  it('opens the room of a deck, a spreadsheet and a notebook the same way, each behind its own door', async () => {
    for (const kind of ['deck', 'spreadsheet', 'notebook'] as const) {
      door.mockReset().mockResolvedValue({
        ok: true,
        doorUrl: `https://spacer.example/api/spacer/v1/sync/${kind}/a1`,
        door: {
          endpoint: '/api/spacer/v1/sync',
          kind,
          token: `room-${kind}`,
          access: 'update',
        },
      });

      const room = await openItemRoom(kind, 'a1');

      expect(door).toHaveBeenCalledTimes(1);
      expect(door).toHaveBeenCalledWith(kind, 'a1');
      expect(room).toMatchObject({
        url: 'wss://spacer.example/api/spacer/v1/sync',
        id: 'a1',
        readOnly: false,
      });
      expect(await room.token()).toBe(`room-${kind}`);
      // The first token is the door's first answer: nothing more was asked.
      expect(door).toHaveBeenCalledTimes(1);
    }
  });

  it('refuses a door that answers no room', async () => {
    door.mockResolvedValue({
      ok: true,
      doorUrl: DOOR_URL,
      door: {
        endpoint: 'ftp://x',
        kind: 'document',
        token: 't',
        access: 'update',
      },
    });
    await expect(openItemRoom('document', 'd1')).rejects.toThrow(
      'The door of this document did not answer a room.'
    );
    door.mockResolvedValue({
      ok: true,
      doorUrl: DOOR_URL,
      door: { endpoint: '/x', kind: 'document', token: 't', access: 'own' },
    });
    await expect(openItemRoom('document', 'd1')).rejects.toThrow(
      'The door of this document did not answer a room.'
    );
  });

  it('leaves alone a door that refused for good at a renewal, and tells it once', async () => {
    const onRefused = vi.fn();
    const room = await openItemRoom('document', 'd1', { onRefused });
    const token = room.token;
    await token();

    door.mockResolvedValue({ ok: false, status: 403, message: 'No access.' });
    await expect(token()).rejects.toBeInstanceOf(ItemRoomRefusal);
    await expect(token()).rejects.toBeInstanceOf(ItemRoomRefusal);

    expect(door).toHaveBeenCalledTimes(2);
    expect(onRefused).toHaveBeenCalledTimes(1);
  });

  it('asks again a door that could not be reached', async () => {
    const onRefused = vi.fn();
    const room = await openItemRoom('document', 'd1', { onRefused });
    const token = room.token;
    await token();

    door.mockResolvedValue({ ok: false, status: 0, message: 'Offline.' });
    await expect(token()).rejects.toThrow('Offline.');
    door.mockResolvedValue(answer('room-3'));
    expect(await token()).toBe('room-3');
    expect(onRefused).not.toHaveBeenCalled();
  });

  it('refuses when nobody is signed in', async () => {
    identity.mockResolvedValue({ signedIn: false, person: null });

    await expect(openItemRoom('document', 'd1')).rejects.toMatchObject({
      status: 401,
    });
  });
});

describe('who the person is in a room', () => {
  it('is their uid, their name and a colour made from the uid', () => {
    const ada = itemRoomUserOf({ uid: 'u1', handle: 'ada' });

    expect(ada).toMatchObject({ id: 'u1', name: 'ada' });
    expect(itemRoomUserOf({ uid: 'u1', displayName: 'Ada' })?.color).toBe(
      ada?.color
    );
    expect(
      itemRoomUserOf({ uid: 'u1', avatarUrl: 'https://a/b.png' })?.avatarUrl
    ).toBe('https://a/b.png');
    expect(itemRoomUserOf(null)).toBeUndefined();
    expect(itemRoomUserOf({ handle: 'ada' })).toBeUndefined();
  });
});
