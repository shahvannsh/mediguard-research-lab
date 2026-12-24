import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { Steady, guidance, readText, type Seen } from "./liveHints";
import { hints } from "./photoCheck";

type Reader = { recognize(i: HTMLCanvasElement): Promise<{ data: { text: string } }>; terminate(): Promise<unknown> };
type Detector = { detect(i: HTMLCanvasElement): Promise<{ rawValue: string }[]> };

/** Live camera view. Everything here runs on this device; only a photo you choose to check is sent to the server. */
export function LiveScan({ onCapture, onClose }: { onCapture: (f: File) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null), capture = useRef<() => void>(() => {});
  const [status, setStatus] = useState("Starting the camera…"), [seen, setSeen] = useState<Seen>({ code: false, batch: null, expiry: null });
  const [reader, setReader] = useState<"loading" | "ready" | "off">("loading");

  useEffect(() => {
    let stop = false, stream: MediaStream | undefined, worker: Reader | undefined;
    const steady = new Steady(), canvas = document.createElement("canvas"), small = document.createElement("canvas");
    const Native = (window as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
    const detector = Native ? new Native({ formats: ["qr_code", "data_matrix", "code_128", "ean_13"] }) : null;

    const grab = (maxSide: number) => {
      const v = video.current!, k = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
      canvas.width = Math.round(v.videoWidth * k); canvas.height = Math.round(v.videoHeight * k);
      canvas.getContext("2d", { willReadFrequently: true })!.drawImage(v, 0, 0, canvas.width, canvas.height);
    };
    capture.current = () => {
      if (!video.current?.videoWidth || stop) return;
      grab(1600);
      canvas.toBlob((b) => { if (b && !stop) { stop = true; onCapture(new File([b], "live-capture.jpg", { type: "image/jpeg" })); } }, "image/jpeg", 0.9);
    };

    async function seeCode(): Promise<boolean> {
      try {
        if (detector) return (await detector.detect(canvas)).length > 0;
        const d = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height);
        return jsQR(d.data, d.width, d.height) !== null; // this fallback reads QR codes only
      } catch { return false; } // a failed frame is skipped
    }
    function sharpness(): string[] {
      const w = 160, h = Math.max(3, Math.round((160 * canvas.height) / canvas.width)), ctx = small.getContext("2d")!;
      small.width = w; small.height = h; ctx.drawImage(canvas, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data, gray = new Uint8ClampedArray(w * h);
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
        if (worker) { try { text = (await worker.recognize(canvas)).data.text; } catch { /* skipped */ } }
        const now: Seen = { code, ...readText(text) };
        steady.push(now); setSeen(now); setStatus(guidance(now, sharpness()));
        if (steady.ready) { capture.current(); return; }
      }
    }

    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) { setStatus("The camera needs a secure page (https or localhost). Use “Choose a photo” instead."); return; }
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 } }, audio: false }); }
      catch (e) { setStatus((e as DOMException).name === "NotAllowedError" ? "Camera access was blocked. Allow it in the browser address bar, or use “Choose a photo”." : "No camera could be started. Use “Choose a photo” instead."); return; }
      if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
      video.current!.srcObject = stream; await video.current!.play().catch(() => {});
      setStatus("Point the camera at the batch number, expiry date or QR code.");
      void loop();
      try { // the small reader loads in the background; the camera and code reading work meanwhile
        const { createWorker } = await import("tesseract.js");
        const wk = await createWorker("eng", 1, { workerPath: "/tesseract/worker.min.js", corePath: "/tesseract/", langPath: "/tesseract/lang" });
        if (stop) { await wk.terminate(); return; }
        worker = wk as unknown as Reader; setReader("ready");
      } catch { setReader("off"); }
    })();

    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); void worker?.terminate(); };
  }, [onCapture]);

  return (
    <div className="space-y-3 rounded-md border border-(--line) bg-(--panel) p-3">
      <video ref={video} playsInline muted className="max-h-96 w-full rounded bg-black" aria-label="Live camera view" />
      <p role="status" aria-live="polite" className="font-semibold">{status}</p>
      <ul className="text-sm" aria-label="What the camera sees">
        <li>{seen.code ? "✔" : "○"} QR or barcode {seen.code ? "seen" : "not yet"}</li>
        <li>{seen.batch ? "✔" : "○"} Batch number {seen.batch ?? "not yet"}</li>
        <li>{seen.expiry ? "✔" : "○"} Expiry date {seen.expiry ?? "not yet"}</li>
      </ul>
      <p className="text-sm text-(--muted)">{reader === "loading" ? "Loading the small text reader (about 7 MB, first time only). QR codes are read already." : reader === "off" ? "The text reader could not load, so only QR codes are detected live. You can still capture." : "Live reading is a quick guide and can be wrong. The check you run next is more careful."}</p>
      <span className="flex gap-4"><button className="btn" onClick={() => capture.current()}>Capture now</button><button className="link" onClick={onClose}>Close camera</button></span>
    </div>
  );
}
