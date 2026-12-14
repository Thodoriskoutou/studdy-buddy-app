import * as WebBrowser from 'expo-web-browser';

import { config } from './config';

/**
 * Public pages, served by Firebase Hosting from /public (privacy policy,
 * terms, help). Set EXPO_PUBLIC_SITE_URL to the hosting address, e.g.
 * https://your-project.web.app, or a custom domain.
 */
const site = config.siteUrl;
export const TERMS_URL = `${site}/terms`;
export const PRIVACY_URL = `${site}/privacy`;
export const HELP_URL = `${site}/help`;

export function openLink(url: string) {
  return WebBrowser.openBrowserAsync(url).catch(() => {});
}
