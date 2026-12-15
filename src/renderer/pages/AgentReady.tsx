/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Ready, native: the app's own React page, as Sessions and Agent
 * Studio are — no web page embedded. Two sections, picked in the sidebar:
 * **Audit** (an address to measure, then the audit it gave: its score, the
 * score an Agent Server would bring, the four layers, the fixes that come
 * first, what each check found) and **Past audits** (the person's websites,
 * ai-agents' through the main process's `ready:*`, and the audits run on
 * this machine; the one picked read again with every audit of its website).
 *
 * An audit runs on Datalayer (saved with the website) or on this machine
 * (`agent ready audit`, nothing saved on Datalayer, held until the app
 * closes). What only the web has — journeys, evaluations, the drafted
 * files, the comparison, the weekly monitoring — is opened on datalayer.ai.
 *
 * @module renderer/pages/AgentReady
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActionList,
  Button,
  Heading,
  IconButton,
  Label,
  Text,
  TextInput,
} from '@primer/react';
import { Box } from '@datalayer/primer-addons';
import {
  GlobeIcon,
  HistoryIcon,
  MeterIcon,
  SyncIcon,
} from '@primer/octicons-react';
import { sectionAt } from '../../shared/navigation';
import type { PageIntent } from '../navigation/intent';
import EmptyState from '../components/products/EmptyState';
import PageHeader from '../components/products/PageHeader';
import type {
  ReadyAudit,
  ReadyAuditSummary,
  ReadySite,
} from '@datalayer/agent-ready/client';
import { readyWebUrl } from '../../shared/ready';
import OpenOnWeb from '../components/apps/OpenOnWeb';
import { useAccountReads } from '../hooks/useAccountReads';
import {
  auditAsked,
  auditSaid,
  checkStateSaid,
  layerRowsOf,
  measuring,
  MEASURING_POLL_MS,
  pastRowsOf,
  READY_WORDS,
  siteRowsOf,
  withServerSaid,
  type ReadyCheckStatus,
} from './agentReadyPage';

/** Props for {@link AgentReady}. */
export interface AgentReadyProps {
  isAuthenticated: boolean;
  /** The section the sidebar shows. */
  section: ReadySection;
  /** What the palette or the menu asked of the page, when it did. */
  intent?: PageIntent | null;
  /** Takes the person to Audit, from Past audits with nothing in it. */
  onAudit?: () => void;
}

/** Agent Ready's sections in the app. */
export type ReadySection = 'audit' | 'past';

/** What the right side shows: a website of Datalayer, or an audit of this machine. */
type Picked =
  { place: 'datalayer'; siteUid: string } | { place: 'local'; uid: string };

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const CHECK_VARIANTS: Record<
  ReadyCheckStatus,
  'success' | 'attention' | 'danger' | 'secondary'
> = {
  pass: 'success',
  warning: 'attention',
  fail: 'danger',
  na: 'secondary',
  error: 'secondary',
};

