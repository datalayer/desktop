/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the palette or the menu asks of a page once it shows: *Audit a
 * website…* and *Add a website…* put the caret in the page's address
 * field. Each asking is numbered, so asking twice is answered twice.
 *
 * @module renderer/navigation/intent
 */

import type { Intent } from '../../shared/commands';

/** One asking. */
export interface PageIntent {
  name: Intent;
  /** Which asking it is: a new number each time. */
  asked: number;
}
