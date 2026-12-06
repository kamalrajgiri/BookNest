import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

import ConfirmModal from '../components/common/ConfirmModal';

import type { ConfirmOptions } from './confirmTypes';
import { UIContext } from './ui-context';

interface UIProviderProps {
  children: ReactNode;
}

interface PendingConfirmation {
  options: ConfirmOptions;
  resolve: (accepted: boolean) => void;
}

export function UIProvider({ children }: UIProviderProps) {
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation | null>(null);

  const pendingRef = useRef<PendingConfirmation | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions): Promise<boolean> => {
      if (pendingRef.current) {
        return Promise.resolve(false);
      }

      return new Promise<boolean>((resolve) => {
        const pending: PendingConfirmation = {
          options,
          resolve,
        };

        pendingRef.current = pending;
        setPendingConfirmation(pending);
      });
    },
    [],
  );

  const settleConfirmation = useCallback((accepted: boolean) => {
    const pending = pendingRef.current;

    if (!pending) {
      return;
    }

    pendingRef.current = null;
    setPendingConfirmation(null);

    pending.resolve(accepted);
  }, []);

  const cancelConfirmation = useCallback(() => {
    settleConfirmation(false);
  }, [settleConfirmation]);

  const acceptConfirmation = useCallback(() => {
    settleConfirmation(true);
  }, [settleConfirmation]);

  const notify = useMemo(
    () => ({
      success: (message: string) => {
        toast.success(message);
      },

      error: (message: string) => {
        toast.error(message);
      },

      warning: (message: string) => {
        toast.warning(message);
      },

      info: (message: string) => {
        toast.info(message);
      },
    }),
    [],
  );

  const contextValue = useMemo(
    () => ({
      confirm,
      notify,
    }),
    [confirm, notify],
  );

  return (
    <UIContext.Provider value={contextValue}>
      {children}

      <ConfirmModal
        options={pendingConfirmation?.options ?? null}
        onCancel={cancelConfirmation}
        onConfirm={acceptConfirmation}
      />

      <ToastContainer
        position="top-right"
        autoClose={3000}
        newestOnTop
        closeOnClick
        pauseOnHover
        draggable
        theme="light"
      />
    </UIContext.Provider>
  );
}
