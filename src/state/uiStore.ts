import { create } from 'zustand';
import { uid } from '../domain/format';

export interface Toast {
  id: string;
  kind: 'success' | 'error' | 'info';
  text: string;
}

interface UiState {
  ready: boolean;
  setReady: (v: boolean) => void;
  toasts: Toast[];
  toast: (kind: Toast['kind'], text: string) => void;
  dismiss: (id: string) => void;
}

export const useUi = create<UiState>(set => ({
  ready: false,
  setReady: v => set({ ready: v }),
  toasts: [],
  toast: (kind, text) => {
    const id = uid('t');
    set(s => ({ toasts: [...s.toasts.slice(-2), { id, kind, text }] }));
    setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), 3200);
  },
  dismiss: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
}));
