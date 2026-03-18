import { Stack } from 'expo-router';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import GlobalBannerAd from '@/components/GlobalBannerAd';
import { handleAppStateForAppOpenAd, initializeAds, showAppOpenAd } from '@/lib/ads';

export default function RootLayout() {
  useEffect(() => {
    let mounted = true;

    const setupAds = async () => {
      await initializeAds();

      if (mounted) {
        await showAppOpenAd();
      }
    };

    setupAds();

    const removeAppStateListener = handleAppStateForAppOpenAd();

    return () => {
      mounted = false;
      removeAppStateListener();
    };
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" />
        </Stack>
      </View>
      <GlobalBannerAd />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
