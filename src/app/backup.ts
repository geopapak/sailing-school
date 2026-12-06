import { useEffect, useRef, useState } from 'react';
import { MAX_BACKUP_BYTES } from '../progress/fleet';
import type { LiveStore } from '../progress/store';
import type { Boat, ImportResult } from '../progress/types';
import type { Text, ui as common } from '../ui/text';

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

export type ReadResult = ImportResult | { status: 'unreadable' };

export async function readBackup(store: LiveStore, file: File): Promise<ReadResult> {
  if (file.size > MAX_BACKUP_BYTES) return { status: 'too-large' };
  try {
    return await store.importBackup(await file.text());
  } catch {
    return { status: 'unreadable' };
  }
}

export function refusedLine(ui: Text | typeof common, status: Exclude<ReadResult['status'], 'ok'>) {
  if (status === 'newer') return ui.restoreNewer;
  if (status === 'too-large') return ui.restoreTooLarge;
  return status === 'unreadable' ? ui['export.failed'] : ui.restoreNotOurs;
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
