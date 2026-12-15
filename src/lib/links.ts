import * as WebBrowser from 'expo-web-browser';

import { config } from './config';

/**
 * Public pages from site/ (privacy policy, terms, help), served by any static
 * host such as Cloudflare Pages. Set EXPO_PUBLIC_SITE_URL to its address, e.g.
 * https://study-buddy.pages.dev, or a custom domain.
 */
const site = config.siteUrl;
export const TERMS_URL = `${site}/terms`;
export const PRIVACY_URL = `${site}/privacy`;
export const HELP_URL = `${site}/help`;

export function openLink(url: string) {
  return WebBrowser.openBrowserAsync(url).catch(() => {});
}
