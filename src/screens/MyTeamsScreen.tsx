import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft, Check } from 'lucide-react-native';
import { Box } from '@/components/ui/box';
import { VStack } from '@/components/ui/vstack';
import { HStack } from '@/components/ui/hstack';
import { Heading } from '@/components/ui/heading';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ScrollView } from '@/components/ui/scroll-view';
import { Spinner } from '@/components/ui/spinner';
import { Focusable } from '@/src/components/Focusable';
import { useProfiles } from '@/src/hooks/useProfiles';
import { FavTeamsService, type FavTeam } from '@/src/services/FavTeamsService';
import {
  EspnService,
  LEAGUES,
  SPORT_GROUPS,
  leagueByKey,
  type EspnEvent,
  type EspnTeam,
} from '@/src/services/EspnService';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import type { RootStackParamList } from '@/src/navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const when = (ev: EspnEvent): string => {
  if (ev.startsAt == null) return 'Time to be announced';
  const d = new Date(ev.startsAt);
  const day = d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return ev.state === 'live' ? `LIVE now · ${ev.status}` : `${day} · ${time}`;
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

const Pill = ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => (
  <Focusable onPress={onPress} className="rounded-full" focusedClassName={TV_FOCUS_BORDER_CLASSNAME}>
    <Box className={`rounded-full px-4 py-2 ${active ? 'bg-primary' : 'bg-card'}`}>
      <Text bold={active} className={active ? 'text-primary-foreground' : 'text-foreground'}>{label}</Text>
    </Box>
  </Focusable>
);

