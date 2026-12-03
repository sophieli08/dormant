// Ask "are you sure?" and wait for the answer: `if (await confirm('End session?')) ...`
// Uses the browser's built-in confirm box. (okText is kept for the callers; browsers always say OK.)
export function confirm(title: string, message?: string, okText = 'OK'): Promise<boolean> {
  void okText;
  return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
}
