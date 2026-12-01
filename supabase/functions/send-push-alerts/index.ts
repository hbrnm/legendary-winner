import { handlePushAlertsRequest } from "./core.js";

declare const Deno: {
  serve(handler: (req: Request) => Response | Promise<Response>): unknown;
  env: { get(name: string): string | undefined };
};

Deno.serve((req) =>
  handlePushAlertsRequest(req, {
    vapidPublicKey: Deno.env.get("VAPID_PUBLIC_KEY") ?? "",
    vapidPrivateKey: Deno.env.get("VAPID_PRIVATE_KEY") ?? "",
  }),
);
