/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What the page of a file (`pages/FileEditor`) and the editor of its kind
 * agree on: the file's text in, the text to write out when a save is asked,
 * and whether it holds changes that are not saved.
 *
 * @module renderer/components/files/types
 */

/** What the page gives the editor of a file. */
export interface FileBodyProps {
  /** The file's text, as it was last read from disk. */
  text: string;
  /** The file's identity for the editor: the same while the file is open, also once *Save as…* moved it. */
  fileKey: string;
  /** The file's name without its extension. */
  stem: string;
  /** The folder the file is in, for a file of this machine: where a local kernel starts. */
  folder?: string;
  /**
   * Writes the file's new text where the page says (the file, or the place
   * *Save as…* picked). Rejects with the sentence to show when it was not
   * written.
   */
  write: (text: string) => Promise<void>;
  /** Told when the editor comes to hold unsaved changes, and when it holds none. */
  onDirty: (dirty: boolean) => void;
}

/** What the page asks of the editor of a file. */
export interface FileBodyHandle {
  /**
   * Saves what the editor holds through `write`. Answers whether it was
   * written: false when the editor refused it (a deck with errors) or the
   * write did. Once written, `onDirty` has been told what the editor holds
   * now before the answer is given: nothing unsaved, or a change made while
   * the file was being written.
   */
  save: () => Promise<boolean>;
}
