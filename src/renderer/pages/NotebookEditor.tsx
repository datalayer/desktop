/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A notebook of a space, edited with others: its code runs where the
 * toolbar says (`hooks/useKernelSource`) — the live cloud runtime started
 * last by default, Pyodide in the app or this machine when picked. The
 * notebook is rebuilt when the source changes.
 *
 * @module renderer/pages/NotebookEditor
 */

import React, { useState, useEffect, useRef } from 'react';
import { Box } from '@datalayer/primer-addons';
import {
  Notebook,
  CellSidebarExtension,
  CellSidebarButton,
} from '@datalayer/jupyter-react';
import { useCoreStore } from '@datalayer/core/lib/state';
import { ElectronCollaborationProvider } from '../services/electronCollaborationProvider';
import { RuntimeToolbar } from '../components/runtime/RuntimeToolbar';
import { KernelSourceNotice } from '../components/runtime/KernelSourceNotice';
import { NotebookControls } from '../components/notebook/NotebookControls';
import { useSpaceKernelSource } from '../hooks/useKernelSource';
import { useNotebookHeight } from '../hooks/useNotebookHeight';

interface NotebookEditorProps {
  notebookId: string;
}

/**
 * The editor of a space's notebook.
 */
const NotebookEditor: React.FC<NotebookEditorProps> = ({ notebookId }) => {
  const { configuration, setConfiguration } = useCoreStore();
  const kernelSource = useSpaceKernelSource();
  const { manager: serviceManager, ready: serviceManagerReady } = kernelSource;

  const [collaborationProvider, setCollaborationProvider] =
    useState<unknown>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  // Run was asked with nowhere to run: the picker is shown to.
  const [asked, setAsked] = useState(false);
  const picker = useRef<HTMLSelectElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const askSource = () => {
    setAsked(true);
    picker.current?.focus();
  };

  // Get authentication token from main process
  useEffect(() => {
    const getAuthToken = async () => {
      try {
        if (window.datalayerClient?.getAuthState) {
          const authState = await window.datalayerClient.getAuthState();
          if (authState.isAuthenticated && authState.token) {
            setAuthToken(authState.token);
            setConfiguration({
              token: authState.token,
              iamUrl: authState.runUrl || configuration.iamUrl,
            });
          }
        }
      } catch (error) {
        console.error('[NotebookEditor] Failed to get auth state:', error);
      }
    };

    getAuthToken();
  }, [setConfiguration]);

  // Initialize collaboration provider
  useEffect(() => {
    if (!configuration?.iamUrl || !authToken) {
      return;
    }

    const provider = new ElectronCollaborationProvider({
      runUrl: configuration.iamUrl,
      token: authToken,
      runtimeId: undefined,
    });

    setCollaborationProvider(provider as unknown);

    return () => {
      if (provider && typeof provider.dispose === 'function') {
        provider.dispose();
      }
    };
  }, [configuration?.iamUrl, authToken]);

  useNotebookHeight(containerRef, notebookId);

  const toolbar = (
    <Box sx={{ flexShrink: 0 }}>
      <RuntimeToolbar
        source={kernelSource.source}
        onSourceSelected={kernelSource.pick}
        selectRef={picker}
        leftContent={
          <NotebookControls
            notebookId={notebookId}
            connected={serviceManagerReady}
            onPickSource={askSource}
          />
        }
      />
      <KernelSourceNotice state={kernelSource} asked={asked} />
    </Box>
  );

  // The source is starting: the notebook is drawn with its manager.
  if (!serviceManager) {
    return (
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {toolbar}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        minHeight: 0,
        overflow: 'hidden',
      }}
    >
      {toolbar}

      {/* The notebook: rebuilt when its source changes */}
      <Box
        ref={containerRef}
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          minHeight: 0,
        }}
      >
        <Notebook
          key={`notebook-${notebookId}-${kernelSource.key}`}
          id={notebookId}
          height="100%"
          maxHeight="100%"
          serviceManager={serviceManager}
          collaborationProvider={collaborationProvider as unknown as never}
          readonly={false}
          cellSidebarMargin={120}
          startDefaultKernel={serviceManagerReady}
          extensions={[
            new CellSidebarExtension({ factory: CellSidebarButton }),
          ]}
        />
      </Box>
    </Box>
  );
};

export default NotebookEditor;
