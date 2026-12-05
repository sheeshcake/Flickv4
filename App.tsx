import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { GluestackUIProvider } from '@/components/ui/gluestack-ui-provider';
import { AppNavigator } from '@/src/navigation/AppNavigator';
import { SubtitleSettingsProvider } from '@/src/hooks/useSubtitleSettings';
import { ContinueWatchingProvider } from '@/src/hooks/useContinueWatching';
import { FinishedMoviesProvider } from '@/src/hooks/useFinishedMovies';
import { ProfilesProvider, ProfileScope } from '@/src/hooks/useProfiles';
import { ServersProvider } from '@/src/hooks/useServers';
import { MyListProvider } from '@/src/hooks/useMyList';
import { CatalogRegionProvider } from '@/src/hooks/useCatalogRegion';
import { HomeDataProvider } from '@/src/hooks/useHomeData';
import { VideoQualityProvider } from '@/src/hooks/useVideoQuality';
import { VideoAspectProvider } from '@/src/hooks/useVideoAspect';
import { PlayerDebugSettingsProvider } from '@/src/hooks/usePlayerDebugSettings';
import { PlaybackSettingsProvider } from '@/src/hooks/usePlaybackSettings';
import { DownloadsProvider } from '@/src/hooks/useDownloads';
import { WatchPartyProvider } from '@/src/hooks/useWatchParty';
import { DownloadResolverHost } from '@/src/components/DownloadResolverHost';
import { UpdateChecker } from '@/src/components/UpdateChecker';
import { LiveAlertsHost } from '@/src/components/LiveAlertsHost';
import { lockPortrait } from '@/src/utils/orientation';
import { bootstrapDownloadPermissions } from '@/src/utils/downloadPermissions';
import '@/global.css';

export default function App() {
  useEffect(() => {
    lockPortrait();
    // Ask for notification permission once, on the very first launch, so
    // downloads can surface progress notifications without silently failing.
    // Subsequent launches are a no-op; the actual Download button re-asks
    // if permission was denied.
    void bootstrapDownloadPermissions();
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <GluestackUIProvider mode="dark">
          <ProfilesProvider>
          <ProfileScope>
          <ServersProvider>
            <MyListProvider>
              <CatalogRegionProvider>
                <HomeDataProvider>
                  <SubtitleSettingsProvider>
                    <VideoQualityProvider>
                      <VideoAspectProvider>
                        <PlayerDebugSettingsProvider>
                          <PlaybackSettingsProvider>
                            <FinishedMoviesProvider>
                              <ContinueWatchingProvider>
                                <DownloadsProvider>
                                  <WatchPartyProvider>
                                    <StatusBar style="light" />
                                    <AppNavigator />
                                    <DownloadResolverHost />
                                    <UpdateChecker checkOnForeground />
                                    <LiveAlertsHost />
                                  </WatchPartyProvider>
                                </DownloadsProvider>
                              </ContinueWatchingProvider>
                            </FinishedMoviesProvider>
                          </PlaybackSettingsProvider>
                        </PlayerDebugSettingsProvider>
                      </VideoAspectProvider>
                    </VideoQualityProvider>
                  </SubtitleSettingsProvider>
                </HomeDataProvider>
              </CatalogRegionProvider>
            </MyListProvider>
          </ServersProvider>
          </ProfileScope>
          </ProfilesProvider>
        </GluestackUIProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
