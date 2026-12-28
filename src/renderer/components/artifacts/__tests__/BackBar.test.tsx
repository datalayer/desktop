/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The bar above an open artifact: Back to This machine for a file, to
 * Cloud spaces for an artifact of a space; no bar for another place.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  filePlace,
  notebookPlace,
  spaceFilePlace,
} from '../../../../shared/navigation';
import BackBar from '../BackBar';

describe('BackBar', () => {
  it('leads a file of this machine back to This machine', async () => {
    const onPlace = vi.fn();
    const user = userEvent.setup();
    render(<BackBar place={filePlace('f1')} onPlace={onPlace} />);
    await user.click(
      screen.getByRole('button', { name: 'Back to This machine' })
    );
    expect(onPlace).toHaveBeenCalledWith('spaces/local');
  });

  it('leads an artifact of a space back to Cloud spaces', async () => {
    const onPlace = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(
      <BackBar place={notebookPlace('nb1')} onPlace={onPlace} />
    );
    await user.click(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    );
    expect(onPlace).toHaveBeenCalledWith('spaces/cloud');
    unmount();
    render(<BackBar place={spaceFilePlace('deck', 'k1')} onPlace={onPlace} />);
    expect(
      screen.getByRole('button', { name: 'Back to Cloud spaces' })
    ).toBeInTheDocument();
  });

  it('draws what the artifact offers at the end of the bar', () => {
    render(
      <BackBar
        place={notebookPlace('nb1')}
        onPlace={vi.fn()}
        actions={<button type="button">Share</button>}
      />
    );
    const bar = screen.getByTestId('artifact-back');
    expect(bar.lastElementChild).toBe(
      screen.getByRole('button', { name: 'Share' })
    );
  });

  it('is not drawn for a place that is no open artifact', () => {
    const quiet = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    expect(() =>
      render(<BackBar place="server/approvals" onPlace={vi.fn()} />)
    ).toThrow('server/approvals is no open artifact of Spaces.');
    quiet.mockRestore();
  });
});
