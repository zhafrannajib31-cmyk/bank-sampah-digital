"use client";

import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Kamera belakang + jsQR. Selama `open`, tiap frame didekode; kode pertama
 * diteruskan ke `onCode` lalu kamera ditutup sendiri.
 * `video` dipegang halaman lewat callback ref (`ref={setVideo}`).
 */
export function useQrScanner(
  onCode: (value: string) => void,
  video: HTMLVideoElement | null,
) {
  const onCodeRef = useRef(onCode);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => {
    if (!open || !video) return;
    const element = video;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true });
    let stream: MediaStream | null = null;
    let frame = 0;
    let closed = false;

    function tick() {
      if (closed) return;
      if (context && element.readyState === element.HAVE_ENOUGH_DATA) {
        canvas.width = element.videoWidth;
        canvas.height = element.videoHeight;
        context.drawImage(element, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(pixels.data, pixels.width, pixels.height, {
          inversionAttempts: "dontInvert",
        });
        if (code?.data) {
          closed = true;
          setOpen(false);
          onCodeRef.current(code.data);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (media) => {
        stream = media;
        if (closed) return;
        element.srcObject = media;
        await element.play();
        if (!closed) frame = requestAnimationFrame(tick);
      })
      .catch(() => {
        if (closed) return;
        setOpen(false);
        setError("Kamera tidak bisa dibuka. Izinkan akses kamera di browser, lalu coba lagi.");
      });

    return () => {
      closed = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      element.srcObject = null;
    };
  }, [open, video]);

  const start = useCallback(() => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Perangkat ini tidak mendukung kamera. Masukkan kode cadangan di bawah.");
      return;
    }
    setOpen(true);
  }, []);

  return { open, error, start, stop: () => setOpen(false) };
}
