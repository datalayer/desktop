/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Where a person is in the app, the same as on the web: a **product** —
 * Home, Agent Ready, Agent Studio, Agent Server, Spaces — picked in the
 * header's switch, and one of its **sections**, picked in its sidebar. A
 * place is named `<product>/<section>` (`server/approvals`). Spaces holds
 * the artifacts — documents, notebooks, decks and spreadsheets — of the
 * account's cloud spaces (`spaces/cloud`) and of this machine
 * (`spaces/local`); an artifact open in its editor is a place of Spaces
 * too: a notebook, a document, a deck or a spreadsheet of a space
 * (`spaces/notebook-<id>`, `spaces/document-<id>`, `spaces/deck-<id>`,
 * `spaces/spreadsheet-<id>`) and a file of this machine
 * (`spaces/file-<id>`).
 *
 * Switching products takes the person back to the section they left that
 * product on, not to its first one: a glance sideways, not a fresh start.
 * What stays on the web for a product is listed under its sections as
 * links.
 *
 * Pure: no Electron, no React. Read by the main process (the menu, the
 * tray, a notification's click) and the renderer (the header, the sidebar,
 * the command palette).
 *
 * @module shared/navigation
 */

/** The products, in the order of the header's switch. */
export const PRODUCT_KEYS = [
  'home',
  'ready',
  'studio',
  'server',
  'spaces',
] as const;

/** One of the products. */
export type ProductKey = (typeof PRODUCT_KEYS)[number];

/** The products an agent goes through: the three steps of the ring, in its order. */
export const AGENT_PRODUCT_KEYS = ['ready', 'studio', 'server'] as const;

/** One of the three products of the ring. */
export type AgentProductKey = (typeof AGENT_PRODUCT_KEYS)[number];

/** A place: `<product>/<section>`. */
export type PlaceId = `${ProductKey}/${string}`;

/** A product as the switch, the menu and the palette name it. */
export interface Product {
  key: ProductKey;
  label: string;
  /** One line: what it does for the person. */
  says: string;
  /** Its one shortcut. */
  accelerator: string;
}

/** The products: Home, the three in the order a business meets them, then Spaces. */
export const PRODUCTS: readonly Product[] = [
  {
    key: 'home',
    label: 'Home',
    says: 'Agent Ready, Agent Studio and Agent Server, summed up.',
    accelerator: 'CmdOrCtrl+1',
  },
  {
    key: 'ready',
    label: 'Agent Ready',
    says: 'See how AI agents find, read and use your website, and what to fix first.',
    accelerator: 'CmdOrCtrl+2',
  },
  {
    key: 'studio',
    label: 'Agent Studio',
    says: 'Build your agents: their definition, their chat and their deployments.',
    accelerator: 'CmdOrCtrl+3',
  },
  {
    key: 'server',
    label: 'Agent Server',
    says: 'Your agents in service, behind their Shield: what runs, what is said to them and what they may do.',
    accelerator: 'CmdOrCtrl+4',
  },
  {
    key: 'spaces',
    label: 'Spaces',
    says: 'Your documents, notebooks, decks, spreadsheets and boards: in your cloud spaces and on this machine.',
    accelerator: 'CmdOrCtrl+5',
  },
];

/** A product by its key. */
export const productOf = (key: ProductKey): Product =>
  PRODUCTS.find(product => product.key === key) as Product;

/** A section of a product, as its sidebar lists it. */
export interface NavSection {
  place: PlaceId;
  label: string;
  /** One line: what the section is for. */
  purpose: string;
}

/** What stays on the web for a product: a link under its sections. */
export interface WebLink {
  key: string;
  label: string;
  /** Its path on datalayer.ai. */
  path: string;
}

