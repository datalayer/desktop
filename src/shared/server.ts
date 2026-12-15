/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the desktop adds to Agent Server's client
 * (`@datalayer/agent-server/client`, which holds the routes, the shapes
 * and the readers of Agent Server on Datalayer): what the renderer may ask
 * of the main process across IPC — a website's origin, a permission's
 * change, a waiting call settled — and where the web keeps the rest.
 *
 * Pure: no Electron, no React, no network.
 *
 * @module shared/server
 */

import type {
  ShieldLevel,
  ToolDecisionChoice,
} from '@datalayer/agent-server/client';

/** The days of traffic the app reads. */
export const TRAFFIC_DAYS = 30;

/** Agent Server on the web, where pages, activity, the playground, sources and the keys are. */
export function serverWebUrl(origin: string, section = ''): string {
  return `${origin.replace(/\/+$/, '')}/agent-server${section ? `/${section}` : ''}`;
}

/**
 * The origin a website is added by: `https`, a host, nothing else. A bare
 * domain is read as `https://`.
 *
 * @param given - What the person typed.
 *
 * @returns The origin.
 *
 * @throws When it is no website's origin, in a sentence.
 */
export function siteOriginOf(given: string): string {
  const typed = given.trim().toLowerCase();
  try {
    const parsed = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//.test(typed) ? typed : `https://${typed}`
    );
    if (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port &&
      /^https:\/\/[a-z0-9.-]+\.[a-z0-9-]+$/.test(parsed.origin)
    ) {
      return parsed.origin;
    }
  } catch {
    // Said below.
  }
  throw new Error(
    `A website is added by its address, such as https://example.com, not ${JSON.stringify(given)}.`
  );
}

/** What a level may say of one action; `inherit` clears the level's word. */
export const DECISION_CHOICES: readonly ToolDecisionChoice[] = [
  'allow',
  'ask',
  'deny',
  'inherit',
];

/** The levels a permission is written at. */
export const SHIELD_LEVELS: readonly ShieldLevel[] = [
  'personal',
  'team',
  'organization',
];

/** One action allowed, asked about or denied at one level; `inherit` clears it. */
export interface PermissionChange {
  level: ShieldLevel;
  subject: string;
  tool: string;
  decision: ToolDecisionChoice;
}

/** A waiting call settled. */
export interface HoldResolution {
  id: string;
  outcome: 'allow' | 'deny';
  note?: string;
}
