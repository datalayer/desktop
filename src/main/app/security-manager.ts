/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Security configuration and Content Security Policy management.
 * Handles CSP headers, security policies, and production security features.
 *
 * @module main/app/security-manager
 */

import { session } from 'electron';
import { shouldUseProductionSecurity } from './environment';
import {
  contentSecurityPolicy,
  LOOPBACK_REQUEST_FILTER,
  loopbackAdmitted,
} from './content-security';
import { appChatConnectSources } from '../services/app-chat';
import { localRuntimes } from '../services/local-runtime';

/**
 * Set up Content Security Policy headers for the application.
 * Production mode uses stricter CSP policies.
 */
export function setupContentSecurityPolicy(): void {
  if (shouldUseProductionSecurity()) {
    // Production CSP - stricter: the Datalayer domains and the configured
    // services' validated origins (what the chats of applications reach),
    // and loopback, which the request filter below narrows.
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [
            contentSecurityPolicy(appChatConnectSources()),
          ],
        },
      });
    });
    // On loopback, the app's pages reach each running local runtime's http
    // and ws origin and nothing else: judged request by request, since a
    // runtime starts after the page's policy is fixed.
    session.defaultSession.webRequest.onBeforeRequest(
      LOOPBACK_REQUEST_FILTER,
      (details, callback) => {
        callback({
          cancel: !loopbackAdmitted(
            details.url,
            details.webContents?.getURL(),
            localRuntimes.connectSources()
          ),
        });
      }
    );
  }
}

/**
 * Security configuration object with CSP policies.
 */
export const SECURITY_POLICIES = {
  PRODUCTION_CSP: {
    defaultSrc: "'self'",
    scriptSrc: "'self' 'unsafe-eval'",
    styleSrc: "'self' 'unsafe-inline'",
    imgSrc: "'self' data: https:",
    connectSrc:
      "'self' https://core1.datalayer.run https://*.datalayer.io wss://*.datalayer.run",
    fontSrc: "'self' data:",
  },
  ALLOWED_PROTOCOLS: ['https:', 'wss:'],
  BLOCKED_SHORTCUTS: [
    { ctrl: true, shift: true, key: 'i' }, // DevTools
    { ctrl: true, shift: true, key: 'c' }, // DevTools
    { ctrl: true, shift: true, key: 'j' }, // DevTools
    { key: 'F12' }, // DevTools
  ],
} as const;
