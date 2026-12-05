// name: the file's name without the extension ("dormant Thu, Dec 5, 2.10 PM, Van Pelt")
export async function shareFileOnWeb(blob: Blob, name = 'dormant-timelapse') {
  const filename = `${name}.${blob.type === 'video/mp4' ? 'mp4' : 'webm'}`;
  const file = new File([blob], filename, { type: blob.type });
  if (canShareFile(file)) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared' as const;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return 'cancelled' as const;
      if ((error as Error).name !== 'NotAllowedError') throw error;
      // Encoding outlasted the tap's transient activation. The download still works.
    }
  }
  downloadFile(blob, filename);
  return 'downloaded' as const;
}

/** Whether this browser can hand a file to the share sheet (phones: yes; most desktops: no). */
export function canShareFile(file?: File) {
  const probe = file ?? new File([new Blob([''], { type: 'video/mp4' })], 'x.mp4', { type: 'video/mp4' });
  return typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [probe] });
}

export function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
