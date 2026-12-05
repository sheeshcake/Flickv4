import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Box } from '@/components/ui/box';
import { Text } from '@/components/ui/text';
import { useProfiles } from '@/src/hooks/useProfiles';
import { FavTeamsService, type FavTeam } from '@/src/services/FavTeamsService';
import { SportsService, type SportsEvent } from '@/src/services/SportsService';

const POLL_MS = 60_000;
const BEFORE_MS = 10 * 60_000;
const AFTER_MS = 4 * 3600_000;

/**
 * While the app is open: reschedules game reminders once, and watches the
 * live games of the active profile's favorite teams. When a score changes it
 * shows a banner on screen and a notification.
 */
export const LiveAlertsHost = () => {
  const insets = useSafeAreaInsets();
  const { activeProfile } = useProfiles();
  const [banner, setBanner] = useState<string | null>(null);
  const lastScore = useRef(new Map<string, string>());
  const fixtures = useRef(new Map<string, { at: number; events: SportsEvent[] }>());

  useEffect(() => {
    void FavTeamsService.syncReminders();
  }, [activeProfile.id]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 8000);
    return () => clearTimeout(t);
  }, [banner]);

  useEffect(() => {
    let stopped = false;

    const nextFor = async (team: FavTeam): Promise<SportsEvent[]> => {
      const hit = fixtures.current.get(team.id);
      if (hit && Date.now() - hit.at < 10 * 60_000) return hit.events;
      try {
        const events = await SportsService.nextEvents(team.id);
        fixtures.current.set(team.id, { at: Date.now(), events });
        return events;
      } catch {
        return hit?.events ?? [];
      }
    };

    const tick = async () => {
      if (stopped || AppState.currentState !== 'active') return;
      const teams = (await FavTeamsService.load()).filter((t) => t.scoreAlerts);
      if (!teams.length) return;
      const now = Date.now();
      const watch = new Map<string, SportsEvent>();
      for (const team of teams) {
        for (const ev of await nextFor(team)) {
          if (ev.startsAt != null && ev.startsAt - BEFORE_MS <= now && now - ev.startsAt <= AFTER_MS) {
            watch.set(ev.id, ev);
          }
        }
      }
      for (const id of watch.keys()) {
        let ev: SportsEvent | null = null;
        try {
          ev = await SportsService.lookupEvent(id);
        } catch {
          continue;
        }
        if (!ev || stopped) continue;
        const key = `${ev.homeScore ?? '-'}:${ev.awayScore ?? '-'}`;
        const prev = lastScore.current.get(ev.id);
        lastScore.current.set(ev.id, key);
        if (prev === undefined || prev === key) continue;
        if (ev.homeScore == null && ev.awayScore == null) continue;
        const text = `${ev.home ?? ''} ${ev.homeScore ?? 0} – ${ev.awayScore ?? 0} ${ev.away ?? ''}`.trim();
        setBanner(`Score update: ${text}`);
        void FavTeamsService.notifyNow(`fav-score-${ev.id}`, 'Score update', `${text}${ev.league ? ` · ${ev.league}` : ''}`);
      }
    };

    void tick();
    const iv = setInterval(() => void tick(), POLL_MS);
    return () => {
      stopped = true;
      clearInterval(iv);
    };
  }, [activeProfile.id]);

  if (!banner) return null;
  return (
    <Pressable
      onPress={() => setBanner(null)}
      style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 8, zIndex: 50 }}
    >
      <Box className="rounded-xl border border-primary/40 bg-card px-4 py-3">
        <Text bold className="text-foreground">{banner}</Text>
      </Box>
    </Pressable>
  );
};