/** Each product's sections, in its sidebar's order; the first is where it opens. */
export const SECTIONS: Record<ProductKey, readonly NavSection[]> = {
  home: [
    {
      place: 'home/overview',
      label: 'Overview',
      purpose:
        'Your score, the steps to an agent in service, and your traffic.',
    },
    {
      place: 'home/profile',
      label: 'Profile',
      purpose: 'Who is signed in: your name, your account and your teams.',
    },
    {
      place: 'home/settings',
      label: 'Settings',
      purpose:
        'How the app looks, what it tells you, and what it keeps on this machine.',
    },
  ],
  ready: [
    {
      place: 'ready/audit',
      label: 'Audit',
      purpose:
        'Measure a website: its score, its four layers and what to fix first.',
    },
    {
      place: 'ready/past',
      label: 'Past audits',
      purpose: 'Your websites and every audit of each, to read again.',
    },
  ],
  studio: [
    {
      place: 'studio/agents',
      label: 'Your agents',
      purpose: 'Each agent’s spec, its chat, its sessions and its deployments.',
    },
    {
      place: 'studio/environments',
      label: 'Environments',
      purpose: 'The environments an agent or a notebook runs in.',
    },
  ],
  server: [
    {
      place: 'server/traffic',
      label: 'Traffic',
      purpose: 'What reached your published agents.',
    },
    {
      place: 'server/runtimes',
      label: 'Running agents',
      purpose: 'The agents running now: created, watched and terminated.',
    },
    {
      place: 'server/sessions',
      label: 'Sessions',
      purpose:
        'Your sessions on Datalayer and on this machine, and their chat.',
    },
    {
      place: 'server/websites',
      label: 'Websites',
      purpose:
        'The websites an Agent Server serves for you, each proven by a record of its domain.',
    },
    {
      place: 'server/actions',
      label: 'Actions',
      purpose:
        'Every action an agent reaches, and whether it runs, waits for a person or is refused.',
    },
    {
      place: 'server/permissions',
      label: 'Permissions',
      purpose: 'Your own rules, read top to bottom.',
    },
    {
      place: 'server/approvals',
      label: 'Approvals',
      purpose: 'The calls that wait for you to say yes or no.',
    },
  ],
  spaces: [
    {
      place: 'spaces/cloud',
      label: 'Cloud spaces',
      purpose:
        'The spaces of your account and the documents, notebooks, decks, spreadsheets and boards they hold.',
    },
    {
      place: 'spaces/local',
      label: 'This machine',
      purpose:
        'The documents, notebooks, decks, spreadsheets and boards that are files of this machine.',
    },
  ],
};

/** What each product keeps on the web, listed under its sections. */
export const WEB_LINKS: Record<ProductKey, readonly WebLink[]> = {
  home: [],
  ready: [
    { key: 'files', label: 'Files', path: '/agent-ready/files' },
    { key: 'journeys', label: 'Journeys', path: '/agent-ready/journeys' },
    {
      key: 'evaluations',
      label: 'Evaluations',
      path: '/agent-ready/evaluations',
    },
    { key: 'compare', label: 'Compare', path: '/agent-ready/compare' },
    { key: 'monitoring', label: 'Monitoring', path: '/agent-ready/monitoring' },
  ],
  studio: [{ key: 'new-agent', label: 'New agent', path: '/studio' }],
  server: [
    { key: 'pages', label: 'Pages', path: '/agent-server/pages' },
    { key: 'activity', label: 'Activity', path: '/agent-server/activity' },
    {
      key: 'playground',
      label: 'Playground',
      path: '/agent-server/playground',
    },
    { key: 'sources', label: 'Sources', path: '/agent-server/connections' },
    { key: 'api', label: 'API', path: '/agent-server/api' },
    { key: 'connect', label: 'Connect', path: '/agent-server/connect' },
  ],
  spaces: [],
};

/** Where the app opens after sign-in. */
export const HOME_PLACE: PlaceId = 'home/overview';

/** Who is signed in: where the avatar's *Profile* goes. */
export const PROFILE_PLACE: PlaceId = 'home/profile';

/** What the app keeps on this machine: where the avatar's *Settings* goes. */
export const SETTINGS_PLACE: PlaceId = 'home/settings';

/** The places of the person's account, listed under Home. */
export const ACCOUNT_PLACES: readonly PlaceId[] = [
  PROFILE_PLACE,
  SETTINGS_PLACE,
];

/** The Sessions of Agent Server: where a session is shown. */
export const SESSIONS_PLACE: PlaceId = 'server/sessions';

/** The running agents of Agent Server. */
export const RUNTIMES_PLACE: PlaceId = 'server/runtimes';

/** The Approvals of Agent Server: where a notification and the tray open. */
export const APPROVALS_PLACE: PlaceId = 'server/approvals';

/** Spaces' cloud side: the spaces of the signed-in account. */
export const CLOUD_SPACES_PLACE: PlaceId = 'spaces/cloud';

/** Spaces' local side: the files of this machine. */
export const LOCAL_FILES_PLACE: PlaceId = 'spaces/local';

/** The place of an open notebook of a space. */
export const notebookPlace = (id: string): PlaceId => `spaces/notebook-${id}`;

/** The place of an open document of a space. */
export const documentPlace = (id: string): PlaceId => `spaces/document-${id}`;

/** The place of an open deck, spreadsheet or board of a space. */
export const spaceFilePlace = (
  kind: 'deck' | 'spreadsheet' | 'board',
  id: string
): PlaceId => `spaces/${kind}-${id}`;

