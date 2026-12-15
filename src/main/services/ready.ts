/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Agent Ready — the main process's side. The *Agent Ready* tab is the
 * app's own React page; what it reads of Datalayer is read here, with the
 * token this process holds, and handed over IPC: the person's websites, a
 * website added, an audit started, a website's past audits, one audit in
 * full (ai-agents, `/api/ai-agents/v1/ready/…`).
 *
 * What the desktop adds to the web: **an audit on this machine**. The same
 * engine runs as `agent ready audit <url> --json` with the `agent` the
 * local runtime uses (found the same way), needs no sign-in, and reads a
 * website from where the person sits. Its report is read into the same
 * shape as Datalayer's; it is held by the page, not stored.
 *
 * The shapes and the routes are `shared/ready.ts`'s; `ReadyDeps` takes the
 * token, the service, `fetch`, the `agent` found and the command runner so
 * the tests run without Electron, a network or a process.
 *
 * @module main/services/ready
 */

import { execFile } from 'child_process';
import { ipcMain } from 'electron';
import log from 'electron-log/main';
import type { AgentDetection } from '@datalayer/agent-runtimes/lib/portable/localRuntime';
import {
  IPC,
  readAuditAddress,
  readProductUid,
} from '../../shared/types/ipc.types';
import {
  auditSummariesOf,
  auditSummaryOf,
  localAuditArguments,
  localAuditOf,
  READY_INSTALL_COMMAND,
  READY_PATHS,
  type ReadyAudit,
  readyAuditOf,
  type ReadyAuditSummary,
  type ReadySite,
  readySiteOf,
  readySitesOf,
  readyUrl,
} from '../../shared/ready';
import { servicesOf } from './app-chat';
import { sdkBridge } from './datalayer-sdk-bridge';
import { localRuntimes } from './local-runtime';
import { signedCall, type SignedDeps } from './signed-fetch';

/** The sentence when nobody is signed in. */
export const READY_SIGNED_OUT =
  'Sign in to Datalayer to audit on Datalayer and save your audits; an audit on this machine needs no sign-in.';

/** How long an audit on this machine has. */
export const LOCAL_AUDIT_TIMEOUT_MS = 180_000;

/** What a command came to: its two outputs apart, so the report is read from the first alone. */
export interface CommandAnswer {
  ok: boolean;
  stdout: string;
  stderr: string;
}

/** What Agent Ready's calls need of the world. */
export interface ReadyDeps extends SignedDeps {
  /** The ai-agents base URL. */
  aiAgentsUrl: () => string;
  /** Finds `agent` on this machine and judges it. */
  agent: () => Promise<AgentDetection>;
  /** Runs a command to completion, with no shell. */
  run: (command: string, args: string[]) => Promise<CommandAnswer>;
  now: () => Date;
}

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {};

/**
 * Why an audit on this machine did not run, in a sentence.
 *
 * @param answer - What the command came to.
 *
 * @returns The sentence.
 */
export function localAuditRefusal(answer: CommandAnswer): string {
  const said = `${answer.stderr}\n${answer.stdout}`;
  if (/no such command/i.test(said)) {
    return `Agent Ready’s engine is not installed beside \`agent\` on this machine: install it in the same environment with \`${READY_INSTALL_COMMAND}\`.`;
  }
  const last = answer.stderr
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .pop();
  return last
    ? `The audit on this machine could not run: ${last}`
    : 'The audit on this machine could not run: its output is in the app’s log.';
}

/**
 * Agent Ready's calls, over the given world.
 *
 * @param deps - The token, the service, `fetch`, `agent`, the runner.
 *
 * @returns The calls.
 */
