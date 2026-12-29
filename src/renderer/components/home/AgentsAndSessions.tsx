/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home's sessions, as the web's signed-in Home draws them: a *Sessions*
 * heading with what is on (*2 agents on · 6 sessions open*), a switch
 * between **By agent** — one table, each agent a header row (its name as
 * Agent Studio names it, *Agent*, how many, where it stands, its actions)
 * with its open and paused sessions under it — and **Separate**, the agents
 * and the sessions in two lists (the sessions cut to the first three and the
 * last three past six, with *show all*); *See all sessions* opens the
 * Sessions page. The choice is kept in this app.
 *
 * A session's row says its state, its details (its agent, its turns, where
 * it runs), when it started, and its ways on: *Pause* or *Resume*, *Chat*
 * (the Sessions page's chat on it), *Plays* (its agent's Activity in Agent
 * Studio, for one of the person's agents) and *Remove*, confirmed first. An
 * agent's header row: *New session* on a running agent (the Sessions
 * page's chat on the always-on deployment its runtime holds, else its
 * picker), pause, resume, remove, and its page in Agent Studio. And the
 * decks: a new deck, or the decks, opened from the managed decks server of
 * the last folder worked in.
 *
 * The rows' verbs and their words are agent-runtimes'
 * `portable/agentsHome`; the naming, the grouping and the web's words are
 * `homeSessions`; the main process reads and acts (`home:*`) and holds the
 * token.
 *
 * @module renderer/components/home/AgentsAndSessions
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  CounterLabel,
  Dialog,
  Flash,
  Heading,
  IconButton,
  Label,
  Link,
  RelativeTime,
  SegmentedControl,
  Text,
} from '@primer/react';
import { Box, Card } from '@datalayer/primer-addons';
import {
  ArrowRightIcon,
  CommentDiscussionIcon,
  FileMediaIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RowsIcon,
  StackIcon,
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
  requestAppsOpen,
  requestNewSessionOn,
  requestSessionOpen,
} from '../../pages/appsEvents';
import AskTextDialog from '../sessions/AskTextDialog';
import {
  agentNameOf,
  HOME_SESSIONS_VIEW_KEY,
  HOME_SESSIONS_VIEWS,
  HOME_SESSIONS_WORDS as WORDS,
  type HomeGroupState,
  type HomeSessionGroup,
  type HomeSessionLine,
  type HomeSessionsView,
  groupStateSaid,
  homeSessionGroupsOf,
  homeSessionLinesOf,
  homeSessionsViewAt,
  keptHomeSessionsView,
  nowSaid,
} from './homeSessions';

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

/** Each view's mark on the switch. */
const VIEW_ICONS: Record<HomeSessionsView, typeof StackIcon> = {
  grouped: StackIcon,
  separate: RowsIcon,
};

/** The tone of the dot that says where an agent stands, in the theme's tokens. */
const GROUP_STATE_TONE: Record<HomeGroupState, string> = {
  running: 'success.fg',
  changing: 'accent.fg',
  paused: 'attention.fg',
  stopped: 'fg.subtle',
  team: 'fg.subtle',
};

/** How often the lists are read again while an agent is changing. */
const CHANGING_READ_MS = 5_000;

/** What waits for the person's confirmation. */
type Removal =
  | { target: 'agent'; agent: HomeAgent; name: string }
  | { target: 'session'; session: HomeSession };

