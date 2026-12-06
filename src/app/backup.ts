const NAME = 'sailing-school-antigrafo.txt';

export type ExportResult = 'shared' | 'download' | 'cancelled' | 'failed';

/**
 * Phones: the share sheet, because a home screen app on iOS cannot download reliably.
 * The text must be ready before the tap: Safari refuses to share after a wait.
 */
export async function giveBackup(text: string): Promise<ExportResult> {
  const file = new File([text], NAME, { type: 'text/plain' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      return (error as Error).name === 'AbortError' ? 'cancelled' : 'failed';
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = NAME;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'download';
}
