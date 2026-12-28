/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A document of a space, edited with others in its room: the door is asked
 * once when the document opens (`hooks/useDocumentRoom`), the people who
 * are there and a *View only* label are drawn above the text, and a door
 * that refuses is said in place of the document.
 *
 * Its code cells run where the toolbar says (`hooks/useKernelSource`) —
 * the live cloud runtime started last by default, Pyodide in the app or
 * this machine when picked. The editor is rebuilt when the source changes;
 * the room is not.
 *
 * @module renderer/pages/DocumentEditor
 */

import React from 'react';
import { Box } from '@datalayer/primer-addons';
import { DocumentViewProps } from '../../shared/types';
import { LexicalEditor } from '../components/lexical/LexicalEditor';
import { KernelSourceNotice } from '../components/runtime/KernelSourceNotice';
import { useDocumentRoom } from '../hooks/useDocumentRoom';
import { useSpaceKernelSource } from '../hooks/useKernelSource';

/**
 * The editor of a space's document.
 */
const DocumentEditor: React.FC<DocumentViewProps> = ({ selectedDocument }) => {
  const kernelSource = useSpaceKernelSource();
  const serviceManager = kernelSource.manager;
  // The room, once for a document: renamed, it is the same one.
  const uid = selectedDocument?.uid;
  const collaboration = useDocumentRoom(
    typeof uid === 'string' && uid ? uid : selectedDocument?.id
  );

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
          collaboration={collaboration}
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
