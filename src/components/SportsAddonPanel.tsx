import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { Input, InputField } from '@/components/ui/input';
import { Button, ButtonText } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { SportsAddonService, type SportsAddonMeta, type SportsAddonStream } from '@/src/services/SportsAddonService';
import type { RootStackParamList } from '@/src/navigation/types';
import type { LiveChannel, LiveStream } from '@/src/services/DaddyLiveService';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export const SportsAddonPanel = () => {
  const navigation = useNavigation<Nav>();
  const [url, setUrl] = useState(SportsAddonService.defaultUrl);
  const [draft, setDraft] = useState(SportsAddonService.defaultUrl);
  const [events, setEvents] = useState<SportsAddonMeta[]>([]);
  const [streams, setStreams] = useState<Record<string, SportsAddonStream[]>>({});
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (base: string) => {
    setLoading(true);
    setError(null);
    try {
      const rows = await SportsAddonService.getLiveEvents(base);
      setEvents(rows);
      setStreams({});
    } catch (e) {
      setEvents([]);
      setError(e instanceof Error ? e.message : 'Could not load live sports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void SportsAddonService.getUrl().then((saved) => {
      if (!active) return;
      setUrl(saved);
      setDraft(saved);
      void load(saved);
    }).catch(() => { if (active) void load(SportsAddonService.defaultUrl); });
    return () => { active = false; };
  }, [load]);

  const saveServer = useCallback(async () => {
    setSaving(true);
    try {
      const saved = await SportsAddonService.setUrl(draft);
      setUrl(saved);
      setDraft(saved);
      await load(saved);
    } catch (e) {
      Alert.alert('Sports server', e instanceof Error ? e.message : 'Could not save server URL.');
    } finally {
      setSaving(false);
    }
  }, [draft, load]);

  const toggleEvent = useCallback(async (event: SportsAddonMeta) => {
    if (expanded === event.id) {
      setExpanded(null);
      return;
    }
    setExpanded(event.id);
    if (streams[event.id]) return;
    try {
      const found = await SportsAddonService.getStreams(url, event.id);
      setStreams((current) => ({ ...current, [event.id]: found }));
    } catch (e) {
      Alert.alert('Streams unavailable', e instanceof Error ? e.message : 'Could not load streams.');
      setStreams((current) => ({ ...current, [event.id]: [] }));
    }
  }, [expanded, streams, url]);

  const play = useCallback((event: SportsAddonMeta, stream: SportsAddonStream) => {
    if (stream.externalUrl) {
      void Linking.openURL(stream.externalUrl).catch(() =>
        Alert.alert('Cannot open stream', 'Your device could not open this web stream.'),
      );
      return;
    }
    if (!stream.url) return;
    const channel: LiveChannel = {
      id: event.id,
      name: event.name,
      categories: event.genres ?? [],
      eventTitles: [event.name],
      streamUrl: stream.url,
    };
    const liveStream: LiveStream = {
      url: stream.url,
      headers: stream.behaviorHints?.proxyHeaders?.request ?? {},
      embedUrl: '',
    };
    navigation.navigate('LivePlayer', { channel, channels: [channel], stream: liveStream });
  }, [navigation]);

  return (
    <Box className="mb-4 rounded-xl border border-border bg-card p-3">
      <HStack className="items-center justify-between">
        <Heading size="md" bold className="text-foreground">Pi Live Sports</Heading>
        <Button size="sm" variant="outline" onPress={() => void load(url)}>
          <ButtonText>Refresh</ButtonText>
        </Button>
      </HStack>
      <Text size="xs" className="mt-1 text-muted-foreground">
        Live events and stream sources from your Stremio sports add-on
      </Text>
      <VStack space="xs" className="mt-3">
        <Input>
          <InputField
            value={draft}
            onChangeText={setDraft}
            placeholder="http://192.168.4.112:7000"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
          />
        </Input>
        <Button size="sm" onPress={() => void saveServer()} disabled={saving}>
          <ButtonText>{saving ? 'Checking server…' : 'Save sports server'}</ButtonText>
        </Button>
      </VStack>
      {loading ? (
        <HStack className="items-center justify-center py-4">
          <Spinner size="small" />
          <Text size="sm" className="ml-2 text-muted-foreground">Loading live events…</Text>
        </HStack>
      ) : error ? (
        <Text size="sm" className="py-3 text-muted-foreground">{error}</Text>
      ) : events.length === 0 ? (
        <Text size="sm" className="py-3 text-muted-foreground">No live events are listed right now.</Text>
      ) : (
        <VStack space="sm" className="mt-3">
          {events.slice(0, 30).map((event) => {
            const choices = streams[event.id];
            return (
              <Box key={event.id} className="rounded-lg bg-background p-3">
                <Button size="sm" variant="outline" onPress={() => void toggleEvent(event)}>
                  <ButtonText>{expanded === event.id ? 'Hide' : 'View streams'} · {event.name}</ButtonText>
                </Button>
                {expanded === event.id ? (
                  <VStack space="xs" className="mt-2">
                    {!choices ? (
                      <HStack className="items-center py-2"><Spinner size="small" /><Text size="xs" className="ml-2 text-muted-foreground">Finding streams…</Text></HStack>
                    ) : choices.filter((s) => s.url || s.externalUrl).length === 0 ? (
                      <Text size="xs" className="text-muted-foreground">No playable streams are available for this event.</Text>
                    ) : choices.filter((s) => s.url || s.externalUrl).map((stream, index) => (
                      <Button key={stream.url ?? stream.externalUrl ?? String(index)} size="sm" onPress={() => play(event, stream)}>
                        <ButtonText>{stream.title?.split('\n')[0] || stream.name || 'Open stream'}{stream.resolution ? ' · ' + stream.resolution : ''}</ButtonText>
                      </Button>
                    ))}
                  </VStack>
                ) : null}
                {event.description ? <Text size="xs" className="mt-2 text-muted-foreground" numberOfLines={2}>{event.description}</Text> : null}
              </Box>
            );
          })}
        </VStack>
      )}
    </Box>
  );
};
