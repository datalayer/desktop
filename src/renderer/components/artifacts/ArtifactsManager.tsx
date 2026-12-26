/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The list of artifacts Spaces shows on both its sides, the cloud spaces
 * and this machine: documents, notebooks, decks and spreadsheets grouped by
 * kind (one kind alone when filtered on), each with its kind's mark, its
 * name, where it is and when it last changed when that is known. A click
 * anywhere on a row opens its artifact; a kind with nothing yet offers to
 * create one.
 *
 * The actions are the same on both sides, under the same words: *New* (one
 * of the four kinds), *Open*, *Rename*, the side's own way of deleting
 * (*Delete* from a space, *Move to the trash* on this machine) and
 * *Refresh*. A side adds what is its own beside the title (the space
 * picked, *Open a file…*) and on each row (a copy to the other side, a
 * file shown in its folder).
 *
 * The component holds the filter and nothing else: what is listed and what
 * each action does are the side's.
 *
 * @module renderer/components/artifacts/ArtifactsManager
 */

import React, { useState } from 'react';
import {
  ActionList,
  ActionMenu,
  CounterLabel,
  Heading,
  IconButton,
  Link,
  SegmentedControl,
  Spinner,
  Text,
} from '@primer/react';
import { Box, Notice } from '@datalayer/primer-addons';
import {
  AlertIcon,
  type Icon,
  PencilIcon,
  PlusIcon,
  SyncIcon,
  TrashIcon,
} from '@primer/octicons-react';
import {
  type Artifact,
  ARTIFACT_FACTS,
  ARTIFACT_KINDS,
  type ArtifactFilter,
  type ArtifactKind,
  ARTIFACTS_WORDS,
  changedSaid,
  groupArtifacts,
} from '../../../shared/artifacts';
import { FILE_ICONS } from '../../navigation/icons';

/** An action a side adds to each row. */
export interface ArtifactAction {
  key: string;
  label: string;
  icon: Icon;
  run: (artifact: Artifact) => void;
  /** Whether the action is offered for an artifact; for every one when absent. */
  offered?: (artifact: Artifact) => boolean;
}

/** Props for {@link ArtifactsManager}. */
export interface ArtifactsManagerProps {
  /** The side listed: names the list for the tests and the styles. */
  side: 'cloud' | 'local';
  title: string;
  /** One line under the title. */
  says?: string;
  /** The artifacts; null while they are read the first time. */
  artifacts: readonly Artifact[] | null;
  /** They are being read again. */
  refreshing?: boolean;
  /** Why something was refused; `''` for nothing. */
  problem?: string;
  /** What was done, said once; `''` for nothing. */
  done?: string;
  /** What the side adds beside the title. */
  tools?: React.ReactNode;
  /** Whether a new artifact can be created now (a space is picked). */
  canCreate?: boolean;
  onNew: (kind: ArtifactKind) => void;
  onOpen: (artifact: Artifact) => void;
  onRename: (artifact: Artifact) => void;
  /** The side's word for deleting. */
  deleteLabel: string;
  onDelete: (artifact: Artifact) => void;
  onRefresh: () => void;
  /** The side's own actions on a row, between *Rename* and the delete. */
  more?: readonly ArtifactAction[];
  /** The moment the changes are said against. */
  now?: Date;
}

const FILTERS: readonly ArtifactFilter[] = ['all', ...ARTIFACT_KINDS];

const filterLabel = (filter: ArtifactFilter): string =>
  filter === 'all' ? ARTIFACTS_WORDS.all : ARTIFACT_FACTS[filter].plural;

