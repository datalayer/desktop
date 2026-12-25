/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * A notebook as tall as the box it is drawn in: its Lumino panel is told
 * the box's height when the box is first laid out and whenever it resizes.
 * Shared by the notebook of a space and the notebook file.
 *
 * @module renderer/hooks/useNotebookHeight
 */

import { type RefObject, useEffect } from 'react';
import { notebookStore } from '@datalayer/jupyter-react';

/**
 * Keeps a notebook as tall as its box.
 *
 * @param containerRef - The box the notebook is drawn in.
 * @param notebookId - The notebook's id in the notebook store.
 */
export function useNotebookHeight(
  containerRef: RefObject<HTMLDivElement | null>,
  notebookId: string
): void {
  useEffect(() => {
    const updateHeight = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const newHeight = rect.height;
        if (newHeight > 0) {
          const notebookContainer = containerRef.current.querySelector(
            '#dla-Jupyter-Notebook'
          );
          const notebookBox =
            containerRef.current.querySelector('.dla-Box-Notebook');

          if (notebookContainer) {
            (notebookContainer as HTMLElement).style.height = `${newHeight}px`;
          }

          if (notebookBox) {
            (notebookBox as HTMLElement).style.height = `${newHeight}px`;
            (notebookBox as HTMLElement).style.maxHeight = `${newHeight}px`;
          }

          const notebook = notebookStore.getState().notebooks.get(notebookId);
          if (notebook?.adapter?.panel) {
            notebook.adapter.panel.update();
          }
        }
      }
    };

    const initialTimer = setTimeout(updateHeight, 500);

    let resizeObserver: ResizeObserver | null = null;
    let debounceTimer: NodeJS.Timeout | null = null;

    const setupObserver = setTimeout(() => {
      if (containerRef.current) {
        resizeObserver = new ResizeObserver(entries => {
          if (debounceTimer) {
            clearTimeout(debounceTimer);
          }
          debounceTimer = setTimeout(() => {
            for (const entry of entries) {
              if (entry.contentRect.height > 0) {
                updateHeight();
              }
            }
          }, 50);
        });
        resizeObserver.observe(containerRef.current);
      }
    }, 600);

    window.addEventListener('resize', updateHeight);

    return () => {
      clearTimeout(initialTimer);
      clearTimeout(setupObserver);
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      window.removeEventListener('resize', updateHeight);
    };
  }, [notebookId]);
}