export const MyTeamsScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { activeProfile } = useProfiles();
  const [teams, setTeams] = useState<FavTeam[]>([]);
  const [next, setNext] = useState<Record<string, EspnEvent | null>>({});
  const [sport, setSport] = useState<string | null>(null);
  const [leagueKey, setLeagueKey] = useState<string | null>(null);
  const [choices, setChoices] = useState<EspnTeam[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadNext = useCallback(async (list: FavTeam[]) => {
    for (const t of list) {
      try {
        const events = await EspnService.nextEvents(t.leagueKey, t.id);
        setNext((prev) => ({ ...prev, [`${t.leagueKey}:${t.id}`]: events[0] ?? null }));
      } catch {
        setNext((prev) => ({ ...prev, [`${t.leagueKey}:${t.id}`]: null }));
      }
    }
  }, []);

  useEffect(() => {
    void FavTeamsService.load().then((list) => {
      setTeams(list);
      void loadNext(list);
    });
  }, [loadNext]);

  useEffect(() => {
    if (!leagueKey) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setChoices([]);
    EspnService.getTeams(leagueKey)
      .then((list) => !cancelled && setChoices(list))
      .catch(() => !cancelled && setError('Could not load teams. Check your connection and try again.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [leagueKey]);

  const commit = useCallback(async (list: FavTeam[]) => {
    setTeams(list);
    await FavTeamsService.save(list);
    void FavTeamsService.syncReminders();
  }, []);

  const isFav = (t: EspnTeam) => teams.some((f) => f.id === t.id && f.leagueKey === t.leagueKey);

  const toggleTeam = async (t: EspnTeam) => {
    if (isFav(t)) {
      await commit(teams.filter((f) => !(f.id === t.id && f.leagueKey === t.leagueKey)));
      return;
    }
    await FavTeamsService.requestPermission();
    const league = leagueByKey(t.leagueKey);
    const fav: FavTeam = {
      id: t.id,
      name: t.name,
      leagueKey: t.leagueKey,
      sport: league?.sport ?? '',
      league: league?.name ?? '',
      badge: t.badge,
      remind: true,
      scoreAlerts: true,
    };
    await commit([...teams, fav]);
    void loadNext([fav]);
  };

  const update = (key: string, patch: Partial<FavTeam>) =>
    void commit(teams.map((t) => (`${t.leagueKey}:${t.id}` === key ? { ...t, ...patch } : t)));

  const leaguesForSport = LEAGUES.filter((l) => l.sport === sport);

  const pickSport = (s: string) => {
    setSport(s);
    const first = LEAGUES.find((l) => l.sport === s);
    setLeagueKey(first?.key ?? null);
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
          {activeProfile.name}'s teams
        </Heading>
      </HStack>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <VStack space="md" className="px-4">
          {teams.map((team) => {
            const key = `${team.leagueKey}:${team.id}`;
            const ev = next[key];
            return (
              <VStack key={key} space="xs" className="rounded-xl bg-card px-4 py-3">
                <HStack space="md" className="items-center">
                  {team.badge ? <Image source={{ uri: team.badge }} style={{ width: 36, height: 36 }} resizeMode="contain" /> : null}
                  <VStack className="flex-1">
                    <Text bold className="text-foreground">{team.name}</Text>
                    <Text size="xs" className="text-muted-foreground">{team.league}</Text>
                  </VStack>
                  <Focusable
                    onPress={() => void commit(teams.filter((t) => `${t.leagueKey}:${t.id}` !== key))}
                    className="rounded-md px-2 py-1"
                    focusedClassName={TV_FOCUS_BORDER_CLASSNAME}
                  >
                    <Text size="xs" className="text-muted-foreground">Remove</Text>
                  </Focusable>
                </HStack>
                <Text className="text-foreground">
                  {ev === undefined ? 'Loading next game…' : ev === null ? 'No upcoming game listed' : ev.title}
                </Text>
                {ev ? <Text size="sm" className="text-muted-foreground">{when(ev)}</Text> : null}
                <Toggle on={team.remind} label="Remind me 1 hour before" onPress={() => update(key, { remind: !team.remind })} />
                <Toggle on={team.scoreAlerts} label="Score pop-ups" onPress={() => update(key, { scoreAlerts: !team.scoreAlerts })} />
              </VStack>
            );
          })}

          <Heading size="md" bold className="mt-2 text-foreground">
            {teams.length ? 'Add another team' : 'Pick your sport'}
          </Heading>
          <HStack space="sm" className="flex-wrap">
            {SPORT_GROUPS.map((g) => (
              <Pill key={g.sport} label={`${g.emoji} ${g.sport}`} active={sport === g.sport} onPress={() => pickSport(g.sport)} />
            ))}
          </HStack>

          {sport && leaguesForSport.length > 1 ? (
            <HStack space="sm" className="flex-wrap">
              {leaguesForSport.map((l) => (
                <Pill key={l.key} label={l.name} active={leagueKey === l.key} onPress={() => setLeagueKey(l.key)} />
              ))}
            </HStack>
          ) : null}

          {loading ? <Spinner color="#E50914" /> : null}
          {error ? <Text className="text-muted-foreground">{error}</Text> : null}

          {choices.length ? (
            <HStack className="flex-wrap" style={{ gap: 10 }}>
              {choices.map((t) => {
                const on = isFav(t);
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => void toggleTeam(t)}
                    style={{ width: '31%' }}
                    accessibilityRole="button"
                    accessibilityLabel={t.name}
                  >
                    <VStack
                      className={`items-center rounded-xl px-2 py-3 ${on ? 'border border-primary bg-card' : 'bg-card'}`}
                      space="xs"
                    >
                      {t.badge ? <Image source={{ uri: t.badge }} style={{ width: 48, height: 48 }} resizeMode="contain" /> : <Box style={{ width: 48, height: 48 }} />}
                      <Text size="xs" bold={on} numberOfLines={2} className="text-center text-foreground">{t.name}</Text>
                      {on ? <Icon as={Check} size="sm" className="text-primary" /> : null}
                    </VStack>
                  </Pressable>
                );
              })}
            </HStack>
          ) : null}

          <Text size="xs" className="text-muted-foreground">
            Tap a team to add or remove it. Score pop-ups appear while 2%Flick is open. Reminders arrive even when it is closed.
          </Text>
        </VStack>
      </ScrollView>
    </Box>
  );
};
