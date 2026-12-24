"use client";

import { useRef, useState } from "react";
import { Icon } from "./icons";

/** Reads one barcode with the camera. Needs https or localhost, as browsers require. */
export function ScanButton({ onScan }: { onScan: (code: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stop = useRef<() => void>(undefined);
  const [error, setError] = useState("");

  async function open() {
    setError("");
    dialog.current!.showModal();
    try {
      if (!navigator.mediaDevices) throw new Error("No camera access");
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      const controls = await new BrowserMultiFormatReader().decodeFromVideoDevice(
        undefined,
        video.current!,
        (result, _error, running) => {
          if (!result) return;
          running.stop();
          dialog.current?.close();
          onScan(result.getText());
        },
      );
      stop.current = () => controls.stop();
      // Closed while the camera was still starting.
      if (!dialog.current?.open) controls.stop();
    } catch {
      setError("The camera isn't available. Allow camera access, or type the code instead.");
    }
  }

  return (
    <>
      <button type="button" className="scan" onClick={open}><Icon name="scan" />Scan</button>
      <dialog ref={dialog} aria-label="Scan a barcode" onClose={() => stop.current?.()}>
        {error ? <p className="feedback error">{error}</p> : <p>Point the camera at the barcode.</p>}
        <video ref={video} muted playsInline />
        <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
      </dialog>
    </>
  );
}
