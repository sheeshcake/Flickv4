import { useEffect, useMemo, useState } from 'react';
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
import { ScrollView } from '@/components/ui/scroll-view';
import { Focusable } from '@/src/components/Focusable';
import { useProfiles } from '@/src/hooks/useProfiles';
import { readLogFor, type WatchLog } from '@/src/services/WatchLogService';
import {
  computeBadges,
  formatHours,
  hoursInLastDays,
  streakDays,
  topShows,
  totalHours,
} from '@/src/utils/watchStats';
import { TV_FOCUS_BORDER_CLASSNAME } from '@/src/utils/tv';
import type { RootStackParamList } from '@/src/navigation/types';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

const Stat = ({ label, value }: { label: string; value: string }) => (
  <VStack className="flex-1 items-center rounded-lg bg-card px-2 py-4">
    <Heading size="lg" bold className="text-foreground">
      {value}
    </Heading>
    <Text size="xs" className="text-muted-foreground">
      {label}
    </Text>
  </VStack>
);

export const StatsScreen = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { profiles, activeProfile } = useProfiles();
  const [logs, setLogs] = useState<Record<string, WatchLog>>({});

  useEffect(() => {
    let alive = true;
    (async () => {
      const entries = await Promise.all(
        profiles.map(async (p) => [p.id, await readLogFor(p.id)] as const),
      );
      if (alive) setLogs(Object.fromEntries(entries));
    })();
    return () => {
      alive = false;
    };
  }, [profiles]);

  const mine = logs[activeProfile.id];
  const badges = useMemo(() => (mine ? computeBadges(mine) : []), [mine]);
  const shows = useMemo(() => (mine ? topShows(mine) : []), [mine]);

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
          {greeting()}, {activeProfile.name}
        </Heading>
      </HStack>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        <VStack space="lg" className="px-4">
          {mine ? (
            <>
              <HStack space="sm">
                <Stat label="This week" value={formatHours(hoursInLastDays(mine, 7))} />
                <Stat label="This month" value={formatHours(hoursInLastDays(mine, 30))} />
                <Stat label="All time" value={formatHours(totalHours(mine))} />
                <Stat label="Streak" value={`${streakDays(mine)}d`} />
              </HStack>

              <VStack space="sm">
                <Heading size="md" className="text-foreground">Badges</Heading>
                <HStack space="sm" className="flex-wrap">
                  {badges.map((b) => (
                    <Box
                      key={b.id}
                      className={`mb-2 rounded-lg px-3 py-2 ${b.earned ? 'bg-primary/20' : 'bg-card'}`}
                      style={{ opacity: b.earned ? 1 : 0.45 }}
                    >
                      <Text className="text-foreground">{b.emoji} {b.label}</Text>
                    </Box>
                  ))}
                </HStack>
              </VStack>

              <VStack space="sm">
                <Heading size="md" className="text-foreground">Most watched</Heading>
                {shows.length === 0 ? (
                  <Text className="text-muted-foreground">Watch something all the way through and it shows up here.</Text>
                ) : (
                  shows.map((s) => (
                    <HStack key={s.title} className="justify-between rounded-lg bg-card px-4 py-3">
                      <Text className="flex-1 text-foreground" numberOfLines={1}>{s.title}</Text>
                      <Text className="text-muted-foreground">{s.count}x</Text>
                    </HStack>
                  ))
                )}
              </VStack>

              <VStack space="sm">
                <Heading size="md" className="text-foreground">Recently finished</Heading>
                {mine.events.slice(0, 8).map((e) => (
                  <HStack key={`${e.id}-${e.at}`} className="justify-between rounded-lg bg-card px-4 py-3">
                    <Text className="flex-1 text-foreground" numberOfLines={1}>
                      {e.title}
                      {e.season != null && e.episode != null ? ` · S${e.season}E${e.episode}` : ''}
                    </Text>
                    <Text size="xs" className="text-muted-foreground">
                      {new Date(e.at).toLocaleDateString()}
                    </Text>
                  </HStack>
                ))}
              </VStack>
            </>
          ) : null}

          <VStack space="sm">
            <Heading size="md" className="text-foreground">The whole family</Heading>
            {profiles.map((p) => {
              const log = logs[p.id];
              const last = log?.events[0];
              return (
                <HStack key={p.id} space="md" className="items-center rounded-lg bg-card px-4 py-3">
                  <Box
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{ backgroundColor: p.color }}
                  >
                    <Text>{p.avatar}</Text>
                  </Box>
                  <VStack className="flex-1">
                    <Text className="text-foreground">{p.name}</Text>
                    <Text size="xs" className="text-muted-foreground" numberOfLines={1}>
                      {last ? `Last: ${last.title}` : 'Nothing finished yet'}
                    </Text>
                  </VStack>
                  <Text className="text-muted-foreground">
                    {log ? formatHours(hoursInLastDays(log, 30)) : '–'}
                  </Text>
                </HStack>
              );
            })}
            <Text size="xs" className="text-muted-foreground">Hours are for the last 30 days.</Text>
          </VStack>
        </VStack>
      </ScrollView>
    </Box>
  );
};
