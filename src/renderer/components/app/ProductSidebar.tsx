/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The sidebar of the product in front, as on the web: the product's name
 * and what it is for, its sections (the one shown marked, Approvals with
 * the count of what waits), then what it keeps on datalayer.ai as links
 * that open the browser. Home lists every product's sections under the
 * product's name; Spaces also lists what is open in its editor: the
 * notebooks, documents, decks and spreadsheets of the cloud spaces and
 * the files of this machine (one with unsaved changes marked), each
 * closed from its row.
 *
 * @module renderer/components/app/ProductSidebar
 */

import React from 'react';
import { CounterLabel, Heading, NavList, Text } from '@primer/react';
import { Box } from '@datalayer/primer-addons';
import {
  BookIcon,
  FileIcon,
  LinkExternalIcon,
  XIcon,
} from '@primer/octicons-react';
import {
  ACCOUNT_PLACES,
  APPROVALS_PLACE,
  documentPlace,
  filePlace,
  notebookPlace,
  spaceFilePlace,
  type NavSection,
  type PlaceId,
  PRODUCT_KEYS,
  type ProductKey,
  productOf,
  SECTIONS,
  WEB_LINKS,
  webUrlOf,
} from '../../../shared/navigation';
import type { FileKind } from '../../../shared/files';
import { SPACE_FILE_FACTS, type SpaceFile } from '../../../shared/spaceFiles';
import { FILE_ICONS, PRODUCT_ICONS, sectionIcon } from '../../navigation/icons';
import { useProductInks } from '../../navigation/ring';

/** An artifact of a cloud space open in its editor. */
export interface OpenArtifact {
  id: string;
  name: string;
  description?: string;
}

/** A file of this machine open in the app. */
export interface OpenFileRow extends OpenArtifact {
  kind: FileKind;
  /** It holds changes that are not saved. */
  unsaved: boolean;
}

/** Props for {@link ProductSidebar}. */
export interface ProductSidebarProps {
  product: ProductKey;
  place: PlaceId;
  onPlace: (place: PlaceId) => void;
  /** How many calls wait for an approval; shown beside Approvals. */
  waiting: number;
  /** The landing's origin; the web links are left out until it is known. */
  landing: string;
  openNotebooks: OpenArtifact[];
  openDocuments: OpenArtifact[];
  /** The decks and spreadsheets of the cloud spaces open in the app. */
  openSpaceFiles: SpaceFile[];
  /** The files of this machine open in the app. */
  openFiles: OpenFileRow[];
  onNotebookClose: (id: string) => void;
  onDocumentClose: (id: string) => void;
  /** Asks a space's deck or spreadsheet to close: its page asks first over unsaved changes. */
  onSpaceFileClose: (file: SpaceFile) => void;
  onFileClose: (id: string) => void;
}

/** The sidebar's width. */
export const SIDEBAR_WIDTH = 232;

