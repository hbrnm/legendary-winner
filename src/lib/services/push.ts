import { isCloudConfigured, supabase } from "@/lib/supabase/client";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function isPushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export function isVapidConfigured(): boolean {
  return VAPID_PUBLIC_KEY.trim().length > 0;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function subscribePush(options: {
  householdId: string;
  userId: string;
  notifyExpiry?: boolean;
  notifyBudget?: boolean;
}): Promise<PushSubscription> {
  if (!isPushSupported()) throw new Error("Notificările push nu sunt suportate pe acest dispozitiv.");
  if (!isVapidConfigured()) throw new Error("Cheia publică VAPID nu este configurată încă.");

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Permisiunea pentru notificări a fost refuzată.");
  }

  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }

  if (isCloudConfigured) {
    const json = sub.toJSON();
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!p256dh || !auth) throw new Error("Browserul nu a returnat cheile de criptare push.");

    const { error } = await supabase().from("push_subscriptions").upsert(
      {
        household_id: options.householdId,
        user_id: options.userId,
        endpoint: sub.endpoint,
        p256dh,
        auth,
        notify_expiry: options.notifyExpiry ?? true,
        notify_budget: options.notifyBudget ?? true,
      },
      { onConflict: "user_id,endpoint" },
    );
    if (error) throw new Error(error.message);
  }

  return sub;
}

export async function unsubscribePush(userId?: string | null): Promise<void> {
  const sub = await getCurrentPushSubscription();
  if (!sub) return;
  if (isCloudConfigured && userId) {
    await supabase().from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", sub.endpoint);
  }
  await sub.unsubscribe();
}
