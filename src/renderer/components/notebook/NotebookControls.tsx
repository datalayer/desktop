/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A notebook's controls: run a cell, run all, interrupt, delete a cell.
 * With nowhere to run code yet, Run and Run all ask to pick where
 * (`onPickSource`) instead of running.
 *
 * @module renderer/components/notebook/NotebookControls
 */

import React, { useState, useEffect } from 'react';
import { IconButton, ButtonGroup, Button } from '@primer/react';
import { Box } from '@datalayer/primer-addons';
import {
  PlayIcon,
  StopIcon,
  TrashIcon,
  PaperAirplaneIcon,
} from '@primer/octicons-react';
import { notebookStore, type NotebookState } from '@datalayer/jupyter-react';
import { KERNEL_SOURCE_WORDS } from '../../../shared/kernelSources';

export interface NotebookControlsProps {
  notebookId?: string;
  /** Code runs: a kernel source is picked and started. */
  connected: boolean;
  /** Run was asked with nowhere to run: the page asks to pick a source. */
  onPickSource: () => void;
}

export const NotebookControls: React.FC<NotebookControlsProps> = ({
  notebookId,
  connected,
  onPickSource,
}) => {
  const [cellType, setCellType] = useState('code');
  const [isCellRunning, setIsCellRunning] = useState(false);

  // Monitor kernel execution state
  useEffect(() => {
    if (!notebookId) return;

    const unsubscribe = notebookStore.subscribe((state: NotebookState) => {
      const notebook = state.notebooks.get(notebookId);
      if (!notebook?.adapter) {
        setIsCellRunning(false);
        return;
      }

      // Access kernel status via adapter's context
      const kernelStatus =
        notebook.adapter.context.sessionContext?.session?.kernel?.status;
      const isBusy = kernelStatus === 'busy';
      setIsCellRunning(isBusy);
    });

    return () => unsubscribe();
  }, [notebookId]);

  const handleRun = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!connected) {
      onPickSource();
      return;
    }
    if (notebookId) notebookStore.getState().run(notebookId);
  };

  const handleRunAll = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!connected) {
      onPickSource();
      return;
    }
    if (notebookId) notebookStore.getState().runAll(notebookId);
  };

  const handleInterrupt = (e: React.MouseEvent) => {
    e.preventDefault();
    if (notebookId) notebookStore.getState().interrupt(notebookId);
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.preventDefault();
    if (notebookId) notebookStore.getState().delete(notebookId);
  };

  return (
    <>
      <IconButton
        variant="invisible"
        size="small"
        aria-label="Run cell"
        title={connected ? 'Run cell' : KERNEL_SOURCE_WORDS.placeholder}
        onClick={handleRun}
        icon={PlayIcon}
      />
      <IconButton
        variant="invisible"
        size="small"
        aria-label="Run all cells"
        title={connected ? 'Run all cells' : KERNEL_SOURCE_WORDS.placeholder}
        onClick={handleRunAll}
        icon={PaperAirplaneIcon}
      />
      <IconButton
        variant="invisible"
        size="small"
        aria-label="Interrupt"
        title={
          !connected
            ? KERNEL_SOURCE_WORDS.placeholder
            : !isCellRunning
              ? 'No cells running'
              : 'Interrupt kernel'
        }
        onClick={handleInterrupt}
        icon={StopIcon}
        disabled={!connected || !isCellRunning}
      />
      <Box sx={{ width: 1, height: 20, bg: 'border.default', mx: 1 }} />
      <IconButton
        variant="invisible"
        size="small"
        aria-label="Delete cell"
        title="Delete cell"
        onClick={handleDelete}
        icon={TrashIcon}
      />
      <Box sx={{ width: 1, height: 20, bg: 'border.default', mx: 1 }} />
      <ButtonGroup>
        <Button
          size="small"
          variant={cellType === 'code' ? 'primary' : 'invisible'}
          onClick={() => setCellType('code')}
        >
          Code
        </Button>
        <Button
          size="small"
          variant={cellType === 'markdown' ? 'primary' : 'invisible'}
          onClick={() => setCellType('markdown')}
        >
          Markdown
        </Button>
      </ButtonGroup>
    </>
  );
};
