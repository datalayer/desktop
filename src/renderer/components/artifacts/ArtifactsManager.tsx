/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The list of artifacts Spaces shows on both its sides, the cloud spaces
 * and this machine: documents, notebooks, decks and spreadsheets grouped by
 * kind (one kind alone when filtered on), each with its kind's mark, its
 * name, where it is and when it last changed when that is known.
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
  Heading,
  IconButton,
  Link,
  SegmentedControl,
  Spinner,
  Text,
} from '@primer/react';
import { Box, Card, Notice } from '@datalayer/primer-addons';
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
          gap: 3,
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
            return (
              <Card
                key={group.kind}
                as="section"
                border
                shadow="none"
                aria-label={facts.plural}
                data-artifact-group={group.kind}
                sx={{ p: 3, gap: 2 }}
              >
                <Heading
                  as="h3"
                  sx={{
                    fontSize: 1,
                    m: 0,
                    color: 'fg.muted',
                    fontWeight: 600,
                  }}
                >
                  {`${facts.plural} (${group.artifacts.length})`}
                </Heading>
                {group.artifacts.length === 0 ? (
                  <Text sx={{ fontSize: 1, color: 'fg.muted' }}>
                    {ARTIFACTS_WORDS.none(group.kind)}
                  </Text>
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
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            py: 1,
                          }}
                        >
                          <Box sx={{ color: 'fg.muted', display: 'flex' }}>
                            <KindIcon size={16} aria-label={facts.label} />
                          </Box>
                          <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Link
                              as="button"
                              type="button"
                              title={`${ARTIFACTS_WORDS.open} ${artifact.name}`}
                              onClick={() => onOpen(artifact)}
                              sx={{
                                fontWeight: 'semibold',
                                color: 'fg.default',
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
                          />
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Card>
            );
          })
        )}
      </Box>
    </Box>
  );
};

export default ArtifactsManager;
