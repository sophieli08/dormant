export async function shareFileOnWeb(blob: Blob) {
  const filename = `dormant-timelapse.${blob.type === 'video/mp4' ? 'mp4' : 'webm'}`;
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My study timelapse' });
      return;
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      if ((error as Error).name !== 'NotAllowedError') throw error;
      // Encoding outlasted the tap's transient activation. The download still works.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
