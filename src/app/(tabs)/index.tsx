import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SpotCard } from '@/components/SpotCard';
import { StatCard } from '@/components/StatCard';
import { TextField } from '@/components/TextField';
import { colors, size } from '@/constants/theme';
import { getFriendsStudying, getSpots } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/useApi';
import { useState } from 'react';
import { View } from 'react-native';

// TEMPORARY preview of every component (Step 4). The real Home is built in Step 7.
export default function Home() {
  const { signOut } = useAuth();
  const { data: spots } = useApi(() => getSpots());
  const { data: friends } = useApi(() => getFriendsStudying());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <Screen scroll>
      <AppText weight="bold" size={size.h1}>Component preview</AppText>

      <View style={{ flexDirection: 'row', gap: 14 }}>
        <StatCard icon="flame" iconColor={colors.flame} value="8" label="day streak" />
        <StatCard icon="stats-chart" value="16.5h" label="this week" />
      </View>

      <Button big title="Lock in" icon="play-circle-outline" onPress={() => alert('Lock in!')} />

      <TextField icon="mail-outline" placeholder="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
      <TextField icon="lock-closed-outline" placeholder="Password" value={password} onChangeText={setPassword} secure />
      <TextField icon="mail-outline" placeholder="Email" value="abc@gmail.com" error="Please use your Penn email (@upenn.edu)" />

      {spots && <SpotCard spot={spots[1]} short />}
      {spots && <SpotCard spot={spots[2]} />}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {friends?.map((f) => <Avatar key={f.id} source={f.avatar} online />)}
      </View>

      <Button title="Log out" onPress={signOut} />
    </Screen>
  );
}