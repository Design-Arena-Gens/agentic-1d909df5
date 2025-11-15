"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Resolution = {
  label: string;
  width: number;
  height: number;
};

const RESOLUTIONS: Resolution[] = [
  { label: "720p (1280x720)", width: 1280, height: 720 },
  { label: "1080p (1920x1080)", width: 1920, height: 1080 },
  { label: "Square (1024x1024)", width: 1024, height: 1024 },
];

const MIME_CHOICES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
];

export default function HomePage() {
  const [text, setText] = useState("Hello, world!");
  const [durationSec, setDurationSec] = useState(5);
  const [bg, setBg] = useState("#0ea5e9");
  const [fg, setFg] = useState("#ffffff");
  const [resolutionIdx, setResolutionIdx] = useState(0);
  const [fps, setFps] = useState(30);
  const [isRecording, setIsRecording] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mime, setMime] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const animReqRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const { width, height } = useMemo(() => RESOLUTIONS[resolutionIdx], [resolutionIdx]);

  useEffect(() => {
    // pick first supported mime
    const chosen = MIME_CHOICES.find((m) => MediaRecorder.isTypeSupported(m)) || null;
    setMime(chosen);
  }, []);

  useEffect(() => {
    return () => {
      if (animReqRef.current) cancelAnimationFrame(animReqRef.current);
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);

  const drawFrame = useCallback((ctx: CanvasRenderingContext2D, t: number) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const time = t / 1000;
    const amplitude = Math.min(width, height) * 0.15;
    const centerX = width / 2 + Math.cos(time * 1.5) * amplitude;
    const centerY = height / 2 + Math.sin(time * 1.2) * amplitude * 0.7;

    const gradient = ctx.createRadialGradient(centerX, centerY, 10, centerX, centerY, Math.max(width, height));
    gradient.addColorStop(0, "rgba(255,255,255,0.15)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const fontSize = Math.floor(Math.min(width, height) * 0.09);
    ctx.font = `700 ${fontSize}px ui-sans-serif, system-ui, -apple-system, \n      Segoe UI, Roboto, Helvetica, Arial, \n      \"Apple Color Emoji\", \"Segoe UI Emoji\"`;

    const maxTextWidth = width * 0.8;
    const lines = wrapText(ctx, text, maxTextWidth);

    const lineHeight = fontSize * 1.2;
    const totalHeight = lines.length * lineHeight;
    const startY = height / 2 - totalHeight / 2;
    lines.forEach((line, i) => {
      ctx.fillText(line, width / 2, startY + i * lineHeight);
    });

    // simple animated progress bar at bottom
    const progress = (time % durationSec) / durationSec;
    const barWidth = width * 0.6;
    const barHeight = Math.max(8, Math.floor(height * 0.01));
    const barX = (width - barWidth) / 2;
    const barY = height - barHeight * 3;
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillRect(barX, barY, barWidth, barHeight);
    ctx.fillStyle = fg;
    ctx.fillRect(barX, barY, barWidth * progress, barHeight);
  }, [bg, fg, text, width, height, durationSec]);

  const wrapText = (ctx: CanvasRenderingContext2D, str: string, maxWidth: number) => {
    const words = str.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const test = line ? line + " " + word : word;
      const metrics = ctx.measureText(test);
      if (metrics.width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  };

  const startRecording = async () => {
    setError(null);
    setDownloadUrl(null);

    if (!canvasRef.current) return;
    if (!mime) {
      setError("No supported video mime type on this browser.");
      return;
    }

    const stream = canvasRef.current.captureStream(fps);
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    chunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mime || "video/webm" });
      const url = URL.createObjectURL(blob);
      setDownloadUrl(url);
      if (videoRef.current) {
        videoRef.current.src = url;
        videoRef.current.load();
      }
      setIsRecording(false);
    };

    recorderRef.current = recorder;
    recorder.start();
    setIsRecording(true);

    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) {
      setError("Canvas context not available.");
      recorder.stop();
      return;
    }

    const startTime = performance.now();
    const totalMs = durationSec * 1000;

    const tick = () => {
      const now = performance.now();
      const elapsed = now - startTime;
      drawFrame(ctx, now);
      if (elapsed < totalMs) {
        animReqRef.current = requestAnimationFrame(tick);
      } else {
        recorder.stop();
      }
    };

    tick();
  };

  const stopRecording = () => {
    if (recorderRef.current && isRecording) {
      recorderRef.current.stop();
    }
  };

  return (
    <main className="container">
      <h1>Browser Video Creator</h1>
      <p className="subtitle">Generate a short animated video right in your browser.</p>

      <section className="controls">
        <div className="field">
          <label>Text</label>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} />
        </div>

        <div className="row">
          <div className="field">
            <label>Background</label>
            <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} />
          </div>
          <div className="field">
            <label>Foreground</label>
            <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} />
          </div>
          <div className="field">
            <label>Duration (sec)</label>
            <input type="number" min={1} max={30} value={durationSec} onChange={(e) => setDurationSec(parseInt(e.target.value || "5"))} />
          </div>
          <div className="field">
            <label>FPS</label>
            <input type="number" min={1} max={60} value={fps} onChange={(e) => setFps(parseInt(e.target.value || "30"))} />
          </div>
          <div className="field">
            <label>Resolution</label>
            <select value={resolutionIdx} onChange={(e) => setResolutionIdx(parseInt(e.target.value))}>
              {RESOLUTIONS.map((r, idx) => (
                <option key={r.label} value={idx}>{r.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="actions">
          {!isRecording ? (
            <button className="primary" onClick={startRecording} disabled={!mime}>Generate Video</button>
          ) : (
            <button className="danger" onClick={stopRecording}>Stop</button>
          )}
          <span className="hint">{mime ? `Format: ${mime}` : "No supported format detected"}</span>
        </div>
        {error && <p className="error">{error}</p>}
      </section>

      <section className="stage">
        <canvas ref={canvasRef} width={width} height={height} className="canvas" />
      </section>

      <section className="output">
        <h2>Result</h2>
        <video ref={videoRef} className="video" controls playsInline />
        {downloadUrl && (
          <div className="download">
            <a className="primary" href={downloadUrl} download="video.webm">Download video.webm</a>
          </div>
        )}
      </section>

      <footer>
        <p>Pro tip: You can change text/colors and generate again.</p>
      </footer>
    </main>
  );
}
