import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { Badge } from "./components/Badge";
import { Banner } from "./components/Banner";
import { Button } from "./components/Button";
import { Card } from "./components/Card";
import { IconCamera, IconCheck, IconCircle, IconUpload, IconX, IconZap } from "./components/Icons";
import { useI18n } from "./i18n/context";
import { Steady, guidance, readText, type Seen } from "./liveHints";
import { hints } from "./photoCheck";

type Reader = { recognize(i: HTMLCanvasElement): Promise<{ data: { text: string } }>; terminate(): Promise<unknown> };
type Detector = { detect(i: HTMLCanvasElement): Promise<{ rawValue: string }[]> };
type CamError = "none" | "insecure" | "denied" | "missing";

/** Live camera view. Everything here runs on this device; only a photo you choose to check is sent to the server. */
export function LiveScan({
  onCapture,
  onClose,
  onFallbackPhoto,
}: {
  onCapture: (f: File) => void;
  onClose: () => void;
  onFallbackPhoto?: () => void;
}) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const capture = useRef<() => void>(() => {});
  const [status, setStatus] = useState(t("live.starting"));
  const [camError, setCamError] = useState<CamError>("none");
  const [seen, setSeen] = useState<Seen>({ code: false, batch: null, expiry: null });
  const [reader, setReader] = useState<"loading" | "ready" | "off">("loading");
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  useEffect(() => {
    let stop = false;
    let stream: MediaStream | undefined;
    let worker: Reader | undefined;
    const steady = new Steady();
    const canvas = document.createElement("canvas");
    const small = document.createElement("canvas");
    const Native = (window as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
    const detector = Native ? new Native({ formats: ["qr_code", "data_matrix", "code_128", "ean_13"] }) : null;

    const grab = (maxSide: number) => {
      const v = video.current!;
      const k = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * k);
      canvas.height = Math.round(v.videoHeight * k);
      canvas.getContext("2d", { willReadFrequently: true })!.drawImage(v, 0, 0, canvas.width, canvas.height);
    };

    capture.current = () => {
      if (!video.current?.videoWidth || stop) return;
      grab(1600);
      canvas.toBlob(
        (b) => {
          if (b && !stop) {
            stop = true;
            onCapture(new File([b], "live-capture.jpg", { type: "image/jpeg" }));
          }
        },
        "image/jpeg",
        0.9,
      );
    };

    async function seeCode(): Promise<boolean> {
      try {
        if (detector) return (await detector.detect(canvas)).length > 0;
        const d = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
        return jsQR(d.data, d.width, d.height) !== null;
      } catch {
        return false;
      }
    }

    function sharpness(): string[] {
      const w = 160;
      const h = Math.max(3, Math.round((160 * canvas.height) / canvas.width));
      const ctx = small.getContext("2d")!;
      small.width = w;
      small.height = h;
      ctx.drawImage(canvas, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      const gray = new Uint8ClampedArray(w * h);
      for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
      return hints(gray, w, h, canvas.width, canvas.height).filter((x) => !x.includes("small"));
    }

    async function loop() {
      while (!stop) {
        await new Promise((r) => setTimeout(r, 400));
        if (stop || !video.current?.videoWidth) continue;
        grab(960);
        const code = await seeCode();
        let text = "";
        if (worker) {
          try {
            text = (await worker.recognize(canvas)).data.text;
          } catch {
            /* skipped */
          }
        }
        const now: Seen = { code, ...readText(text) };
        steady.push(now);
        setSeen(now);
        setStatus(guidance(now, sharpness()));
        if (steady.ready) {
          capture.current();
          return;
        }
      }
    }

    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setCamError("insecure");
        setStatus(t("live.insecure"));
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } },
          audio: false,
        });
      } catch (e) {
        if ((e as DOMException).name === "NotAllowedError") {
          setCamError("denied");
          setStatus(t("live.denied"));
        } else {
          setCamError("missing");
          setStatus(t("live.noCamera"));
        }
        return;
      }
      if (stop) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }
      const track = stream.getVideoTracks()[0] ?? null;
      trackRef.current = track;
      try {
        const caps = track?.getCapabilities?.() as ({ torch?: boolean } | undefined);
        if (caps?.torch) setTorchSupported(true);
      } catch {
        /* ignore unsupported getCapabilities */
      }
      video.current!.srcObject = stream;
      await video.current!.play().catch(() => {});
      setStatus(t("live.point"));
      void loop();
      try {
        const { createWorker } = await import("tesseract.js");
        const wk = await createWorker("eng", 1, {
          workerPath: "/tesseract/worker.min.js",
          corePath: "/tesseract/",
          langPath: "/tesseract/lang",
        });
        if (stop) {
          await wk.terminate();
          return;
        }
        worker = wk as unknown as Reader;
        setReader("ready");
      } catch {
        setReader("off");
      }
    })();

    return () => {
      stop = true;
      trackRef.current = null;
      stream?.getTracks().forEach((tr) => tr.stop());
      void worker?.terminate();
    };
  }, [onCapture, t]);

  if (camError !== "none") {
    return (
      <Card className="space-y-4">
        <Banner tone="warning" role="alert" title={status} />
        <div className="flex flex-col gap-2 sm:flex-row">
          {onFallbackPhoto && (
            <Button size="lg" fullWidth className="sm:w-auto" onClick={onFallbackPhoto}>
              <IconUpload size={20} />
              <span>{t("live.usePhoto")}</span>
            </Button>
          )}
          <Button variant="secondary" size="lg" fullWidth className="sm:w-auto" onClick={onClose}>
            <IconX size={18} />
            <span>{t("live.close")}</span>
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="space-y-3">
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video
          ref={video}
          playsInline
          muted
          className="max-h-96 w-full object-cover"
          aria-label={t("live.videoLabel")}
        />
        {/* Corner-bracket viewfinder overlay */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-6">
          <span className="absolute left-0 top-0 h-7 w-7 rounded-tl-md border-l-4 border-t-4 border-white/90" />
          <span className="absolute right-0 top-0 h-7 w-7 rounded-tr-md border-r-4 border-t-4 border-white/90" />
          <span className="absolute bottom-0 left-0 h-7 w-7 rounded-bl-md border-b-4 border-l-4 border-white/90" />
          <span className="absolute bottom-0 right-0 h-7 w-7 rounded-br-md border-b-4 border-r-4 border-white/90" />
          <span className="absolute inset-x-0 bottom-2 mx-auto w-fit rounded-full bg-black/65 px-3 py-1 text-xs font-medium text-white">
            {t("live.frameHint")}
          </span>
        </div>
      </div>

      <Banner tone="info" role="status">
        <span aria-live="polite" className="font-semibold">
          {status}
        </span>
      </Banner>

      <ul className="flex flex-wrap gap-2" aria-label={t("live.seenLabel")}>
        <li>
          <Badge tone={seen.code ? "info" : "neutral"} withIcon={false}>
            {seen.code ? <IconCheck size={14} /> : <IconCircle size={14} />}
            <span>
              {t("live.code")}: {seen.code ? t("live.seen") : t("live.notYet")}
            </span>
          </Badge>
        </li>
        <li>
          <Badge tone={seen.batch ? "info" : "neutral"} withIcon={false}>
            {seen.batch ? <IconCheck size={14} /> : <IconCircle size={14} />}
            <span>
              {t("live.batch")}: {seen.batch ?? t("live.notYet")}
            </span>
          </Badge>
        </li>
        <li>
          <Badge tone={seen.expiry ? "info" : "neutral"} withIcon={false}>
            {seen.expiry ? <IconCheck size={14} /> : <IconCircle size={14} />}
            <span>
              {t("live.expiry")}: {seen.expiry ?? t("live.notYet")}
            </span>
          </Badge>
        </li>
      </ul>

      <p className="text-sm text-(--muted)">
        {reader === "loading"
          ? t("live.readerLoading")
          : reader === "off"
            ? t("live.readerOff")
            : t("live.readerReady")}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" fullWidth className="sm:w-auto" onClick={() => capture.current()}>
          <IconCamera size={20} />
          <span>{t("live.capture")}</span>
        </Button>
        {torchSupported && (
          <Button variant="secondary" size="lg" fullWidth className="sm:w-auto" aria-pressed={torchOn} onClick={toggleTorch}>
            <IconZap size={18} />
            <span>{torchOn ? t("live.torchOff") : t("live.torchOn")}</span>
          </Button>
        )}
        <Button variant="secondary" size="lg" fullWidth className="sm:w-auto" onClick={onClose}>
          <IconX size={18} />
          <span>{t("live.close")}</span>
        </Button>
      </div>
    </Card>
  );
}
