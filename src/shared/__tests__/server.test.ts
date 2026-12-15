/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the desktop adds to Agent Server's client: the origin a website is
 * added by, what a level may say of an action, the levels a permission is
 * written at, and where the web keeps the rest.
 */

import { describe, expect, it } from 'vitest';
import {
  DECISION_CHOICES,
  serverWebUrl,
  SHIELD_LEVELS,
  siteOriginOf,
  TRAFFIC_DAYS,
} from '../server';

describe('the web', () => {
  it('keeps the rest of Agent Server, by section', () => {
    expect(serverWebUrl('https://datalayer.ai/')).toBe(
      'https://datalayer.ai/agent-server'
    );
    expect(serverWebUrl('https://datalayer.ai/', 'activity')).toBe(
      'https://datalayer.ai/agent-server/activity'
    );
  });
});

describe('what the renderer may ask', () => {
  it('is 30 days of traffic, a decision the Shield makes, at a level it has', () => {
    expect(TRAFFIC_DAYS).toBe(30);
    expect(DECISION_CHOICES).toEqual(['allow', 'ask', 'deny', 'inherit']);
    expect(SHIELD_LEVELS).toEqual(['personal', 'team', 'organization']);
  });
});

describe('the websites', () => {
  it('are added by an https origin, a bare domain read as https', () => {
    expect(siteOriginOf(' Example.com ')).toBe('https://example.com');
    expect(siteOriginOf('https://example.com/shop')).toBe(
      'https://example.com'
    );
    for (const given of ['', 'http://example.com', 'localhost', 'a b.com']) {
      expect(() => siteOriginOf(given), given).toThrow(
        'A website is added by its address'
      );
    }
  });
});
