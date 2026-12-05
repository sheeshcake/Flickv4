import { useCallback, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Shuffle } from 'lucide-react-native';
import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Heading } from '@/components/ui/heading';
import { Icon } from '@/components/ui/icon';
import { Image } from '@/components/ui/image';
import { Text } from '@/components/ui/text';
import { Button, ButtonText } from '@/components/ui/button';
import { ScrollView } from '@/components/ui/scroll-view';
import { Focusable } from '@/src/components/Focusable';
import { useProfiles } from '@/src/hooks/useProfiles';
import { scopedKey } from '@/src/profiles/profileLogic';
import { readLogFor } from '@/src/services/WatchLogService';
import { TMDBService } from '@/src/services/TMDBService';
import { getTitle, type MediaItem } from '@/src/types';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import type { RootStackParamList } from '@/src/navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const idKey = (i: Pick<MediaItem, 'id' | 'media_type'>) => `${i.media_type ?? 'movie'}-${i.id}`;

const readJson = async <T,>(key: string): Promise<T | null> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

/** Pick something from everyone's My Lists that nobody in the room has finished. */
export const MovieNightScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { profiles, activeProfile } = useProfiles();
  const [selected, setSelected] = useState<string[]>([activeProfile.id]);
  const [pick, setPick] = useState<MediaItem | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const choose = useCallback(async () => {
    if (selected.length === 0) {
      setMessage('Pick who is watching first.');
      return;
    }
    setBusy(true);
    setMessage(null);
    const seen = new Set<string>();
    const pool = new Map<string, MediaItem>();
    for (const id of selected) {
      const list = (await readJson<MediaItem[]>(scopedKey('flick.myList', id))) ?? [];
      list.forEach((i) => pool.set(idKey(i), i));
      const finished =
        (await readJson<{ item: MediaItem }[]>(scopedKey('flick.finishedMovies', id))) ?? [];
      finished.forEach((e) => seen.add(idKey(e.item)));
      const log = await readLogFor(id);
      log.events.forEach((e) => seen.add(`${e.media}-${e.id}`));
    }
    const candidates = [...pool.entries()].filter(([k]) => !seen.has(k)).map(([, v]) => v);
    setBusy(false);
    if (candidates.length === 0) {
      setPick(null);
      setMessage('Nothing new on the lists. Add titles to My List, then try again.');
      return;
    }
    let next = candidates[Math.floor(Math.random() * candidates.length)];
    if (candidates.length > 1 && pick && idKey(next) === idKey(pick)) {
      next = candidates.find((c) => idKey(c) !== idKey(pick)) ?? next;
    }
    setPick(next);
  }, [selected, pick]);

  const poster = pick ? TMDBService.getImageUrl(pick.poster_path, 'w500') : null;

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
          Movie night
        </Heading>
      </HStack>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <VStack space="lg" className="px-4">
          <VStack space="sm">
            <Text className="text-muted-foreground">Who is watching tonight?</Text>
            <HStack space="sm" className="flex-wrap">
              {profiles.map((p) => {
                const on = selected.includes(p.id);
                return (
                  <Focusable
                    key={p.id}
                    onPress={() => toggle(p.id)}
                    className="mb-2 rounded-full"
                    focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
                  >
                    <HStack
                      space="sm"
                      className={`items-center rounded-full px-3 py-2 ${on ? 'bg-primary' : 'bg-card'}`}
                    >
                      <Text>{p.avatar}</Text>
                      <Text className={on ? 'text-primary-foreground' : 'text-foreground'}>{p.name}</Text>
                    </HStack>
                  </Focusable>
                );
              })}
            </HStack>
          </VStack>

          <Button onPress={choose} isDisabled={busy}>
            <Icon as={Shuffle} className="mr-2 text-primary-foreground" />
            <ButtonText>{pick ? 'Pick another' : 'Pick for us'}</ButtonText>
          </Button>

          {message ? <Text className="text-muted-foreground">{message}</Text> : null}

          {pick ? (
            <VStack space="md" className="items-center rounded-xl bg-card p-4">
              {poster ? (
                <Image source={{ uri: poster }} alt={getTitle(pick)} style={{ width: 200, height: 300, borderRadius: 8 }} />
              ) : null}
              <Heading size="lg" bold className="text-center text-foreground">{getTitle(pick)}</Heading>
              <Text className="text-center text-muted-foreground" numberOfLines={4}>{pick.overview}</Text>
              <Button onPress={() => navigation.navigate('Detail', { item: pick })}>
                <ButtonText>Open</ButtonText>
              </Button>
            </VStack>
          ) : null}
          <Text size="xs" className="text-muted-foreground">
            Picks come from the selected profiles' My Lists and skip anything one of them has already finished.
          </Text>
        </VStack>
      </ScrollView>
    </Box>
  );
};
