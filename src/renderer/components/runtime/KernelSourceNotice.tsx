/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * What an editor says of its kernel source, above its content: why the
 * source picked did not start, that one must be picked before code runs,
 * or that one is starting.
 *
 * @module renderer/components/runtime/KernelSourceNotice
 */

import React from 'react';
import { Notice } from '@datalayer/primer-addons';
import { AlertIcon, InfoIcon } from '@primer/octicons-react';
import {
  KERNEL_SOURCE_WORDS,
  kernelSourceSaid,
} from '../../../shared/kernelSources';
import type { KernelSourceState } from '../../hooks/useKernelSource';

export interface KernelSourceNoticeProps {
  /** The editor's kernel source. */
  state: Pick<KernelSourceState, 'source' | 'error' | 'connecting'>;
  /** Run was asked with no source picked. */
  asked: boolean;
}

/**
 * The sentence of the kernel source, when there is one to say.
 */
export const KernelSourceNotice: React.FC<KernelSourceNoticeProps> = ({
  state,
  asked,
}) => {
  if (state.error) {
    return (
      <Notice
        tone="danger"
        icon={AlertIcon}
        role="alert"
        data-testid="kernel-source-error"
        sx={{ m: 2 }}
      >
        {state.error}
      </Notice>
    );
  }
  if (state.source && state.connecting) {
    return (
      <Notice
        tone="neutral"
        role="status"
        data-testid="kernel-source-connecting"
        sx={{ m: 2 }}
      >
        {KERNEL_SOURCE_WORDS.connecting(kernelSourceSaid(state.source))}
      </Notice>
    );
  }
  if (asked && !state.source) {
    return (
      <Notice
        tone="attention"
        icon={InfoIcon}
        role="status"
        data-testid="kernel-source-ask"
        sx={{ m: 2 }}
      >
        {KERNEL_SOURCE_WORDS.pick}
      </Notice>
    );
  }
  return null;
};

export default KernelSourceNotice;
