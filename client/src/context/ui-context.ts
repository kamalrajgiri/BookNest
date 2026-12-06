import { createContext, useContext } from 'react';
import type { ConfirmOptions } from './confirmTypes';

export interface UIContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;

  notify: {
    success: (message: string) => void;
    error: (message: string) => void;
    warning: (message: string) => void;
    info: (message: string) => void;
  };
}

export const UIContext = createContext<UIContextValue | undefined>(
  undefined,
);

export function useUI(): UIContextValue {
  const context = useContext(UIContext);

  if (!context) {
    throw new Error('useUI must be used inside UIProvider');
  }

  return context;
}
