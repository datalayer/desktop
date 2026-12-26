/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Where a person is in the app: the five products in the switch's order,
 * each with its one shortcut and its sections; a place named
 * `<product>/<section>`; what is a place and what is not; the section a
 * product was left on, found again by the switch — unless it was a
 * notebook since closed; Spaces, its two sections, its open artifacts and
 * where it opens signed out.
 */

import { describe, expect, it } from 'vitest';
import {
  AGENT_PRODUCT_KEYS,
  APPROVALS_PLACE,
  CLOUD_SPACES_PLACE,
  documentPlace,
  filePlace,
  firstPlaceOf,
  HOME_PLACE,
  isPlace,
  LOCAL_FILES_PLACE,
  notebookPlace,
  type PlaceMemory,
  placeOfProduct,
  placeOfSpaces,
  PRODUCT_KEYS,
  productOf,
  productOfPlace,
  PRODUCTS,
  rememberPlace,
  RUNTIMES_PLACE,
  sectionAt,
  sectionOfArtifact,
  sectionOfPlace,
  SECTIONS,
  SESSIONS_PLACE,
  spaceFilePlace,
  WEB_LINKS,
  webUrlOf,
} from '../navigation';

describe('the products', () => {
  it('are Home, Agent Ready, Agent Studio, Agent Server and Spaces, one shortcut each', () => {
    expect(PRODUCTS.map(product => product.label)).toEqual([
      'Home',
      'Agent Ready',
      'Agent Studio',
      'Agent Server',
      'Spaces',
    ]);
    expect(PRODUCTS.map(product => product.accelerator)).toEqual([
      'CmdOrCtrl+1',
      'CmdOrCtrl+2',
      'CmdOrCtrl+3',
      'CmdOrCtrl+4',
      'CmdOrCtrl+5',
    ]);
  });

  it('list their sections in the sidebar’s order', () => {
    const labels = (key: (typeof PRODUCT_KEYS)[number]) =>
      SECTIONS[key].map(section => section.label);
    expect(labels('home')).toEqual(['Overview', 'Profile', 'Settings']);
    expect(labels('ready')).toEqual(['Audit', 'Past audits']);
    expect(labels('studio')).toEqual(['Your agents', 'Environments']);
    expect(labels('spaces')).toEqual(['Cloud spaces', 'This machine']);
    expect(labels('server')).toEqual([
      'Traffic',
      'Running agents',
      'Sessions',
      'Websites',
      'Actions',
      'Permissions',
      'Approvals',
    ]);
  });

  it('name every section’s place after its product, and say what it is for', () => {
    for (const key of PRODUCT_KEYS) {
      for (const section of SECTIONS[key]) {
        expect(productOfPlace(section.place)).toBe(key);
        expect(section.purpose.length).toBeGreaterThan(10);
      }
    }
  });

  it('never call an agent an application, nor a space’s artifacts items', () => {
    const words = PRODUCT_KEYS.flatMap(key => [
      ...SECTIONS[key].flatMap(section => [section.label, section.purpose]),
      ...WEB_LINKS[key].map(link => link.label),
    ])
      .concat(PRODUCTS.map(product => product.says))
      .join(' ');
    expect(words).not.toMatch(/application|\bitems?\b|\bkept\b|injection/i);
  });

  it('keep on the web what the app does not offer, each by its path', () => {
    expect(WEB_LINKS.ready.map(link => link.label)).toEqual([
      'Files',
      'Journeys',
      'Evaluations',
      'Compare',
      'Monitoring',
    ]);
    expect(WEB_LINKS.server.map(link => link.label)).toEqual([
      'Pages',
      'Activity',
      'Playground',
      'Sources',
      'API',
      'Connect',
    ]);
    expect(webUrlOf('https://datalayer.ai/', '/agent-ready/files')).toBe(
      'https://datalayer.ai/agent-ready/files'
    );
  });
});

describe('a place', () => {
  it('is its product and its section', () => {
    expect(productOfPlace('server/approvals')).toBe('server');
    expect(sectionOfPlace('server/approvals')).toBe('approvals');
    expect(sectionAt('server/approvals')?.label).toBe('Approvals');
    expect(HOME_PLACE).toBe('home/overview');
    expect(APPROVALS_PLACE).toBe('server/approvals');
    expect(firstPlaceOf('studio')).toBe('studio/agents');
  });

  it('is a listed section, or an artifact of Spaces open in its editor', () => {
    expect(isPlace('ready/past')).toBe(true);
    expect(isPlace(notebookPlace('nb1'))).toBe(true);
    expect(isPlace(documentPlace('d1'))).toBe(true);
    expect(notebookPlace('nb1')).toBe('spaces/notebook-nb1');
    expect(documentPlace('d1')).toBe('spaces/document-d1');
    expect(filePlace('f1')).toBe('spaces/file-f1');
    expect(isPlace(filePlace('f1'))).toBe(true);
    expect(spaceFilePlace('deck', 'k1')).toBe('spaces/deck-k1');
    expect(isPlace(spaceFilePlace('spreadsheet', 's1'))).toBe(true);
    expect(isPlace('studio/spaces')).toBe(false);
    expect(isPlace('studio/notebook-nb1')).toBe(false);
    expect(isPlace('studio/file-f1')).toBe(false);
    expect(isPlace('home/file-f1')).toBe(false);
    expect(sectionAt(notebookPlace('nb1'))).toBeUndefined();
    expect(isPlace('server/nowhere')).toBe(false);
    expect(isPlace('ready/notebook-nb1')).toBe(false);
    expect(isPlace('sessions')).toBe(false);
    expect(isPlace(undefined)).toBe(false);
  });
});

