/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's agents and sessions: the person's agents on Datalayer (running,
 * changing, paused, each always-on one marked) and their open and paused
 * sessions, on Datalayer and on this machine — the sessions cut to the
 * first three and the last three past six, with *show all*. Each row does
 * what it offers: open a session (the Sessions page's chat), a new session
 * on a running agent (the Sessions page's chat on the always-on deployment
 * that agent's runtime holds, else its picker), pause, resume, remove —
 * a removal confirmed first. And the decks: a new deck, or the decks,
 * opened from the managed decks server of the last folder worked in.
 *
 * The lists, the rows' verbs and the words are agent-runtimes'
 * `portable/agentsHome`; the main process reads and acts (`home:*`) and
 * holds the token.
 *
 * @module renderer/components/home/AgentsAndSessions
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Dialog,
  Flash,
  Heading,
  IconButton,
  Label,
  Text,
} from '@primer/react';
import { Box, Card } from '@datalayer/primer-addons';
import {
  CommentDiscussionIcon,
  FileMediaIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SyncIcon,
  TrashIcon,
} from '@primer/octicons-react';
import {
  cutSessions,
  HOME_SESSIONS_SHOWN,
  HOME_WORDS as AGENTS_WORDS,
  type HomeAction,
  type HomeAgent,
  type HomeSession,
  STATE_MARKS,
} from '@datalayer/agent-runtimes/lib/portable/agentsHome';
import { DECKS_WORDS } from '@datalayer/agent-runtimes/lib/portable/decksServer';
import { agentRuntimesUrlOf } from '@datalayer/agent-runtimes/lib/portable/sessions';
import type { AgentsHomeRead } from '../../../shared/types/ipc.types';
import { SESSIONS_PLACE, type PlaceId } from '../../../shared/navigation';
import type { Intent } from '../../../shared/commands';
import {
  requestNewSessionOn,
  requestSessionOpen,
} from '../../pages/appsEvents';
import AskTextDialog from '../sessions/AskTextDialog';

/** Props for {@link AgentsAndSessions}. */
export interface AgentsAndSessionsProps {
  isAuthenticated: boolean;
  /** Whether Home is in front: the lists are read again each time. */
  active: boolean;
  onPlace: (place: PlaceId, intent?: Intent) => void;
}

const ACTION_ICONS: Record<HomeAction, React.ElementType> = {
  open: CommentDiscussionIcon,
  'new-session': PlusIcon,
  pause: PauseIcon,
  resume: PlayIcon,
  remove: TrashIcon,
};

/** How often the lists are read again while an agent is changing. */
const CHANGING_READ_MS = 5_000;

/** What waits for the person's confirmation. */
type Removal =
  | { target: 'agent'; agent: HomeAgent }
  | { target: 'session'; session: HomeSession };

function message(error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  // Electron prefixes a refusal of the main process with its channel.
  return said.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

const groupTitle = { fontSize: 1, m: 0, color: 'fg.muted', fontWeight: 600 };

const AgentsAndSessions: React.FC<AgentsAndSessionsProps> = ({
  isAuthenticated,
  active,
  onPlace,
}) => {
  const [read, setRead] = useState<AgentsHomeRead | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState<string>('');
  const [all, setAll] = useState(false);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [said, setSaid] = useState('');
  const [askTitle, setAskTitle] = useState(false);

  const refresh = useCallback(async () => {
    setReading(true);
    try {
      const listed = await window.desktopAPI.home.agents();
      setRead(listed);
    } catch (error) {
      setSaid(message(error));
    } finally {
      setReading(false);
    }
  }, []);

  useEffect(() => {
    if (active) {
      void refresh();
    }
  }, [active, isAuthenticated, refresh]);

  // A session changed: read again while Home is in front (it is read when it comes back).
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    return window.desktopAPI.sessions.onChanged(() => void refresh());
  }, [active, refresh]);

  // An agent pausing, resuming or starting: read again until it settles.
  const changing =
    read?.agents.some(agent => agent.state === 'changing') ?? false;
  useEffect(() => {
    if (!active || !changing) {
      return;
    }
    const timer = setInterval(() => void refresh(), CHANGING_READ_MS);
    return () => clearInterval(timer);
  }, [active, changing, refresh]);

  const act = useCallback(
    async (
      target:
        { target: 'agent'; uid: string } | { target: 'session'; key: string },
      action: 'pause' | 'resume' | 'remove'
    ) => {
      const id = target.target === 'agent' ? target.uid : target.key;
      setBusy(id);
      try {
        const next = await window.desktopAPI.home.act({ ...target, action });
        setRead(next);
        setSaid(next.said);
      } catch (error) {
        setSaid(message(error));
      } finally {
        setBusy('');
      }
    },
    []
  );

  const onAgent = (agent: HomeAgent, action: HomeAction) => {
    switch (action) {
      case 'new-session': {
        // The Sessions page's chat on this agent's runtime, when the chat
        // talks to it (an always-on deployment); else its picker, and why.
        let url = '';
        try {
          url = agentRuntimesUrlOf(agent.ingress);
        } catch {
          // No address given: the Sessions page says so, and offers its picker.
        }
        onPlace(SESSIONS_PLACE);
        requestNewSessionOn({ name: agent.name, url });
        return;
      }
      case 'remove':
        setRemoval({ target: 'agent', agent });
        return;
      case 'pause':
      case 'resume':
        void act({ target: 'agent', uid: agent.uid }, action);
        return;
      default:
        return;
    }
  };

  const onSession = (session: HomeSession, action: HomeAction) => {
    switch (action) {
      case 'open':
        requestSessionOpen(session.uid);
        return;
      case 'remove':
        setRemoval({ target: 'session', session });
        return;
      case 'pause':
      case 'resume':
        void act({ target: 'session', key: session.key }, action);
        return;
      default:
        return;
    }
  };

  /** The folder the decks server runs in: the last worked in, else one picked. */
  const decksFolder = async (): Promise<string | null> => {
    const { last } = await window.desktopAPI.localRuntime.folders();
    if (last) {
      return last;
    }
    const picked = await window.desktopAPI.dialog.openFolder();
    return picked?.folder ?? null;
  };

  const openDecks = async () => {
    setBusy('decks');
    try {
      const folder = await decksFolder();
      if (!folder) {
        setSaid(DECKS_WORDS.noFolder);
        return;
      }
      setSaid(DECKS_WORDS.starting(folder));
      const server = await window.desktopAPI.decks.open(folder);
      setSaid(
        DECKS_WORDS.ready(server.folderName, server.origin, server.mcpServer)
      );
    } catch (error) {
      setSaid(message(error));
    } finally {
      setBusy('');
    }
  };

  const newDeck = async (title: string) => {
    setBusy('decks');
    try {
      const folder = await decksFolder();
      if (!folder) {
        setSaid(DECKS_WORDS.noFolder);
        return;
      }
      setSaid(DECKS_WORDS.starting(folder));
      const server = await window.desktopAPI.decks.create(folder, title);
      setSaid(server.deckId ? DECKS_WORDS.created(server.deckId) : '');
    } catch (error) {
      setSaid(message(error));
    } finally {
      setBusy('');
    }
  };

  const cut = cutSessions(read?.sessions ?? [], all);
  const signedIn = read?.signedIn ?? isAuthenticated;

  const actionButtons = (
    id: string,
    name: string,
    actions: readonly HomeAction[],
    onAction: (action: HomeAction) => void
  ) => (
    <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
      {actions.map(action => (
        <IconButton
          key={action}
          icon={ACTION_ICONS[action]}
          aria-label={`${AGENTS_WORDS.actions[action]} ${name}`}
          title={AGENTS_WORDS.actions[action]}
          size="small"
          variant="invisible"
          disabled={busy !== ''}
          data-home-action={action}
          data-home-row={id}
          onClick={() => onAction(action)}
        />
      ))}
    </Box>
  );

  const sessionRow = (session: HomeSession) => (
    <Box
      as="li"
      key={session.key}
      data-home-session={session.key}
      data-state={session.state}
      sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1 }}
    >
      <Text aria-hidden sx={{ color: 'fg.muted', width: 16 }}>
        {STATE_MARKS[session.state] ?? STATE_MARKS.other}
      </Text>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Text sx={{ display: 'block', fontWeight: 'semibold' }}>
          {session.title || session.uid}
        </Text>
        <Text sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}>
          {[session.agent, session.where, session.state, session.turn]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {session.why ? (
          <Text sx={{ display: 'block', fontSize: 0, color: 'fg.subtle' }}>
            {session.why}
          </Text>
        ) : null}
      </Box>
      {actionButtons(
        session.key,
        session.title || session.uid,
        session.actions,
        action => onSession(session, action)
      )}
    </Box>
  );

  return (
    <Card
      as="section"
      border
      shadow="none"
      aria-label={AGENTS_WORDS.title}
      data-testid="home-agents"
      sx={{ p: 4, gap: 3 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Heading as="h3" sx={{ ...groupTitle, flex: 1 }}>
          {AGENTS_WORDS.title}
        </Heading>
        <Button
          size="small"
          leadingVisual={PlusIcon}
          disabled={busy !== ''}
          onClick={() => setAskTitle(true)}
        >
          New deck
        </Button>
        <Button
          size="small"
          leadingVisual={FileMediaIcon}
          disabled={busy !== ''}
          onClick={() => void openDecks()}
        >
          Open decks
        </Button>
        <IconButton
          icon={SyncIcon}
          aria-label={AGENTS_WORDS.refresh}
          size="small"
          variant="invisible"
          disabled={reading}
          onClick={() => void refresh()}
        />
      </Box>

      {said ? (
        <Flash role="status" sx={{ py: 2 }}>
          {said}
        </Flash>
      ) : null}
      {read?.problems.map(problem => (
        <Flash key={problem} variant="warning" sx={{ py: 2 }}>
          {problem}
        </Flash>
      ))}

      {!read ? (
        <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
          {AGENTS_WORDS.reading}
        </Text>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gap: 4,
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          }}
        >
          <Box as="section" aria-label={AGENTS_WORDS.agents}>
            <Heading as="h4" sx={{ ...groupTitle, mb: 2 }}>
              {AGENTS_WORDS.agents}
            </Heading>
            {!signedIn ? (
              <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                {AGENTS_WORDS.signedOut}
              </Text>
            ) : read.agents.length === 0 ? (
              <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                {AGENTS_WORDS.noAgents}
              </Text>
            ) : (
              <Box as="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {read.agents.map(agent => (
                  <Box
                    as="li"
                    key={agent.uid}
                    data-home-agent={agent.uid}
                    data-state={agent.state}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 2,
                      py: 1,
                    }}
                  >
                    <Text aria-hidden sx={{ color: 'fg.muted', width: 16 }}>
                      {STATE_MARKS[agent.state] ?? STATE_MARKS.other}
                    </Text>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Box
                        sx={{ display: 'flex', gap: 2, alignItems: 'center' }}
                      >
                        <Text sx={{ fontWeight: 'semibold' }}>
                          {agent.name}
                        </Text>
                        {agent.alwaysOn ? (
                          <Label variant="accent">
                            {AGENTS_WORDS.alwaysOn}
                          </Label>
                        ) : null}
                      </Box>
                      <Text
                        sx={{
                          display: 'block',
                          fontSize: 0,
                          color: 'fg.muted',
                        }}
                      >
                        {[
                          agent.phase,
                          AGENTS_WORDS.sessionsOn(agent.sessions),
                          agent.failed,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </Box>
                    {actionButtons(
                      agent.uid,
                      agent.name,
                      agent.actions,
                      action => onAgent(agent, action)
                    )}
                  </Box>
                ))}
              </Box>
            )}
          </Box>

          <Box as="section" aria-label={AGENTS_WORDS.sessions}>
            <Heading as="h4" sx={{ ...groupTitle, mb: 2 }}>
              {AGENTS_WORDS.sessions}
            </Heading>
            {read.sessions.length === 0 ? (
              <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                {AGENTS_WORDS.noSessions}
              </Text>
            ) : (
              <Box as="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {cut.first.map(sessionRow)}
                {cut.hidden > 0 ? (
                  <Box as="li" sx={{ py: 1 }}>
                    <Button
                      size="small"
                      variant="invisible"
                      onClick={() => setAll(true)}
                    >
                      {AGENTS_WORDS.hidden(cut.hidden)}
                    </Button>
                  </Box>
                ) : null}
                {cut.last.map(sessionRow)}
                {all && read.sessions.length > HOME_SESSIONS_SHOWN ? (
                  <Box as="li" sx={{ py: 1 }}>
                    <Button
                      size="small"
                      variant="invisible"
                      onClick={() => setAll(false)}
                    >
                      {AGENTS_WORDS.showFewer}
                    </Button>
                  </Box>
                ) : null}
              </Box>
            )}
          </Box>
        </Box>
      )}

      {removal ? (
        <Dialog
          title={AGENTS_WORDS.actions.remove}
          role="alertdialog"
          onClose={() => setRemoval(null)}
          footerButtons={[
            { content: 'Cancel', onClick: () => setRemoval(null) },
            {
              content: AGENTS_WORDS.actions.remove,
              buttonType: 'danger',
              onClick: () => {
                const asked = removal;
                setRemoval(null);
                if (asked.target === 'agent') {
                  void act({ target: 'agent', uid: asked.agent.uid }, 'remove');
                } else {
                  void act(
                    { target: 'session', key: asked.session.key },
                    'remove'
                  );
                }
              },
            },
          ]}
        >
          <Text as="p" sx={{ m: 0 }} data-testid="home-remove-confirm">
            {removal.target === 'agent'
              ? AGENTS_WORDS.confirmRemoveAgent(removal.agent)
              : AGENTS_WORDS.confirmRemoveSession(removal.session)}
          </Text>
        </Dialog>
      ) : null}

      {askTitle ? (
        <AskTextDialog
          question={{
            title: 'New deck',
            label: DECKS_WORDS.newDeckPrompt,
            value: '',
            confirm: 'Create',
          }}
          onAnswer={text => {
            setAskTitle(false);
            if (text && text.trim()) {
              void newDeck(text.trim());
            }
          }}
        />
      ) : null}
    </Card>
  );
};

export default AgentsAndSessions;
