"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { BarcodeDetector } from "barcode-detector/ponyfill";
import { normalizeBarcode } from "@/lib/barcodeNumber";
import { input } from "./ui";

// Store barcodes and book barcodes only (not QR codes): fewer false reads, faster scanning.
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"] as const;

let detectorPromise: Promise<BarcodeDetector> | null = null;

/**
 * Loads the barcode reader (about 1 MB) the first time someone scans. iPhone Safari has no built-in
 * reader, so we use zxing-wasm everywhere, served from this site (scripts/copy-barcode-reader.mjs)
 * rather than the library's default outside CDN.
 */
function loadDetector(): Promise<BarcodeDetector> {
  detectorPromise ??= (async () => {
    const { BarcodeDetector, prepareZXingModule, ZXING_WASM_VERSION } = await import("barcode-detector/ponyfill");
    await prepareZXingModule({
      overrides: {
        locateFile: (path: string, prefix: string) =>
          path.endsWith(".wasm") ? `/barcode/${ZXING_WASM_VERSION}/${path}` : prefix + path,
      },
      fireImmediately: true,
    });
    return new BarcodeDetector({ formats: [...FORMATS] });
  })();
  detectorPromise.catch(() => (detectorPromise = null)); // let the next try load it again
  return detectorPromise;
}

/** Big phone photos are slow to search; a 2000px copy is plenty for a barcode. */
async function shrinkPhoto(file: File): Promise<ImageBitmap | HTMLCanvasElement | File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    if (scale === 1) return bmp;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return canvas;
  } catch {
    return file;
  }
}

type Camera = "starting" | "scanning" | "no-camera" | "broken";
type Photo = null | "reading" | "failed";

const darkButton =
  "inline-flex h-11 items-center justify-center rounded-lg border border-white/30 px-4 text-[15px] font-medium " +
  "text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white";
const lightButton =
  "inline-flex h-12 w-full items-center justify-center rounded-lg bg-white px-4 text-base font-semibold " +
  "text-zinc-900 transition-colors hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-white";

/**
 * Full-screen scanner: live camera first, with "Take a photo" and "Type the numbers" as backups.
 * Calls onCode with the barcode number; the Add form does the lookup.
 */
export function BarcodeScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [typing, setTyping] = useState(false);
  const [camera, setCamera] = useState<Camera>("starting");
  const [photo, setPhoto] = useState<Photo>(null);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState(false);
  const done = useRef(false);
  const handlers = useRef({ onCode, onClose });
  useEffect(() => {
    handlers.current = { onCode, onClose };
  });

  function finish(code: string) {
    if (done.current) return;
    done.current = true;
    handlers.current.onCode(code);
  }

  // Cover the page while open, and let Escape close it on a computer.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handlers.current.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  // Live camera: start it and the reader together, then check a frame every ~120 ms.
  useEffect(() => {
    if (typing) return;
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    (async () => {
      const detectorReady = loadDetector();
      detectorReady.catch(() => {}); // handled below
      if (!navigator.mediaDevices?.getUserMedia) return setCamera("no-camera");
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
      } catch {
        if (!stopped) setCamera("no-camera");
        return;
      }
      const video = videoRef.current;
      if (stopped || !video) return stream.getTracks().forEach((t) => t.stop());
      video.srcObject = stream;
      await video.play().catch(() => {});

      let detector: BarcodeDetector;
      try {
        detector = await detectorReady;
      } catch {
        if (!stopped) setCamera("broken");
        return;
      }
      if (stopped) return;
      setCamera("scanning");

      const tick = async () => {
        if (stopped) return;
        if (video.readyState >= 2 && video.videoWidth) {
          try {
            const [hit] = await detector.detect(video);
            if (hit?.rawValue && !stopped) return finish(hit.rawValue);
          } catch {
            // a bad frame; try the next one
          }
        }
        timer = setTimeout(tick, 120);
      };
      tick();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [typing]);

  async function readPhoto(file: File | undefined) {
    if (!file) return;
    setPhoto("reading");
    try {
      const [detector, image] = await Promise.all([loadDetector(), shrinkPhoto(file)]);
      const [hit] = await detector.detect(image);
      if (hit?.rawValue) return finish(hit.rawValue);
      setPhoto("failed");
    } catch {
      setPhoto("failed");
    }
  }

  function submitTyped(e: FormEvent) {
    e.preventDefault();
    const code = normalizeBarcode(typed);
    if (!code) return setTypedError(true);
    finish(code);
  }

  const message =
    photo === "reading"
      ? "Reading the photo…"
      : photo === "failed"
        ? "Couldn’t find a barcode in that photo. Try again closer up, with the barcode filling most of the picture."
        : camera === "starting"
          ? "Starting the camera…"
          : camera === "scanning"
            ? "Point the camera at the barcode"
            : camera === "no-camera"
              ? "Your phone didn’t let us use the camera. You can take a photo of the barcode instead, or type the numbers."
              : "The scanner didn’t load. Check your internet connection, or type the numbers instead.";

  const photoButton = (
    <label className={`${darkButton} cursor-pointer`}>
      Take a photo
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          readPhoto(e.target.files?.[0]);
          e.target.value = ""; // so the same photo can be picked again
        }}
      />
    </label>
  );

  // Rendered on <body>, not inside the Add form: a form can't contain another form (the typing box is one).
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan a barcode"
      className="fixed inset-0 z-50 flex flex-col bg-black text-white"
    >
      {typing ? (
        <form onSubmit={submitTyped} className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6">
          <label htmlFor="barcode-digits" className="text-lg font-semibold">
            Type the numbers under the barcode
          </label>
          <input
            id="barcode-digits"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            placeholder="e.g. 0 12345 67890 5"
            value={typed}
            onChange={(e) => {
              setTyped(e.target.value);
              setTypedError(false);
            }}
            className={`${input} text-lg tracking-wider`}
          />
          <p className="min-h-5 text-sm text-zinc-300" aria-live="polite">
            {typedError && "Those numbers don’t look right. Check them and try again."}
          </p>
          <button className={lightButton}>Look it up</button>
          <button
            type="button"
            onClick={() => {
              setCamera("starting");
              setTyping(false);
            }}
            className={darkButton}
          >
            Use the camera instead
          </button>
        </form>
      ) : (
        <div className="relative flex-1 overflow-hidden">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`absolute inset-0 h-full w-full object-cover ${camera === "scanning" ? "" : "opacity-0"}`}
          />
          {(camera === "scanning" || camera === "starting") && (
            <div
              aria-hidden
              className="absolute top-1/2 left-1/2 aspect-[2/1] w-4/5 max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 border-white/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]"
            />
          )}
          <p
            aria-live="polite"
            className="absolute inset-x-0 top-0 px-6 pt-[max(1.5rem,env(safe-area-inset-top))] text-center text-lg font-medium text-balance drop-shadow"
          >
            {message}
          </p>
        </div>
      )}

      <div className="space-y-3 bg-black px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {!typing && (
          <div className="grid grid-cols-2 gap-3">
            {photoButton}
            <button type="button" onClick={() => setTyping(true)} className={darkButton}>
              Type the numbers
            </button>
          </div>
        )}
        <button type="button" onClick={() => handlers.current.onClose()} className={lightButton}>
          Cancel
        </button>
      </div>
    </div>,
    document.body,
  );
}
