/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Ready, native: the app's own React page, as Sessions and Agent
 * Studio are — no web page embedded. On the left an address to audit, the
 * person's websites (ai-agents', through the main process's `ready:*`) and
 * the audits run on this machine; on the right the audit picked: its
 * score, the score an Agent Server would bring, the four layers, the fixes
 * that come first, what each check found, and the website's past audits.
 *
 * An audit runs on Datalayer (signed in, saved with the website) or on this
 * machine (`agent ready audit`, no sign-in, held until the app closes).
 * What only the web has — journeys, evaluations, the drafted files, the
 * comparison, the weekly monitoring — is opened on datalayer.ai.
 *
 * @module renderer/pages/AgentReady
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { SyncIcon } from '@primer/octicons-react';
import type {
  ReadyAudit,
  ReadyAuditSummary,
  ReadyCheckStatus,
  ReadySite,
} from '../../shared/ready';
import { readyWebUrl } from '../../shared/ready';
import OpenOnWeb from '../components/apps/OpenOnWeb';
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
} from './agentReadyPage';

/** Props for {@link AgentReady}. */
export interface AgentReadyProps {
  isAuthenticated: boolean;
}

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
      {audit.verdict || audit.summary ? (
        <Text as="p" sx={{ m: 0, color: 'fg.muted' }}>
          {[audit.verdict, audit.summary].filter(Boolean).join(' · ')}
        </Text>
      ) : null}

      <Box as="section" aria-label={READY_WORDS.layers}>
        <Heading as="h3" sx={{ fontSize: 2, mb: 2 }}>
          {READY_WORDS.layers}
        </Heading>
        <Box sx={{ display: 'grid', gap: 2 }}>
          {layerRowsOf(audit).map(row => (
            <Box key={row.layer.key} data-layer-row={row.layer.key}>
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
          <Box key={row.layer.key} sx={{ mb: 3 }}>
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

const AgentReady: React.FC<AgentReadyProps> = ({ isAuthenticated }) => {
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

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      return;
    }
    try {
      setSites(await window.desktopAPI.ready.sites());
      setListProblem('');
    } catch (error) {
      setListProblem(message(error));
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void window.desktopAPI.shell.landing().then(setLanding, () => undefined);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setSites(null);
      setPast(null);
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
    setPicked({ place: 'datalayer', siteUid });
    setPast(null);
    setAuditUid(null);
    setAudit(null);
  };

  const auditOnDatalayer = async () => {
    setSaid('');
    setBusy('datalayer');
    try {
      const asked = auditAsked(sites ?? [], typed);
      const site =
        asked.site ?? (await window.desktopAPI.ready.addSite(asked.address));
      await window.desktopAPI.ready.startAudit(site.uid);
      await refresh();
      pickSite(site.uid);
      setTyped('');
    } catch (error) {
      setSaid(message(error));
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

  return (
    <Box
      sx={{ display: 'flex', height: '100%', minHeight: 0 }}
      data-testid="agent-ready-page"
    >
      <Box
        sx={{
          width: 340,
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          borderRight: '1px solid',
          borderColor: 'border.default',
          minHeight: 0,
        }}
      >
        <Box sx={{ p: 3, pb: 2, display: 'grid', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Heading as="h2" sx={{ fontSize: 2, m: 0, flex: 1 }}>
              {READY_WORDS.title}
            </Heading>
            <IconButton
              icon={SyncIcon}
              aria-label={READY_WORDS.refresh}
              size="small"
              variant="invisible"
              disabled={!isAuthenticated}
              onClick={() => void refresh()}
            />
          </Box>
          <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
            {READY_WORDS.promise}
          </Text>
          <TextInput
            block
            aria-label={READY_WORDS.address}
            placeholder={READY_WORDS.addressPlaceholder}
            value={typed}
            onChange={event => setTyped(event.target.value)}
          />
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Button
              size="small"
              variant="primary"
              disabled={!isAuthenticated || !typed.trim() || busy !== null}
              onClick={() => void auditOnDatalayer()}
            >
              {READY_WORDS.auditOnDatalayer}
            </Button>
            <Button
              size="small"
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
        <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
          <Heading as="h3" sx={{ fontSize: 1, px: 3, pt: 2, m: 0 }}>
            {READY_WORDS.yourSites}
          </Heading>
          {!isAuthenticated ? (
            <Text as="p" sx={{ px: 3, color: 'fg.muted', fontSize: 1 }}>
              {READY_WORDS.signedOut}
            </Text>
          ) : listProblem ? (
            <Text as="p" sx={{ px: 3, color: 'danger.fg', fontSize: 1 }}>
              {listProblem}
            </Text>
          ) : !sites ? (
            <Text as="p" sx={{ px: 3, color: 'fg.muted', fontSize: 1 }}>
              {READY_WORDS.loading}
            </Text>
          ) : rows.length === 0 ? (
            <Text as="p" sx={{ px: 3, color: 'fg.muted', fontSize: 1 }}>
              {READY_WORDS.noSite}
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
              <Heading as="h3" sx={{ fontSize: 1, px: 3, pt: 3, m: 0 }}>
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
                    onSelect={() => setPicked({ place: 'local', uid: one.uid })}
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
        {landing ? (
          <Box
            sx={{
              p: 3,
              borderTop: '1px solid',
              borderColor: 'border.default',
              display: 'grid',
              gap: 2,
            }}
          >
            <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
              {READY_WORDS.webSaid}
            </Text>
            <Box>
              <OpenOnWeb
                url={readyWebUrl(landing)}
                label={READY_WORDS.openOnWeb}
              />
            </Box>
          </Box>
        ) : null}
      </Box>

      <Box sx={{ flex: 1, minWidth: 0, overflow: 'auto', minHeight: 0 }}>
        {!picked ? (
          <Box sx={{ p: 4, maxWidth: 560 }}>
            <Heading as="h2" sx={{ fontSize: 3, mb: 1 }}>
              {READY_WORDS.pickOne}
            </Heading>
            <Text as="p" sx={{ color: 'fg.muted' }}>
              {READY_WORDS.pickOneSaid}
            </Text>
          </Box>
        ) : (
          <Box sx={{ p: 4, display: 'grid', gap: 3, maxWidth: 860 }}>
            <Heading as="h2" sx={{ fontSize: 3, m: 0 }}>
              {heading}
            </Heading>
            {picked.place === 'datalayer' &&
            pickedSite?.latest?.state === 'running' ? (
              <Text as="p" sx={{ m: 0, color: 'fg.muted' }}>
                {READY_WORDS.measuring}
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
            {picked.place === 'datalayer' ? (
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
        )}
      </Box>
    </Box>
  );
};

export default AgentReady;
