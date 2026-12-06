import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Box } from '@/components/ui/box';
import { Text } from '@/components/ui/text';
import { useProfiles } from '@/src/hooks/useProfiles';
import { FavTeamsService } from '@/src/services/FavTeamsService';
import { EspnService, type EspnEvent } from '@/src/services/EspnService';

const POLL_MS = 60_000;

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

    const tick = async () => {
      if (stopped || AppState.currentState !== 'active') return;
      const teams = (await FavTeamsService.load()).filter((t) => t.scoreAlerts);
      if (!teams.length) return;
      const byLeague = new Map<string, Set<string>>();
      for (const t of teams) {
        const set = byLeague.get(t.leagueKey) ?? new Set<string>();
        set.add(t.id);
        byLeague.set(t.leagueKey, set);
      }
      for (const [leagueKey, ids] of byLeague) {
        let games: EspnEvent[] = [];
        try {
          games = await EspnService.scoreboard(leagueKey);
        } catch {
          continue;
        }
        if (stopped) return;
        for (const ev of games) {
          if (ev.state !== 'live' || !ev.teamIds.some((id) => ids.has(id))) continue;
          const key = `${ev.homeScore ?? '-'}:${ev.awayScore ?? '-'}`;
          const prev = lastScore.current.get(ev.id);
          lastScore.current.set(ev.id, key);
          if (prev === undefined || prev === key) continue;
          const text = `${ev.home ?? ''} ${ev.homeScore ?? 0} – ${ev.awayScore ?? 0} ${ev.away ?? ''}`.trim();
          setBanner(`Score update: ${text}`);
          void FavTeamsService.notifyNow(`fav-score-${ev.id}`, 'Score update', `${text}${ev.league ? ` · ${ev.league}` : ''}`);
        }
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
