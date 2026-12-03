// Website only: hand a file (the timelapse video made in the browser) to the phone's share sheet
// (Save to Photos, Messages, Instagram...) when the browser can share files, otherwise download it.
export async function shareFileOnWeb(url: string, filename: string, type: string) {
  const file = new File([await (await fetch(url)).blob()], filename, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My study timelapse' });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') throw new Error('Couldn’t share it. Try again.'); // AbortError: they closed the sheet
    }
  } else {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
