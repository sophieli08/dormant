// The website makes and shares the video itself (ShareCard.tsx, webShare.ts); only the iOS app uses
// this (shareVideo.native.ts).
export async function shareVideoFile(_url: string, _sessionId: string): Promise<void> {
  throw new Error('Not on the website');
}
