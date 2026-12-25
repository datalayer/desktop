/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The sidebar of the product in front: its name, its sections with the
 * one shown marked, the count of what waits beside Approvals, what stays
 * on datalayer.ai as links that open the browser, the notebooks opened
 * from Spaces under Agent Studio, and every product's sections on Home.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProductSidebar, { type ProductSidebarProps } from '../ProductSidebar';

const openExternal = vi.fn();

const props: ProductSidebarProps = {
  product: 'server',
  place: 'server/traffic',
  onPlace: vi.fn(),
  waiting: 0,
  landing: 'https://datalayer.ai',
  openNotebooks: [],
  openDocuments: [],
  openFiles: [],
  onNotebookClose: vi.fn(),
  onDocumentClose: vi.fn(),
  onFileClose: vi.fn(),
};

const places = (): Array<string | null> =>
  Array.from(document.querySelectorAll('[data-place]')).map(item =>
    item.getAttribute('data-place')
  );

beforeEach(() => {
  openExternal.mockReset();
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    openExternal,
  };
});

describe('ProductSidebar', () => {
  it('lists Agent Server’s sections, the one shown marked', () => {
    render(<ProductSidebar {...props} />);
    const nav = screen.getByRole('navigation', { name: 'Agent Server' });
    expect(
      within(nav).getByRole('heading', { name: 'Agent Server' })
    ).toBeInTheDocument();
    expect(places()).toEqual([
      'server/traffic',
      'server/runtimes',
      'server/sessions',
      'server/websites',
      'server/actions',
      'server/permissions',
      'server/approvals',
    ]);
    expect(within(nav).getByRole('link', { name: 'Traffic' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(
      within(nav).getByRole('link', { name: 'Websites' })
    ).not.toHaveAttribute('aria-current');
  });

  it('titles a product with its mark', () => {
    render(
      <ProductSidebar {...props} product="server" place="server/traffic" />
    );
    const title = screen.getByRole('heading', { level: 1 });
    expect(title).toHaveTextContent('Agent Server');
    expect(title).toHaveAttribute('data-product-title', 'server');
    expect(title.querySelector('svg')).not.toBeNull();
  });

  it('goes to the section clicked', async () => {
    const onPlace = vi.fn();
    const user = userEvent.setup();
    render(<ProductSidebar {...props} onPlace={onPlace} />);
    await user.click(screen.getByRole('link', { name: 'Permissions' }));
    expect(onPlace).toHaveBeenCalledWith('server/permissions');
  });

  it('counts what waits beside Approvals, and nothing when nothing does', () => {
    const { rerender } = render(<ProductSidebar {...props} />);
    expect(screen.queryByLabelText(/waiting for you/)).toBeNull();
    rerender(<ProductSidebar {...props} waiting={3} />);
    expect(screen.getByLabelText('3 waiting for you')).toHaveTextContent('3');
  });

  it('opens what stays on datalayer.ai in the browser', async () => {
    const user = userEvent.setup();
    render(<ProductSidebar {...props} product="ready" place="ready/audit" />);
    expect(places()).toEqual(['ready/audit', 'ready/past']);
    await user.click(screen.getByRole('link', { name: 'Journeys' }));
    expect(openExternal).toHaveBeenCalledWith(
      'https://datalayer.ai/agent-ready/journeys'
    );
    expect(props.onPlace).not.toHaveBeenCalledWith(
      expect.stringContaining('journeys')
    );
  });

  it('leaves the web links out until the landing is known', () => {
    render(<ProductSidebar {...props} landing="" />);
    expect(document.querySelectorAll('[data-web-link]')).toHaveLength(0);
  });

  it('lists Agent Studio’s sections and what is open from Spaces, each closed from its row', async () => {
    const onPlace = vi.fn();
    const onNotebookClose = vi.fn();
    const user = userEvent.setup();
    render(
      <ProductSidebar
        {...props}
        product="studio"
        place="studio/notebook-nb1"
        onPlace={onPlace}
        onNotebookClose={onNotebookClose}
        openNotebooks={[{ id: 'nb1', name: 'Sales' }]}
        openDocuments={[{ id: 'd1', name: 'Notes' }]}
      />
    );
    expect(places()).toEqual([
      'studio/agents',
      'studio/spaces',
      'studio/environments',
      'studio/notebook-nb1',
      'studio/document-d1',
    ]);
    expect(screen.getByRole('link', { name: 'Sales' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await user.click(screen.getByRole('link', { name: 'Notes' }));
    expect(onPlace).toHaveBeenCalledWith('studio/document-d1');
    await user.click(screen.getByRole('button', { name: 'Close Sales' }));
    expect(onNotebookClose).toHaveBeenCalledWith('nb1');
  });

  it('lists the files of this machine open under Agent Studio, the unsaved ones marked', async () => {
    const onPlace = vi.fn();
    const onFileClose = vi.fn();
    const user = userEvent.setup();
    render(
      <ProductSidebar
        {...props}
        product="studio"
        place="studio/file-f1"
        onPlace={onPlace}
        onFileClose={onFileClose}
        openFiles={[
          { id: 'f1', name: 'q4.deck', kind: 'deck', unsaved: false },
          { id: 'f2', name: 'budget.cells', kind: 'cells', unsaved: true },
        ]}
      />
    );
    expect(places().slice(-2)).toEqual(['studio/file-f1', 'studio/file-f2']);
    expect(screen.getByRole('link', { name: 'q4.deck' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    await user.click(screen.getByRole('link', { name: 'budget.cells •' }));
    expect(onPlace).toHaveBeenCalledWith('studio/file-f2');
    await user.click(screen.getByRole('button', { name: 'Close q4.deck' }));
    expect(onFileClose).toHaveBeenCalledWith('f1');
  });

  it('lists every product’s sections on Home', async () => {
    const onPlace = vi.fn();
    const user = userEvent.setup();
    render(
      <ProductSidebar
        {...props}
        product="home"
        place="home/overview"
        onPlace={onPlace}
        waiting={2}
      />
    );
    expect(places()).toHaveLength(15);
    expect(places()[0]).toBe('home/overview');
    // The person's account closes the list, under its own heading.
    expect(places().slice(-2)).toEqual(['home/profile', 'home/settings']);
    expect(screen.getByText('Your account')).toBeInTheDocument();
    expect(screen.getByLabelText('2 waiting for you')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Past audits' }));
    expect(onPlace).toHaveBeenCalledWith('ready/past');
  });
});
