import { useState } from 'react';
import { Alert } from 'react-native';
import { AdminService } from '@/src/services/AdminService';
import { WatchLogService } from '@/src/services/WatchLogService';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Download, ShieldCheck } from 'lucide-react-native';
import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Heading } from '@/components/ui/heading';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Input, InputField } from '@/components/ui/input';
import { Button, ButtonText } from '@/components/ui/button';
import { Focusable } from '@/src/components/Focusable';
import { useAdmin } from '@/src/hooks/useAdmin';
import { useProfiles } from '@/src/hooks/useProfiles';
import { recoverPin } from '@/src/profiles/profileLogic';
import { ScrollView } from '@/components/ui/scroll-view';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import type { RootStackParamList } from '@/src/navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/** Admin: PIN-protected, device-wide controls. Downloads are OFF by default. */
export const AdminScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const {
    hasPin, verifyPin, setPin, downloadsEnabled, setDownloadsEnabled,
    sportsEnabled, profileCreationEnabled, partyEnabled, setFlag,
  } = useAdmin();
  const { profiles, updateProfile } = useProfiles();
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPinText] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    setError(null);
    if (!/^\d{4}$/.test(pin)) {
      setError('Use exactly 4 digits.');
      return;
    }
    if (!hasPin) {
      if (pin !== confirm) {
        setError('The two PINs do not match.');
        return;
      }
      setPin(pin);
      setUnlocked(true);
    } else if (verifyPin(pin)) {
      setUnlocked(true);
    } else {
      setError('Wrong PIN.');
    }
    setPinText('');
    setConfirm('');
  };

  return (
    <Box className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <HStack space="md" className="items-center px-4 py-3">
        <Focusable
          onPress={() => navigation.goBack()}
          hitSlop={12}
          className="rounded-full"
          focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
        >
          <Icon as={ArrowLeft} size="xl" className="text-foreground" />
        </Focusable>
        <Heading size="xl" bold className="flex-1 text-foreground">
          Admin
        </Heading>
      </HStack>

      {!unlocked ? (
        <VStack space="md" className="px-4">
          <HStack space="sm" className="items-center">
            <Icon as={ShieldCheck} className="text-foreground" />
            <Text className="text-foreground">
              {hasPin ? 'Enter the admin PIN' : 'Create an admin PIN (4 digits)'}
            </Text>
          </HStack>
          <Input>
            <InputField
              value={pin}
              onChangeText={setPinText}
              placeholder="PIN"
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
            />
          </Input>
          {!hasPin ? (
            <Input>
              <InputField
                value={confirm}
                onChangeText={setConfirm}
                placeholder="Confirm PIN"
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
              />
            </Input>
          ) : null}
          {error ? <Text className="text-red-400">{error}</Text> : null}
          <Button onPress={submit}>
            <ButtonText>{hasPin ? 'Unlock' : 'Save PIN'}</ButtonText>
          </Button>
        </VStack>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <VStack space="sm" className="px-4">
          <Focusable
            onPress={() => setDownloadsEnabled(!downloadsEnabled)}
            className="rounded-lg"
            focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
          >
            <HStack className="items-center rounded-lg bg-card px-4 py-4">
              <Icon as={Download} className="text-foreground" />
              <VStack className="ml-3 flex-1">
                <Text className="text-foreground">Allow downloads</Text>
                <Text size="xs" className="text-muted-foreground">
                  {downloadsEnabled
                    ? 'On: everyone on this device can download.'
                    : 'Off: downloads are hidden and blocked for everyone.'}
                </Text>
              </VStack>
              <Box
                className={`h-7 w-12 justify-center rounded-full p-0.5 ${
                  downloadsEnabled ? 'bg-primary' : 'bg-background'
                }`}
              >
                <Box
                  className={`h-6 w-6 rounded-full bg-foreground ${
                    downloadsEnabled ? 'ml-5' : 'ml-0'
                  }`}
                />
              </Box>
            </HStack>
          </Focusable>
          <ToggleRow
            label="Show Sports tab"
            on={sportsEnabled}
            onText="On: the Sports tab is visible."
            offText="Off: the Sports tab is hidden for everyone."
            onPress={() => setFlag('sportsEnabled', !sportsEnabled)}
          />
          <ToggleRow
            label="Allow new profiles"
            on={profileCreationEnabled}
            onText="On: anyone can add a profile."
            offText="Off: nobody can add profiles."
            onPress={() => setFlag('profileCreationEnabled', !profileCreationEnabled)}
          />
          <ToggleRow
            label="Allow watch party"
            on={partyEnabled}
            onText="On: Join watch party is available."
            offText="Off: Join watch party is hidden."
            onPress={() => setFlag('partyEnabled', !partyEnabled)}
          />
          <Text size="xs" className="text-muted-foreground">
            This applies to every profile on this device. The PIN is a casual lock, not strong security.
          </Text>

          <Heading size="md" className="mt-4 text-foreground">Profile PINs</Heading>
          <Text size="xs" className="text-muted-foreground">
            For helping someone who is locked out. Only you can see this, behind the admin PIN.
          </Text>
          {profiles.map((p) => {
            const pinText = recoverPin(p.pinHash, p.id);
            return (
              <HStack key={p.id} space="md" className="items-center rounded-lg bg-card px-4 py-3">
                <Text>{p.avatar}</Text>
                <VStack className="flex-1">
                  <Text className="text-foreground">{p.name}</Text>
                  <Text size="xs" className="text-muted-foreground">
                    {p.pinHash ? `PIN: ${pinText ?? 'unknown'}` : 'No PIN'}
                  </Text>
                </VStack>
                {p.pinHash ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onPress={() =>
                      updateProfile(p.id, { name: p.name, color: p.color, avatar: p.avatar, pin: null })
                    }
                  >
                    <ButtonText>Remove PIN</ButtonText>
                  </Button>
                ) : null}
              </HStack>
            );
          })}

          <Heading size="md" className="mt-4 text-foreground">Other tools</Heading>
          <Button
            variant="outline"
            onPress={() =>
              Alert.alert('Change admin PIN', 'You will be asked for a new PIN next time.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Change',
                  onPress: () => {
                    setUnlocked(false);
                    AdminService.clearPin();
                  },
                },
              ])
            }
          >
            <ButtonText>Change admin PIN</ButtonText>
          </Button>
          {profiles.map((p) => (
            <Button
              key={`clear-${p.id}`}
              variant="outline"
              onPress={() =>
                Alert.alert(`Clear ${p.name}'s watch stats?`, 'This removes their hours, streak and finished list. It cannot be undone.', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Clear',
                    style: 'destructive',
                    onPress: () => void WatchLogService.clearFor(p.id),
                  },
                ])
              }
            >
              <ButtonText>Clear {p.name}'s watch stats</ButtonText>
            </Button>
          ))}
        </VStack>
        </ScrollView>
      )}
    </Box>
  );
};

const ToggleRow = ({
  label,
  on,
  onText,
  offText,
  onPress,
}: {
  label: string;
  on: boolean;
  onText: string;
  offText: string;
  onPress: () => void;
}) => (
  <Focusable onPress={onPress} className="rounded-lg" focusedClassName={TV_FOCUS_BORDER_CLASSNAME}>
    <HStack className="items-center rounded-lg bg-card px-4 py-4">
      <VStack className="flex-1">
        <Text className="text-foreground">{label}</Text>
        <Text size="xs" className="text-muted-foreground">{on ? onText : offText}</Text>
      </VStack>
      <Box className={`h-7 w-12 justify-center rounded-full p-0.5 ${on ? 'bg-primary' : 'bg-background'}`}>
        <Box className={`h-6 w-6 rounded-full bg-foreground ${on ? 'ml-5' : 'ml-0'}`} />
      </Box>
    </HStack>
  </Focusable>
);
