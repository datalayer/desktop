/*
 * Copyright (c) 2023-2025 Datalayer, Inc.
 * Distributed under the terms of the Modified BSD License.
 */

/**
 * Type definitions for the cloud spaces of Spaces and the shared page parts.
 *
 * @module shared/types/documents
 */

/** A cloud space of the signed-in account. */
export interface SpaceInfo {
  id: string;
  uid?: string;
  name: string;
  handle?: string;
  variant?: string;
}

export interface ErrorMessageProps {
  error: string | null;
  warning?: string | null;
}

export interface LoadingSpinnerProps {
  message: string;
}

export interface EmptyStateProps {
  icon: React.ComponentType<{ size: number }>;
  message: string;
}
