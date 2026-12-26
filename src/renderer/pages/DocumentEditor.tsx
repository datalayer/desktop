/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A document of a space, edited with others: its code cells run where the
 * toolbar says (`hooks/useKernelSource`) — the live cloud runtime started
 * last by default, Pyodide in the app or this machine when picked. The
 * editor is rebuilt when the source changes.
 *
 * @module renderer/pages/DocumentEditor
 */

import React, { useEffect, useRef, useState } from 'react';
import { Box } from '@datalayer/primer-addons';
import { DocumentViewProps } from '../../shared/types';
import { LexicalEditor } from '../components/lexical/LexicalEditor';
import { KernelSourceNotice } from '../components/runtime/KernelSourceNotice';
import {
  LexicalCollaborationService,
  type LexicalCollaborationConfig,
} from '../services/lexicalCollaboration';
import { useSpaceKernelSource } from '../hooks/useKernelSource';

/**
 * The editor of a space's document.
 */
const DocumentEditor: React.FC<DocumentViewProps> = ({ selectedDocument }) => {
  const kernelSource = useSpaceKernelSource();
  const serviceManager = kernelSource.manager;
  const [collaborationConfig, setCollaborationConfig] =
    useState<LexicalCollaborationConfig | null>(null);

  // Setup collaboration, once for a document: renamed, it is the same one.
  const documentNow = useRef(selectedDocument);
  documentNow.current = selectedDocument;
  const documentId = selectedDocument?.id;
  useEffect(() => {
    const setup = async () => {
      const document = documentNow.current;
      if (!document) return;

      try {
        const collabService = LexicalCollaborationService.getInstance();
        // Setup collaboration with document (supports both DocumentData and LexicalJSON)
        const config = await collabService.setupCollaboration(document);
        setCollaborationConfig(config || null);
      } catch (err) {
        console.error('[DocumentEditor] Collaboration setup error:', err);
      }
    };

    setup();
  }, [documentId]);

  // The source is starting: the editor is drawn with its manager.
  if (!serviceManager) {
    return (
      <Box
        sx={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <KernelSourceNotice state={kernelSource} asked={false} />
      </Box>
    );
  }

  return (
    <Box
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <KernelSourceNotice state={kernelSource} asked={false} />
      {/* The editor with its toolbar: rebuilt when its source changes */}
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <LexicalEditor
          key={`lexical-${selectedDocument?.uid || 'new'}-${kernelSource.key}`}
          collaboration={collaborationConfig || undefined}
          editable={true}
          source={kernelSource.source}
          onSourceSelected={kernelSource.pick}
          serviceManager={serviceManager}
        />
      </Box>
    </Box>
  );
};

export default DocumentEditor;
