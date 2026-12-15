/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The command palette: closed it draws nothing; opened, the caret is in
 * its field and every action is listed under its product; typing narrows
 * the list; the arrows move, Enter runs the action in front, a click runs
 * the one clicked, Escape closes; the focus goes back where it was.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CommandPalette from '../CommandPalette';

const setup = (open = true) => {
  const onClose = vi.fn();
  const onRun = vi.fn();
  const view = render(
    <CommandPalette open={open} onClose={onClose} onRun={onRun} mac={false} />
  );
  return { onClose, onRun, ...view };
};

const front = (): string | null =>
  screen
    .getAllByRole('option')
    .find(option => option.getAttribute('aria-selected') === 'true')
    ?.getAttribute('data-command') ?? null;

describe('CommandPalette', () => {
  it('draws nothing closed', () => {
    setup(false);
    expect(screen.queryByTestId('command-palette')).toBeNull();
  });

  it('opens with the caret in its field and every action listed, the first in front', () => {
    setup();
    const field = screen.getByRole('combobox', { name: 'Command palette' });
    expect(field).toHaveFocus();
    const list = screen.getByRole('listbox', { name: 'Actions' });
    expect(within(list).getAllByRole('option').length).toBeGreaterThan(30);
    expect(within(list).getByText('Audit a website…')).toBeInTheDocument();
    expect(within(list).getByText('Open approvals')).toBeInTheDocument();
    expect(front()).toBe('open-home');
    expect(field).toHaveAttribute('aria-activedescendant', 'command-open-home');
    // A shortcut is written beside its action.
    expect(
      within(list).getByText('Open Agent Server').parentElement
    ).toHaveTextContent('Ctrl+4');
  });

  it('narrows as the person types, and runs the action in front on Enter', async () => {
    const user = userEvent.setup();
    const { onRun, onClose } = setup();
    await user.keyboard('appr');
    expect(
      screen.getAllByRole('option').map(option => option.textContent)
    ).toEqual(['Open approvals', 'Agent Server: Approvals']);
    await user.keyboard('{Enter}');
    expect(onRun).toHaveBeenCalledTimes(1);
    expect(onRun.mock.calls[0][0].id).toBe('open-approvals');
    expect(onClose).toHaveBeenCalled();
  });

  it('moves with the arrows, around the ends', async () => {
    const user = userEvent.setup();
    const { onRun } = setup();
    await user.keyboard('website');
    const ids = screen
      .getAllByRole('option')
      .map(option => option.getAttribute('data-command'));
    expect(ids.slice(0, 2)).toEqual(['audit-website', 'add-website']);
    await user.keyboard('{ArrowDown}');
    expect(front()).toBe('add-website');
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(front()).toBe(ids[ids.length - 1]);
    await user.keyboard('{Home}{ArrowDown}{Enter}');
    expect(onRun.mock.calls[0][0].id).toBe('add-website');
  });

  it('runs the action clicked', async () => {
    const user = userEvent.setup();
    const { onRun } = setup();
    await user.click(screen.getByText('Agent Server: Traffic'));
    expect(onRun.mock.calls[0][0].run).toEqual({
      kind: 'go',
      place: 'server/traffic',
    });
  });

  it('says when nothing matches, and runs nothing', async () => {
    const user = userEvent.setup();
    const { onRun } = setup();
    await user.keyboard('zzzz{Enter}');
    expect(screen.getByText('No action matches “zzzz”.')).toBeInTheDocument();
    expect(onRun).not.toHaveBeenCalled();
  });

  it('closes on Escape, and gives the focus back', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const Host = ({ open }: { open: boolean }) => (
      <>
        <button>Before</button>
        <CommandPalette open={open} onClose={onClose} onRun={vi.fn()} mac />
      </>
    );
    const { rerender } = render(<Host open={false} />);
    screen.getByRole('button', { name: 'Before' }).focus();
    rerender(<Host open />);
    expect(screen.getByRole('combobox')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(<Host open={false} />);
    expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();
  });

  it('keeps the focus in its field on Tab, so Escape still closes it', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <div>
        <button>Header</button>
        <CommandPalette open onClose={onClose} onRun={vi.fn()} mac={false} />
        <button>After</button>
      </div>
    );
    const field = screen.getByRole('combobox');
    expect(field).toHaveFocus();
    await user.tab();
    expect(field).toHaveFocus();
    await user.tab({ shift: true });
    expect(field).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('makes what is beside it inert while open, and gives it back closed', () => {
    const Host = ({ open }: { open: boolean }) => (
      <div>
        <div data-testid="beside">
          <button>Header</button>
        </div>
        <div data-testid="already" inert>
          <button>Hidden</button>
        </div>
        <CommandPalette open={open} onClose={vi.fn()} onRun={vi.fn()} mac />
      </div>
    );
    const { rerender } = render(<Host open={false} />);
    expect(screen.getByTestId('beside')).not.toHaveAttribute('inert');
    rerender(<Host open />);
    expect(screen.getByTestId('beside')).toHaveAttribute('inert');
    expect(screen.getByTestId('command-palette')).not.toHaveAttribute('inert');
    rerender(<Host open={false} />);
    expect(screen.getByTestId('beside')).not.toHaveAttribute('inert');
    // What was inert before the palette opened stays so.
    expect(screen.getByTestId('already')).toHaveAttribute('inert');
  });
});
