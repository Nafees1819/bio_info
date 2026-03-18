import { AppState, AppStateStatus, Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  AppOpenAd,
  InterstitialAd,
  TestIds,
} from 'react-native-google-mobile-ads';

const isSupportedPlatform = Platform.OS === 'android' || Platform.OS === 'ios';

const APP_OPEN_AD_UNIT_ID = __DEV__
  ? TestIds.APP_OPEN
  : 'ca-app-pub-2681890749823669/7340459300';

export const BANNER_AD_UNIT_ID = __DEV__
  ? TestIds.BANNER
  : 'ca-app-pub-2681890749823669/2807285521';

const INTERSTITIAL_AD_UNIT_ID = __DEV__
  ? TestIds.INTERSTITIAL
  : 'ca-app-pub-2681890749823669/5712650461';

const appOpenAd = isSupportedPlatform
  ? AppOpenAd.createForAdRequest(APP_OPEN_AD_UNIT_ID, {
      requestNonPersonalizedAdsOnly: true,
    })
  : null;

const interstitialAd = isSupportedPlatform
  ? InterstitialAd.createForAdRequest(INTERSTITIAL_AD_UNIT_ID, {
      requestNonPersonalizedAdsOnly: true,
    })
  : null;

let initialized = false;
let appOpenLoaded = false;
let interstitialLoaded = false;
let lastInterstitialShownAt = 0;

const INTERSTITIAL_COOLDOWN_MS = 45_000;

export async function initializeAds() {
  if (!isSupportedPlatform || initialized) {
    return;
  }

  initialized = true;

  await mobileAds().initialize();

  appOpenAd?.addAdEventListener(AdEventType.LOADED, () => {
    appOpenLoaded = true;
  });

  appOpenAd?.addAdEventListener(AdEventType.CLOSED, () => {
    appOpenLoaded = false;
    appOpenAd.load();
  });

  appOpenAd?.addAdEventListener(AdEventType.ERROR, () => {
    appOpenLoaded = false;
  });

  interstitialAd?.addAdEventListener(AdEventType.LOADED, () => {
    interstitialLoaded = true;
  });

  interstitialAd?.addAdEventListener(AdEventType.CLOSED, () => {
    interstitialLoaded = false;
    interstitialAd.load();
  });

  interstitialAd?.addAdEventListener(AdEventType.ERROR, () => {
    interstitialLoaded = false;
  });

  appOpenAd?.load();
  interstitialAd?.load();
}

export async function showAppOpenAd() {
  if (!isSupportedPlatform) {
    return;
  }

  if (appOpenLoaded) {
    await appOpenAd?.show();
  } else {
    appOpenAd?.load();
  }
}

export async function showInterstitialAd(force = false) {
  if (!isSupportedPlatform) {
    return;
  }

  const now = Date.now();
  const withinCooldown = now - lastInterstitialShownAt < INTERSTITIAL_COOLDOWN_MS;

  if (!force && withinCooldown) {
    return;
  }

  if (interstitialLoaded) {
    lastInterstitialShownAt = now;
    await interstitialAd?.show();
  } else {
    interstitialAd?.load();
  }
}

export function handleAppStateForAppOpenAd() {
  if (!isSupportedPlatform) {
    return () => undefined;
  }

  let currentState = AppState.currentState;

  const subscription = AppState.addEventListener('change', async (nextState: AppStateStatus) => {
    if (/inactive|background/.test(currentState) && nextState === 'active') {
      await showAppOpenAd();
    }

    currentState = nextState;
  });

  return () => subscription.remove();
}
