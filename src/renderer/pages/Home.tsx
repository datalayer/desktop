/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Home, as on the web: first what waits for the person, their agents and
 * sessions, each row paused, resumed, opened or removed there, and the
 * way to a new document, notebook, spreadsheet or deck on this machine
 * (`components/home/AgentsAndSessions`); then the files of this
 * machine opened last, each opened from there, and the way to all of them
 * in Spaces (`components/home/RecentFiles`). Below them the ring of the
 * three products around the agent, each step opening its product, the
 * score of their website today beside the score with Agent Server, the
 * steps to an agent in service (the next one with its button), and the
 * traffic of their published agents.
 *
 * Every figure is read through the main process (`ready:*`, `server:*`,
 * `apps:*`), each on its own: one that is refused leaves its part saying
 * so, never the page blank. Read again each time Home comes to the front.
 *
 * @module renderer/pages/Home
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Button, Heading, IconButton, Link, Text } from '@primer/react';
import { Box, Card } from '@datalayer/primer-addons';
import {
  AlertIcon,
  ArrowRightIcon,
  CheckCircleFillIcon,
  CircleIcon,
  DashIcon,
  SyncIcon,
} from '@primer/octicons-react';
import type { Intent } from '../../shared/commands';
import type { FileKind } from '../../shared/files';
import {
  APPROVALS_PLACE,
  type PlaceId,
  AGENT_PRODUCT_KEYS,
  productOf,
  type ProductKey,
  sectionAt,
  HOME_PLACE,
} from '../../shared/navigation';
import type { ServerTraffic } from '@datalayer/agent-server/client';
import AgentsAndSessions from '../components/home/AgentsAndSessions';
import NewArtifactButton from '../components/home/NewArtifactButton';
import AgentsRing from '../components/products/AgentsRing';
import PageHeader from '../components/products/PageHeader';
import TrafficBars from '../components/products/TrafficBars';
import { useAccountReads } from '../hooks/useAccountReads';
import { PRODUCT_ICONS } from '../navigation/icons';
import { useProductInks } from '../navigation/ring';
import { quiet, trafficFactsOf } from './agentServerPage';
import {
  HOME_RING,
  HOME_WORDS,
  type HomeRead,
  homeMeasuring,
  homeScoreOf,
  nextStepOf,
  productLinesOf,
  setupFactsOf,
  setupSaid,
  type SetupState,
  setupStepsOf,
} from './homePage';

/** Props for {@link Home}. */
export interface HomeProps {
  isAuthenticated: boolean;
  /** Whether Home is in front: it reads again each time it comes there. */
  active: boolean;
  /** How many calls wait for an approval; undefined before it is known. */
  waiting: number | undefined;
  /** Takes the person to a place, with what the page there is asked. */
  onPlace: (place: PlaceId, intent?: Intent) => void;
  /** Opens a product where the person left it. */
  onProduct: (product: ProductKey) => void;
  /** The files of this machine opened last (`components/home/RecentFiles`), under the agents and sessions. */
  files: React.ReactNode;
  /** Creates a file of this machine of this kind: the Sessions row's *New document*. */
  onNewFile: (kind: FileKind) => void;
}

const STATE_ICONS: Record<
  SetupState,
  { icon: React.ElementType; color: string; said: string }
> = {
  done: { icon: CheckCircleFillIcon, color: 'success.fg', said: 'Done' },
  todo: { icon: CircleIcon, color: 'fg.muted', said: 'To do' },
  unknown: { icon: DashIcon, color: 'fg.subtle', said: 'Not checked' },
};

/** The ring's width on Home: wide enough for the verbs under its steps. */
const RING_WIDTH = 320;

const cardTitle = { fontSize: 1, m: 0, color: 'fg.muted', fontWeight: 600 };