const ProductSidebar: React.FC<ProductSidebarProps> = ({
  product,
  place,
  onPlace,
  waiting,
  landing,
  openNotebooks,
  openDocuments,
  openSpaceFiles,
  openFiles,
  onNotebookClose,
  onDocumentClose,
  onSpaceFileClose,
  onFileClose,
}) => {
  const facts = productOf(product);
  const inks = useProductInks();
  const ProductIcon = PRODUCT_ICONS[product];

  const item = (section: NavSection) => {
    const SectionIcon = sectionIcon(section.place);
    return (
      <NavList.Item
        key={section.place}
        href="#"
        aria-current={place === section.place ? 'page' : undefined}
        title={section.purpose}
        data-place={section.place}
        onClick={event => {
          event.preventDefault();
          onPlace(section.place);
        }}
      >
        <NavList.LeadingVisual>
          <SectionIcon />
        </NavList.LeadingVisual>
        {section.label}
        {section.place === APPROVALS_PLACE && waiting > 0 ? (
          <NavList.TrailingVisual>
            <CounterLabel
              scheme="primary"
              aria-label={`${waiting} waiting for you`}
            >
              {waiting}
            </CounterLabel>
          </NavList.TrailingVisual>
        ) : null}
      </NavList.Item>
    );
  };

  const artifact = (
    one: OpenArtifact,
    at: PlaceId,
    ArtifactIcon: typeof BookIcon,
    onClose: (id: string) => void
  ) => (
    <NavList.Item
      key={at}
      href="#"
      aria-current={place === at ? 'page' : undefined}
      title={one.description}
      data-place={at}
      onClick={event => {
        event.preventDefault();
        onPlace(at);
      }}
    >
      <NavList.LeadingVisual>
        <ArtifactIcon />
      </NavList.LeadingVisual>
      {one.name}
      <NavList.TrailingAction
        label={`Close ${one.name}`}
        icon={XIcon}
        onClick={(event: React.MouseEvent) => {
          event.preventDefault();
          event.stopPropagation();
          onClose(one.id);
        }}
      />
    </NavList.Item>
  );

  const links = WEB_LINKS[product];
  const opened =
    openNotebooks.length +
      openDocuments.length +
      openSpaceFiles.length +
      openFiles.length >
    0;
  // A product on the ring is said in its step's colour; Home and Spaces plainly.
  const ink =
    product === 'home' || product === 'spaces' ? 'fg.muted' : inks[product];

  return (
    <Box
      as="nav"
      aria-label={facts.label}
      data-testid="product-sidebar"
      sx={{
        width: SIDEBAR_WIDTH,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        borderRight: '1px solid',
        borderColor: 'border.default',
        bg: 'canvas.inset',
      }}
    >
      <Box sx={{ px: 3, pt: 3, pb: 2 }}>
        <Heading
          as="h1"
          data-product-title={product}
          sx={{
            fontSize: 2,
            m: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              color: ink,
            }}
          >
            <ProductIcon size={16} />
          </Box>
          {facts.label}
        </Heading>
        <Text
          as="p"
          sx={{ m: 0, mt: 1, fontSize: 0, color: 'fg.muted', lineHeight: 1.4 }}
        >
          {facts.says}
        </Text>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 2, pb: 2 }}>
        <NavList aria-label={`${facts.label} sections`}>
          {SECTIONS[product]
            .filter(section => !ACCOUNT_PLACES.includes(section.place))
            .map(item)}
          {product === 'home'
            ? PRODUCT_KEYS.filter(key => key !== 'home').map(key => (
                <NavList.Group key={key} title={productOf(key).label}>
                  {SECTIONS[key].map(item)}
                </NavList.Group>
              ))
            : null}
          {product === 'home' ? (
            <NavList.Group title="Your account">
              {SECTIONS.home
                .filter(section => ACCOUNT_PLACES.includes(section.place))
                .map(item)}
            </NavList.Group>
          ) : null}
          {product === 'spaces' && opened ? (
            <NavList.Group title="Open">
              {openNotebooks.map(one =>
                artifact(one, notebookPlace(one.id), BookIcon, onNotebookClose)
              )}
              {openDocuments.map(one =>
                artifact(one, documentPlace(one.id), FileIcon, onDocumentClose)
              )}
              {openSpaceFiles.map(one =>
                artifact(
                  { id: one.uid, name: one.name, description: one.description },
                  spaceFilePlace(one.kind, one.uid),
                  FILE_ICONS[SPACE_FILE_FACTS[one.kind].editor],
                  () => onSpaceFileClose(one)
                )
              )}
              {openFiles.map(one =>
                artifact(
                  one.unsaved ? { ...one, name: `${one.name} •` } : one,
                  filePlace(one.id),
                  FILE_ICONS[one.kind],
                  onFileClose
                )
              )}
            </NavList.Group>
          ) : null}
          {landing && links.length > 0 ? (
            <NavList.Group title="On datalayer.ai">
              {links.map(link => (
                <NavList.Item
                  key={link.key}
                  href={webUrlOf(landing, link.path)}
                  data-web-link={link.key}
                  onClick={event => {
                    event.preventDefault();
                    window.electronAPI?.openExternal(
                      webUrlOf(landing, link.path)
                    );
                  }}
                >
                  {link.label}
                  <NavList.TrailingVisual>
                    <LinkExternalIcon />
                  </NavList.TrailingVisual>
                </NavList.Item>
              ))}
            </NavList.Group>
          ) : null}
        </NavList>
      </Box>
    </Box>
  );
};

export default ProductSidebar;
