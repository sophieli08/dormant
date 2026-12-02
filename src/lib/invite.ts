import * as Linking from 'expo-linking';
import { Share } from 'react-native';

// Friend invites: a link (and the same link as a QR code) that opens your Add-friend page.
// In Expo Go it's an exp:// link that works while the dev server runs; in the real app it's dormant://.

export function inviteLink(userId: string) {
  return Linking.createURL(`/add-friend/${userId}`);
}

// The person id inside an invite link or scanned QR code, or null if it isn't one of ours
export function personIdFromLink(text: string) {
  return text.match(/add-friend\/([0-9a-f-]{36})/i)?.[1] ?? null;
}

// Opens the phone's share sheet (Messages, WhatsApp, copy, ...) with your invite link
export async function shareInvite(userId: string) {
  const url = inviteLink(userId);
  await Share.share({ message: `Add me on Dormant so we can see when each other are studying: ${url}`, url });
}
