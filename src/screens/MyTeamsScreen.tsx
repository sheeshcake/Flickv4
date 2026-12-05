import { useCallback, useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Star } from 'lucide-react-native';
import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Heading } from '@/components/ui/heading';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Input, InputField } from '@/components/ui/input';
import { Button, ButtonText } from '@/components/ui/button';
import { ScrollView } from '@/components/ui/scroll-view';
import { Spinner } from '@/components/ui/spinner';
import { Focusable } from '@/src/components/Focusable';
import { useProfiles } from '@/src/hooks/useProfiles';
import { FavTeamsService, type FavTeam } from '@/src/services/FavTeamsService';
import {
  friendlySportsError,
  SportsService,
  type SportsEvent,
  type SportsTeam,
} from '@/src/services/SportsService';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import type { RootStackParamList } from '@/src/navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const when = (ev: SportsEvent): string => {
  if (ev.startsAt == null) return 'Time to be announced';
  const d = new Date(ev.startsAt);
  const day = d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return `${day} · ${time}`;
};

const Toggle = ({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) => (
  <Focusable onPress={onPress} className="rounded-lg" focusedClassName={TV_FOCUS_BORDER_CLASSNAME}>
    <HStack className="items-center justify-between py-1">
      <Text size="sm" className="text-foreground">{label}</Text>
      <Box className={`h-6 w-11 justify-center rounded-full p-0.5 ${on ? 'bg-primary' : 'bg-background'}`}>
        <Box className={`h-5 w-5 rounded-full bg-foreground ${on ? 'ml-5' : 'ml-0'}`} />
      </Box>
    </HStack>
  </Focusable>
);

export const MyTeamsScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { activeProfile } = useProfiles();
  const [teams, setTeams] = useState<FavTeam[]>([]);
  const [next, setNext] = useState<Record<string, SportsEvent | null>>({});
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SportsTeam[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const loadNext = useCallback(async (list: FavTeam[]) => {
    for (const t of list) {
      try {
        const events = await SportsService.nextEvents(t.id);
        setNext((prev) => ({ ...prev, [t.id]: events[0] ?? null }));
      } catch {
        setNext((prev) => ({ ...prev, [t.id]: null }));
      }
    }
  }, []);

  useEffect(() => {
    void FavTeamsService.load().then((list) => {
      setTeams(list);
      void loadNext(list);
    });
  }, [loadNext]);

  const commit = useCallback(async (list: FavTeam[]) => {
    setTeams(list);
    await FavTeamsService.save(list);
    void FavTeamsService.syncReminders();
  }, []);

  const search = async () => {
    setMessage(null);
    setSearching(true);
    try {
      const found = await SportsService.searchTeams(query);
      setResults(found);
      if (!found.length) setMessage('No teams found. Try the full team name.');
    } catch (e) {
      setMessage(friendlySportsError(e));
    } finally {
      setSearching(false);
    }
  };

  const add = async (team: SportsTeam) => {
    if (teams.some((t) => t.id === team.id)) return;
    await FavTeamsService.requestPermission();
    const fav: FavTeam = { ...team, remind: true, scoreAlerts: true };
    const list = [...teams, fav];
    await commit(list);
    void loadNext([fav]);
    setResults([]);
    setQuery('');
  };

  const update = (id: string, patch: Partial<FavTeam>) =>
    void commit(teams.map((t) => (t.id === id ? { ...t, ...patch } : t)));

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
          {activeProfile.name}'s teams
        </Heading>
      </HStack>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <VStack space="md" className="px-4">
          <HStack space="sm" className="items-center">
            <Box className="flex-1">
              <Input>
                <InputField
                  placeholder="Find a team (e.g. Lakers, Arsenal, Chiefs)"
                  value={query}
                  onChangeText={setQuery}
                  onSubmitEditing={() => void search()}
                  returnKeyType="search"
                  autoCorrect={false}
                />
              </Input>
            </Box>
            <Button onPress={() => void search()} isDisabled={query.trim().length < 2}>
              <ButtonText>Search</ButtonText>
            </Button>
          </HStack>
          {searching ? <Spinner color="#E50914" /> : null}
          {message ? <Text className="text-muted-foreground">{message}</Text> : null}
          {results.slice(0, 8).map((team) => (
            <Focusable
              key={team.id}
              onPress={() => void add(team)}
              className="rounded-lg"
              focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
            >
              <HStack space="md" className="items-center rounded-lg bg-card px-4 py-3">
                <Icon as={Star} className="text-primary" />
                <VStack className="flex-1">
                  <Text className="text-foreground">{team.name}</Text>
                  <Text size="xs" className="text-muted-foreground">
                    {[team.sport, team.league].filter(Boolean).join(' · ')}
                  </Text>
                </VStack>
                <Text size="sm" className="text-primary">Add</Text>
              </HStack>
            </Focusable>
          ))}

          {teams.length === 0 ? (
            <Text className="text-muted-foreground">
              Pick your favorite teams. You'll see each team's next game here, get a reminder an hour
              before it starts, and a pop-up when the score changes while the app is open.
            </Text>
          ) : null}

          {teams.map((team) => {
            const ev = next[team.id];
            return (
              <VStack key={team.id} space="xs" className="rounded-xl bg-card px-4 py-3">
                <HStack className="items-center justify-between">
                  <Text bold className="flex-1 text-foreground">{team.name}</Text>
                  <Focusable
                    onPress={() => void commit(teams.filter((t) => t.id !== team.id))}
                    className="rounded-md px-2 py-1"
                    focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
                  >
                    <Text size="xs" className="text-muted-foreground">Remove</Text>
                  </Focusable>
                </HStack>
                <Text size="xs" className="text-muted-foreground">
                  {team.league || team.sport}
                </Text>
                <Text className="text-foreground">
                  {ev === undefined ? 'Loading next game…' : ev === null ? 'No upcoming game listed' : `Next: ${ev.title}`}
                </Text>
                {ev ? <Text size="sm" className="text-muted-foreground">{when(ev)}</Text> : null}
                <Toggle on={team.remind} label="Remind me 1 hour before" onPress={() => update(team.id, { remind: !team.remind })} />
                <Toggle on={team.scoreAlerts} label="Score pop-ups" onPress={() => update(team.id, { scoreAlerts: !team.scoreAlerts })} />
              </VStack>
            );
          })}
          <Text size="xs" className="text-muted-foreground">
            Score pop-ups appear while 2%Flick is open. Reminders arrive even when it is closed.
          </Text>
        </VStack>
      </ScrollView>
    </Box>
  );
};
