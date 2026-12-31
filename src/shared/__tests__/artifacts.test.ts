/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The artifacts of Spaces: the four kinds and their words, the kind of a
 * space's item and of a file, the list grouped by kind, and when one last
 * changed.
 */

import { describe, expect, it } from 'vitest';
import {
  type Artifact,
  ARTIFACT_FACTS,
  ARTIFACT_KINDS,
  artifactKindOfFile,
  artifactKindOfItem,
  ARTIFACTS_WORDS,
  changedSaid,
  groupArtifacts,
  spaceFileKindOfArtifact,
} from '../artifacts';
import { FILE_KINDS } from '../files';

describe('the kinds of artifact', () => {
  it('are documents, notebooks, decks, spreadsheets and boards, created with the same words on both sides', () => {
    expect(ARTIFACT_KINDS.map(kind => ARTIFACT_FACTS[kind].plural)).toEqual([
      'Documents',
      'Notebooks',
      'Spreadsheets',
      'Decks',
      'Boards',
    ]);
    expect(ARTIFACT_KINDS.map(kind => ARTIFACT_FACTS[kind].create)).toEqual([
      'New document',
      'New notebook',
      'New spreadsheet',
      'New deck',
      'New board',
    ]);
  });

  it('are each one kind of file of this machine, and every kind of file is one', () => {
    expect(ARTIFACT_KINDS.map(kind => ARTIFACT_FACTS[kind].file)).toEqual([
      'docs',
      'ipynb',
      'cells',
      'deck',
      'board',
    ]);
    expect(FILE_KINDS.map(artifactKindOfFile).sort()).toEqual(
      [...ARTIFACT_KINDS].sort()
    );
  });

  it('are read from a space item’s type; an item the app does not edit is none', () => {
    expect(artifactKindOfItem('notebook')).toBe('notebook');
    expect(artifactKindOfItem('Lexical')).toBe('document');
    expect(artifactKindOfItem('document')).toBe('document');
    expect(artifactKindOfItem('deck')).toBe('deck');
    expect(artifactKindOfItem('spreadsheet')).toBe('spreadsheet');
    expect(artifactKindOfItem('board')).toBe('board');
    expect(artifactKindOfItem('dataset')).toBeNull();
    expect(artifactKindOfItem(undefined)).toBeNull();
  });

  it('are space files for a deck, a spreadsheet and a board only', () => {
    expect(ARTIFACT_KINDS.map(spaceFileKindOfArtifact)).toEqual([
      null,
      null,
      'spreadsheet',
      'deck',
      'board',
    ]);
  });
});

const one = (kind: Artifact['kind'], name: string): Artifact => ({
  id: name,
  kind,
  name,
  where: 'Library',
});

describe('the list', () => {
  const artifacts = [
    one('deck', 'Roadmap'),
    one('document', 'Notes'),
    one('document', 'Agenda'),
    one('notebook', 'Analysis'),
  ];

  it('is grouped by kind in the kinds’ order, each group by name, an empty kind kept', () => {
    expect(
      groupArtifacts(artifacts).map(group => [
        group.kind,
        group.artifacts.map(artifact => artifact.name),
      ])
    ).toEqual([
      ['document', ['Agenda', 'Notes']],
      ['notebook', ['Analysis']],
      ['spreadsheet', []],
      ['deck', ['Roadmap']],
      ['board', []],
    ]);
  });

  it('is one group when a kind is filtered on', () => {
    expect(groupArtifacts(artifacts, 'deck')).toEqual([
      { kind: 'deck', artifacts: [one('deck', 'Roadmap')] },
    ]);
  });
});

describe('when an artifact last changed', () => {
  const now = new Date(2026, 5, 20, 15, 0, 0);

  it('is said in days, then by its day', () => {
    expect(changedSaid(new Date(2026, 5, 20, 9).toISOString(), now)).toBe(
      'Changed today'
    );
    expect(changedSaid(new Date(2026, 5, 19, 23).toISOString(), now)).toBe(
      'Changed yesterday'
    );
    expect(changedSaid(new Date(2026, 5, 15, 9).toISOString(), now)).toBe(
      'Changed 5 days ago'
    );
    expect(changedSaid(new Date(2025, 0, 2).toISOString(), now)).toMatch(
      /^Changed .*2025/
    );
  });

  it('is not said when it is not known', () => {
    expect(changedSaid(undefined, now)).toBe('');
    expect(changedSaid('not a date', now)).toBe('');
  });
});

describe('the words', () => {
  it('never say application, item or kept, and name a Document plainly', () => {
    const said = [
      ...Object.values(ARTIFACT_FACTS).flatMap(facts => [
        facts.label,
        facts.plural,
        facts.create,
      ]),
      ARTIFACTS_WORDS.cloud.signedOut,
      ARTIFACTS_WORDS.cloud.deleteSays('Notes', 'Library'),
      ARTIFACTS_WORDS.local.says,
      ARTIFACTS_WORDS.local.copySays('q4.deck'),
      ...ARTIFACT_KINDS.map(ARTIFACTS_WORDS.none),
    ].join(' ');
    expect(said).not.toMatch(
      /application|\bitems?\b|\bkept\b|Datalayer Document/i
    );
  });
});
