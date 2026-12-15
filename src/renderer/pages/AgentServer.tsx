/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Server, native: the app's own React page — no web page embedded.
 * Five sections, each read through the main process's `server:*` when it
 * is shown: **Traffic** (what reached the person's published agents),
 * **Websites** (those an Agent Server serves, each with the record that
 * proves its domain; one added, a domain checked), **Actions** (every
 * action an agent reaches, with the Shield's decision; allowed, asked
 * about or denied here when the person may), **Permissions** (the person's
 * own rules, in the order they are read; one cleared) and **Approvals**
 * (the calls that wait; allowed or denied here).
 *
 * What only the web has — the pages agents read, the activity, the
 * playground, the sources, the keys and the installation steps — is opened
 * on datalayer.ai.
 *
 * @module renderer/pages/AgentServer
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Button,
  Heading,
  IconButton,
  Label,
  SegmentedControl,
  Text,
  TextInput,
  ToggleSwitch,
} from '@primer/react';
import { Box } from '@datalayer/primer-addons';
import {
  CheckCircleIcon,
  GlobeIcon,
  GraphIcon,
  SyncIcon,
  ZapIcon,
} from '@primer/octicons-react';
import type { PageIntent } from '../navigation/intent';
import EmptyState from '../components/products/EmptyState';
import PageHeader from '../components/products/PageHeader';
import TrafficBars from '../components/products/TrafficBars';
import type {
  ServerTraffic,
  ShieldHold,
  ShieldToolInventory,
  ShieldToolPermissions,
  Site,
  ToolDecision,
  ToolDecisionChoice,
} from '@datalayer/agent-server/client';
import { serverWebUrl } from '../../shared/server';
import OpenOnWeb from '../components/apps/OpenOnWeb';
import { useAccountReads } from '../hooks/useAccountReads';
import {
  actionRowsOf,
  DECISION_NAMES,
  DECISION_WORDS,
  decisionCountsSaid,
  holdRowsOf,
  momentOf,
  quiet,
  recordSaid,
  ruleRowsOf,
  SERVER_WORDS,
  type ServerSection,
  siteSaid,
  trafficFactsOf,
} from './agentServerPage';

/** Props for {@link AgentServer}. */
export interface AgentServerProps {
  isAuthenticated: boolean;
  /** The section the sidebar shows. */
  section: ServerSection;
  /** What the palette or the menu asked of the page, when it did. */
  intent?: PageIntent | null;
  /** The calls waiting, as the main process last told them; null before it did. */
  waiting?: ShieldHold[] | null;
}

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const DECISION_VARIANTS: Record<
  ToolDecision,
  'success' | 'attention' | 'danger'
> = { allow: 'success', ask: 'attention', deny: 'danger' };

const DECISIONS: readonly ToolDecision[] = ['allow', 'ask', 'deny'];

const row = {
  display: 'flex',
  alignItems: 'center',
  gap: 2,
  p: 2,
  border: '1px solid',
  borderColor: 'border.default',
  borderRadius: 2,
} as const;

const rows = {
  listStyle: 'none',
  m: 0,
  p: 0,
  display: 'grid',
  gap: 2,
} as const;

const Muted: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Text as="p" sx={{ m: 0, color: 'fg.muted', fontSize: 1 }}>
    {children}
  </Text>
);

