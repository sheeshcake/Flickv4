import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Modal, RefreshControl, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Trophy } from 'lucide-react-native';
import { Box } from '@/components/ui/box';
import { Center } from '@/components/ui/center';
import { HStack } from '@/components/ui/hstack';
import { VStack } from '@/components/ui/vstack';
import { Heading } from '@/components/ui/heading';
import { Text } from '@/components/ui/text';
import { Spinner } from '@/components/ui/spinner';
import { Input, InputField } from '@/components/ui/input';
import { Button, ButtonText } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Focusable } from '@/src/components/Focusable';
import { useDeviceKind } from '@/src/hooks/useDeviceKind';
import { getHorizontalPadding } from '@/src/utils/responsive';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import {
  dateForOffset,
  friendlySportsError,
  SPORTS,
  SportsService,
  type SportName,
  type SportsEvent,
} from '@/src/services/SportsService';
import {
  SportsPlaylistService,
  validatePlaylistUrl,
} from '@/src/services/SportsPlaylistService';
import { DaddyLiveService, type LiveChannel } from '@/src/services/DaddyLiveService';
import { matchChannels } from '@/src/utils/sportsMatch';
import { SportsAddonPanel } from '@/src/components/SportsAddonPanel';
import type { RootStackParamList } from '@/src/navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const DAYS = [
  { label: 'Yesterday', offset: -1 },
  { label: 'Today', offset: 0 },
  { label: 'Tomorrow', offset: 1 },
];