/** The place of an open file of this machine: a deck, a spreadsheet, a board, a document, a notebook. */
export const filePlace = (id: string): PlaceId => `spaces/file-${id}`;

/** What an open artifact's place is named with, by what it is. */
const ARTIFACT_PLACE =
  /^spaces\/(notebook|document|deck|spreadsheet|board|file)-[^/]+$/;

/**
 * The section of Spaces an open artifact belongs to, where its *Back*
 * leads: This machine for a file, Cloud spaces for an artifact of a space.
 *
 * @param place - A place.
 *
 * @returns The section; undefined when the place is no open artifact.
 */
export function sectionOfArtifact(place: PlaceId): PlaceId | undefined {
  const found = ARTIFACT_PLACE.exec(place);
  if (!found) {
    return undefined;
  }
  return found[1] === 'file' ? LOCAL_FILES_PLACE : CLOUD_SPACES_PLACE;
}

/** The product a place is in. */
export function productOfPlace(place: PlaceId): ProductKey {
  return place.slice(0, place.indexOf('/')) as ProductKey;
}

/** The section of a place: what follows its product. */
export function sectionOfPlace(place: PlaceId): string {
  return place.slice(place.indexOf('/') + 1);
}

/** The first section of a product: where it opens the first time. */
export const firstPlaceOf = (product: ProductKey): PlaceId =>
  SECTIONS[product][0].place;

/**
 * Whether a string names a place the app has: a listed section, or an
 * artifact of Spaces open in its editor.
 *
 * @param value - What was sent (a menu action, a notification's target).
 *
 * @returns Whether it is a place.
 */
export function isPlace(value: unknown): value is PlaceId {
  if (typeof value !== 'string') {
    return false;
  }
  return (
    PRODUCT_KEYS.some(product =>
      SECTIONS[product].some(section => section.place === value)
    ) || ARTIFACT_PLACE.test(value)
  );
}

/** The section of a place, as its sidebar lists it; none for an open artifact. */
export function sectionAt(place: PlaceId): NavSection | undefined {
  return SECTIONS[productOfPlace(place)].find(
    section => section.place === place
  );
}

/** The place last left in each product. */
export type PlaceMemory = Partial<Record<ProductKey, PlaceId>>;

/**
 * The memory after the person went to a place.
 *
 * @param memory - The places remembered.
 * @param place - Where the person is now.
 *
 * @returns The memory, with this place for its product.
 */
export function rememberPlace(
  memory: PlaceMemory,
  place: PlaceId
): PlaceMemory {
  // Profile and Settings are reached from the avatar, not left open under
  // Home: the switch's *Home* keeps going to the overview.
  if (ACCOUNT_PLACES.includes(place)) {
    return memory;
  }
  return { ...memory, [productOfPlace(place)]: place };
}

/**
 * Where the switch takes the person for a product: the place they left it
 * on while it still exists, else its first section.
 *
 * @param memory - The places remembered.
 * @param product - The product picked.
 * @param exists - Whether a remembered place is still there (a closed notebook is not).
 *
 * @returns The place.
 */
export function placeOfProduct(
  memory: PlaceMemory,
  product: ProductKey,
  exists: (place: PlaceId) => boolean = () => true
): PlaceId {
  const left = memory[product];
  // A place the app no longer has (a section that moved to another
  // product, a closed notebook) is not gone to: the product opens on its
  // first section.
  return left &&
    isPlace(left) &&
    productOfPlace(left) === product &&
    exists(left)
    ? left
    : firstPlaceOf(product);
}

/**
 * Where the switch takes the person for Spaces: as any product, but never
 * to Cloud spaces with nobody signed in — the files of this machine need
 * no account, so Spaces opens on them.
 *
 * @param memory - The places remembered.
 * @param signedIn - Whether somebody is signed in.
 * @param exists - Whether a remembered place is still there.
 *
 * @returns The place.
 */
export function placeOfSpaces(
  memory: PlaceMemory,
  signedIn: boolean,
  exists: (place: PlaceId) => boolean = () => true
): PlaceId {
  const place = placeOfProduct(memory, 'spaces', exists);
  if (signedIn) {
    return place;
  }
  return sectionOfArtifact(place) === LOCAL_FILES_PLACE
    ? place
    : LOCAL_FILES_PLACE;
}

/** A product's web page, or one of its links', on the landing. */
export function webUrlOf(origin: string, path: string): string {
  return `${origin.replace(/\/+$/, '')}${path}`;
}
