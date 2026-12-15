/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * The command palette (⌘K / Ctrl+K): every action of the app by name —
 * the list of `shared/commands.ts`, the menu bar's own — narrowed as the
 * person types, grouped by product when nothing is typed. The arrows move,
 * Enter runs, Escape closes and gives the focus back to where it was.
 *
 * A combobox over a listbox: the caret stays in the field and the option
 * in front is named to assistive technology (`aria-activedescendant`).
 *
 * @module renderer/components/app/CommandPalette
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, TextInput } from '@primer/react';
import { Box, Card } from '@datalayer/primer-addons';
import { SearchIcon } from '@primer/octicons-react';
import {
  allCommands,
  type Command,
  matchCommands,
  shortcutSaid,
} from '../../../shared/commands';
import { productOf } from '../../../shared/navigation';
import { PRODUCT_ICONS } from '../../navigation/icons';

/** Props for {@link CommandPalette}. */
export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onRun: (command: Command) => void;
  /** Whether the shortcuts are written the Mac's way. */
  mac: boolean;
}

/** The words the palette says. */
export const PALETTE_WORDS = {
  label: 'Command palette',
  placeholder: 'Type an action or a place…',
  none: (typed: string) => `No action matches “${typed}”.`,
  hint: '↑↓ to move · ↵ to run · esc to close',
} as const;

const optionId = (id: string): string => `command-${id}`;

const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  onRun,
  mac,
}) => {
  const [typed, setTyped] = useState('');
  const [front, setFront] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null);
  const backdrop = useRef<HTMLDivElement>(null);

  const commands = useMemo(() => allCommands(), []);
  const found = useMemo(
    () => matchCommands(commands, typed),
    [commands, typed]
  );
  const grouped = typed.trim() === '';

  // Opened: empty, the caret in the field; closed: the focus back where it
  // was. Modal for the keyboard and the screen reader too: while it is
  // open, what is beside it (the header, the sidebar, the page) is inert —
  // no focus, no click, not read — and is given back when it closes.
  useEffect(() => {
    if (!open) {
      return;
    }
    before.current = document.activeElement as HTMLElement | null;
    const root = backdrop.current;
    const beside = Array.from(root?.parentElement?.children ?? []).filter(
      one => one !== root && !one.hasAttribute('inert')
    );
    for (const one of beside) {
      one.setAttribute('inert', '');
    }
    setTyped('');
    setFront(0);
    input.current?.focus();
    return () => {
      for (const one of beside) {
        one.removeAttribute('inert');
      }
      before.current?.focus?.();
    };
  }, [open]);

  useEffect(() => {
    setFront(0);
  }, [typed]);

  // The option in front stays in view.
  useEffect(() => {
    const option = found[front]
      ? list.current?.querySelector(`#${CSS.escape(optionId(found[front].id))}`)
      : null;
    (option as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }, [front, found]);

  if (!open) {
    return null;
  }

  const run = (command: Command | undefined) => {
    if (command) {
      onClose();
      onRun(command);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const last = found.length - 1;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setFront(current => (current >= last ? 0 : current + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setFront(current => (current <= 0 ? last : current - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setFront(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setFront(Math.max(0, last));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(found[front]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    } else if (event.key === 'Tab') {
      // The field is the palette's one stop (the arrows move through the
      // actions): Tab and Shift+Tab stay in it, so Escape always answers.
      event.preventDefault();
      input.current?.focus();
    }
  };

  return (
    <Box
      ref={backdrop}
      data-testid="command-palette"
      onMouseDown={event => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        bg: 'primer.canvas.backdrop',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        pt: '12vh',
        px: 3,
      }}
    >
      <Card
        role="dialog"
        aria-modal="true"
        aria-label={PALETTE_WORDS.label}
        onKeyDown={onKeyDown}
        variant="overlay"
        rounded="overlay"
        border
        shadow="extraLarge"
        sx={{
          width: '100%',
          maxWidth: 600,
          maxHeight: '68vh',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{ p: 2, borderBottom: '1px solid', borderColor: 'border.muted' }}
        >
          <TextInput
            ref={input}
            block
            size="large"
            leadingVisual={SearchIcon}
            role="combobox"
            aria-label={PALETTE_WORDS.label}
            aria-expanded
            aria-controls="command-palette-list"
            aria-activedescendant={
              found[front] ? optionId(found[front].id) : undefined
            }
            aria-autocomplete="list"
            placeholder={PALETTE_WORDS.placeholder}
            value={typed}
            onChange={event => setTyped(event.target.value)}
            sx={{ border: 'none', boxShadow: 'none', bg: 'transparent' }}
          />
        </Box>
        <Box
          ref={list}
          id="command-palette-list"
          role="listbox"
          aria-label="Actions"
          sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 2 }}
        >
          {found.length === 0 ? (
            <Text
              as="p"
              sx={{ m: 0, px: 2, py: 3, color: 'fg.muted', fontSize: 1 }}
            >
              {PALETTE_WORDS.none(typed.trim())}
            </Text>
          ) : (
            found.map((command, index) => {
              const CommandIcon = PRODUCT_ICONS[command.product];
              const heading =
                grouped &&
                (index === 0 || found[index - 1].product !== command.product);
              return (
                <React.Fragment key={command.id}>
                  {heading ? (
                    <Text
                      as="div"
                      role="presentation"
                      sx={{
                        px: 2,
                        pt: index === 0 ? 1 : 3,
                        pb: 1,
                        fontSize: 0,
                        fontWeight: 'semibold',
                        color: 'fg.muted',
                      }}
                    >
                      {productOf(command.product).label}
                    </Text>
                  ) : null}
                  <Box
                    id={optionId(command.id)}
                    role="option"
                    aria-selected={index === front}
                    data-command={command.id}
                    onMouseMove={() => setFront(index)}
                    onClick={() => run(command)}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 2,
                      px: 2,
                      py: '6px',
                      borderRadius: 2,
                      cursor: 'pointer',
                      fontSize: 1,
                      color: 'fg.default',
                      bg:
                        index === front
                          ? 'actionListItem.default.hoverBg'
                          : 'transparent',
                      boxShadow:
                        index === front
                          ? 'inset 2px 0 0 var(--borderColor-accent-emphasis)'
                          : 'none',
                    }}
                  >
                    <Box sx={{ color: 'fg.muted', display: 'flex' }}>
                      <CommandIcon size={16} />
                    </Box>
                    <Text sx={{ flex: 1, minWidth: 0 }}>{command.title}</Text>
                    {command.accelerator ? (
                      <Text
                        as="kbd"
                        sx={{
                          fontFamily: 'inherit',
                          fontSize: 0,
                          color: 'fg.muted',
                        }}
                      >
                        {shortcutSaid(command.accelerator, mac)}
                      </Text>
                    ) : null}
                  </Box>
                </React.Fragment>
              );
            })
          )}
        </Box>
        <Box
          sx={{
            px: 3,
            py: 2,
            borderTop: '1px solid',
            borderColor: 'border.muted',
            fontSize: 0,
            color: 'fg.muted',
          }}
        >
          {PALETTE_WORDS.hint}
        </Box>
      </Card>
    </Box>
  );
};

export default CommandPalette;
