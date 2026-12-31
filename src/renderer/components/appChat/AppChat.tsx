/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A deployed application's agent, talked to in Desktop.
 *
 * The conversation is `@datalayer/agent-runtimes`' `<Chat>` over the
 * agent's session API — an AG-UI run on
 * `<always-on runtime>/api/v1/agents/agents/<agent>/ag-ui/`, each thread a
 * session of the agent under its ULID (read from the runtime,
 * `GET /api/v1/runtime-agents`), as the agent's hosted page speaks to it.
 * The view never asks for the person's token: the main process lends it to
 * the requests under the runtimes listed, Tool Approvals and the Operator's
 * agents.
 *
 * Before the chat opens, the spec of the version the deployment runs is
 * read from the Operator (`GET /api/runtimes/v1/agents/{uid}/versions/{n}`):
 * only that version decides. One that takes only a signed user is opened
 * with a user token ai-agents signs for the person (asked by the main
 * process, `appChatAPI.userToken`), put in each run's body as
 * `forwardedProps.agent.user_token` (`signedRunFetch`) while the chat is
 * open; what its host may pass decides whether its
 * agent is given `host_context`, answered with the notebook last in front as
 * `page`. Its approvals are ai-agents' Tool Approvals, read
 * by the main process and handed in by the Sessions page, answered in
 * `<Chat>`'s approval banner through the main process; its tool calls are
 * listed as the transcript's lines under the chat. Opened on a
 * session of the application, it draws that conversation and the
 * session's menu.
 *
 * @module renderer/components/appChat/AppChat
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Box, Text } from '@primer/react';
import {
  Chat,
  type ChatSessionActions,
} from '@datalayer/agent-runtimes/lib/chat/Chat';
import type { PendingApproval } from '@datalayer/agent-runtimes/lib/chat/tools';
import { readAgentUid } from '@datalayer/agent-runtimes/lib/agents/runtimeAgent';
import {
  DEFAULT_SESSION_MODE,
  modeSaid,
  type SessionMode,
} from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
import { ChatSessionHeaderProvider } from '@datalayer/agent-runtimes/lib/chat/base/SessionCollaborators';
import { useSessionChatHeader } from '../sessions/sessionChatHeader';
import { desktopSessionApi } from '../sessions/sessionHeaderApi';
import { openSessionIn } from '../sessions/workInFolder';
import { useChatTheme } from '../../theme/themeStore';
import {
  agentVersionUrl,
  APP_CHAT_WORDS,
  appHostOf,
  type AppChatHandle,
  type AppChatServices,
  type AppHost,
  deploymentProtocol,
  hostContextTool,
  notebookContextRefusal,
  type NotebookContext,
  type SignedUser,
  signedRunFetch,
  signedUserFresh,
  takesSignedUser,
  toolLineOf,
  userTokenRefusal,
} from '../../../shared/appChat';

/** Props for {@link AppChat}. */
export interface AppChatProps {
  /** The deployment talked to. */
  handle: AppChatHandle;
  /** The ai-agents and Runtimes base URLs. */
  services: AppChatServices;
  /** The person signed in. */
  user: { handle: string } | null;
  /** Reads the notebook last in front; `undefined` when none is open. */
  readNotebook: () => Promise<NotebookContext | undefined>;
  /**
   * A session of the application opened from the Sessions page:
   * its conversation is read by uid from the always-on runtime, held there or
   * resumed from its record; none opens a new conversation.
   */
  openUid?: string;
  /** The session's name, under its *Share* dialog's; `""` for a new conversation. */
  sessionName?: string;
  /** The session's state as listed: an ended one is renamed at ai-agents, a live one on its runtime. */
  sessionState?: 'open' | 'paused' | 'ended';
  /**
   * The mode of the session opened, as its row said it or as it was created
   * here: drawn after its name, and said to its invites. `null` while
   * nothing said it yet: no mode is drawn then, and none is assumed.
   */
  sessionMode?: SessionMode | null;
  /**
   * The mode a new conversation starts in. Team mode (and none said) is
   * what the runtime opens at the first message, so nothing is asked for
   * it; another mode is said to the runtime in one request, the session
   * opened silent in it, and `onStarted` is told its uid.
   */
  startIn?: SessionMode;
  /** Told the uid of the session started in `startIn`. */
  onStarted?: (uid: string) => void;
  /**
   * What the session's `⋯` menu may use (the app's save and open dialogs,
   * its picker) and is told; the menu is drawn from the Reactor registered
   * for the renderer. Absent, no menu is drawn (the chat as it was).
   */
  sessionActions?: ChatSessionActions;
  /** Told the person's message was sent, and the agent's answer received. */
  onTurn?: (phase: 'sent' | 'answered') => void;
  /**
   * The approvals its agent waits on: read by the main process
   * (ai-agents polled there) and handed in by the page; a decision goes
   * back over IPC to ai-agents' one route, refetched before deciding, a
   * 409 said.
   */
  pendingApprovals: PendingApproval[];
  /** Decides one: resolves once the place answered. */
  decideApproval: (approvalId: string, approved: boolean) => Promise<void>;
}