function message(error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  // Electron prefixes a refusal of the main process with its channel.
  return said.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

const groupTitle = { fontSize: 1, m: 0, color: 'fg.muted', fontWeight: 600 };

/** A cell of the sessions table: the padding and the rule under it. */
const CELL = {
  px: 3,
  py: 2,
  verticalAlign: 'middle',
  borderTop: '1px solid',
  borderColor: 'border.muted',
} as const;

/** A cell whose text stays on one line and is cut where the column ends. */
const ONE_LINE = {
  maxWidth: 0,
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
} as const;

/**
 * Where an agent stands, at its name: a dot in its tone and its word — a
 * runtime changing by its phase — said whole on hover.
 */
const GroupStateView: React.FC<{ group: HomeSessionGroup }> = ({ group }) =>
  group.state === 'team' ? null : (
    <Box
      as="span"
      title={WORDS.groupStateHint[group.state]}
      data-home-group-state={group.state}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 1,
        fontSize: 0,
        color: 'fg.muted',
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      <Box
        as="span"
        aria-hidden
        sx={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          bg: GROUP_STATE_TONE[group.state],
          flexShrink: 0,
        }}
      />
      {groupStateSaid(group)}
    </Box>
  );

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
  // By agent, or sessions and agents apart: the person's choice, kept in this app.
  const [view, setView] = useState<HomeSessionsView>(() =>
    keptHomeSessionsView(window.localStorage.getItem(HOME_SESSIONS_VIEW_KEY))
  );
  const keepView = (next: HomeSessionsView) => {
    window.localStorage.setItem(HOME_SESSIONS_VIEW_KEY, next);
    setView(next);
  };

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

  // The names, the groups and the line beside the heading: worked out once per read.
  const { lines, notListed } = useMemo(
    () =>
      homeSessionLinesOf(
        read?.sessions ?? [],
        read ?? { apps: [], appsRead: false }
      ),
    [read]
  );
  const groups = useMemo(
    () =>
      homeSessionGroupsOf(
        lines,
        read ?? { agents: [], runtimeApps: {}, apps: [] }
      ),
    [lines, read]
  );
  const nameOfAgent = (agent: HomeAgent): string =>
    agentNameOf(agent, read?.runtimeApps ?? {}, read?.apps ?? []);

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
        requestNewSessionOn({ name: nameOfAgent(agent), url });
        return;
      }
      case 'remove':
        setRemoval({ target: 'agent', agent, name: nameOfAgent(agent) });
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

  const cut = cutSessions(lines, all);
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

  /** *Plays*: the agent's Activity in Agent Studio, for one of the person's agents. */
  const openPlays = (appUid: string) =>
    requestAppsOpen({ appUid, section: 'activity' });

  // ─── By agent: the web's Sessions table ─────────────────────────────

  /** One session's row of its agent's group: its title, its state, its details, when it started, its ways on. */
  const tableRow = (line: HomeSessionLine) => {
    const { session } = line;
    const title = session.title || session.uid;
    const has = (action: HomeAction) => session.actions.includes(action);
    const goOn = has('pause') ? 'pause' : has('resume') ? 'resume' : null;
    return (
      <Box
        as="tr"
        key={session.key}
        data-home-session={session.key}
        data-state={session.state}
        sx={{ '&:hover': { bg: 'canvas.subtle' } }}
      >
        {/* A row stays on one line: a long title or detail is cut, and said whole on hover. */}
        <Box
          as="td"
          title={title}
          sx={{
            ...CELL,
            ...ONE_LINE,
            pl: 4,
            fontWeight: 'semibold',
            width: '32%',
          }}
        >
          {title}
        </Box>
        <Box as="td" sx={{ ...CELL, whiteSpace: 'nowrap' }}>
          <Label
            variant={session.state === 'open' ? 'accent' : 'attention'}
            data-session-state={session.state}
          >
            {WORDS.states[session.state]}
          </Label>
        </Box>
        <Box
          as="td"
          title={[line.details, session.why].filter(Boolean).join('\n')}
          sx={{
            ...CELL,
            ...ONE_LINE,
            fontSize: 0,
            color: 'fg.muted',
            width: '42%',
          }}
          data-home-session-details=""
        >
          {line.details}
        </Box>
        <Box
          as="td"
          sx={{ ...CELL, fontSize: 0, color: 'fg.muted', whiteSpace: 'nowrap' }}
        >
          {session.startedAt ? (
            <RelativeTime datetime={session.startedAt} />
          ) : null}
        </Box>
        <Box as="td" sx={{ ...CELL, whiteSpace: 'nowrap' }}>
          <Box
            sx={{
              display: 'flex',
              gap: 2,
              alignItems: 'center',
              justifyContent: 'flex-end',
            }}
          >
            {/* The row's one primary action, first: Pause on an open session, Resume on a paused one. */}
            {goOn ? (
              <Button
                size="small"
                leadingVisual={ACTION_ICONS[goOn]}
                disabled={busy !== ''}
                title={session.why || AGENTS_WORDS.actions[goOn]}
                aria-label={`${AGENTS_WORDS.actions[goOn]} ${title}`}
                data-home-action={goOn}
                data-home-row={session.key}
                onClick={() => onSession(session, goOn)}
              >
                {AGENTS_WORDS.actions[goOn]}
              </Button>
            ) : null}
            {has('open') ? (
              <Link
                as="button"
                title={WORDS.chatHint}
                aria-label={`${WORDS.chat} ${title}`}
                data-home-session-link="chat"
                // Not while a pause or a removal is asked: it would open what is going.
                disabled={busy !== ''}
                sx={{ fontSize: 1, fontWeight: 'semibold' }}
                onClick={() => onSession(session, 'open')}
              >
                {WORDS.chat}
              </Link>
            ) : null}
            {line.ownApp ? (
              <Link
                as="button"
                title={WORDS.playsHint}
                aria-label={`${WORDS.plays} ${line.appName}`}
                data-home-session-link="plays"
                sx={{ fontSize: 1 }}
                onClick={() => openPlays(line.ownApp)}
              >
                {WORDS.plays}
              </Link>
            ) : null}
            {has('remove') ? (
              <Button
                size="small"
                variant="invisible"
                leadingVisual={TrashIcon}
                disabled={busy !== ''}
                title={AGENTS_WORDS.actions.remove}
                aria-label={`${AGENTS_WORDS.actions.remove} ${title}`}
                data-home-action="remove"
                data-home-row={session.key}
                sx={{ color: 'danger.fg' }}
                onClick={() => onSession(session, 'remove')}
              >
                {AGENTS_WORDS.actions.remove}
              </Button>
            ) : null}
          </Box>
        </Box>
      </Box>
    );
  };

  /** An agent's header row: its name, what it is, how many, where it stands, its actions. */
  const groupHeader = (group: HomeSessionGroup) => (
    <tr>
      <Box
        as="th"
        colSpan={5}
        scope="rowgroup"
        sx={{
          px: 3,
          py: 2,
          bg: 'canvas.inset',
          borderTop: '1px solid',
          borderColor: 'border.default',
          fontWeight: 'normal',
          textAlign: 'left',
        }}
      >
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 0 }}
        >
          <Text
            title={group.name}
            sx={{
              fontSize: 1,
              fontWeight: 'semibold',
              overflow: 'hidden',
              whiteSpace: 'nowrap',
              textOverflow: 'ellipsis',
            }}
          >
            {group.name}
          </Text>
          <Label size="small" variant="secondary">
            {WORDS.groupKind[group.kind]}
          </Label>
          <CounterLabel aria-label={WORDS.groupCount(group.lines.length)}>
            {group.lines.length}
          </CounterLabel>
          {group.runtime?.alwaysOn ? (
            <Label size="small" variant="accent">
              {AGENTS_WORDS.alwaysOn}
            </Label>
          ) : null}
          <GroupStateView group={group} />
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              ml: 'auto',
              flexShrink: 0,
            }}
            data-home-group-actions={group.key}
          >
            {group.runtime
              ? actionButtons(
                  group.runtime.uid,
                  group.name,
                  group.runtime.actions,
                  action => onAgent(group.runtime as HomeAgent, action)
                )
              : null}
            {group.ownApp ? (
              <IconButton
                icon={PencilIcon}
                aria-label={WORDS.edit(group.name)}
                title={WORDS.editHint}
                size="small"
                variant="invisible"
                data-home-group-action="edit"
                onClick={() =>
                  requestAppsOpen({ appUid: group.ownApp, section: 'build' })
                }
              />
            ) : null}
          </Box>
        </Box>
      </Box>
    </tr>
  );

  const groupedTable = (
    <Box sx={{ overflowX: 'auto' }}>
      <Box
        as="table"
        aria-label={WORDS.view.table}
        data-testid="home-sessions-table"
        sx={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: 1,
          minWidth: 880,
          '& th': { textAlign: 'left' },
        }}
      >
        <Box as="thead" sx={{ bg: 'canvas.subtle' }}>
          <tr>
            {[
              WORDS.columns.session,
              WORDS.columns.state,
              WORDS.columns.details,
              WORDS.columns.started,
            ].map(column => (
              <Box
                as="th"
                key={column}
                scope="col"
                sx={{
                  px: 3,
                  py: 2,
                  fontSize: 0,
                  fontWeight: 'semibold',
                  color: 'fg.muted',
                }}
              >
                {column}
              </Box>
            ))}
            <Box
              as="th"
              scope="col"
              sx={{
                px: 3,
                py: 2,
                fontSize: 0,
                fontWeight: 'semibold',
                color: 'fg.muted',
                '&&': { textAlign: 'right' },
              }}
            >
              {WORDS.columns.actions}
            </Box>
          </tr>
        </Box>
        {groups.map(group => (
          <tbody key={group.key} data-home-group={group.key}>
            {groupHeader(group)}
            {group.lines.map(tableRow)}
          </tbody>
        ))}
      </Box>
    </Box>
  );

  // ─── Separate: the agents, then the sessions ────────────────────────

  const sessionRow = (line: HomeSessionLine) => {
    const { session } = line;
    return (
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
            {[line.appName, WORDS.states[session.state], line.details]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {session.why ? (
            <Text sx={{ display: 'block', fontSize: 0, color: 'fg.subtle' }}>
              {session.why}
            </Text>
          ) : null}
        </Box>
        {line.ownApp ? (
          <Link
            as="button"
            title={WORDS.playsHint}
            aria-label={`${WORDS.plays} ${line.appName}`}
            data-home-session-link="plays"
            sx={{ fontSize: 1 }}
            onClick={() => openPlays(line.ownApp)}
          >
            {WORDS.plays}
          </Link>
        ) : null}
        {actionButtons(
          session.key,
          session.title || session.uid,
          session.actions,
          action => onSession(session, action)
        )}
      </Box>
    );
  };

  const separateLists = read ? (
    <Box
      sx={{
        display: 'grid',
        gap: 4,
        // A column as wide as the block when the window is narrower than 320px;
        // a row whose actions still do not fit scrolls, never cut by the card.
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))',
        overflowX: 'auto',
        px: 3,
        pb: 3,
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
            {read.agents.map(agent => {
              const name = nameOfAgent(agent);
              return (
                <Box
                  as="li"
                  key={agent.uid}
                  data-home-agent={agent.uid}
                  data-state={agent.state}
                  sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 1 }}
                >
                  <Text aria-hidden sx={{ color: 'fg.muted', width: 16 }}>
                    {STATE_MARKS[agent.state] ?? STATE_MARKS.other}
                  </Text>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                      <Text sx={{ fontWeight: 'semibold' }}>{name}</Text>
                      {agent.alwaysOn ? (
                        <Label variant="accent">{AGENTS_WORDS.alwaysOn}</Label>
                      ) : null}
                    </Box>
                    <Text
                      sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}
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
                  {actionButtons(agent.uid, name, agent.actions, action =>
                    onAgent(agent, action)
                  )}
                </Box>
              );
            })}
          </Box>
        )}
      </Box>

      <Box as="section" aria-label={AGENTS_WORDS.sessions}>
        <Heading as="h4" sx={{ ...groupTitle, mb: 2 }}>
          {AGENTS_WORDS.sessions}
        </Heading>
        {lines.length === 0 ? (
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
            {all && lines.length > HOME_SESSIONS_SHOWN ? (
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
  ) : null;

  return (
    <Card
      as="section"
      border
      shadow="none"
      aria-labelledby="home-sessions"
      data-testid="home-agents"
      data-home-sessions-view={view}
      sx={{ p: 0, gap: 0, overflow: 'hidden' }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'baseline',
          flexWrap: 'wrap',
          gap: 3,
          px: 3,
          pt: 3,
          pb: 2,
        }}
      >
        <Heading as="h3" id="home-sessions" sx={{ fontSize: 3, m: 0 }}>
          {WORDS.title}
        </Heading>
        {read && signedIn ? (
          <Text
            sx={{
              fontSize: 1,
              color: 'fg.muted',
              fontVariantNumeric: 'tabular-nums',
            }}
            data-home-now-said=""
          >
            {nowSaid(read, groups)}
          </Text>
        ) : null}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            ml: 'auto',
            flexWrap: 'wrap',
          }}
        >
          {/* The view's switch, before the way to every session. */}
          <SegmentedControl
            aria-label={WORDS.view.label}
            size="small"
            onChange={index => keepView(homeSessionsViewAt(index))}
          >
            {HOME_SESSIONS_VIEWS.map(each => (
              <SegmentedControl.Button
                key={each}
                selected={view === each}
                leadingIcon={VIEW_ICONS[each]}
                title={WORDS.view.views[each].hint}
              >
                {WORDS.view.views[each].label}
              </SegmentedControl.Button>
            ))}
          </SegmentedControl>
          <Link
            as="button"
            title={WORDS.allSessionsHint}
            data-home-all-sessions=""
            sx={{
              fontSize: 1,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 1,
            }}
            onClick={() => onPlace(SESSIONS_PLACE)}
          >
            {WORDS.allSessions}
            <ArrowRightIcon size={14} aria-hidden />
          </Link>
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
      </Box>

      {said || read?.problems.length || notListed ? (
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
            px: 3,
            pb: 2,
          }}
        >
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
          {notListed ? (
            <Flash variant="warning" sx={{ py: 2 }} data-home-not-listed="">
              {notListed}
            </Flash>
          ) : null}
        </Box>
      ) : null}

      {!read ? (
        <Text sx={{ fontSize: 1, color: 'fg.muted', px: 3, pb: 3 }}>
          {AGENTS_WORDS.reading}
        </Text>
      ) : view === 'separate' ? (
        separateLists
      ) : groups.length ? (
        groupedTable
      ) : (
        <Text
          as="p"
          sx={{ fontSize: 1, color: 'fg.muted', px: 3, pb: 3, m: 0 }}
          data-home-sessions-none=""
        >
          {signedIn ? AGENTS_WORDS.noSessions : AGENTS_WORDS.signedOut}
        </Text>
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
              ? AGENTS_WORDS.confirmRemoveAgent({
                  ...removal.agent,
                  name: removal.name,
                })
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
