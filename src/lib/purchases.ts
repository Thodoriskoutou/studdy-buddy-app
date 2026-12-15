import { Platform } from 'react-native';
import Purchases, { type PurchasesPackage } from 'react-native-purchases';

import { config } from './config';
import { callables } from './backend';

/**
 * RevenueCat wrapper. The phone never decides Pro: after a purchase or
 * restore we ask the server (syncPro), which reads RevenueCat and writes
 * entitlements/{uid}. The app then reads that document.
 */
const apiKey = () => (Platform.OS === 'ios' ? config.revenueCatIosKey : Platform.OS === 'android' ? config.revenueCatAndroidKey : '');

let configuredFor: string | null = null;

export const purchasesAvailable = () => apiKey().length > 0;

/** Ties purchases to the Supabase user id, so the webhook knows whose Pro it is. */
export async function startPurchases(uid: string) {
  if (!purchasesAvailable() || configuredFor === uid) return;
  try {
    if (!configuredFor) Purchases.configure({ apiKey: apiKey(), appUserID: uid });
    else await Purchases.logIn(uid);
    configuredFor = uid;
  } catch {
    // Pro just isn't offered on this launch.
  }
}

export async function stopPurchases() {
  if (!configuredFor) return;
  try {
    await Purchases.logOut();
  } catch {
    // Already anonymous.
  }
  configuredFor = null;
}

export type Plan = { id: string; name: string; price: string; per: string; pkg: PurchasesPackage; best: boolean };

const NAMES: Record<string, string> = { week: 'Exam week', semester: 'Semester', month: 'Month' };

function periodText(p: string | null): string {
  switch (p) {
    case 'P1W':
      return '7 days';
    case 'P1M':
      return 'a month';
    case 'P3M':
      return '3 months';
    case 'P6M':
      return '6 months';
    case 'P1Y':
      return 'a year';
    default:
      return '';
  }
}

/** The plans in the current RevenueCat offering, in the design's order: week, semester, month. */
export async function loadPlans(): Promise<Plan[]> {
  const offerings = await Purchases.getOfferings();
  const pkgs = offerings.current?.availablePackages ?? [];
  const order = ['week', 'semester', 'month'];
  return pkgs
    .map((pkg) => {
      const id = pkg.identifier.replace(/^\$rc_/, '').replace('weekly', 'week').replace('monthly', 'month').replace('six_month', 'semester');
      const months = pkg.product.subscriptionPeriod === 'P6M' ? 6 : null;
      const per =
        id === 'semester' && months
          ? `${pkg.product.priceString} for ${months} months`
          : periodText(pkg.product.subscriptionPeriod) || pkg.product.title;
      return { id, name: NAMES[id] ?? pkg.product.title, price: pkg.product.priceString, per, pkg, best: id === 'semester' };
    })
    .sort((a, b) => rank(a.id) - rank(b.id));
  function rank(id: string) {
    const i = order.indexOf(id);
    return i === -1 ? order.length : i;
  }
}

export type BuyResult = 'pro' | 'cancelled' | 'pending';

export async function buy(plan: Plan): Promise<BuyResult> {
  try {
    await Purchases.purchasePackage(plan.pkg);
  } catch (e) {
    if ((e as { userCancelled?: boolean }).userCancelled) return 'cancelled';
    throw e;
  }
  return confirmWithServer();
}

export async function restore(): Promise<BuyResult> {
  await Purchases.restorePurchases();
  return confirmWithServer();
}

async function confirmWithServer(): Promise<BuyResult> {
  try {
    const { data } = await callables.syncPro()({});
    return data.pro ? 'pro' : 'pending';
  } catch {
    // The webhook will catch up in a minute.
    return 'pending';
  }
}
