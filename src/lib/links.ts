import * as WebBrowser from 'expo-web-browser';

/**
 * Legal pages. TODO(before launch): replace with the real hosted Terms and
 * Privacy Policy (the privacy policy names the data controller and processors).
 */
export const TERMS_URL = 'https://example.com/study-buddy/terms';
export const PRIVACY_URL = 'https://example.com/study-buddy/privacy';
export const HELP_URL = 'https://example.com/study-buddy/help';

export function openLink(url: string) {
  return WebBrowser.openBrowserAsync(url).catch(() => {});
}