const Figure: React.FC<{
  label: string;
  value: React.ReactNode;
  tone?: string;
  note?: string;
}> = ({ label, value, tone, note }) => (
  <Box>
    <Text sx={{ display: 'block', fontSize: 0, color: 'fg.muted' }}>
      {label}
    </Text>
    <Text
      sx={{
        display: 'block',
        fontSize: 7,
        fontWeight: 'bold',
        lineHeight: 1.1,
        color: tone ?? 'fg.default',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {value}
    </Text>
    {note ? <Text sx={{ fontSize: 0, color: 'fg.muted' }}>{note}</Text> : null}
  </Box>
);

const Home: React.FC<HomeProps> = ({
  isAuthenticated,
  active,
  waiting,
  onPlace,
  onProduct,
  files,
  onNewFile,
}) => {
  const inks = useProductInks();
  const [read, setRead] = useState<HomeRead>({});
  const [traffic, setTraffic] = useState<ServerTraffic | undefined>();
  const [reading, setReading] = useState(false);

  const begin = useAccountReads(isAuthenticated);
  const refresh = useCallback(async () => {
    const api = window.desktopAPI;
    const current = begin();
    setReading(true);
    // Each on its own: a refusal leaves its own part unread.
    const [sites, deployments, serverSites, reached] = await Promise.allSettled(
      [
        api.ready.sites(),
        api.apps.deployments(),
        api.server.sites(),
        api.server.traffic(),
      ]
    );
    // Signed out meanwhile: the answers are of the account before.
    if (!current()) {
      return;
    }
    setRead({
      sites: sites.status === 'fulfilled' ? sites.value : undefined,
      deployments:
        deployments.status === 'fulfilled' ? deployments.value : undefined,
      serverSites:
        serverSites.status === 'fulfilled' ? serverSites.value : undefined,
    });
    setTraffic(reached.status === 'fulfilled' ? reached.value : undefined);
    setReading(false);
  }, [begin]);

  useEffect(() => {
    if (!isAuthenticated) {
      setRead({});
      setTraffic(undefined);
      setReading(false);
      return;
    }
    if (active) {
      void refresh();
    }
  }, [isAuthenticated, active, refresh]);

  const here = sectionAt(HOME_PLACE);
  const score = read.sites ? homeScoreOf(read.sites) : null;
  const steps = setupStepsOf(setupFactsOf(read));
  const next = nextStepOf(steps);
  const lines = productLinesOf(read, traffic, waiting);
  const unread = (known: unknown): string =>
    known !== undefined ? '' : reading ? HOME_WORDS.reading : HOME_WORDS.unread;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
      }}
      data-testid="home-page"
    >
      <PageHeader title="Home" purpose={here?.purpose ?? ''}>
        {/* A new artifact, among the page's actions, out of the sessions' card. */}
        <NewArtifactButton onNew={onNewFile} />
        <IconButton
          icon={SyncIcon}
          aria-label={HOME_WORDS.refresh}
          size="small"
          variant="invisible"
          disabled={!isAuthenticated || reading}
          onClick={() => void refresh()}
        />
      </PageHeader>
      <Box sx={{ flex: 1, overflow: 'auto', minHeight: 0 }}>
        <Box sx={{ p: 4, maxWidth: 1080, display: 'grid', gap: 4 }}>
          {waiting ? (
            <Card
              border
              shadow="none"
              variant="attention"
              flexDirection="row"
              role="status"
              data-testid="home-waiting"
              sx={{ alignItems: 'center', gap: 3, px: 3, py: 2 }}
            >
              <Box sx={{ color: 'attention.fg', display: 'flex' }}>
                <AlertIcon size={16} />
              </Box>
              <Text sx={{ flex: 1, fontWeight: 'semibold' }}>
                {HOME_WORDS.waiting(waiting)}
              </Text>
              <Button size="small" onClick={() => onPlace(APPROVALS_PLACE)}>
                {HOME_WORDS.openApprovals}
              </Button>
            </Card>
          ) : null}

          <AgentsAndSessions
            isAuthenticated={isAuthenticated}
            active={active}
            onPlace={onPlace}
          />

          {files}

          {/* The three products around the agent, after what is running: as on the web's home. */}
          <Card
            as="section"
            border
            shadow="none"
            flexDirection="row"
            aria-label={HOME_RING.title}
            data-testid="home-ring"
            sx={{
              p: 4,
              gap: 5,
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            <Box sx={{ width: RING_WIDTH, maxWidth: '100%', flexShrink: 0 }}>
              <AgentsRing
                width={RING_WIDTH}
                animated
                title={HOME_RING.title}
                onProduct={onProduct}
              />
            </Box>
            <Box
              as="ol"
              sx={{
                listStyle: 'none',
                m: 0,
                p: 0,
                display: 'grid',
                gap: 3,
                flex: '1 1 260px',
                maxWidth: 420,
              }}
            >
              {HOME_RING.steps.map(step => (
                <Box
                  as="li"
                  key={step.product}
                  data-ring-step={step.product}
                  sx={{
                    pl: 3,
                    borderLeft: '3px solid',
                    borderColor: inks[step.product],
                  }}
                >
                  <Link
                    as="button"
                    type="button"
                    onClick={() => onProduct(step.product)}
                    sx={{ fontWeight: 'semibold', color: 'fg.default' }}
                  >
                    {`${step.word} · ${productOf(step.product).label}`}
                  </Link>
                  <Text
                    sx={{ display: 'block', fontSize: 1, color: 'fg.muted' }}
                  >
                    {step.says}
                  </Text>
                </Box>
              ))}
              <Text as="li" sx={{ pl: 3, fontSize: 1, color: 'fg.muted' }}>
                {HOME_RING.back}
              </Text>
            </Box>
          </Card>

          <Box
            sx={{
              display: 'grid',
              gap: 4,
              gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
              alignItems: 'stretch',
            }}
          >
            <Card
              as="section"
              border
              shadow="none"
              aria-label={HOME_WORDS.scoreTitle}
              data-testid="home-score"
              sx={{ p: 4, gap: 3 }}
            >
              <Heading as="h3" sx={cardTitle}>
                {HOME_WORDS.scoreTitle}
              </Heading>
              {score ? (
                <>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'flex-end',
                      gap: 4,
                      flexWrap: 'wrap',
                    }}
                  >
                    <Figure
                      label={HOME_WORDS.today}
                      value={score.score}
                      note={score.grade}
                    />
                    {score.withAgentServer !== null ? (
                      <>
                        <Box sx={{ color: 'fg.subtle', pb: 4 }}>
                          <ArrowRightIcon size={24} />
                        </Box>
                        <Figure
                          label={HOME_WORDS.withServer}
                          value={score.withAgentServer}
                          tone="success.fg"
                          note={`+${score.withAgentServer - score.score} points`}
                        />
                      </>
                    ) : null}
                  </Box>
                  <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                    {score.withAgentServer !== null
                      ? HOME_WORDS.withServerSaid
                      : HOME_WORDS.noGain}
                  </Text>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 2,
                      mt: 'auto',
                    }}
                  >
                    <Text sx={{ flex: 1, fontSize: 0, color: 'fg.muted' }}>
                      {HOME_WORDS.measuredOn(score.domain, score.day)}
                    </Text>
                    <Button size="small" onClick={() => onPlace('ready/past')}>
                      {HOME_WORDS.readAudit}
                    </Button>
                  </Box>
                </>
              ) : read.sites === undefined ? (
                <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                  {unread(read.sites)}
                </Text>
              ) : (
                <>
                  <Figure
                    label={HOME_WORDS.today}
                    value="—"
                    tone="fg.subtle"
                    note={
                      homeMeasuring(read.sites)
                        ? HOME_WORDS.measuring
                        : HOME_WORDS.notMeasured
                    }
                  />
                  <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                    {HOME_WORDS.notMeasuredSaid}
                  </Text>
                  <Box sx={{ mt: 'auto' }}>
                    <Button
                      variant="primary"
                      onClick={() => onPlace('ready/audit', 'audit-website')}
                    >
                      {HOME_WORDS.audit}
                    </Button>
                  </Box>
                </>
              )}
            </Card>

            <Card
              as="section"
              border
              shadow="none"
              aria-label={HOME_WORDS.setupTitle}
              data-testid="home-setup"
              sx={{ p: 4, gap: 3 }}
            >
              <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 2 }}>
                <Heading as="h3" sx={{ ...cardTitle, flex: 1 }}>
                  {HOME_WORDS.setupTitle}
                </Heading>
                <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                  {setupSaid(steps, reading)}
                </Text>
              </Box>
              <Box
                as="ol"
                sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 3 }}
              >
                {steps.map(step => {
                  const state = STATE_ICONS[step.state];
                  const StateIcon = state.icon;
                  return (
                    <Box
                      as="li"
                      key={step.key}
                      data-setup-step={step.key}
                      data-state={step.state}
                      sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}
                    >
                      <Box
                        sx={{ color: state.color, display: 'flex', pt: '2px' }}
                      >
                        <StateIcon size={16} aria-label={state.said} />
                      </Box>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Text
                          sx={{
                            display: 'block',
                            fontWeight: 'semibold',
                            color:
                              step.state === 'done' ? 'fg.muted' : 'fg.default',
                          }}
                        >
                          {step.name}
                        </Text>
                        <Text
                          sx={{
                            display: 'block',
                            fontSize: 0,
                            color: 'fg.muted',
                          }}
                        >
                          {step.says}
                        </Text>
                      </Box>
                      {step === next ? (
                        <Button
                          size="small"
                          variant="primary"
                          onClick={() => onPlace(step.place, step.intent)}
                        >
                          {step.act}
                        </Button>
                      ) : null}
                    </Box>
                  );
                })}
              </Box>
            </Card>
          </Box>

          <Card
            as="section"
            border
            shadow="none"
            aria-label={HOME_WORDS.trafficTitle}
            data-testid="home-traffic"
            sx={{ p: 4, gap: 3 }}
          >
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 2 }}>
              <Heading as="h3" sx={{ ...cardTitle, flex: 1 }}>
                {HOME_WORDS.trafficTitle}
              </Heading>
              <Button
                size="small"
                variant="invisible"
                trailingVisual={ArrowRightIcon}
                onClick={() => onPlace('server/traffic')}
              >
                {HOME_WORDS.openTraffic}
              </Button>
            </Box>
            {traffic ? (
              <>
                <Box sx={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {trafficFactsOf(traffic).map(fact => (
                    <Box key={fact.label}>
                      <Text
                        sx={{
                          display: 'block',
                          fontSize: 4,
                          fontWeight: 'bold',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {fact.value}
                      </Text>
                      <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                        {fact.label}
                      </Text>
                    </Box>
                  ))}
                </Box>
                {quiet(traffic) ? (
                  <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                    {HOME_WORDS.noTraffic}
                  </Text>
                ) : (
                  <TrafficBars traffic={traffic} height={56} />
                )}
                <Text sx={{ fontSize: 0, color: 'fg.muted' }}>
                  {HOME_WORDS.trafficSaid(traffic.days)}
                </Text>
              </>
            ) : (
              <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                {unread(traffic)}
              </Text>
            )}
          </Card>

          <Box as="section" aria-label={HOME_WORDS.productsTitle}>
            <Heading as="h3" sx={{ ...cardTitle, mb: 2 }}>
              {HOME_WORDS.productsTitle}
            </Heading>
            <Box
              sx={{
                display: 'grid',
                gap: 3,
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              }}
            >
              {AGENT_PRODUCT_KEYS.map(key => {
                const product = productOf(key);
                const ProductIcon = PRODUCT_ICONS[key];
                const line = lines[key];
                return (
                  <Card
                    key={product.key}
                    as="button"
                    type="button"
                    border
                    interactive
                    shadow="none"
                    hoverEffect="lift"
                    data-product-card={product.key}
                    onClick={() => onProduct(product.key)}
                    sx={{
                      p: 3,
                      gap: 2,
                      textAlign: 'left',
                      font: 'inherit',
                      color: 'fg.default',
                      borderTop: '3px solid',
                      borderTopColor: inks[key],
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <Box sx={{ color: inks[key], display: 'flex' }}>
                        <ProductIcon size={16} />
                      </Box>
                      <Text sx={{ flex: 1, fontWeight: 'semibold' }}>
                        {product.label}
                      </Text>
                      <Box sx={{ color: 'fg.subtle', display: 'flex' }}>
                        <ArrowRightIcon size={16} />
                      </Box>
                    </Box>
                    <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                      {product.says}
                    </Text>
                    {line ? (
                      <Text
                        sx={{ fontSize: 0, fontWeight: 'semibold' }}
                        data-product-line={product.key}
                      >
                        {line}
                      </Text>
                    ) : null}
                  </Card>
                );
              })}
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default Home;