const ArtifactsManager: React.FC<ArtifactsManagerProps> = ({
  side,
  title,
  says,
  artifacts,
  refreshing = false,
  problem = '',
  done = '',
  tools,
  canCreate = true,
  onNew,
  onOpen,
  onRename,
  deleteLabel,
  onDelete,
  onRefresh,
  more = [],
  now,
}) => {
  const [filter, setFilter] = useState<ArtifactFilter>('all');
  const at = now ?? new Date();

  return (
    <Box
      as="section"
      aria-label={title}
      data-testid={`artifacts-${side}`}
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        p: 3,
        gap: 3,
      }}
    >
      <Box
        sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}
      >
        <Box sx={{ flex: 1, minWidth: 200 }}>
          <Heading as="h2" sx={{ fontSize: 3, m: 0 }}>
            {title}
          </Heading>
          {says ? (
            <Text sx={{ fontSize: 1, color: 'fg.muted' }}>{says}</Text>
          ) : null}
        </Box>
        {tools}
        <ActionMenu>
          <ActionMenu.Button
            size="small"
            variant="primary"
            leadingVisual={PlusIcon}
            disabled={!canCreate}
          >
            New
          </ActionMenu.Button>
          <ActionMenu.Overlay width="auto">
            <ActionList>
              {ARTIFACT_KINDS.map(kind => {
                const KindIcon = FILE_ICONS[ARTIFACT_FACTS[kind].file];
                return (
                  <ActionList.Item
                    key={kind}
                    data-new-artifact={kind}
                    onSelect={() => onNew(kind)}
                  >
                    <ActionList.LeadingVisual>
                      <KindIcon />
                    </ActionList.LeadingVisual>
                    {ARTIFACT_FACTS[kind].create}
                  </ActionList.Item>
                );
              })}
            </ActionList>
          </ActionMenu.Overlay>
        </ActionMenu>
        <IconButton
          icon={SyncIcon}
          aria-label={ARTIFACTS_WORDS.refresh}
          title={ARTIFACTS_WORDS.refresh}
          size="small"
          disabled={refreshing}
          onClick={onRefresh}
        />
      </Box>

      <SegmentedControl
        aria-label={ARTIFACTS_WORDS.filter}
        size="small"
        onChange={index => setFilter(FILTERS[index])}
      >
        {FILTERS.map(one => (
          <SegmentedControl.Button
            key={one}
            selected={filter === one}
            data-artifact-filter={one}
          >
            {filterLabel(one)}
          </SegmentedControl.Button>
        ))}
      </SegmentedControl>

      {problem ? (
        <Notice
          tone="danger"
          icon={AlertIcon}
          data-testid={`artifacts-${side}-problem`}
        >
          {problem}
        </Notice>
      ) : null}
      {done ? (
        <Notice
          key={done}
          tone="success"
          role="status"
          data-testid={`artifacts-${side}-done`}
        >
          {done}
        </Notice>
      ) : null}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          pr: 1,
        }}
      >
        {artifacts === null ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, p: 2 }}>
            <Spinner size="small" />
            <Text sx={{ color: 'fg.muted' }}>{ARTIFACTS_WORDS.reading}</Text>
          </Box>
        ) : (
          groupArtifacts(artifacts, filter).map(group => {
            const facts = ARTIFACT_FACTS[group.kind];
            const KindIcon = FILE_ICONS[facts.file];
            const empty = group.artifacts.length === 0;
            return (
              <Box
                key={group.kind}
                as="section"
                aria-label={facts.plural}
                data-artifact-group={group.kind}
                sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 2,
                    px: 2,
                    pb: 1,
                    borderBottom: '1px solid',
                    borderColor: 'border.muted',
                  }}
                >
                  <Heading
                    as="h3"
                    sx={{
                      fontSize: 0,
                      m: 0,
                      color: 'fg.muted',
                      fontWeight: 600,
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                    }}
                  >
                    {facts.plural}
                  </Heading>
                  <CounterLabel>{group.artifacts.length}</CounterLabel>
                </Box>
                {empty ? (
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 2,
                      px: 2,
                      py: 2,
                      color: 'fg.muted',
                    }}
                  >
                    <KindIcon size={16} />
                    <Text sx={{ fontSize: 1 }}>
                      {ARTIFACTS_WORDS.none(group.kind)}
                    </Text>
                    {canCreate ? (
                      <Link
                        as="button"
                        type="button"
                        data-new-artifact-inline={group.kind}
                        onClick={() => onNew(group.kind)}
                        sx={{ fontSize: 1 }}
                      >
                        {facts.create}
                      </Link>
                    ) : null}
                  </Box>
                ) : (
                  <Box as="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                    {group.artifacts.map(artifact => {
                      const changed = changedSaid(artifact.changedAt, at);
                      return (
                        <Box
                          as="li"
                          key={artifact.id}
                          data-artifact={artifact.id}
                          data-artifact-kind={artifact.kind}
                          sx={{
                            // The whole row opens the artifact: its name's
                            // button is stretched over it, the row's other
                            // buttons sit above.
                            position: 'relative',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 3,
                            px: 2,
                            py: 2,
                            borderRadius: 2,
                            cursor: 'pointer',
                            transition: 'background-color 80ms ease',
                            '& [data-artifact-actions]': { opacity: 0.45 },
                            '&:hover, &:focus-within': {
                              bg: 'canvas.subtle',
                              '& [data-artifact-actions]': { opacity: 1 },
                              '& [data-artifact-mark]': {
                                color: 'accent.fg',
                                borderColor: 'accent.muted',
                              },
                            },
                          }}
                        >
                          <Box
                            data-artifact-mark
                            sx={{
                              flexShrink: 0,
                              width: 32,
                              height: 32,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: 2,
                              border: '1px solid',
                              borderColor: 'border.default',
                              bg: 'canvas.default',
                              color: 'fg.muted',
                            }}
                          >
                            <KindIcon size={16} aria-label={facts.label} />
                          </Box>
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Link
                              as="button"
                              type="button"
                              title={`${ARTIFACTS_WORDS.open} ${artifact.name}`}
                              onClick={() => onOpen(artifact)}
                              sx={{
                                display: 'block',
                                maxWidth: '100%',
                                textAlign: 'left',
                                fontWeight: 'semibold',
                                color: 'fg.default',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                '&:hover': { textDecoration: 'none' },
                                '&::after': {
                                  content: '""',
                                  position: 'absolute',
                                  inset: 0,
                                  borderRadius: 2,
                                },
                              }}
                            >
                              {artifact.name}
                            </Link>
                            <Text
                              title={artifact.where}
                              data-artifact-where
                              sx={{
                                display: 'block',
                                fontSize: 0,
                                color: 'fg.muted',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {[artifact.where, changed]
                                .filter(Boolean)
                                .join(' · ')}
                            </Text>
                          </Box>
                          <Box
                            data-artifact-actions
                            sx={{
                              position: 'relative',
                              zIndex: 1,
                              display: 'flex',
                              alignItems: 'center',
                              gap: 1,
                              transition: 'opacity 80ms ease',
                            }}
                          >
                            <IconButton
                              icon={PencilIcon}
                              aria-label={`${ARTIFACTS_WORDS.rename}: ${artifact.name}`}
                              title={ARTIFACTS_WORDS.rename}
                              size="small"
                              variant="invisible"
                              onClick={() => onRename(artifact)}
                            />
                            {more
                              .filter(
                                action => action.offered?.(artifact) ?? true
                              )
                              .map(action => (
                                <IconButton
                                  key={action.key}
                                  icon={action.icon}
                                  aria-label={`${action.label}: ${artifact.name}`}
                                  title={action.label}
                                  size="small"
                                  variant="invisible"
                                  onClick={() => action.run(artifact)}
                                />
                              ))}
                            <IconButton
                              icon={TrashIcon}
                              aria-label={`${deleteLabel}: ${artifact.name}`}
                              title={deleteLabel}
                              size="small"
                              variant="invisible"
                              onClick={() => onDelete(artifact)}
                              sx={{ '&:hover': { color: 'danger.fg' } }}
                            />
                          </Box>
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Box>
            );
          })
        )}
      </Box>
    </Box>
  );
};

export default ArtifactsManager;
