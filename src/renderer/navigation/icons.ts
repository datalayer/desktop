/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The marks of the products and of their sections, the same as on the web:
 * a house for Home, a gauge for Agent Ready, a sparkle for Agent Studio, a
 * server for Agent Server; Spaces has its own, with a cloud for the cloud
 * spaces and a desktop for this machine.
 *
 * @module renderer/navigation/icons
 */

import {
  AgentIcon,
  ChecklistIcon,
  CloudIcon,
  CommentDiscussionIcon,
  ContainerIcon,
  DeviceDesktopIcon,
  FileCodeIcon,
  FileIcon,
  FileMediaIcon,
  GearIcon,
  GlobeIcon,
  GraphIcon,
  HistoryIcon,
  HomeIcon,
  HourglassIcon,
  type Icon,
  MeterIcon,
  PersonIcon,
  PulseIcon,
  ServerIcon,
  ShieldCheckIcon,
  SpaceIcon,
  SparkleFillIcon,
  TableIcon,
  ZapIcon,
} from '@primer/octicons-react';
import type { FileKind } from '../../shared/files';
import type { PlaceId, ProductKey } from '../../shared/navigation';

/** Each product's mark. */
export const PRODUCT_ICONS: Record<ProductKey, Icon> = {
  home: HomeIcon,
  ready: MeterIcon,
  studio: SparkleFillIcon,
  server: ServerIcon,
  spaces: SpaceIcon,
};

/** The mark of each kind of file: slides, a grid, a page, code. */
export const FILE_ICONS: Record<FileKind, Icon> = {
  deck: FileMediaIcon,
  cells: TableIcon,
  docs: FileIcon,
  ipynb: FileCodeIcon,
};

const SECTION_ICONS: Record<string, Icon> = {
  'home/overview': HomeIcon,
  'home/profile': PersonIcon,
  'home/settings': GearIcon,
  'ready/audit': ChecklistIcon,
  'ready/past': HistoryIcon,
  'studio/agents': AgentIcon,
  'server/sessions': CommentDiscussionIcon,
  'server/runtimes': PulseIcon,
  'studio/environments': ContainerIcon,
  'server/traffic': GraphIcon,
  'server/websites': GlobeIcon,
  'server/actions': ZapIcon,
  'server/permissions': ShieldCheckIcon,
  'server/approvals': HourglassIcon,
  'spaces/cloud': CloudIcon,
  'spaces/local': DeviceDesktopIcon,
};

/** A section's mark; its product's for a place the sidebar does not list. */
export function sectionIcon(place: PlaceId): Icon {
  return (
    SECTION_ICONS[place] ??
    PRODUCT_ICONS[place.slice(0, place.indexOf('/')) as ProductKey]
  );
}
