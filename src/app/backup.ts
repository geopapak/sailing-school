import { useEffect, useRef, useState } from 'react';
import type { LiveStore } from '../progress/store';
import type { Boat } from '../progress/types';

const NAME = 'sailing-school-antigrafo.txt';

export type ExportResult = 'shared' | 'download' | 'cancelled';

function download(file: File): ExportResult {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = NAME;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'download';
}

/**
 * Phones: the share sheet, because a home screen app on iOS cannot download reliably.
 * The text must be ready before the tap: Safari refuses to share after a wait.
 */
async function giveBackup(text: string): Promise<ExportResult> {
  const file = new File([text], NAME, { type: 'text/plain' });
  if (!matchMedia('(pointer: coarse)').matches || !navigator.canShare?.({ files: [file] })) return download(file);
  try {
    await navigator.share({ files: [file] });
    return 'shared';
  } catch (error) {
    return (error as Error).name === 'AbortError' ? 'cancelled' : download(file);
  }
}

/** Keeps the backup of these boats ready (while `wanted`) and gives it out, one share sheet at a time. */
export function useBackup(store: LiveStore, boats: Boat[] | null, wanted: boolean) {
  const [text, setText] = useState('');
  const open = useRef(false);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void store.exportBackup().then((t) => live && setText(t));
    return () => {
      live = false;
    };
  }, [store, boats, wanted]);
  /** Null: the previous one is still open. */
  const give = async (): Promise<ExportResult | null> => {
    if (open.current) return null;
    open.current = true;
    try {
      return await giveBackup(text);
    } finally {
      open.current = false;
    }
  };
  return { ready: text !== '', give };
}
export type Backup = ReturnType<typeof useBackup>;
