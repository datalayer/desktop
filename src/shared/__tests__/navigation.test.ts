/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Where a person is in the app: the four products in the switch's order,
 * each with its one shortcut and its sections; a place named
 * `<product>/<section>`; what is a place and what is not; the section a
 * product was left on, found again by the switch — unless it was a
 * notebook since closed.
 */

import { describe, expect, it } from 'vitest';
import {
  APPROVALS_PLACE,
  documentPlace,
  filePlace,
  firstPlaceOf,
  HOME_PLACE,
  isPlace,
  notebookPlace,
  type PlaceMemory,
  placeOfProduct,
  PRODUCT_KEYS,
  productOfPlace,
  PRODUCTS,
  rememberPlace,
  RUNTIMES_PLACE,
  sectionAt,
  sectionOfPlace,
  SECTIONS,
  SESSIONS_PLACE,
  WEB_LINKS,
  webUrlOf,
} from '../navigation';

describe('the products', () => {
  it('are Home, Agent Ready, Agent Studio and Agent Server, one shortcut each', () => {
    expect(PRODUCTS.map(product => product.label)).toEqual([
      'Home',
      'Agent Ready',
      'Agent Studio',
      'Agent Server',
    ]);
    expect(PRODUCTS.map(product => product.accelerator)).toEqual([
      'CmdOrCtrl+1',
      'CmdOrCtrl+2',
      'CmdOrCtrl+3',
      'CmdOrCtrl+4',
    ]);
  });

  it('list their sections in the sidebar’s order', () => {
    const labels = (key: (typeof PRODUCT_KEYS)[number]) =>
      SECTIONS[key].map(section => section.label);
    expect(labels('home')).toEqual(['Overview', 'Profile', 'Settings']);
    expect(labels('ready')).toEqual(['Audit', 'Past audits']);
    expect(labels('studio')).toEqual(['Your agents', 'Spaces', 'Environments']);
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

  it('is a listed section, or an open notebook or document of Agent Studio', () => {
    expect(isPlace('ready/past')).toBe(true);
    expect(isPlace(notebookPlace('nb1'))).toBe(true);
    expect(isPlace(documentPlace('d1'))).toBe(true);
    expect(filePlace('f1')).toBe('studio/file-f1');
    expect(isPlace(filePlace('f1'))).toBe(true);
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
    memory = rememberPlace(memory, 'studio/spaces');
    memory = rememberPlace(memory, 'ready/past');
    expect(placeOfProduct(memory, 'server')).toBe('server/approvals');
    expect(placeOfProduct(memory, 'studio')).toBe('studio/spaces');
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
    expect(placeOfProduct(memory, 'studio', () => true)).toBe(
      'studio/notebook-nb1'
    );
    expect(placeOfProduct(memory, 'studio', () => false)).toBe('studio/agents');
  });
});
