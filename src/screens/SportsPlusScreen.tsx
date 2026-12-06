import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { WebViewScraper } from '@/src/components/player/WebViewScraper';
import type { ExtractedStream } from '@/src/components/player/WebViewScraper';
import type { RootStackParamList } from '@/src/navigation/types';
import type { LiveChannel, LiveStream } from '@/src/services/DaddyLiveService';

type Navigation = NativeStackNavigationProp<RootStackParamList>;
const SCRAPER_TIMEOUT_SECONDS = 30;

const getFormat = (candidate: ExtractedStream): string => {
  if (candidate.format) return candidate.format.toUpperCase();
  const url = candidate.videoUrl.split(/[?#]/)[0].toLowerCase();
  if (url.endsWith('.m3u8')) return 'HLS';
  if (url.endsWith('.mpd')) return 'DASH';
  if (url.endsWith('.mp4')) return 'MP4';
  if (url.endsWith('.webm')) return 'WEBM';
  if (url.endsWith('.mkv')) return 'MKV';
  return 'STREAM';
};

const getQuality = (candidate: ExtractedStream): string =>
  candidate.quality || 'Quality unknown';

export const SportsPlusScreen = () => {
  const navigation = useNavigation<Navigation>();
  const [url, setUrl] = useState('');
  const [scrapeUrl, setScrapeUrl] = useState('');
  const [scanVersion, setScanVersion] = useState(0);
  const [candidates, setCandidates] = useState<ExtractedStream[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const addCandidate = useCallback((candidate: ExtractedStream) => {
    if (!candidate.videoUrl) return;
    setCandidates((current) => {
      if (current.some((item) => item.videoUrl === candidate.videoUrl)) return current;
      return [...current, candidate];
    });
  }, []);

  const startScraping = useCallback(() => {
    const trimmed = url.trim();
    if (!trimmed) {
      setError('Enter a page URL first.');
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      setError('Enter a valid HTTP or HTTPS URL.');
      return;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      setError('Only HTTP and HTTPS URLs are supported.');
      return;
    }

    setError('');
    setCandidates([]);
    setLoading(true);
    setScrapeUrl(parsed.href);
    setScanVersion((version) => version + 1);
  }, [url]);

  const handleScraperError = useCallback((message: string) => {
    setLoading(false);
    setCandidates((current) => {
      if (current.length === 0) setError(message);
      return current;
    });
  }, []);

  const handleShare = useCallback(async (candidate: ExtractedStream) => {
    try {
      await Share.share({ message: candidate.videoUrl, url: candidate.videoUrl });
    } catch {
      setError('Unable to open the share menu.');
    }
  }, []);

  const handlePlay = useCallback(
    (candidate: ExtractedStream) => {
      const channel: LiveChannel = {
        id: `sports-plus-${Date.now()}`,
        name: `Sports+ ${candidate.quality || getFormat(candidate)}`,
        categories: ['Sports+'],
        eventTitles: [],
        streamUrl: candidate.videoUrl,
      };
      const stream: LiveStream = {
        url: candidate.videoUrl,
        headers: {},
        embedUrl: scrapeUrl,
      };
      navigation.navigate('LivePlayer', { channel, channels: [channel], stream });
    },
    [navigation, scrapeUrl],
  );

  const scraperServer = useMemo(
    () => ({ url: scrapeUrl, movieUrlPattern: '{url}' }),
    [scrapeUrl],
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Sports+</Text>
      <Text style={styles.description}>
        Enter a sports page URL to scan for playable video streams.
      </Text>
      <TextInput
        value={url}
        onChangeText={setUrl}
        placeholder="https://example.com/watch"
        placeholderTextColor="#777777"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        onSubmitEditing={startScraping}
        style={styles.input}
      />
      <Pressable style={styles.scanButton} onPress={startScraping}>
        <Text style={styles.scanButtonText}>Scan page</Text>
      </Pressable>

      {loading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color="#E50914" />
          <Text style={styles.loadingText}>Scanning page for streams…</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Text style={styles.sectionTitle}>Found streams ({candidates.length})</Text>
      <FlatList
        data={candidates}
        keyExtractor={(item) => item.videoUrl}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No streams found yet. Start a scan to discover candidates.
          </Text>
        }
        renderItem={({ item, index }) => (
          <View style={styles.candidate}>
            <View style={styles.candidateHeader}>
              <Text style={styles.candidateTitle}>Stream {index + 1}</Text>
              <Text style={styles.format}>{getFormat(item)}</Text>
            </View>
            <Text style={styles.quality}>{getQuality(item)}</Text>
            <Text selectable selectionColor="#E50914" style={styles.rawUrl}>
              {item.videoUrl}
            </Text>
            <View style={styles.actions}>
              <Pressable style={styles.playButton} onPress={() => handlePlay(item)}>
                <Text style={styles.actionText}>Play</Text>
              </Pressable>
              <Pressable style={styles.shareButton} onPress={() => void handleShare(item)}>
                <Text style={styles.actionText}>Share URL</Text>
              </Pressable>
            </View>
          </View>
        )}
      />

      {scrapeUrl ? (
        <WebViewScraper
          key={scrapeUrl + ':' + scanVersion}
          server={scraperServer}
          tmdbId={0}
          type="movie"
          timeoutSeconds={SCRAPER_TIMEOUT_SECONDS}
          debug={false}
          multiStream
          onDataExtracted={addCandidate}
          onLoading={setLoading}
          onError={handleScraperError}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#090909', paddingHorizontal: 16, paddingTop: 18 },
  title: { color: '#FFFFFF', fontSize: 26, fontWeight: '700' },
  description: { color: '#AAAAAA', fontSize: 14, marginTop: 6, marginBottom: 16 },
  input: {
    backgroundColor: '#1B1B1B', borderColor: '#333333', borderWidth: 1,
    borderRadius: 8, color: '#FFFFFF', minHeight: 48, paddingHorizontal: 12,
    fontSize: 14,
  },
  scanButton: {
    backgroundColor: '#E50914', minHeight: 46, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center', marginTop: 10,
  },
  scanButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  loadingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14, gap: 10 },
  loadingText: { color: '#CCCCCC', fontSize: 13 },
  error: { color: '#FF7777', marginTop: 12, fontSize: 13 },
  sectionTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', marginTop: 22, marginBottom: 10 },
  listContent: { paddingBottom: 28 },
  emptyText: { color: '#888888', fontSize: 13, paddingVertical: 18 },
  candidate: {
    backgroundColor: '#171717', borderColor: '#303030', borderWidth: 1,
    borderRadius: 10, padding: 12, marginBottom: 12,
  },
  candidateHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  candidateTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  format: { color: '#FF7777', fontSize: 12, fontWeight: '700' },
  quality: { color: '#BBBBBB', fontSize: 12, marginTop: 5 },
  rawUrl: { color: '#8DBBFF', fontSize: 11, marginTop: 10, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  playButton: {
    flex: 1, backgroundColor: '#E50914', borderRadius: 7,
    alignItems: 'center', paddingVertical: 10,
  },
  shareButton: {
    flex: 1, backgroundColor: '#333333', borderRadius: 7,
    alignItems: 'center', paddingVertical: 10,
  },
  actionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
