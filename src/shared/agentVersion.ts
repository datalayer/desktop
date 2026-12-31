/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The oldest Agent Runtimes whose `agent` this app starts on this machine.
 *
 * Every session read here says its mode (team mode or session mode), and
 * an answer that says none is an error, never read as one mode or the
 * other: 1.14.32 is the first `agent` whose sessions say theirs. An older
 * one is refused when it is found, in the sentence that names the install
 * line, so its sessions are never listed as a failure nobody can act on.
 *
 * @module shared/agentVersion
 */

/** The first agent-runtimes whose sessions say their mode. */
export const DESKTOP_AGENT_MIN_VERSION = '1.14.32';
