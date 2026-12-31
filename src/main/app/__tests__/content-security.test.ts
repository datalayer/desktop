/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

// @vitest-environment node

/**
 * The window's policy and its loopback rule: the policy admits loopback on
 * any port (a runtime starts after the page loaded), and a page of the app
 * reaches there a running runtime's origin and nothing else.
 */

import { describe, expect, it } from 'vitest';
import {
  contentSecurityPolicy,
  LOOPBACK_REQUEST_FILTER,
  loopbackAdmitted,
} from '../content-security';

const PAGE = 'file:///opt/app/resources/app.asar/dist/renderer/index.html';
const RUNTIMES = ['http://127.0.0.1:4411', 'ws://127.0.0.1:4411'];

describe('contentSecurityPolicy', () => {
  it('names the given sources and loopback on any port in connect-src', () => {
    const policy = contentSecurityPolicy([
      'https://*.datalayer.run',
      'wss://*.datalayer.run',
    ]);
    expect(policy).toContain(
      "connect-src 'self' https://*.datalayer.run wss://*.datalayer.run http://127.0.0.1:* ws://127.0.0.1:*; "
    );
    expect(policy.startsWith("default-src 'self'; ")).toBe(true);
    expect(policy).not.toContain('localhost');
  });

  it('names no runtime: nothing of it depends on what runs at load time', () => {
    expect(contentSecurityPolicy([])).not.toMatch(/127\.0\.0\.1:\d/);
  });
});

describe('loopbackAdmitted', () => {
  it('lets an app page reach a running runtime, http and ws', () => {
    expect(
      loopbackAdmitted(
        'http://127.0.0.1:4411/api/v1/configure/agents/default/spec',
        PAGE,
        RUNTIMES
      )
    ).toBe(true);
    expect(loopbackAdmitted('ws://127.0.0.1:4411/ws', PAGE, RUNTIMES)).toBe(
      true
    );
  });

  it('lets through a runtime started after the page loaded', () => {
    const url = 'http://127.0.0.1:5522/api/v1/runtime-agents';
    expect(loopbackAdmitted(url, PAGE, RUNTIMES)).toBe(false);
    expect(
      loopbackAdmitted(url, PAGE, [...RUNTIMES, 'http://127.0.0.1:5522'])
    ).toBe(true);
  });

  it('refuses an app page any other loopback port, and a stopped runtime', () => {
    expect(loopbackAdmitted('http://127.0.0.1:5432/', PAGE, RUNTIMES)).toBe(
      false
    );
    expect(loopbackAdmitted('http://127.0.0.1/', PAGE, RUNTIMES)).toBe(false);
    expect(loopbackAdmitted('ws://127.0.0.1:4412/ws', PAGE, RUNTIMES)).toBe(
      false
    );
    expect(loopbackAdmitted('http://127.0.0.1:4411/', PAGE, [])).toBe(false);
  });

  it('does not match a runtime by prefix or by another scheme', () => {
    expect(loopbackAdmitted('http://127.0.0.1:44110/', PAGE, RUNTIMES)).toBe(
      false
    );
    expect(
      loopbackAdmitted('http://127.0.0.1:4411@evil.example/', PAGE, RUNTIMES)
    ).toBe(true); // not loopback at all: the policy's connect-src judges it
    expect(
      loopbackAdmitted('ws://127.0.0.1:4411/', PAGE, ['http://127.0.0.1:4411'])
    ).toBe(false);
  });

  it('leaves what is off loopback to the policy', () => {
    expect(
      loopbackAdmitted('https://core1.datalayer.run/api', PAGE, RUNTIMES)
    ).toBe(true);
  });

  it('judges the app’s pages only: a sign-in or decks window is not one', () => {
    expect(
      loopbackAdmitted(
        'http://127.0.0.1:7000/login',
        'http://127.0.0.1:7000/',
        RUNTIMES
      )
    ).toBe(true);
    expect(
      loopbackAdmitted('http://127.0.0.1:7000/', undefined, RUNTIMES)
    ).toBe(true);
  });

  it('refuses an app page a loopback URL it cannot read', () => {
    expect(loopbackAdmitted('http://127.0.0.1:port/', PAGE, RUNTIMES)).toBe(
      false
    );
  });

  it('filters http and ws on 127.0.0.1, any port', () => {
    expect(LOOPBACK_REQUEST_FILTER.urls).toEqual([
      'http://127.0.0.1/*',
      'ws://127.0.0.1/*',
    ]);
  });
});