const AuditRead: React.FC<{ audit: ReadyAudit }> = ({ audit }) => {
  const server = withServerSaid(audit);
  return (
    <Box sx={{ display: 'grid', gap: 4 }} data-testid="ready-audit">
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
        <Text
          sx={{ fontSize: 6, fontWeight: 'bold', lineHeight: 1 }}
          aria-label={READY_WORDS.score}
        >
          {audit.score ?? '—'}
        </Text>
        {audit.grade ? (
          <Text sx={{ fontSize: 3, color: 'fg.muted' }}>{audit.grade}</Text>
        ) : null}
        {server ? <Label variant="accent">{server}</Label> : null}
      </Box>
      {audit.report?.verdict || audit.report?.summary ? (
        <Text as="p" sx={{ m: 0, color: 'fg.muted' }}>
          {[audit.report?.verdict, audit.report?.summary]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      ) : null}

      <Box as="section" aria-label={READY_WORDS.layers}>
        <Heading as="h3" sx={{ fontSize: 2, mb: 2 }}>
          {READY_WORDS.layers}
        </Heading>
        <Box sx={{ display: 'grid', gap: 2 }}>
          {layerRowsOf(audit).map(row => (
            <Box key={row.layer.id} data-layer-row={row.layer.id}>
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'baseline' }}>
                <Text sx={{ fontWeight: 'semibold', flex: 1 }}>
                  {row.layer.name}
                </Text>
                <Text sx={{ fontSize: 1 }}>{row.said}</Text>
              </Box>
              <Box
                sx={{
                  height: 6,
                  borderRadius: 3,
                  bg: 'neutral.muted',
                  overflow: 'hidden',
                }}
              >
                <Box
                  sx={{
                    height: '100%',
                    width: `${row.layer.percent ?? 0}%`,
                    bg: 'accent.emphasis',
                  }}
                />
              </Box>
              {row.layer.question ? (
                <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                  {row.layer.question}
                </Text>
              ) : null}
            </Box>
          ))}
        </Box>
      </Box>

      <Box as="section" aria-label={READY_WORDS.fixes}>
        <Heading as="h3" sx={{ fontSize: 2, mb: 2 }}>
          {READY_WORDS.fixes}
        </Heading>
        {audit.fixes.length === 0 ? (
          <Text as="p" sx={{ color: 'fg.muted', fontSize: 1 }}>
            {READY_WORDS.noFix}
          </Text>
        ) : (
          <Box as="ol" sx={{ m: 0, pl: 4, display: 'grid', gap: 2 }}>
            {audit.fixes.map(fix => (
              <Box as="li" key={fix.id} data-fix-row={fix.id}>
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                  <Text sx={{ fontWeight: 'semibold' }}>{fix.name}</Text>
                  {fix.gain > 0 ? (
                    <Label variant="success">
                      {READY_WORDS.gain(fix.gain)}
                    </Label>
                  ) : null}
                  {fix.closedByAgentServer ? (
                    <Label variant="accent">{READY_WORDS.closedByServer}</Label>
                  ) : null}
                </Box>
                {fix.recommendation ? (
                  <Text
                    sx={{ display: 'block', fontSize: 1, color: 'fg.muted' }}
                  >
                    {fix.recommendation}
                  </Text>
                ) : null}
              </Box>
            ))}
          </Box>
        )}
      </Box>

      <Box as="section" aria-label={READY_WORDS.findings}>
        <Heading as="h3" sx={{ fontSize: 2, mb: 2 }}>
          {READY_WORDS.findings}
        </Heading>
        {layerRowsOf(audit).map(row => (
          <Box key={row.layer.id} sx={{ mb: 3 }}>
            <Text sx={{ display: 'block', fontWeight: 'semibold', mb: 1 }}>
              {row.layer.name}
            </Text>
            <Box as="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
              {row.checks.map(check => (
                <Box
                  as="li"
                  key={check.id}
                  data-check-row={check.id}
                  sx={{
                    py: 1,
                    borderTop: '1px solid',
                    borderColor: 'border.muted',
                  }}
                >
                  <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <Label variant={CHECK_VARIANTS[check.status]}>
                      {checkStateSaid(check.status)}
                    </Label>
                    <Text>{check.name}</Text>
                  </Box>
                  {check.details ? (
                    <Text
                      sx={{ display: 'block', fontSize: 1, color: 'fg.muted' }}
                    >
                      {check.details}
                    </Text>
                  ) : null}
                </Box>
              ))}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

const AgentReady: React.FC<AgentReadyProps> = ({
  isAuthenticated,
  section,
  intent,
  onAudit,
}) => {
  const address = useRef<HTMLInputElement>(null);

  // *Audit a website…* (the palette, the menu): the caret in the address.
  useEffect(() => {
    if (intent?.name === 'audit-website' && section === 'audit') {
      address.current?.focus();
    }
  }, [intent, section]);

  const [sites, setSites] = useState<ReadySite[] | null>(null);
  const [listProblem, setListProblem] = useState('');
  const [landing, setLanding] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState<'datalayer' | 'local' | null>(null);
  const [said, setSaid] = useState('');
  const [localAudits, setLocalAudits] = useState<ReadyAudit[]>([]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [past, setPast] = useState<ReadyAuditSummary[] | null>(null);
  const [auditUid, setAuditUid] = useState<string | null>(null);
  const [audit, setAudit] = useState<ReadyAudit | null>(null);
  const [auditProblem, setAuditProblem] = useState('');

  const begin = useAccountReads(isAuthenticated);
  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      return;
    }
    const current = begin();
    try {
      const read = await window.desktopAPI.ready.sites();
      // Signed out meanwhile: the websites are of the account before.
      if (current()) {
        setSites(read);
        setListProblem('');
      }
    } catch (error) {
      if (current()) {
        setListProblem(message(error));
      }
    }
  }, [isAuthenticated, begin]);

  useEffect(() => {
    void window.desktopAPI.shell.landing().then(setLanding, () => undefined);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setSites(null);
      setListProblem('');
      setPast(null);
      setAuditUid(null);
      setAudit(null);
      setPicked(current => (current?.place === 'datalayer' ? null : current));
      return;
    }
    void refresh();
  }, [isAuthenticated, refresh]);

  // While an audit runs on Datalayer, the websites are asked again.
  const running = sites ? measuring(sites) : false;
  useEffect(() => {
    if (!running) {
      return;
    }
    const timer = setInterval(() => void refresh(), MEASURING_POLL_MS);
    return () => clearInterval(timer);
  }, [running, refresh]);

  // The website picked: its audits, read again when its newest one changes.
  const pickedSite =
    picked?.place === 'datalayer'
      ? (sites?.find(site => site.uid === picked.siteUid) ?? null)
      : null;
  const pickedSiteUid = pickedSite?.uid ?? null;
  const stamp = pickedSite
    ? `${pickedSite.latest?.uid ?? ''}:${pickedSite.latest?.state ?? ''}`
    : '';
  useEffect(() => {
    if (!pickedSiteUid) {
      return;
    }
    let alive = true;
    window.desktopAPI.ready
      .audits(pickedSiteUid)
      .then(listed => {
        if (alive) {
          setPast(listed);
          setAuditUid(listed.find(one => one.state === 'done')?.uid ?? null);
        }
      })
      .catch(error => alive && setAuditProblem(message(error)));
    return () => {
      alive = false;
    };
  }, [pickedSiteUid, stamp]);

  // The audit shown, read in full.
  useEffect(() => {
    setAuditProblem('');
    if (picked?.place !== 'datalayer' || !auditUid) {
      return;
    }
    let alive = true;
    setAudit(null);
    window.desktopAPI.ready
      .audit(auditUid)
      .then(read => alive && setAudit(read))
      .catch(error => alive && setAuditProblem(message(error)));
    return () => {
      alive = false;
    };
  }, [picked?.place, auditUid]);

  const pickSite = (siteUid: string) => {
    // The website already in front keeps what was read of it: its audits
    // are read again only when its newest one changes.
    if (picked?.place === 'datalayer' && picked.siteUid === siteUid) {
      return;
    }
    setPicked({ place: 'datalayer', siteUid });
    setPast(null);
    setAuditUid(null);
    setAudit(null);
  };

  const auditOnDatalayer = async () => {
    setSaid('');
    setBusy('datalayer');
    const current = begin();
    try {
      const asked = auditAsked(sites ?? [], typed);
      const site =
        asked.site ?? (await window.desktopAPI.ready.addSite(asked.address));
      await window.desktopAPI.ready.startAudit(site.uid);
      await refresh();
      if (current()) {
        pickSite(site.uid);
        setTyped('');
      }
    } catch (error) {
      if (current()) {
        setSaid(message(error));
      }
    } finally {
      setBusy(null);
    }
  };

  const auditHere = async () => {
    setSaid('');
    setBusy('local');
    try {
      const read = await window.desktopAPI.ready.localAudit(typed);
      setLocalAudits(current => [read, ...current]);
      setPicked({ place: 'local', uid: read.uid });
      setTyped('');
    } catch (error) {
      setSaid(message(error));
    } finally {
      setBusy(null);
    }
  };

  const rows = useMemo(() => siteRowsOf(sites ?? []), [sites]);
  const shown =
    picked?.place === 'local'
      ? (localAudits.find(one => one.uid === picked.uid) ?? null)
      : audit;
  const heading =
    picked?.place === 'local'
      ? (shown?.domain ?? '')
      : (pickedSite?.domain ?? '');
  const here = sectionAt(`ready/${section}`);

  /** The audit in front: its website, its state, what it found. */
  const detail = (withPast: boolean): React.ReactNode =>
    picked ? (
      <Box sx={{ display: 'grid', gap: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 2 }}>
          <Heading as="h3" sx={{ fontSize: 3, m: 0 }}>
            {heading}
          </Heading>
          {picked.place === 'local' ? (
            <Label variant="secondary">{READY_WORDS.onThisMachine}</Label>
          ) : null}
        </Box>
        {picked.place === 'datalayer' &&
        pickedSite?.latest?.state === 'running' ? (
          <Text as="p" role="status" sx={{ m: 0, color: 'fg.muted' }}>
            {READY_WORDS.measuring}
          </Text>
        ) : null}
        {picked.place === 'datalayer' &&
        pickedSite?.latest?.state === 'failed' ? (
          <Text
            as="p"
            role="alert"
            data-testid="ready-latest-failed"
            sx={{ m: 0, color: 'danger.fg' }}
          >
            {auditSaid(pickedSite.latest)}
          </Text>
        ) : null}
        {auditProblem ? (
          <Text as="p" role="alert" sx={{ m: 0, color: 'danger.fg' }}>
            {auditProblem}
          </Text>
        ) : shown ? (
          <AuditRead audit={shown} />
        ) : picked.place === 'datalayer' && auditUid ? (
          <Text as="p" sx={{ m: 0, color: 'fg.muted' }}>
            {READY_WORDS.readingAudit}
          </Text>
        ) : null}
        {withPast && picked.place === 'datalayer' ? (
          <Box as="section" aria-label={READY_WORDS.pastAudits}>
            <Heading as="h3" sx={{ fontSize: 2, mb: 2 }}>
              {READY_WORDS.pastAudits}
            </Heading>
            {past && past.length === 0 ? (
              <Text as="p" sx={{ color: 'fg.muted', fontSize: 1 }}>
                {READY_WORDS.noPast}
              </Text>
            ) : (
              <ActionList
                aria-label={READY_WORDS.pastAudits}
                selectionVariant="single"
              >
                {pastRowsOf(past ?? []).map(row => (
                  <ActionList.Item
                    key={row.audit.uid}
                    selected={auditUid === row.audit.uid}
                    disabled={row.audit.state !== 'done'}
                    onSelect={() => setAuditUid(row.audit.uid)}
                    data-past-audit-row={row.audit.uid}
                  >
                    {row.said}
                  </ActionList.Item>
                ))}
              </ActionList>
            )}
          </Box>
        ) : null}
      </Box>
    ) : null;

  const header = (
    <PageHeader title={here?.label ?? ''} purpose={here?.purpose ?? ''}>
      {landing ? (
        <OpenOnWeb url={readyWebUrl(landing)} label={READY_WORDS.openOnWeb} />
      ) : null}
      <IconButton
        icon={SyncIcon}
        aria-label={READY_WORDS.refresh}
        size="small"
        variant="invisible"
        disabled={!isAuthenticated}
        onClick={() => void refresh()}
      />
    </PageHeader>
  );

  if (section === 'audit') {
    return (
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
        }}
        data-testid="agent-ready-page"
      >
        {header}
        <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
          <Box sx={{ p: 4, maxWidth: 860, display: 'grid', gap: 4 }}>
            <Box
              as="form"
              onSubmit={(event: React.FormEvent) => {
                event.preventDefault();
                if (isAuthenticated && typed.trim() && busy === null) {
                  void auditOnDatalayer();
                }
              }}
              sx={{ display: 'grid', gap: 2 }}
            >
              <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <TextInput
                  ref={address}
                  size="large"
                  leadingVisual={GlobeIcon}
                  aria-label={READY_WORDS.address}
                  placeholder={READY_WORDS.addressPlaceholder}
                  value={typed}
                  onChange={event => setTyped(event.target.value)}
                  sx={{ flex: 1, minWidth: 260 }}
                />
                <Button
                  type="submit"
                  size="large"
                  variant="primary"
                  disabled={!isAuthenticated || !typed.trim() || busy !== null}
                >
                  {READY_WORDS.auditOnDatalayer}
                </Button>
                <Button
                  size="large"
                  disabled={!typed.trim() || busy !== null}
                  onClick={() => void auditHere()}
                >
                  {busy === 'local'
                    ? READY_WORDS.auditingHere
                    : READY_WORDS.auditHere}
                </Button>
              </Box>
              <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                {READY_WORDS.auditHereSaid}
              </Text>
              {said ? (
                <Text
                  as="p"
                  role="alert"
                  sx={{ m: 0, fontSize: 1, color: 'danger.fg' }}
                >
                  {said}
                </Text>
              ) : null}
            </Box>
            {picked ? (
              detail(false)
            ) : (
              <EmptyState
                icon={MeterIcon}
                title={READY_WORDS.pickOne}
                says={READY_WORDS.pickOneSaid}
              />
            )}
            {landing ? (
              <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                {READY_WORDS.webSaid}
              </Text>
            ) : null}
          </Box>
        </Box>
      </Box>
    );
  }

  const nothingPast =
    isAuthenticated &&
    !listProblem &&
    sites !== null &&
    rows.length === 0 &&
    localAudits.length === 0;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
      }}
      data-testid="agent-ready-page"
    >
      {header}
      {nothingPast ? (
        <Box sx={{ p: 4, maxWidth: 860 }}>
          <EmptyState
            icon={HistoryIcon}
            title={READY_WORDS.noSite}
            says={READY_WORDS.noSiteSaid}
          >
            <Button variant="primary" onClick={onAudit}>
              {READY_WORDS.auditOne}
            </Button>
          </EmptyState>
        </Box>
      ) : (
        <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <Box
            sx={{
              width: 300,
              flexShrink: 0,
              overflow: 'auto',
              borderRight: '1px solid',
              borderColor: 'border.muted',
              py: 2,
            }}
          >
            <Heading
              as="h3"
              sx={{ fontSize: 0, color: 'fg.muted', px: 3, pt: 2, m: 0 }}
            >
              {READY_WORDS.yourSites}
            </Heading>
            {!isAuthenticated ? (
              <Text as="p" sx={{ px: 3, color: 'fg.muted', fontSize: 1 }}>
                {READY_WORDS.signedOut}
              </Text>
            ) : listProblem ? (
              <Text
                as="p"
                role="alert"
                sx={{ px: 3, color: 'danger.fg', fontSize: 1 }}
              >
                {listProblem}
              </Text>
            ) : !sites ? (
              <Text as="p" sx={{ px: 3, color: 'fg.muted', fontSize: 1 }}>
                {READY_WORDS.loading}
              </Text>
            ) : rows.length === 0 ? (
              <Text as="p" sx={{ px: 3, color: 'fg.muted', fontSize: 1 }}>
                {READY_WORDS.noSiteSaid}
              </Text>
            ) : (
              <ActionList
                aria-label={READY_WORDS.yourSites}
                selectionVariant="single"
              >
                {rows.map(row => (
                  <ActionList.Item
                    key={row.site.uid}
                    selected={
                      picked?.place === 'datalayer' &&
                      picked.siteUid === row.site.uid
                    }
                    onSelect={() => pickSite(row.site.uid)}
                    data-site-row={row.site.uid}
                  >
                    {row.site.domain || row.site.url}
                    <ActionList.Description variant="block">
                      {row.said}
                    </ActionList.Description>
                  </ActionList.Item>
                ))}
              </ActionList>
            )}
            {localAudits.length > 0 ? (
              <>
                <Heading
                  as="h3"
                  sx={{ fontSize: 0, color: 'fg.muted', px: 3, pt: 3, m: 0 }}
                >
                  {READY_WORDS.onThisMachine}
                </Heading>
                <Text sx={{ px: 3, fontSize: 0, color: 'fg.muted' }}>
                  {READY_WORDS.onThisMachineSaid}
                </Text>
                <ActionList
                  aria-label={READY_WORDS.onThisMachine}
                  selectionVariant="single"
                >
                  {localAudits.map(one => (
                    <ActionList.Item
                      key={one.uid}
                      selected={
                        picked?.place === 'local' && picked.uid === one.uid
                      }
                      onSelect={() =>
                        setPicked({ place: 'local', uid: one.uid })
                      }
                      data-local-audit-row={one.uid}
                    >
                      {one.domain || one.url}
                      <ActionList.Description variant="block">
                        {auditSaid(one)}
                      </ActionList.Description>
                    </ActionList.Item>
                  ))}
                </ActionList>
              </>
            ) : null}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0, overflow: 'auto', minHeight: 0 }}>
            <Box sx={{ p: 4, maxWidth: 860 }}>
              {picked ? (
                detail(true)
              ) : (
                <EmptyState
                  icon={HistoryIcon}
                  title={READY_WORDS.pickSite}
                  says={READY_WORDS.pickSiteSaid}
                />
              )}
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  );
};

export default AgentReady;
