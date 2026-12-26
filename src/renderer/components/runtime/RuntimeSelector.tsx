/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The picker of where code runs (`shared/kernelSources`), in three groups:
 * *In the app (Pyodide)*, *This machine*, *Cloud runtimes*. The first two
 * need no account; the cloud runtimes are listed when signed in, and the
 * group says so otherwise. The account is followed: signing out empties
 * the cloud group at once (the runtimes read before carry tokens of the
 * account), signing in reads it again.
 *
 * @module RuntimeSelector
 */

import React, { useEffect, useRef, useState } from 'react';
import { Select, Spinner } from '@primer/react';
import { Box } from '@datalayer/primer-addons';
import {
  cloudRuntimeSaid,
  KERNEL_SOURCE_WORDS,
  type KernelSource,
  kernelSourceKey,
  kernelSourceOfKey,
  type ListedRuntime,
  liveRuntimes,
  NO_KERNEL_SOURCE,
} from '../../../shared/kernelSources';
import { useService } from '../../contexts/ServiceContext';

export interface RuntimeSelectorProps {
  /** The source picked; null for none. */
  selected: KernelSource | null;
  /** A source was picked. */
  onSelected: (source: KernelSource) => void;
  /** Disable the selector */
  disabled?: boolean;
  /** Reaches the `<select>`: a page focuses it when Run is asked with no source. */
  selectRef?: React.Ref<HTMLSelectElement>;
}

/** The cloud runtimes as the picker has them: not read, signed out, or listed. */
type Cloud =
  | { state: 'reading' }
  | { state: 'signed-out' }
  | { state: 'listed'; runtimes: ListedRuntime[] };

/**
 * The picker of where code runs.
 */
export const RuntimeSelector: React.FC<RuntimeSelectorProps> = ({
  selected,
  onSelected,
  disabled = false,
  selectRef,
}) => {
  const [cloud, setCloud] = useState<Cloud>({ state: 'reading' });
  const runtimeService = useService('runtimeService');

  const authService = useService('authService');
  // Counts the reads of the account: only the last one asked is shown.
  const asked = useRef(0);
  // Whether the account is signed in, as last known: a list told while
  // signed out is not shown.
  const signedIn = useRef(false);

  // The cloud runtimes, when signed in: read when the picker is shown, and
  // each time the account signs in or out.
  useEffect(() => {
    let live = true;
    const read = async (): Promise<Cloud> => {
      const client = window.datalayerClient;
      const auth = await client?.getAuthState?.();
      if (!auth?.isAuthenticated) {
        return { state: 'signed-out' };
      }
      const runtimes = await client.listRuntimes();
      return {
        state: 'listed',
        runtimes: (runtimes as unknown as ListedRuntime[]) ?? [],
      };
    };
    const show = (): void => {
      asked.current += 1;
      const mine = asked.current;
      read()
        .catch((): Cloud => ({ state: 'listed', runtimes: [] }))
        .then(next => {
          if (live && mine === asked.current) {
            signedIn.current = next.state === 'listed';
            setCloud(next);
          }
        });
    };
    show();
    const stop = authService?.onAuthStateChanged(change => {
      if (change.current.isAuthenticated) {
        show();
      } else {
        // Signed out: the runtimes read before are dropped at once, and
        // a read still under way is not shown.
        asked.current += 1;
        signedIn.current = false;
        setCloud({ state: 'signed-out' });
      }
    });
    return () => {
      live = false;
      stop?.();
    };
  }, [authService]);

  // The list read again elsewhere (a runtime created, ended) is shown here
  // while signed in. The service tells only a list asked under the account
  // of now: one asked under the account before is dropped there
  // (`services/runtime/RuntimeService`).
  useEffect(() => {
    if (!runtimeService) {
      return;
    }
    return runtimeService.onRuntimeListRefreshed(runtimes => {
      if (signedIn.current) {
        setCloud({
          state: 'listed',
          runtimes: runtimes as unknown as ListedRuntime[],
        });
      }
    });
  }, [runtimeService]);

  const now = Date.now();
  const listed = cloud.state === 'listed' ? cloud.runtimes : [];
  const runtimes = liveRuntimes(listed, now);
  const value = kernelSourceKey(selected);
  // The runtime picked stays listed, also when the list has not caught up;
  // not signed out, where the editor leaves it (`hooks/useKernelSource`).
  const pickedCloud =
    selected?.type === 'cloud' &&
    cloud.state !== 'signed-out' &&
    !runtimes.some(runtime => runtime.runtimeName === selected.runtimeName)
      ? selected
      : null;

  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const source = kernelSourceOfKey(event.target.value, runtimes);
    if (source) {
      onSelected(source);
    }
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 280 }}>
      {cloud.state === 'reading' && <Spinner size="small" />}
      <Select
        ref={selectRef}
        aria-label={KERNEL_SOURCE_WORDS.label}
        data-testid="kernel-source"
        value={value}
        onChange={handleChange}
        disabled={disabled}
        size="small"
        sx={{
          flex: 1,
          height: '32px',
          fontSize: '14px',
        }}
      >
        {!selected && (
          <Select.Option value={NO_KERNEL_SOURCE} disabled>
            {KERNEL_SOURCE_WORDS.placeholder}
          </Select.Option>
        )}
        <Select.OptGroup label={KERNEL_SOURCE_WORDS.groups.pyodide}>
          <Select.Option value="pyodide">
            {KERNEL_SOURCE_WORDS.pyodide}
          </Select.Option>
        </Select.OptGroup>
        <Select.OptGroup label={KERNEL_SOURCE_WORDS.groups.local}>
          <Select.Option value="local">
            {KERNEL_SOURCE_WORDS.local}
          </Select.Option>
        </Select.OptGroup>
        <Select.OptGroup label={KERNEL_SOURCE_WORDS.groups.cloud}>
          {pickedCloud && (
            <Select.Option value={kernelSourceKey(pickedCloud)}>
              {pickedCloud.runtimeName}
            </Select.Option>
          )}
          {runtimes.map(runtime => (
            <Select.Option
              key={runtime.runtimeName}
              value={`cloud:${runtime.runtimeName}`}
            >
              {cloudRuntimeSaid(runtime, now)}
            </Select.Option>
          ))}
          {runtimes.length === 0 && !pickedCloud && (
            <Select.Option value="cloud" disabled>
              {cloud.state === 'signed-out'
                ? KERNEL_SOURCE_WORDS.signedOut
                : KERNEL_SOURCE_WORDS.noCloud}
            </Select.Option>
          )}
        </Select.OptGroup>
      </Select>
    </Box>
  );
};

export default RuntimeSelector;
