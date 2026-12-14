"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/components/app/language-provider";
import { Button } from "@/components/ui/button";
import { isGtin } from "@/lib/domain/barcode";

export function BarcodeCamera({ onRead, onClose, closeLabel }: { onRead: (code: string) => void; onClose: () => void; closeLabel?: string }) {
  const { locale } = useLanguage();
  const tr = (ro: string, en: string) => locale === "en" ? en : ro;
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stream: MediaStream | undefined;
    let controls: { stop(): void } | undefined;
    let stopped = false;

    function stop() {
      stopped = true;
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
    }

    async function start() {
      try {
        const { BrowserMultiFormatOneDReader } = await import("@zxing/browser");
        if (stopped || !video.current) return;
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
        if (stopped || !video.current) {
          stop();
          return;
        }
        const reader = new BrowserMultiFormatOneDReader();
        controls = await reader.decodeFromStream(stream, video.current, (result, _, active) => {
          const code = result?.getText();
          if (!stopped && code && isGtin(code)) {
            controls = active;
            stop();
            onRead(code);
          }
        });
        if (stopped) stop();
      } catch {
        if (!stopped) {
          stop();
          setError(tr("Camera nu poate porni. Verifică permisiunea sau introdu codul manual.", "The camera could not start. Check permissions or enter the barcode manually."));
        }
      }
    }

    function stopWhenHidden() {
      if (document.hidden) onClose();
    }
    document.addEventListener("visibilitychange", stopWhenHidden);
    void start();
    return () => {
      document.removeEventListener("visibilitychange", stopWhenHidden);
      stop();
    };
  }, [onRead, onClose, locale]);

  return (
    <div className="space-y-2">
      {!error && <video ref={video} muted playsInline className="aspect-video w-full rounded-xl bg-ink object-contain" aria-label={tr("Imaginea camerei pentru codul de bare", "Barcode camera preview")} />}
      {error ? <p role="alert" className="text-sm">{error}</p> : <p className="text-sm text-ink-2">{tr("Ține codul orizontal în imagine.", "Hold the barcode horizontally in the frame.")}</p>}
      <Button variant="ghost" onClick={onClose}>{closeLabel ?? tr("Închide camera", "Close camera")}</Button>
    </div>
  );
}
