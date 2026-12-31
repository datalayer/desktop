/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What a session's chat shows in its title bar, as on the web: who the
 * session is for — the person who opened it and whoever it is shared with,
 * by name — and its *Share*, which opens who it is shared with
 * (`SessionSharingDialog`). Handed to agent-runtimes' chat with its
 * `ChatSessionHeaderProvider`, which draws them as the collaborators
 * stack, bright for who is in the session now.
 *
 * Its name too, renamed in place by its person alone (said from that same
 * read: nothing more is asked to draw it), and the (i) of its information,
 * read in one call only when it is opened.
 *
 * Fast: one read for the session shown (its sharing and, in the same call
 * to the main process, the names of the people it names in one batch from
 * IAM), when it is shown; the dialog draws that read, so opening it asks
 * nothing; a change saved is drawn from what was saved, never read again.
 * Only a change refused reads it once more, to show what the service still
 * holds. Nothing polls.
 *
 * @module renderer/components/sessions/sessionChatHeader
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@primer/react';
import { ShareAndroidIcon } from '@primer/octicons-react';
import {
  SESSION_SHARING_WORDS,
  type SessionInvite,
  type SessionLevel,
  type SessionMember,
  sessionMembersOf,
  type SessionPrincipalKind,
  type SessionSharing,
  type SessionSharingRead,
  sessionSharingWith,
  sessionUidOf,
  mayRenameSession,
  sessionWritersOf,
} from '../../../shared/sessionSharing';
import {
  SessionInvites,
  type SessionInviteWays,
} from '@datalayer/agent-runtimes/lib/chat/base/SessionInvites';
import type {
  SessionInfo,
  SessionMode,
} from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
import { SessionSharingDialog } from './SessionSharingDialog';

/** What the chat's title bar is told of the session (agent-runtimes' `ChatSessionHeader`). */
export type SessionChatHeader = {
  sessionUid: string;
  members: SessionMember[];
  loading: boolean;
  actions: React.ReactNode;
  /** Its address: with `loadInfo`, the (i) of its information. */
  address: string;
  /** Its name, drawn first on the bar. */
  name: string;
  /** Its mode, drawn after its name; unsaid while nothing said it. */
  mode?: SessionMode;
  /** Renames it: said to its person alone. */
  rename?: (name: string) => Promise<void>;
  /** Reads its information in one call, when its (i) opens. */
  loadInfo: () => Promise<SessionInfo>;
};

/** Where a session's sharing and information are read, and where it is saved and renamed. */
export interface SessionSharingApi {
  /** Its sharing and its people's names, read once when it is shown. */
  read: (address: string) => Promise<SessionSharingRead>;
  /** Its sharing, saved whole. */
  save: (address: string, sharing: SessionSharing) => Promise<void>;
  /** Its information, read when its (i) opens. */
  info: (address: string) => Promise<SessionInfo>;
  /** Renames it; answers the name kept. */
  rename: (address: string, name: string) => Promise<string>;
  /**
   * Its invites, each call by the session's address: *Add an agent* in its
   * Share, for whoever may share it. Unsaid, the section is not drawn.
   */
  invites?: {
    list: (address: string) => Promise<SessionInvite[]>;
    invite: (
      address: string,
      made: { client: string; sponsorUid: string; hours: number }
    ) => Promise<{ invite: SessionInvite }>;
    revoke: (address: string, uid: string) => Promise<SessionInvite>;
  };
}

/**
 * The title bar's say of one session, by its address; `null` while none is
 * shown. Its sharing dialog is `dialog`, drawn by the page.
 *
 * @param api - Where the sharing is read and saved; stable.
 * @param address - The session's address, `<AGENT_ULID>:<SESSION_ULID>`; `""` for none.
 * @param name - The session's name, under the dialog's.
 * @param mode - Its mode, as its row said it or as it was created; `null`
 * while nothing said it: no mode is drawn and no invite is offered until
 * one is, as an invite says what the invited agent reads by the mode.
 *
 * @returns The header for `ChatSessionHeaderProvider`, and the dialog.
 */
