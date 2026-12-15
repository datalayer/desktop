/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Type definitions for main application components.
 *
 * @module shared/types/app.types
 */

import type { UserJSON } from '@datalayer/agent-runtimes/lib/models';
export type User = UserJSON;

export interface LoadingScreenProps {
  isCheckingAuth: boolean;
  isReconnecting: boolean;
}

export interface UserMenuProps {
  user: User;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** *Profile*: the app goes to who is signed in. */
  onProfile: () => void;
  /** *Settings*: the app goes to what it keeps on this machine. */
  onSettings: () => void;
  onLogout: () => void;
}

export interface AppLayoutProps {
  children: React.ReactNode;
}
