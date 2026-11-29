"use client";

import { Camera, Keyboard, LoaderCircle, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { overlayStyle, useVisualViewport } from "@/components/hooks/useVisualViewport";
import { barcodeCandidates } from "@/lib/food/off";

type Status = "starting" | "scanning" | "denied" | "unavailable";

type Detector = { detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>> };

let detectorPromise: Promise<Detector> | null = null;

/**
 * The barcode reader (ZXing, compiled to WebAssembly). iPhone Safari has no
 * built-in barcode detector, so this library does the work. Its engine file is
 * served by the app itself (public/zxing), so scanning works offline.
 */
function getDetector(): Promise<Detector> {
  if (!detectorPromise) {
    detectorPromise = import("barcode-detector/ponyfill").then(({ BarcodeDetector, prepareZXingModule }) => {
      prepareZXingModule({
        overrides: {
          locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/zxing/${path}` : prefix + path),
        },
      });
      return new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] }) as Detector;
    });
  }
  return detectorPromise;
}

/** Full-screen camera that finds a food barcode, with typing and photo fallbacks. */
export function Scanner({ onDetected, onClose }: { onDetected: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const viewport = useVisualViewport();
  const [status, setStatus] = useState<Status>("starting");
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const done = useRef(false);

  const finish = (code: string) => {
    if (done.current) return;
    done.current = true;
    onDetected(code);
  };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    let lastCode = "";

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("unavailable");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      } catch (e) {
        if (!cancelled) setStatus(e instanceof DOMException && e.name === "NotAllowedError" ? "denied" : "unavailable");
        return;
      }
      if (cancelled || !video.current) return;
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      setStatus("scanning");
      const detector = await getDetector();

      const tick = async () => {
        if (cancelled || done.current || !video.current) return;
        if (video.current.readyState >= 2) {
          try {
            const found = await detector.detect(video.current);
            const code = found.map((f) => f.rawValue).find((v) => barcodeCandidates(v).length > 0);
            // Ask for the same code twice in a row, to avoid misreads.
            if (code && code === lastCode) return finish(code);
            lastCode = code ?? "";
          } catch {
            /* a frame that couldn't be read; try the next one */
          }
        }
        timer = setTimeout(tick, 180);
      };
      void tick();
    }

    void start();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start the camera once
  }, []);

  const submitTyped = (e: FormEvent) => {
    e.preventDefault();
    if (barcodeCandidates(typed).length === 0) {
      setTypedError("Barcodes have 8, 12 or 13 digits.");
      return;
    }
    finish(typed.replace(/\D/g, ""));
  };

  const fromPhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const bitmap = await createImageBitmap(file);
      const found = await (await getDetector()).detect(bitmap);
      const code = found.map((f) => f.rawValue).find((v) => barcodeCandidates(v).length > 0);
      if (code) finish(code);
      else setTypedError("No barcode found in that photo. Try again closer, or type it in.");
    } catch {
      setTypedError("Couldn't read that photo. Try again, or type the barcode.");
    } finally {
      setPhotoBusy(false);
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-[55] flex flex-col bg-black"
      style={overlayStyle(viewport)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-label="Scan a barcode"
      data-testid="scanner"
    >
      <video ref={video} playsInline muted autoPlay className="absolute inset-0 size-full object-cover" aria-hidden />

      <div className="relative z-10 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <button type="button" onClick={onClose} aria-label="Close scanner" className="grid size-11 place-items-center rounded-full bg-black/50 text-white backdrop-blur">
          <X size={22} />
        </button>
        <p className="rounded-full bg-black/50 px-4 py-2 text-[14px] text-white backdrop-blur">Point at the barcode</p>
        <span className="size-11" />
      </div>

      {/* Scan window */}
      <div className="relative z-10 flex flex-1 items-center justify-center">
        <div className="relative h-40 w-72 rounded-3xl shadow-[0_0_0_100vmax_rgba(0,0,0,0.45)]">
          {["left-0 top-0 border-l-4 border-t-4 rounded-tl-3xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-3xl", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-3xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-3xl"].map((c) => (
            <span key={c} className={`absolute size-9 border-brand ${c}`} aria-hidden />
          ))}
          {status === "starting" && <LoaderCircle className="absolute inset-0 m-auto animate-spin text-white/80" size={28} aria-label="Starting camera" />}
        </div>
      </div>

      <div className="relative z-10 space-y-3 px-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        {(status === "denied" || status === "unavailable") && (
          <p className="rounded-2xl bg-black/70 p-4 text-[15px] leading-snug text-white backdrop-blur" data-testid="scanner-camera-off">
            {status === "denied"
              ? "Camera access is off. To allow it: Settings → Apps → Safari → Camera → Allow. Or type the barcode instead."
              : "The camera isn't available here. Type the barcode, or use a photo."}
          </p>
        )}
        {typedError && <p className="rounded-2xl bg-black/70 p-3 text-[14px] text-danger backdrop-blur">{typedError}</p>}
        {typing || status === "denied" || status === "unavailable" ? (
          <form onSubmit={submitTyped} className="flex gap-2">
            <input
              aria-label="Barcode number"
              inputMode="numeric"
              autoFocus={typing}
              placeholder="Barcode number"
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                setTypedError(null);
              }}
              className="tabular h-13 min-w-0 flex-1 rounded-2xl bg-white/95 px-4 text-[18px] text-black outline-none"
            />
            <button type="submit" className="h-13 rounded-2xl bg-brand px-5 text-[16px] font-semibold text-on-accent">
              Look up
            </button>
          </form>
        ) : null}
        <div className="flex gap-2">
          {!typing && status !== "denied" && status !== "unavailable" && (
            <button type="button" onClick={() => setTyping(true)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-black/60 text-[15px] text-white backdrop-blur">
              <Keyboard size={18} aria-hidden /> Type it in
            </button>
          )}
          <label className="flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-black/60 text-[15px] text-white backdrop-blur">
            {photoBusy ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Camera size={18} aria-hidden />} Use a photo
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => fromPhoto(e.target.files?.[0])} />
          </label>
        </div>
      </div>
    </motion.div>
  );
}
