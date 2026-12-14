import { AppText } from '@/components/AppText';
import { Heading } from '@/components/Heading';
import { BackButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { size, useColors } from '@/constants/theme';
import { Linking, View } from 'react-native';

// The privacy policy: /privacy on the website, linked from the App Store and TestFlight. Open to
// everyone, logged in or not (it's outside both of the root layout's guards). Keep it true: when
// dormant starts keeping something new, or sends something to another service, say so here and
// change the date.
const UPDATED = 'December 9, 2026';
const CONTACT = 'lisop000@gmail.com';

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: 'What you give us',
    body: [
      'Your account: your email address, password (stored only as a secure hash by our login provider, never readable by us), name, username, and the college house you live in if you set it.',
      'Your profile photo, group photos and photos of study spots you suggest, if you add them.',
      'Your study sessions: which spot, when they started and ended, pauses, topics you tag, friends you tag as studying with you, and notes.',
      'Timelapses you choose to post, with their caption and song. A timelapse is recorded on your own device and only uploaded when you post it.',
      'What you send other people: messages, group chats, comments, reactions and plans.',
      'Your friends and the groups you join.',
    ],
  },
  {
    title: 'Location',
    body: [
      'With your permission, dormant uses your location while the app is open to suggest the study spot you’re at and to end your session when you leave it. That happens on your device: your location isn’t sent to us.',
      'The one exception: when you place one of your own study spots where you are, that spot’s position is saved, so it can be suggested when you’re there.',
      'You can turn location off at any time in your phone’s Settings, or in Profile choose your default spot instead of the nearest one.',
    ],
  },
  {
    title: 'Who sees what',
    body: [
      'Friends see where you’re studying while a session is running, unless you hide it (Friends tab → Change). For a personal spot, friends see the name you gave it but not its photo or location; for your dorm, they see only that you’re in your dorm. They see the timelapses you post, your streak and your study hours on the leaderboard.',
      'Messages and group chats are seen by the people in them. Comments and reactions are seen by anyone who can see the post.',
      'We don’t sell your information, and we don’t show ads.',
    ],
  },
  {
    title: 'Services we use',
    body: [
      'Supabase stores your account and everything above, and handles logging in. Your photos and timelapse videos are stored with Cloudflare.',
      'Vercel hosts the website.',
      'When you search for a song, the search goes to Apple’s iTunes Search. When you search for a GIF, the search goes to Giphy. When you type a study spot’s address, it’s looked up on OpenStreetMap. These services see the search, not who you are.',
      'If you report someone or something they posted, we keep the report and a copy of what was reported so the dormant team can review it. If you block someone, we keep who you blocked so we can keep them away from you.',
      'If posting a timelapse fails, we save a short technical report (your browser or phone model, storage space, and what went wrong) to fix the problem.',
    ],
  },
  {
    title: 'Deleting your data',
    body: [
      'You can unshare a timelapse, delete a comment or unsend a message at any time.',
      'Deleting your account (Profile → Delete account) deletes your profile, profile photos, sessions, timelapses (photos and videos), posts, messages, comments, reactions and friendships. Study spots and groups you created stay for the people who use them, without your name, and so do photos you added to a study spot.',
      `You can also email ${CONTACT} to ask what we keep about you, or about anything else to do with your data.`,
    ],
  },
  {
    title: 'Children',
    body: ['dormant is for college students and isn’t meant for anyone under 13.'],
  },
  {
    title: 'Changes',
    body: ['If this policy changes, the new version will be on this page with a new date.'],
  },
];

export default function PrivacyScreen() {
  const colors = useColors();
  return (
    <Screen scroll desktopWidth="form" style={{ paddingTop: 8 }}>
      <BackButton fallback="/" />
      <View style={{ gap: 4 }}>
        <Heading mobileSize={size.logo}>Privacy policy</Heading>
        <AppText size={14} color={colors.mutedStrong}>Last updated {UPDATED}</AppText>
      </View>
      <AppText>
        dormant is a study app for students: you lock in at a study spot, see where your friends are studying and share timelapses of your sessions. This page explains what dormant keeps about you, who can see it and how to delete it.
      </AppText>
      {SECTIONS.map((section) => (
        <View key={section.title} style={{ gap: 8 }}>
          <Heading level={2} mobileSize={20}>{section.title}</Heading>
          {section.body.map((paragraph) => (
            <AppText key={paragraph}>{paragraph}</AppText>
          ))}
        </View>
      ))}
      <AppText
        weight="semibold"
        color={colors.sage}
        accessibilityRole="link"
        onPress={() => Linking.openURL(`mailto:${CONTACT}`)}
      >
        Contact: {CONTACT}
      </AppText>
    </Screen>
  );
}
