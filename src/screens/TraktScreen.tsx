import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Heading } from '@/components/ui/heading';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Input, InputField } from '@/components/ui/input';
import { Button, ButtonText } from '@/components/ui/button';
import { ScrollView } from '@/components/ui/scroll-view';
import { Focusable } from '@/src/components/Focusable';
import { useProfiles } from '@/src/hooks/useProfiles';
import { TraktService, type DeviceCode } from '@/src/services/TraktService';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import type { RootStackParamList } from '@/src/navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export const TraktScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { activeProfile } = useProfiles();
  const [configured, setConfigured] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [code, setCode] = useState<DeviceCode | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const stopRef = useRef(false);

  const refresh = useCallback(async () => {
    setConfigured(await TraktService.isConfigured());
    const tokens = await TraktService.getTokens();
    setLinked(!!tokens);
    setUsername(tokens ? await TraktService.getUsername() : null);
  }, []);

  useEffect(() => {
    void refresh();
    return () => {
      stopRef.current = true;
    };
  }, [refresh]);

  const saveApp = async () => {
    await TraktService.setApp({ clientId, clientSecret });
    setClientId('');
    setClientSecret('');
    await refresh();
  };

  const connect = async () => {
    setStatus(null);
    stopRef.current = false;
    try {
      const dc = await TraktService.startDeviceLogin();
      setCode(dc);
      const ok = await TraktService.pollDeviceLogin(dc, () => stopRef.current);
      setCode(null);
      setStatus(ok ? 'Connected!' : 'Not connected. The code expired or was denied.');
      await refresh();
    } catch (e) {
      setCode(null);
      setStatus(e instanceof Error ? e.message : 'Could not reach Trakt.');
    }
  };

  const disconnect = async () => {
    stopRef.current = true;
    await TraktService.disconnect();
    setCode(null);
    await refresh();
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
          Trakt
        </Heading>
      </HStack>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <VStack space="md" className="px-4">
          <Text className="text-muted-foreground">
            Link a Trakt account for {activeProfile.name}. What this profile watches is then added to that
            account's Trakt history. Each profile links its own account.
          </Text>

          {!configured ? (
            <VStack space="sm" className="rounded-lg bg-card p-4">
              <Text className="text-foreground">One-time setup</Text>
              <Text size="xs" className="text-muted-foreground">
                Create a free app at trakt.tv/oauth/applications (redirect URI: urn:ietf:wg:oauth:2.0:oob),
                then paste its Client ID and Client Secret here.
              </Text>
              <Input>
                <InputField value={clientId} onChangeText={setClientId} placeholder="Client ID" autoCapitalize="none" autoCorrect={false} />
              </Input>
              <Input>
                <InputField value={clientSecret} onChangeText={setClientSecret} placeholder="Client Secret" autoCapitalize="none" autoCorrect={false} secureTextEntry />
              </Input>
              <Button onPress={saveApp} isDisabled={!clientId.trim() || !clientSecret.trim()}>
                <ButtonText>Save</ButtonText>
              </Button>
            </VStack>
          ) : linked ? (
            <VStack space="sm" className="rounded-lg bg-card p-4">
              <Text className="text-foreground">Connected{username ? ` as ${username}` : ''}</Text>
              <Button variant="outline" onPress={disconnect}>
                <ButtonText>Disconnect</ButtonText>
              </Button>
            </VStack>
          ) : code ? (
            <VStack space="sm" className="items-center rounded-lg bg-card p-4">
              <Text className="text-muted-foreground">On your phone or computer, open</Text>
              <Text className="text-foreground" onPress={() => Linking.openURL(code.verificationUrl)}>
                {code.verificationUrl}
              </Text>
              <Text className="text-muted-foreground">and enter this code:</Text>
              <Heading size="3xl" bold className="text-foreground">{code.userCode}</Heading>
              <Text size="xs" className="text-muted-foreground">Waiting for you to approve…</Text>
              <Button variant="outline" onPress={disconnect}>
                <ButtonText>Cancel</ButtonText>
              </Button>
            </VStack>
          ) : (
            <Button onPress={connect}>
              <ButtonText>Connect to Trakt</ButtonText>
            </Button>
          )}
          {status ? <Text className="text-muted-foreground">{status}</Text> : null}
        </VStack>
      </ScrollView>
    </Box>
  );
};