const Chip = ({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) => (
  <Focusable
    onPress={onPress}
    className={`rounded-full px-4 py-2 ${
      active
        ? 'border border-primary/40 bg-primary/20'
        : 'border border-border bg-card'
    }`}
    focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
  >
    <Text size="sm" className={active ? 'font-semibold text-foreground' : 'text-foreground'}>
      {label}
    </Text>
  </Focusable>
);

const formatStart = (event: SportsEvent): string => {
  if (event.startsAt == null) return '';
  return new Date(event.startsAt).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const LiveSportsScreen = () => {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const deviceKind = useDeviceKind();
  const padding = getHorizontalPadding(deviceKind);

  const [sport, setSport] = useState<SportName>('Soccer');
  const [dayOffset, setDayOffset] = useState(0);
  const [events, setEvents] = useState<SportsEvent[]>([]);
  const [channels, setChannels] = useState<LiveChannel[]>([]);
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [playlistDraft, setPlaylistDraft] = useState('');
  const [playlistOpen, setPlaylistOpen] = useState(false);
  const [playlistError, setPlaylistError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');

  const loadEvents = useCallback(
    async (refresh = false) => {
      try {
        setError(null);
        setEvents(
          await SportsService.getEvents(dateForOffset(dayOffset), sport, { refresh }),
        );
      } catch (e) {
        setEvents([]);
        setError(friendlySportsError(e));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [dayOffset, sport],
  );

  const loadPlaylist = useCallback(async () => {
    try {
      const url = await SportsPlaylistService.getUrl();
      setPlaylistUrl(url);
      setPlaylistDraft(url);
      setChannels(url ? await SportsPlaylistService.getChannels() : []);
      setPlaylistError(null);
    } catch {
      setChannels([]);
      setPlaylistError('Could not load that playlist.');
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadEvents(false);
  }, [loadEvents]);

  useEffect(() => {
    void loadPlaylist();
  }, [loadPlaylist]);

  // Auto-refresh scores while viewing today.
  useEffect(() => {
    if (dayOffset !== 0) return undefined;
    const id = setInterval(() => void loadEvents(true), 60000);
    return () => clearInterval(id);
  }, [dayOffset, loadEvents]);

  const savePlaylist = useCallback(async () => {
    const problem = validatePlaylistUrl(playlistDraft);
    if (problem) {
      setPlaylistError(problem);
      return;
    }
    await SportsPlaylistService.setUrl(playlistDraft);
    await loadPlaylist();
    setPlaylistOpen(false);
  }, [loadPlaylist, playlistDraft]);

  const playChannel = useCallback(
    async (channel: LiveChannel, pool: LiveChannel[]) => {
      try {
        const stream = await DaddyLiveService.getStream(channel.id);
        navigation.navigate('LivePlayer', { channel, channels: pool, stream });
        setPickerOpen(false);
      } catch {
        Alert.alert('Cannot play', 'That channel has no playable stream right now. Try another one.');
      }
    },
    [navigation],
  );

  const matches = useMemo(() => {
    const map = new Map<string, LiveChannel[]>();
    if (!channels.length) return map;
    for (const e of events) {
      const found = matchChannels(
        { home: e.home, away: e.away, league: e.league, title: e.title },
        channels,
      );
      if (found.length) map.set(e.id, found);
    }
    return map;
  }, [events, channels]);

  const onEventPress = useCallback(
    (found: LiveChannel[]) => {
      if (!playlistUrl) {
        setPlaylistOpen(true);
        Alert.alert(
          'Add a playlist first',
          'Games play from an M3U playlist link you provide. Paste it in the box at the top and tap Save playlist.',
        );
        return;
      }
      if (found.length) {
        void playChannel(found[0], found);
        return;
      }
      if (!channels.length) {
        Alert.alert('Playlist is empty', 'No channels were found in your playlist. Check the link and try again.');
        return;
      }
      setPickerQuery('');
      setPickerOpen(true);
    },
    [playlistUrl, channels, playChannel],
  );

  const pickerChannels = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = q ? channels.filter((c) => c.name.toLowerCase().includes(q)) : channels;
    return list.slice(0, 200);
  }, [channels, pickerQuery]);

  const renderEvent = useCallback(
    ({ item }: { item: SportsEvent }) => {
      const found = matches.get(item.id) ?? [];
      const hasScore = item.homeScore != null || item.awayScore != null;
      return (
        <Focusable
          onPress={() => onEventPress(found)}
          className="mb-2 rounded-xl"
          focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
        >
        <VStack className="rounded-xl bg-card px-4 py-3" space="xs">
          <HStack className="items-center justify-between">
            <Text size="xs" className="text-muted-foreground" numberOfLines={1}>
              {item.league}
            </Text>
            {item.state === 'live' ? (
              <Text size="xs" bold className="text-primary">
                LIVE
              </Text>
            ) : item.state === 'finished' ? (
              <Text size="xs" className="text-muted-foreground">
                Final
              </Text>
            ) : (
              <Text size="xs" className="text-muted-foreground">
                {formatStart(item)}
              </Text>
            )}
          </HStack>
          {item.home && item.away ? (
            <>
              <HStack className="items-center justify-between">
                <Text className="mr-3 flex-1 text-foreground" numberOfLines={1}>
                  {item.home}
                </Text>
                {hasScore ? (
                  <Text bold className="text-foreground">
                    {item.homeScore ?? '-'}
                  </Text>
                ) : null}
              </HStack>
              <HStack className="items-center justify-between">
                <Text className="mr-3 flex-1 text-foreground" numberOfLines={1}>
                  {item.away}
                </Text>
                {hasScore ? (
                  <Text bold className="text-foreground">
                    {item.awayScore ?? '-'}
                  </Text>
                ) : null}
              </HStack>
            </>
          ) : (
            <Text className="text-foreground" numberOfLines={2}>
              {item.title}
            </Text>
          )}
          {found.length ? (
            <HStack space="sm" className="flex-wrap pt-1">
              {found.map((channel) => (
                <Focusable
                  key={channel.id}
                  onPress={() => void playChannel(channel, found)}
                  className="rounded-full bg-primary px-3 py-1"
                  focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
                >
                  <Text size="xs" bold className="text-primary-foreground">
                    Watch · {channel.name}
                  </Text>
                </Focusable>
              ))}
            </HStack>
          ) : null}
          <Text size="xs" className="pt-1 text-muted-foreground">
            {!playlistUrl
              ? 'Tap to add a playlist and watch'
              : found.length
                ? 'Tap to watch'
                : 'No matching channel. Tap to choose one'}
          </Text>
        </VStack>
        </Focusable>
      );
    },
    [matches, playChannel, onEventPress, playlistUrl],
  );

  return (
    <Box className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <Box style={{ paddingHorizontal: padding }} className="pb-3 pt-2">
        <HStack className="items-center justify-between">
          <Heading size="xl" bold className="text-foreground">
            Live Sports
          </Heading>
          <HStack space="sm">
            <Chip label="⭐ My teams" active={false} onPress={() => navigation.navigate('MyTeams')} />
            <Chip
              label={playlistUrl ? 'Playlist ✓' : 'Add playlist'}
              active={playlistOpen}
              onPress={() => setPlaylistOpen((v) => !v)}
            />
          </HStack>
        </HStack>

        {playlistOpen ? (
          <VStack space="sm" className="mt-3">
            <Text size="xs" className="text-muted-foreground">
              Paste the link to an M3U playlist you have the right to watch. Games
              are matched to its channels by team and league name. Leave empty to
              remove it.
            </Text>
            <Input>
              <InputField
                placeholder="https://example.com/playlist.m3u"
                value={playlistDraft}
                onChangeText={setPlaylistDraft}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
              />
            </Input>
            {playlistError ? (
              <Text size="xs" className="text-primary">
                {playlistError}
              </Text>
            ) : null}
            <Button onPress={() => void savePlaylist()}>
              <ButtonText>Save playlist</ButtonText>
            </Button>
          </VStack>
        ) : null}

        <HStack space="sm" className="mt-3">
          {DAYS.map((d) => (
            <Chip
              key={d.offset}
              label={d.label}
              active={dayOffset === d.offset}
              onPress={() => setDayOffset(d.offset)}
            />
          ))}
        </HStack>
      </Box>

      <Box style={{ paddingHorizontal: padding }}>
        <SportsAddonPanel />
      </Box>

      <Box className="mb-3">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: padding, gap: 8, flexDirection: 'row' }}
        >
          {SPORTS.map((name) => (
            <Chip key={name} label={name} active={sport === name} onPress={() => setSport(name)} />
          ))}
        </ScrollView>
      </Box>

      {loading ? (
        <Center className="flex-1">
          <Spinner size="large" color="#E50914" />
        </Center>
      ) : error ? (
        <Center className="flex-1 px-8">
          <VStack space="lg" className="items-center">
            <Icon as={Trophy} size="xl" className="text-muted-foreground" />
            <Text className="text-center text-muted-foreground">{error}</Text>
            <Button
              variant="outline"
              onPress={() => {
                setLoading(true);
                void loadEvents(true);
              }}
            >
              <ButtonText>Try again</ButtonText>
            </Button>
          </VStack>
        </Center>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(e) => e.id}
          renderItem={renderEvent}
          contentContainerStyle={{
            paddingHorizontal: padding,
            paddingBottom: insets.bottom + 24,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadEvents(true);
              }}
              tintColor="#E50914"
            />
          }
          ListEmptyComponent={
            <Center className="mt-16">
              <Text className="text-muted-foreground">
                No {sport.toLowerCase()} games listed for this day.
              </Text>
            </Center>
          }
        />
      )}

      <Modal visible={pickerOpen} animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <Box className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
          <VStack space="sm" className="px-4 pb-2 pt-3">
            <Heading size="lg" bold className="text-foreground">Choose a channel</Heading>
            <Input>
              <InputField
                placeholder="Search channels"
                value={pickerQuery}
                onChangeText={setPickerQuery}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </Input>
          </VStack>
          <FlatList
            data={pickerChannels}
            keyExtractor={(c) => c.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 16 }}
            renderItem={({ item }) => (
              <Focusable
                onPress={() => void playChannel(item, channels)}
                className="mb-2 rounded-lg"
                focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
              >
                <Box className="rounded-lg bg-card px-4 py-3">
                  <Text className="text-foreground" numberOfLines={1}>{item.name}</Text>
                </Box>
              </Focusable>
            )}
            ListEmptyComponent={<Text className="mt-8 text-center text-muted-foreground">No channels match.</Text>}
          />
          <Box className="px-4 pb-4" style={{ paddingBottom: insets.bottom + 12 }}>
            <Button variant="outline" onPress={() => setPickerOpen(false)}>
              <ButtonText>Close</ButtonText>
            </Button>
          </Box>
        </Box>
      </Modal>
    </Box>
  );
};