describe('the switch', () => {
  it('opens a product on its first section the first time', () => {
    expect(placeOfProduct({}, 'server')).toBe('server/traffic');
  });

  it('takes the person back to the section they left a product on', () => {
    let memory = rememberPlace({}, 'server/approvals');
    memory = rememberPlace(memory, 'studio/environments');
    memory = rememberPlace(memory, LOCAL_FILES_PLACE);
    memory = rememberPlace(memory, 'ready/past');
    expect(placeOfProduct(memory, 'server')).toBe('server/approvals');
    expect(placeOfProduct(memory, 'studio')).toBe('studio/environments');
    expect(placeOfProduct(memory, 'spaces')).toBe('spaces/local');
    expect(placeOfProduct(memory, 'ready')).toBe('ready/past');
  });

  it('holds Sessions and the running agents under Agent Server, and nowhere under Agent Studio', () => {
    expect(SESSIONS_PLACE).toBe('server/sessions');
    expect(RUNTIMES_PLACE).toBe('server/runtimes');
    expect(isPlace('server/sessions')).toBe(true);
    expect(isPlace('server/runtimes')).toBe(true);
    expect(isPlace('studio/sessions')).toBe(false);
    expect(isPlace('studio/runtimes')).toBe(false);
    let memory = rememberPlace({}, SESSIONS_PLACE);
    expect(placeOfProduct(memory, 'server')).toBe('server/sessions');
    memory = rememberPlace(memory, RUNTIMES_PLACE);
    expect(placeOfProduct(memory, 'server')).toBe('server/runtimes');
  });

  it('opens a product on its first section when the place remembered is one the app no longer has', () => {
    // What a memory written before the sections moved would name.
    const memory = {
      studio: 'studio/sessions',
      server: 'studio/runtimes',
      ready: 'ready/nowhere',
    } as PlaceMemory;
    expect(placeOfProduct(memory, 'studio')).toBe('studio/agents');
    expect(placeOfProduct(memory, 'server')).toBe('server/traffic');
    expect(placeOfProduct(memory, 'ready')).toBe('ready/audit');
  });

  it('keeps Home on its overview after Profile or Settings: they are reached from the avatar', () => {
    let memory = rememberPlace({}, 'home/profile');
    memory = rememberPlace(memory, 'home/settings');
    expect(memory).toEqual({});
    expect(placeOfProduct(memory, 'home')).toBe('home/overview');
    expect(isPlace('home/profile')).toBe(true);
    expect(isPlace('home/settings')).toBe(true);
    expect(sectionAt('home/settings')?.label).toBe('Settings');
  });

  it('forgets a notebook closed since', () => {
    const memory = rememberPlace({}, notebookPlace('nb1'));
    expect(placeOfProduct(memory, 'spaces', () => true)).toBe(
      'spaces/notebook-nb1'
    );
    expect(placeOfProduct(memory, 'spaces', () => false)).toBe('spaces/cloud');
  });
});

describe('Spaces', () => {
  it('is the fifth product, after Agent Server, on ⌘5', () => {
    expect(PRODUCT_KEYS).toEqual([
      'home',
      'ready',
      'studio',
      'server',
      'spaces',
    ]);
    expect(productOf('spaces').label).toBe('Spaces');
    expect(productOf('spaces').accelerator).toBe('CmdOrCtrl+5');
    expect(AGENT_PRODUCT_KEYS).toEqual(['ready', 'studio', 'server']);
    expect(CLOUD_SPACES_PLACE).toBe('spaces/cloud');
    expect(LOCAL_FILES_PLACE).toBe('spaces/local');
    expect(firstPlaceOf('spaces')).toBe(CLOUD_SPACES_PLACE);
  });

  it('leads an open artifact back to its section: a file to This machine, a space’s to Cloud spaces', () => {
    expect(sectionOfArtifact(filePlace('f1'))).toBe(LOCAL_FILES_PLACE);
    expect(sectionOfArtifact(notebookPlace('nb1'))).toBe(CLOUD_SPACES_PLACE);
    expect(sectionOfArtifact(documentPlace('d1'))).toBe(CLOUD_SPACES_PLACE);
    expect(sectionOfArtifact(spaceFilePlace('deck', 'k1'))).toBe(
      CLOUD_SPACES_PLACE
    );
    expect(sectionOfArtifact(LOCAL_FILES_PLACE)).toBeUndefined();
    expect(sectionOfArtifact('server/approvals')).toBeUndefined();
  });

  it('opens where it was left when signed in, on Cloud spaces the first time', () => {
    expect(placeOfSpaces({}, true)).toBe(CLOUD_SPACES_PLACE);
    expect(placeOfSpaces(rememberPlace({}, LOCAL_FILES_PLACE), true)).toBe(
      LOCAL_FILES_PLACE
    );
    expect(placeOfSpaces(rememberPlace({}, notebookPlace('nb1')), true)).toBe(
      notebookPlace('nb1')
    );
  });

  it('opens on This machine signed out, or on a file of this machine left in front', () => {
    expect(placeOfSpaces({}, false)).toBe(LOCAL_FILES_PLACE);
    expect(placeOfSpaces(rememberPlace({}, CLOUD_SPACES_PLACE), false)).toBe(
      LOCAL_FILES_PLACE
    );
    expect(placeOfSpaces(rememberPlace({}, notebookPlace('nb1')), false)).toBe(
      LOCAL_FILES_PLACE
    );
    const file = rememberPlace({}, filePlace('f1'));
    expect(placeOfSpaces(file, false)).toBe(filePlace('f1'));
    expect(placeOfSpaces(file, false, () => false)).toBe(LOCAL_FILES_PLACE);
  });
});