/**
 * The detail of a refused answer, or its status.
 *
 * @param response - The answer.
 * @param what - What was asked, for the sentence.
 *
 * @returns The sentence.
 */
async function refusalOf(response: Response, what: string): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === 'string' && body.detail) {
      return body.detail;
    }
  } catch {
    // The status says it.
  }
  return `${what} was refused (${response.status}).`;
}

/**
 * A deployed application's chat: its Appspec read, then `<Chat>` on its
 * session API with its approvals, `host_context` and the transcript.
 *
 * @param props - Component props.
 *
 * @returns React element.
 */
export function AppChat(props: AppChatProps): React.JSX.Element {
  const {
    handle,
    services,
    user,
    readNotebook,
    openUid,
    sessionName = '',
    sessionState = 'open',
    sessionMode = null,
    startIn = DEFAULT_SESSION_MODE,
    onStarted,
    sessionActions,
    pendingApprovals,
    decideApproval,
  } = props;
  const chatTheme = useChatTheme();
  const [host, setHost] = useState<AppHost | null>(null);
  const [agentUid, setAgentUid] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);

  // The deployed version's spec, from the Operator; the agent's ULID, from
  // its runtime.
  useEffect(() => {
    let live = true;
    setHost(null);
    setAgentUid('');
    setProblem(null);
    setLines([]);
    void (async () => {
      try {
        const response = await fetch(
          agentVersionUrl(services.runtimesUrl, {
            agentspecUid: handle.agentspecUid,
            version: handle.version,
          })
        );
        if (!response.ok) {
          throw new Error(await refusalOf(response, 'Reading the agent'));
        }
        const read = appHostOf(await response.json());
        const uid = await readAgentUid({
          baseUrl: handle.url,
          agentId: handle.agentId,
        });
        if (live) {
          setHost(read);
          setAgentUid(uid);
        }
      } catch (error) {
        if (live) {
          setProblem(error instanceof Error ? error.message : String(error));
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [
    handle.agentspecUid,
    handle.version,
    handle.url,
    handle.agentId,
    services.runtimesUrl,
  ]);

  // The version deployed decides who its user is and what is passed.
  const signed = Boolean(host && takesSignedUser(host));
  const [signedRefused, setSignedRefused] = useState('');
  const [signedReady, setSignedReady] = useState(false);
  const signedUser = useRef<SignedUser | null>(null);

  // A signed application: the person signed for it by ai-agents,
  // asked by the main process; the user token goes in each run's body.
  const userToken = useCallback(async (): Promise<string> => {
    const kept = signedUser.current;
    if (kept && signedUserFresh(kept, Date.now() / 1000)) {
      return kept.token;
    }
    const signed = await window.appChatAPI.userToken(handle.uid);
    signedUser.current = signed;
    return signed.token;
  }, [handle.uid]);

  useEffect(() => {
    signedUser.current = null;
    setSignedRefused('');
    setSignedReady(false);
    if (!signed) {
      return;
    }
    let live = true;
    userToken()
      .then(() => {
        if (live) {
          setSignedReady(true);
        }
      })
      .catch(error => {
        if (live) {
          setSignedRefused(
            userTokenRefusal(
              handle.name,
              error instanceof Error ? error.message : String(error)
            )
          );
        }
      });
    const original = window.fetch;
    window.fetch = signedRunFetch(original.bind(window), handle, userToken);
    return () => {
      live = false;
      window.fetch = original;
    };
  }, [signed, handle, userToken]);

  // Who the session opened is for, its name, its (i) and its Share, in its
  // chat's title bar: read once for it, by the main process. A new
  // conversation has none.
  const sessionApi = useMemo(
    () =>
      desktopSessionApi({
        runtimeUrl: handle.url,
        agentUid,
        ended: sessionState === 'ended',
      }),
    [handle.url, agentUid, sessionState]
  );
  const sessionHeader = useSessionChatHeader(
    sessionApi,
    agentUid && openUid ? `${agentUid}:${openUid}` : '',
    sessionName,
    sessionMode
  );

  // A new conversation in another mode than the one a first message opens:
  // the runtime is told the mode in the one request that opens the session
  // (silent, no turn), once for this agent; the page then opens it by uid.
  const starts = !openUid && startIn !== DEFAULT_SESSION_MODE;
  const startedFor = useRef('');
  const told = useRef(onStarted);
  told.current = onStarted;
  useEffect(() => {
    if (!starts || !agentUid) {
      return;
    }
    const key = `${handle.uid} ${agentUid} ${startIn}`;
    if (startedFor.current === key) {
      return;
    }
    startedFor.current = key;
    openSessionIn({
      baseUrl: handle.url,
      agentUid,
      mode: startIn,
      // The main process signs the runtime's requests: none is held here.
      fetch: (input, init) => window.fetch(input, init),
    })
      .then(uid => told.current?.(uid))
      .catch(error => {
        startedFor.current = '';
        setProblem(error instanceof Error ? error.message : String(error));
      });
  }, [starts, startIn, agentUid, handle.uid, handle.url]);

  const refused = signedRefused;
  const waiting = signed && !signedReady && !signedRefused;

  // What Desktop passes as the host: the version deployed's terms.
  const notebookLine = host ? notebookContextRefusal(handle, host) : '';
  const frontendTools = useMemo(() => {
    if (!host) {
      return [];
    }
    const tool = hostContextTool(host, readNotebook, user);
    return tool ? [tool] : [];
  }, [host, readNotebook, user]);
  const protocol = useMemo(
    () =>
      agentUid
        ? deploymentProtocol(
            { url: handle.url, agentId: handle.agentId },
            agentUid
          )
        : null,
    [handle.url, handle.agentId, agentUid]
  );

  if (problem || !host || !protocol || refused || waiting || starts) {
    return (
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          p: 3,
        }}
      >
        <Text
          as="p"
          sx={{
            textAlign: 'center',
            color: problem ? 'danger.fg' : 'fg.default',
          }}
        >
          {problem ||
            refused ||
            (starts && host && protocol && !waiting
              ? APP_CHAT_WORDS.startingIn(modeSaid(startIn))
              : APP_CHAT_WORDS.reading)}
        </Text>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <Text
        as="p"
        sx={{
          m: 0,
          px: 2,
          py: 1,
          fontSize: 0,
          color: 'fg.muted',
          borderBottom: '1px solid',
          borderColor: 'border.default',
        }}
      >
        {notebookLine || APP_CHAT_WORDS.passesNotebook}
      </Text>
      <Box sx={{ flex: 1, overflow: 'hidden', minHeight: 0 }}>
        <ChatSessionHeaderProvider value={sessionHeader.header}>
          <Chat
            // Another session opened is another conversation.
            key={`${handle.uid} ${openUid ?? ''}`}
            protocol={protocol}
            // The session opened from the Sessions page, read from
            // the always-on runtime by uid; its menu beside the header.
            thread={
              openUid
                ? { id: openUid, messages: [], fromRuntime: true }
                : undefined
            }
            sessionActions={sessionActions}
            baseUrl={handle.url}
            agentId={handle.agentId}
            title={handle.name}
            {...chatTheme}
            height="100%"
            showHeader={true}
            showInput={true}
            autoFocus={true}
            autoConnect={true}
            streaming={true}
            clearOnMount={true}
            frontendTools={frontendTools}
            onToolCallStart={({ toolName }) => {
              setLines(said => [
                ...said,
                toolLineOf(handle.name, toolName, host),
              ]);
            }}
            onMessageSent={() => props.onTurn?.('sent')}
            onMessageReceived={() => props.onTurn?.('answered')}
            pendingApprovals={pendingApprovals}
            onApproveApproval={approvalId => decideApproval(approvalId, true)}
            onRejectApproval={approvalId => decideApproval(approvalId, false)}
          />
        </ChatSessionHeaderProvider>
        {sessionHeader.dialog}
      </Box>
      <Box
        as="details"
        sx={{
          px: 2,
          py: 1,
          fontSize: 0,
          borderTop: '1px solid',
          borderColor: 'border.default',
          maxHeight: '30%',
          overflow: 'auto',
          flexShrink: 0,
        }}
      >
        <summary>
          {APP_CHAT_WORDS.transcript} ({lines.length})
        </summary>
        {lines.length === 0 ? (
          <Text as="p" sx={{ my: 1 }}>
            {APP_CHAT_WORDS.noLines}
          </Text>
        ) : (
          lines.map((line, index) => (
            <Text
              as="p"
              key={`${index}-${line}`}
              sx={{ my: 1, fontFamily: 'mono' }}
            >
              {line}
            </Text>
          ))
        )}
      </Box>
    </Box>
  );
}

export default AppChat;