export function readyCalls(deps: ReadyDeps) {
  const call = signedCall(deps, READY_SIGNED_OUT);
  const at = (path: string): string => readyUrl(deps.aiAgentsUrl(), path);
  let made = 0;
  return {
    /** The person's websites, each with its newest audit. */
    async sites(): Promise<ReadySite[]> {
      return readySitesOf(
        await call(at(READY_PATHS.sites), 'Your websites could not be listed')
      );
    },
    /** A website added to the person's own. */
    async addSite(url: string): Promise<ReadySite> {
      const body = await call(
        at(READY_PATHS.sites),
        'The website could not be added',
        { method: 'POST', body: { url, role: 'own' } }
      );
      return readySiteOf(record(body).site);
    },
    /** An audit of a website started on Datalayer. */
    async startAudit(siteUid: string): Promise<ReadyAuditSummary> {
      const body = await call(
        at(READY_PATHS.siteAudits(siteUid)),
        'The audit could not be started',
        { method: 'POST' }
      );
      return auditSummaryOf(record(body).audit);
    },
    /** A website's audits, newest first. */
    async audits(siteUid: string): Promise<ReadyAuditSummary[]> {
      return auditSummariesOf(
        await call(
          at(READY_PATHS.audits(siteUid)),
          'The audits could not be listed'
        )
      );
    },
    /** One audit in full. */
    async audit(uid: string): Promise<ReadyAudit> {
      return readyAuditOf(
        await call(at(READY_PATHS.audit(uid)), 'The audit could not be read')
      );
    },
    /** An audit run on this machine by `agent ready audit`, no sign-in. */
    async localAudit(address: string): Promise<ReadyAudit> {
      const agent = await deps.agent();
      if (!agent.ok) {
        throw new Error(agent.sentence);
      }
      const started = deps.now();
      const answer = await deps.run(agent.path, localAuditArguments(address));
      if (!answer.ok) {
        throw new Error(localAuditRefusal(answer));
      }
      made += 1;
      return localAuditOf(
        answer.stdout,
        `local-${started.getTime()}-${made}`,
        started.toISOString()
      );
    },
  };
}

/**
 * Runs a command to completion with no shell, its two outputs apart.
 *
 * @param command - The executable.
 * @param args - Its arguments.
 *
 * @returns Whether it exited 0, and what it wrote.
 */
export function runApart(
  command: string,
  args: string[]
): Promise<CommandAnswer> {
  return new Promise(resolve => {
    execFile(
      command,
      args,
      {
        timeout: LOCAL_AUDIT_TIMEOUT_MS,
        env: { ...process.env, NO_COLOR: '1' },
        maxBuffer: 16 * 1024 * 1024,
      },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          stdout,
          stderr: error && !stderr.trim() ? error.message : stderr,
        });
      }
    );
  });
}

/** The app's calls: the SDK bridge's token, the configured service, the machine's `agent`. */
export const ready = readyCalls({
  token: () =>
    sdkBridge.isAuthenticated() ? sdkBridge.getConfig().token || null : null,
  aiAgentsUrl: () => servicesOf().aiAgentsUrl,
  fetch: (...args) => fetch(...args),
  agent: () => localRuntimes.detect(),
  run: runApart,
  now: () => new Date(),
});

/** Registers the `ready:*` handlers. */
export function registerReadyIpc(): void {
  const logged = <T>(what: string, work: () => Promise<T>): Promise<T> =>
    work().catch(error => {
      log.warn(`[Agent Ready] ${what}:`, {
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    });
  ipcMain.handle(IPC.readySites, () => logged('websites', () => ready.sites()));
  ipcMain.handle(IPC.readyAddSite, (_event, argument: unknown) => {
    const url = readAuditAddress(argument, IPC.readyAddSite);
    return logged('website added', () => ready.addSite(url));
  });
  ipcMain.handle(IPC.readyStartAudit, (_event, argument: unknown) => {
    const siteUid = readProductUid(argument, IPC.readyStartAudit, 'siteUid');
    return logged('audit started', () => ready.startAudit(siteUid));
  });
  ipcMain.handle(IPC.readyAudits, (_event, argument: unknown) => {
    const siteUid = readProductUid(argument, IPC.readyAudits, 'siteUid');
    return logged('audits', () => ready.audits(siteUid));
  });
  ipcMain.handle(IPC.readyAudit, (_event, argument: unknown) => {
    const uid = readProductUid(argument, IPC.readyAudit);
    return logged('audit', () => ready.audit(uid));
  });
  ipcMain.handle(IPC.readyLocalAudit, (_event, argument: unknown) => {
    const url = readAuditAddress(argument, IPC.readyLocalAudit);
    return logged('audit on this machine', () => ready.localAudit(url));
  });
}