export function useSessionChatHeader(
  api: SessionSharingApi,
  address: string,
  name: string,
  mode: SessionMode | null
): { header: SessionChatHeader | null; dialog: React.JSX.Element | null } {
  const [read, setRead] = useState<SessionSharingRead | null>(null);
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState('');
  const [saving, setSaving] = useState('');
  // Its name as last renamed here; the listing's until then.
  const [named, setNamed] = useState(name);

  useEffect(() => {
    setNamed(name);
  }, [address, name]);

  useEffect(() => {
    setRead(null);
    setOpen(false);
    setRefusal('');
    if (!address) {
      return undefined;
    }
    let live = true;
    void api.read(address).then(said => {
      if (live) {
        setRead(said);
      }
    });
    return () => {
      live = false;
    };
  }, [api, address]);

  const change = useCallback(
    async (
      kind: SessionPrincipalKind,
      uid: string,
      level: SessionLevel | undefined
    ) => {
      if (!read?.ok || !read.mayShare) {
        return;
      }
      const next = sessionSharingWith(read.sharing, kind, uid, level);
      setSaving(`${kind}:${uid}`);
      setRefusal('');
      try {
        await api.save(address, next);
        setRead({ ...read, sharing: next });
      } catch (error) {
        // Nothing was kept: what is shown is what the service still says.
        setRefusal(error instanceof Error ? error.message : String(error));
        setRead(await api.read(address));
      } finally {
        setSaving('');
      }
    },
    [api, address, read]
  );

  const header = useMemo(
    (): SessionChatHeader | null =>
      address
        ? {
            sessionUid: sessionUidOf(address),
            members: read?.ok ? sessionMembersOf(read) : [],
            loading: read === null,
            address,
            name: named,
            ...(mode ? { mode } : {}),
            ...(mayRenameSession(read)
              ? {
                  rename: async (next: string) => {
                    setNamed(await api.rename(address, next));
                  },
                }
              : {}),
            loadInfo: () => api.info(address),
            actions: (
              <Button
                size="small"
                variant="invisible"
                leadingVisual={ShareAndroidIcon}
                onClick={() => setOpen(true)}
                title={SESSION_SHARING_WORDS.shareHint}
                data-session-chat-share=""
              >
                {SESSION_SHARING_WORDS.share}
              </Button>
            ),
          }
        : null,
    [api, address, read, named, mode]
  );

  // Its invites, for whoever may share it: read in one request as Share
  // opens, never again while it is open, and never polled.
  const mayInvite = Boolean(
    open && mode && api.invites && read?.ok && read.mayShare
  );
  const ways = useMemo((): SessionInviteWays | undefined => {
    const calls = api.invites;
    return mayInvite && calls
      ? {
          list: () => calls.list(address),
          invite: made => calls.invite(address, made),
          revoke: uid => calls.revoke(address, uid),
        }
      : undefined;
  }, [api, address, mayInvite]);
  const listed = useMemo(() => {
    const reading = ways?.list();
    // The section says a refusal itself.
    reading?.catch(() => undefined);
    return reading;
  }, [ways]);
  const writers = useMemo(
    () => (read?.ok ? sessionWritersOf(read) : []),
    [read]
  );

  const dialog = open ? (
    <SessionSharingDialog
      name={name}
      invites={
        ways && mode ? (
          <SessionInvites
            ways={ways}
            writers={writers}
            listed={listed}
            mode={mode}
          />
        ) : null
      }
      read={read}
      refusal={refusal}
      saving={saving}
      onChange={(kind, uid, level) => void change(kind, uid, level)}
      onClose={() => {
        setOpen(false);
        setRefusal('');
      }}
    />
  ) : null;
  return { header, dialog };
}
