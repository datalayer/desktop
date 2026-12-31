/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * One chat for both places: a session on
 * this machine opens in Agent Runtimes' `<Chat thread sessionActions>` on
 * the local runtime's session API — nothing signed, the runtime is this
 * machine's own — and a session on Datalayer in `AppChat` (the chat on
 * the always-on deployment, its lender, its signed user and `host_context`
 * kept whole), the same thread, the same menu drawn from the Reactor
 * registered for the renderer, the same approval banner fed by the main
 * process.
 *
 * @module renderer/components/sessions/SessionChat
 */

import { UNNAMED_SESSION } from '@datalayer/agent-runtimes/lib/portable/sessionInfo';
import React, { useMemo } from 'react';
import { Box } from '@primer/react';
import {
  Chat,
  type ChatSessionActions,
} from '@datalayer/agent-runtimes/lib/chat/Chat';
import type { PendingApproval } from '@datalayer/agent-runtimes/lib/chat/tools';
import { ChatSessionHeaderProvider } from '@datalayer/agent-runtimes/lib/chat/base/SessionCollaborators';
import { useChatTheme } from '../../theme/themeStore';
import type { AppChatServices, NotebookContext } from '../../../shared/appChat';
import AppChat from '../appChat/AppChat';
import type { ChatTarget } from '../../pages/sessionsPage';
import { localSessionProtocol } from './workInFolder';

/** Props for {@link SessionChat}. */
export interface SessionChatProps {
  /** The session opened, or the new conversation to start. */
  target: ChatTarget;
  /** The ai-agents and Runtimes base URLs, for a session on Datalayer. */
  services: AppChatServices | null;
  /** The person signed in. */
  user: { handle: string } | null;
  /** Reads the notebook last in front; `undefined` when none is open. */
  readNotebook: () => Promise<NotebookContext | undefined>;
  /** What the session's menu may use and is told. */
  sessionActions: ChatSessionActions;
  /** The approvals of this chat's place and agent. */
  pendingApprovals: PendingApproval[];
  /** Decides one through the main process; resolves once the place answered. */
  decideApproval: (approvalId: string, approved: boolean) => Promise<void>;
  /** Told the person's message was sent, and the agent's answer received. */
  onTurn: (phase: 'sent' | 'answered') => void;
  /** Told the uid of a session on Datalayer started in the mode chosen for it. */
  onStarted: (uid: string) => void;
}

/** The sentence when a session on Datalayer is opened before the services are known. */
export const SERVICES_UNKNOWN =
  'The Datalayer services are not known yet: list your agents first.';

/**
 * The chat for the target: the local runtime's, or the always-on deployment's.
 *
 * @param props - Component props.
 *
 * @returns React element.
 */
export function SessionChat(props: SessionChatProps): React.JSX.Element {
  const {
    target,
    services,
    user,
    readNotebook,
    sessionActions,
    pendingApprovals,
    decideApproval,
    onTurn,
    onStarted,
  } = props;
  const chatTheme = useChatTheme();
  // A local session's title bar says its mode, from what was already read
  // of it: nothing is asked. No mode is drawn while none was said.
  const localUid = target.kind === 'local' ? target.uid : '';
  const localHeader = useMemo(
    () =>
      localUid && target.mode
        ? { sessionUid: localUid, members: [], mode: target.mode }
        : null,
    [localUid, target.mode]
  );
  if (target.kind === 'datalayer') {
    if (!services) {
      throw new Error(SERVICES_UNKNOWN);
    }
    return (
      <AppChat
        key={`${target.handle.uid} ${target.uid}`}
        handle={target.handle}
        services={services}
        user={user}
        readNotebook={readNotebook}
        openUid={target.uid || undefined}
        sessionName={target.name}
        sessionState={target.state}
        sessionMode={target.mode}
        startIn={target.uid ? undefined : (target.mode ?? undefined)}
        onStarted={onStarted}
        sessionActions={sessionActions}
        pendingApprovals={pendingApprovals}
        decideApproval={decideApproval}
        onTurn={onTurn}
      />
    );
  }
  return (
    <Box sx={{ height: '100%', overflow: 'hidden' }}>
      <ChatSessionHeaderProvider value={localHeader}>
        <Chat
          // Another session is another conversation.
          key={`${target.place.url} ${target.agent} ${target.uid}`}
          protocol={localSessionProtocol(
            target.place.url,
            target.agent,
            target.agentUid
          )}
          baseUrl={target.place.url}
          agentId={target.agent}
          thread={{ id: target.uid, messages: [], fromRuntime: true }}
          sessionActions={sessionActions}
          title={target.name || UNNAMED_SESSION}
          {...chatTheme}
          height="100%"
          showHeader={true}
          showInput={true}
          autoFocus={true}
          autoConnect={true}
          streaming={true}
          clearOnMount={true}
          onMessageSent={() => onTurn('sent')}
          onMessageReceived={() => onTurn('answered')}
          pendingApprovals={pendingApprovals}
          onApproveApproval={approvalId => decideApproval(approvalId, true)}
          onRejectApproval={approvalId => decideApproval(approvalId, false)}
        />
      </ChatSessionHeaderProvider>
    </Box>
  );
}

export default SessionChat;