const Traffic: React.FC<{ traffic: ServerTraffic }> = ({ traffic }) => (
  <Box sx={{ display: 'grid', gap: 4 }} data-testid="server-traffic">
    <Box sx={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {trafficFactsOf(traffic).map(fact => (
        <Box key={fact.label}>
          <Text sx={{ display: 'block', fontSize: 4, fontWeight: 'bold' }}>
            {fact.value}
          </Text>
          <Text sx={{ fontSize: 0, color: 'fg.muted' }}>{fact.label}</Text>
        </Box>
      ))}
    </Box>
    {quiet(traffic) ? (
      <EmptyState
        icon={GraphIcon}
        title={SERVER_WORDS.noTraffic}
        says={SERVER_WORDS.noTrafficSaid}
      />
    ) : (
      <TrafficBars traffic={traffic} />
    )}
    {traffic.agents.length > 0 ? (
      <Box as="section" aria-label={SERVER_WORDS.perAgent}>
        <Heading as="h3" sx={{ fontSize: 2, mb: 2 }}>
          {SERVER_WORDS.perAgent}
        </Heading>
        <Box as="ul" sx={rows}>
          {traffic.agents.map(agent => (
            <Box as="li" key={agent.deploymentUid} sx={row}>
              <Text sx={{ flex: 1, fontWeight: 'semibold' }}>
                {agent.name || 'Agent'}
              </Text>
              <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                {agent.turns} requests · {agent.sessions} conversations
              </Text>
            </Box>
          ))}
        </Box>
      </Box>
    ) : null}
    {traffic.latest.length > 0 ? (
      <Box as="section" aria-label={SERVER_WORDS.latest}>
        <Heading as="h3" sx={{ fontSize: 2, mb: 2 }}>
          {SERVER_WORDS.latest}
        </Heading>
        <Box as="ul" sx={rows}>
          {traffic.latest.map((one, index) => (
            <Box as="li" key={`${one.at}-${index}`} sx={row}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Text sx={{ display: 'block' }}>{one.title || one.name}</Text>
                <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                  {[one.name, momentOf(one.at)].filter(Boolean).join(' · ')}
                </Text>
              </Box>
              <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                {one.turns} requests
              </Text>
            </Box>
          ))}
        </Box>
      </Box>
    ) : null}
  </Box>
);

const AgentServer: React.FC<AgentServerProps> = ({
  isAuthenticated,
  section,
  intent,
  waiting,
}) => {
  const [landing, setLanding] = useState('');
  const [problem, setProblem] = useState('');
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const [traffic, setTraffic] = useState<ServerTraffic | null>(null);
  const [sites, setSites] = useState<Site[] | null>(null);
  const [actions, setActions] = useState<ShieldToolInventory | null>(null);
  const [permissions, setPermissions] = useState<ShieldToolPermissions | null>(
    null
  );
  const [holds, setHolds] = useState<ShieldHold[] | null>(null);
  const [typed, setTyped] = useState('');
  const [notified, setNotified] = useState<boolean | null>(null);
  const address = useRef<HTMLInputElement>(null);

  // *Add a website…* (the palette, the menu): the caret in the address.
  useEffect(() => {
    if (intent?.name === 'add-website' && section === 'websites') {
      address.current?.focus();
    }
  }, [intent, section]);

  // The calls waiting, as the main process tells them: the list follows.
  useEffect(() => {
    if (waiting) {
      setHolds(waiting);
    }
  }, [waiting]);

  // Whether a call that comes to wait is notified, on Approvals.
  useEffect(() => {
    if (section === 'approvals' && isAuthenticated) {
      void window.desktopAPI.settings
        .approvalNotifications()
        .then(setNotified, () => undefined);
    }
  }, [section, isAuthenticated]);

  useEffect(() => {
    void window.desktopAPI.shell.landing().then(setLanding, () => undefined);
  }, []);

  const begin = useAccountReads(isAuthenticated);
  const read = useCallback(
    async (of: ServerSection) => {
      const api = window.desktopAPI.server;
      // Signed out meanwhile: the answer is of the account before, dropped.
      const current = begin();
      setProblem('');
      try {
        if (of === 'traffic') {
          const answered = await api.traffic();
          if (current()) {
            setTraffic(answered);
          }
        } else if (of === 'websites') {
          const answered = await api.sites();
          if (current()) {
            setSites(answered);
          }
        } else if (of === 'actions') {
          const answered = await api.actions();
          if (current()) {
            setActions(answered);
          }
        } else if (of === 'permissions') {
          const answered = await api.permissions();
          if (current()) {
            setPermissions(answered);
          }
        } else {
          const answered = await api.approvals();
          if (current()) {
            setHolds(answered);
          }
        }
      } catch (error) {
        if (current()) {
          setProblem(message(error));
        }
      }
    },
    [begin]
  );

  useEffect(() => {
    setSaid('');
    if (!isAuthenticated) {
      setTraffic(null);
      setSites(null);
      setActions(null);
      setPermissions(null);
      setHolds(null);
      setProblem('');
      return;
    }
    void read(section);
  }, [isAuthenticated, section, read]);

  /** One change: made, said, the section read again; a refusal said in its place. */
  const change = async (work: () => Promise<string>) => {
    setBusy(true);
    setSaid('');
    setProblem('');
    const current = begin();
    try {
      const done = await work();
      if (current()) {
        setSaid(done);
        await read(section);
      }
    } catch (error) {
      if (current()) {
        setProblem(message(error));
      }
    } finally {
      setBusy(false);
    }
  };

  const setDecision = (tool: string, decision: ToolDecisionChoice) => {
    const at =
      section === 'permissions' && permissions
        ? { level: permissions.level, subject: permissions.subject }
        : (actions?.changeable ?? null);
    if (!at) {
      return;
    }
    void change(async () => {
      const changed = await window.desktopAPI.server.setPermission({
        ...at,
        tool,
        decision,
      });
      return changed.effective
        ? `${tool}: ${changed.effective}`
        : `${tool} changed.`;
    });
  };

  const body = (): React.ReactNode => {
    if (!isAuthenticated) {
      return <Muted>{SERVER_WORDS.signedOut}</Muted>;
    }
    if (section === 'traffic') {
      return traffic ? (
        <Traffic traffic={traffic} />
      ) : problem ? null : (
        <Muted>{SERVER_WORDS.reading}</Muted>
      );
    }
    if (section === 'websites') {
      return (
        <Box sx={{ display: 'grid', gap: 3 }} data-testid="server-websites">
          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextInput
              ref={address}
              aria-label={SERVER_WORDS.siteAddress}
              placeholder="https://example.com"
              value={typed}
              onChange={event => setTyped(event.target.value)}
              sx={{ flex: 1 }}
            />
            <Button
              disabled={busy || !typed.trim()}
              onClick={() =>
                void change(async () => {
                  const added = await window.desktopAPI.server.addSite(typed);
                  setTyped('');
                  return `${added.host || added.origin} is added: publish its record, then check the domain.`;
                })
              }
            >
              {SERVER_WORDS.addSite}
            </Button>
          </Box>
          {!sites ? (
            problem ? null : (
              <Muted>{SERVER_WORDS.reading}</Muted>
            )
          ) : sites.length === 0 ? (
            <EmptyState
              icon={GlobeIcon}
              title={SERVER_WORDS.noSite}
              says={SERVER_WORDS.noSiteSaid}
            />
          ) : (
            <Box as="ul" sx={rows} aria-label={SERVER_WORDS.sections.websites}>
              {sites.map(site => (
                <Box
                  as="li"
                  key={site.uid}
                  data-server-site-row={site.uid}
                  sx={{ ...row, alignItems: 'flex-start' }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Text sx={{ display: 'block', fontWeight: 'semibold' }}>
                      {site.host || site.origin}
                    </Text>
                    <Text
                      sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}
                    >
                      {siteSaid(site)}
                    </Text>
                    {site.state !== 'proven' && recordSaid(site) ? (
                      <Box sx={{ mt: 2 }}>
                        <Text sx={{ display: 'block', fontSize: 0 }}>
                          {SERVER_WORDS.record}
                        </Text>
                        <Text
                          as="code"
                          sx={{
                            display: 'block',
                            fontFamily: 'mono',
                            fontSize: 0,
                            overflowWrap: 'anywhere',
                            userSelect: 'all',
                          }}
                        >
                          {recordSaid(site)}
                        </Text>
                      </Box>
                    ) : null}
                  </Box>
                  {site.state !== 'proven' ? (
                    <Button
                      size="small"
                      disabled={busy}
                      onClick={() =>
                        void change(async () => {
                          const checked =
                            await window.desktopAPI.server.checkSite(site.uid);
                          return `${checked.host || checked.origin}: ${siteSaid(checked)}`;
                        })
                      }
                    >
                      {SERVER_WORDS.checkSite}
                    </Button>
                  ) : null}
                </Box>
              ))}
            </Box>
          )}
          <Muted>{SERVER_WORDS.websitesOnWeb}</Muted>
        </Box>
      );
    }
    if (section === 'actions') {
      if (!actions) {
        return problem ? null : <Muted>{SERVER_WORDS.reading}</Muted>;
      }
      const listed = actionRowsOf(actions);
      if (listed.length === 0) {
        return (
          <EmptyState
            icon={ZapIcon}
            title={SERVER_WORDS.noAction}
            says={SERVER_WORDS.noActionSaid}
          />
        );
      }
      return (
        <Box sx={{ display: 'grid', gap: 3 }} data-testid="server-actions">
          <Muted>
            {decisionCountsSaid(listed)}
            {actions.changeable ? '' : ` · ${SERVER_WORDS.mayNotChange}`}
          </Muted>
          <Box as="ul" sx={rows} aria-label={SERVER_WORDS.sections.actions}>
            {listed.map(action => (
              <Box
                as="li"
                key={action.name}
                data-action-row={action.name}
                sx={row}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Text sx={{ display: 'block', fontWeight: 'semibold' }}>
                    {action.title}
                  </Text>
                  <Text
                    sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}
                  >
                    {[action.kind, action.from, action.why]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </Box>
                {actions.changeable && action.mayChange ? (
                  <SegmentedControl
                    size="small"
                    aria-label={`What the Shield decides of ${action.title}`}
                    onChange={index => {
                      if (DECISIONS[index] !== action.decision && !busy) {
                        setDecision(action.name, DECISIONS[index]);
                      }
                    }}
                  >
                    {DECISIONS.map(one => (
                      <SegmentedControl.Button
                        key={one}
                        selected={action.decision === one}
                      >
                        {DECISION_NAMES[one]}
                      </SegmentedControl.Button>
                    ))}
                  </SegmentedControl>
                ) : (
                  <Label variant={DECISION_VARIANTS[action.decision]}>
                    {DECISION_WORDS[action.decision]}
                  </Label>
                )}
              </Box>
            ))}
          </Box>
        </Box>
      );
    }
    if (section === 'permissions') {
      if (!permissions) {
        return problem ? null : <Muted>{SERVER_WORDS.reading}</Muted>;
      }
      return (
        <Box sx={{ display: 'grid', gap: 3 }} data-testid="server-permissions">
          {permissions.tools.length === 0 ? (
            <Muted>{SERVER_WORDS.noRule}</Muted>
          ) : null}
          <Box as="ol" sx={rows} aria-label={SERVER_WORDS.sections.permissions}>
            {ruleRowsOf(permissions).map(rule => (
              <Box as="li" key={rule.key} data-rule-row={rule.key} sx={row}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Text sx={{ display: 'block', fontWeight: 'semibold' }}>
                    {rule.what}
                  </Text>
                  <Text
                    sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}
                  >
                    {rule.says}
                  </Text>
                </Box>
                <Label variant={DECISION_VARIANTS[rule.decision]}>
                  {DECISION_NAMES[rule.decision]}
                </Label>
                {rule.tool && permissions.mayChange ? (
                  <Button
                    size="small"
                    disabled={busy}
                    onClick={() => setDecision(rule.tool as string, 'inherit')}
                  >
                    {SERVER_WORDS.clear}
                  </Button>
                ) : null}
              </Box>
            ))}
          </Box>
        </Box>
      );
    }
    if (!holds) {
      return problem ? null : <Muted>{SERVER_WORDS.reading}</Muted>;
    }
    const notify =
      notified === null ? null : (
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}
          data-testid="approval-notifications"
        >
          <Text id="approval-notifications-label" sx={{ flex: 1, fontSize: 1 }}>
            {SERVER_WORDS.notify}
            <Text sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}>
              {SERVER_WORDS.notifySaid}
            </Text>
          </Text>
          <ToggleSwitch
            size="small"
            aria-labelledby="approval-notifications-label"
            checked={notified}
            onClick={() => {
              const next = !notified;
              setNotified(next);
              void window.desktopAPI.settings
                .setApprovalNotifications(next)
                .catch(error => {
                  setNotified(!next);
                  setProblem(message(error));
                });
            }}
          />
        </Box>
      );
    if (holds.length === 0) {
      return (
        <>
          {notify}
          <EmptyState
            icon={CheckCircleIcon}
            title={SERVER_WORDS.noHold}
            says={SERVER_WORDS.noHoldSaid}
          />
        </>
      );
    }
    return (
      <>
        {notify}
        <Box
          as="ul"
          sx={rows}
          aria-label={SERVER_WORDS.sections.approvals}
          data-testid="server-approvals"
        >
          {holdRowsOf(holds).map(one => (
            <Box as="li" key={one.hold.id} data-hold-row={one.hold.id} sx={row}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Text sx={{ display: 'block', fontWeight: 'semibold' }}>
                  {one.title}
                </Text>
                <Text sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}>
                  {one.said}
                </Text>
              </Box>
              {(['allow', 'deny'] as const).map(outcome => (
                <Button
                  key={outcome}
                  size="small"
                  variant={outcome === 'allow' ? 'primary' : 'danger'}
                  disabled={busy}
                  onClick={() =>
                    void change(async () => {
                      await window.desktopAPI.server.resolve({
                        id: one.hold.id,
                        outcome,
                      });
                      return outcome === 'allow'
                        ? SERVER_WORDS.allowed(one.title)
                        : SERVER_WORDS.denied(one.title);
                    })
                  }
                >
                  {outcome === 'allow' ? SERVER_WORDS.allow : SERVER_WORDS.deny}
                </Button>
              ))}
            </Box>
          ))}
        </Box>
      </>
    );
  };

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
      }}
      data-testid="agent-server-page"
    >
      <PageHeader
        title={SERVER_WORDS.sections[section]}
        purpose={SERVER_WORDS.purposes[section]}
      >
        {landing ? (
          <OpenOnWeb
            url={serverWebUrl(landing)}
            label={SERVER_WORDS.openOnWeb}
          />
        ) : null}
        <IconButton
          icon={SyncIcon}
          aria-label={SERVER_WORDS.refresh}
          size="small"
          variant="invisible"
          disabled={!isAuthenticated}
          onClick={() => void read(section)}
        />
      </PageHeader>
      <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
        <Box sx={{ p: 4, maxWidth: 920 }}>
          {said ? (
            <Text as="p" role="status" sx={{ mt: 0, mb: 3, fontSize: 1 }}>
              {said}
            </Text>
          ) : null}
          {problem ? (
            <Text
              as="p"
              role="alert"
              sx={{ mt: 0, mb: 3, fontSize: 1, color: 'danger.fg' }}
            >
              {problem}
            </Text>
          ) : null}
          {body()}
        </Box>
      </Box>
    </Box>
  );
};

export default AgentServer;
