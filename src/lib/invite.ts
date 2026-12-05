import { Share } from 'react-native';

// Friend invites: a link (and the same link as a QR code) that opens your Add-friend page.
// It always points at the website, so anyone can open it in a browser, with or without the app.
const SITE_URL = 'https://trydormant.vercel.app';

export function inviteLink(userId: string) {
  return `${SITE_URL}/add-friend/${userId}`;
}

// Opens the phone's share sheet (Messages, WhatsApp, copy, ...) with your invite link
export async function shareInvite(userId: string) {
  const url = inviteLink(userId);
  await Share.share({ message: `Add me on Dormant so we can see when each other are studying: ${url}`, url });
}

// Group invites (like WhatsApp group links): /join/<code> shows the group and a Join button.
export function groupInviteLink(code: string) {
  return `${SITE_URL}/join/${code}`;
}

export async function shareGroupInvite(groupName: string, code: string) {
  const url = groupInviteLink(code);
  await Share.share({ message: `Join ${groupName} on Dormant: ${url}`, url });
}
