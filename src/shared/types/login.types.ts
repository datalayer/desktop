/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Type definitions for the authentication and login system.
 *
 * @module shared/types/login
 */

/** How the form signs in: a handle and password (the default), or a token. */
export type LoginWay = 'password' | 'token';

/**
 * Data structure for login form submission.
 */
export interface LoginFormData {
  runUrl: string;
  handle: string;
  password: string;
  token: string;
}

export interface LoginState {
  loading: boolean;
  error: string;
}

export interface LoginProps {
  onUserDataFetched?: (userData: Record<string, unknown>) => void;
  /** The page is the one in front: its form takes the focus. Default true. */
  shown?: boolean;
}

export interface LoginHeaderProps {
  iconSrc: string;
}

export interface LoginFormProps {
  formData: LoginFormData;
  state: LoginState;
  onFormDataChange: (field: keyof LoginFormData, value: string) => void;
  onSubmit: () => void;
  onKeyPress: (e: React.KeyboardEvent) => void;
  way: LoginWay;
  onWayChange: (way: LoginWay) => void;
  /**
   * The form is in front: its Handle takes the focus, each time it comes
   * to be. Default true. The page stays mounted behind the app once signed
   * in, where it must not hold the focus.
   */
  shown?: boolean;
}

export interface LoginErrorProps {
  error: string;
}

export interface LoginButtonProps {
  loading: boolean;
  disabled: boolean;
  onClick: () => void;
}

export interface LoginFooterProps {
  // No props needed for static footer
}

export interface LoginVersionProps {
  // No props needed for version display
}
