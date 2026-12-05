export function createDownloadUrl(
  buffer: ArrayBuffer,
  mimeType: string
): string {
  const blob = new Blob([buffer], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function revokeDownloadUrl(url?: string): void {
  if (url) {
    URL.revokeObjectURL(url);
  }
}

export function triggerFileDownload(url: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}
