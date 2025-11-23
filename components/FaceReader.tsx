 "use client";
 
 import NextImage from "next/image";
 import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
type BlazeFaceModule = typeof import("@tensorflow-models/blazeface");

interface ProcessedImage {
  id: string;
  label: string;
  dataUrl: string;
  faceCount: number;
  width: number;
  height: number;
}

export default function FaceReader() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const modelRef = useRef<Awaited<ReturnType<BlazeFaceModule["load"]>> | null>(
    null
  );

  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [statusMessage, setStatusMessage] = useState("Loading face detector…");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [facesDetected, setFacesDetected] = useState(0);
  const [processedImages, setProcessedImages] = useState<ProcessedImage[]>([]);

  useEffect(() => {
    let isMounted = true;

    const loadModel = async () => {
      try {
        setStatus("loading");
        setStatusMessage("Initializing TensorFlow…");
        const tfModule = await import("@tensorflow/tfjs");
        await tfModule.setBackend("webgl");
        await tfModule.ready();

        if (!isMounted) {
          return;
        }

        setStatusMessage("Loading BlazeFace model…");

        const blazefaceModule = await import("@tensorflow-models/blazeface");
        const model = await blazefaceModule.load();

        if (!isMounted) {
          return;
        }

        modelRef.current = model;
        setStatus("ready");
        setStatusMessage("Detector ready");
      } catch (error) {
        console.error("Failed to initialize face detector", error);
        if (!isMounted) {
          return;
        }

        setStatus("error");
        setStatusMessage("Failed to initialize detector. Refresh to retry.");
      }
    };

    loadModel();

    return () => {
      isMounted = false;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const drawRoundedRect = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      width: number,
      height: number,
      radius: number
    ) => {
      const r = Math.min(radius, width / 2, height / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + height - r);
      ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      ctx.lineTo(x + r, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    },
    []
  );

  const drawDetections = useCallback(
    (
      width: number,
      height: number,
      predictions: Awaited<
        ReturnType<
          NonNullable<typeof modelRef.current>["estimateFaces"]
        >
      >
    ) => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      if (!canvas || !video) {
        return;
      }

      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#38bdf8";
      ctx.fillStyle = "rgba(56, 189, 248, 0.15)";
      ctx.font = "16px Inter, sans-serif";

      predictions.forEach((prediction, index) => {
        const [x1, y1] = prediction.topLeft as [number, number];
        const [x2, y2] = prediction.bottomRight as [number, number];
        const boxWidth = x2 - x1;
        const boxHeight = y2 - y1;
        const label = `Face ${index + 1}`;

        drawRoundedRect(ctx, x1, y1, boxWidth, boxHeight, 12);
        ctx.fill();
        ctx.stroke();

        const labelWidth = ctx.measureText(label).width + 16;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(x1, y1 - 26, labelWidth, 22);
        ctx.fillStyle = "#38bdf8";
        ctx.fillText(label, x1 + 8, y1 - 10);
        ctx.fillStyle = "rgba(56, 189, 248, 0.15)";
      });
    },
    [drawRoundedRect]
  );

  const detectFrame = useCallback(async () => {
    if (!videoRef.current || !modelRef.current) {
      return;
    }

    const video = videoRef.current;
    if (video.readyState < 2) {
      animationRef.current = requestAnimationFrame(detectFrame);
      return;
    }

    const predictions = await modelRef.current.estimateFaces(video, false);
    setFacesDetected(predictions.length);

    const width = video.videoWidth;
    const height = video.videoHeight;
    drawDetections(width, height, predictions);

    animationRef.current = requestAnimationFrame(detectFrame);
  }, [drawDetections]);

  const startCamera = useCallback(async () => {
    if (!modelRef.current) {
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setStatusMessage(
        "Camera API not supported in this browser. Use a modern browser."
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 960 } },
        audio: false,
      });

      streamRef.current = stream;
      setIsCameraActive(true);

      const video = videoRef.current;
      if (!video) {
        return;
      }

      video.srcObject = stream;
      await video.play();
      animationRef.current = requestAnimationFrame(detectFrame);
    } catch (error) {
      console.error("Camera access denied or not available", error);
      setStatus("error");
      setStatusMessage(
        "Camera access denied. Allow camera permissions and refresh."
      );
    }
  }, [detectFrame]);

  const stopCamera = useCallback(() => {
    if (animationRef.current !== null) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    const video = videoRef.current;
    if (video) {
      video.srcObject = null;
    }

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }

    setIsCameraActive(false);
    setFacesDetected(0);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleUpload = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file || !modelRef.current) {
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const image = new window.Image();
      image.src = objectUrl;
      image.onload = async () => {
        const width = image.width;
        const height = image.height;

        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = width;
        tempCanvas.height = height;
        const ctx = tempCanvas.getContext("2d");

        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          return;
        }

        ctx.drawImage(image, 0, 0, width, height);
        const predictions = await modelRef.current!.estimateFaces(
          image as HTMLImageElement,
          false
        );

        ctx.lineWidth = Math.max(width, height) / 200;
        ctx.strokeStyle = "#22c55e";
        ctx.fillStyle = "rgba(34, 197, 94, 0.18)";
        ctx.font = `${Math.max(width, height) / 35}px Inter, sans-serif`;

        predictions.forEach((prediction, index) => {
          const [x1, y1] = prediction.topLeft as [number, number];
          const [x2, y2] = prediction.bottomRight as [number, number];
          const boxWidth = x2 - x1;
          const boxHeight = y2 - y1;
          const label = `Face ${index + 1}`;

          drawRoundedRect(ctx, x1, y1, boxWidth, boxHeight, 24);
          ctx.fill();
          ctx.stroke();

          const labelY = Math.max(y1 - 12, 24);
          const labelWidth = ctx.measureText(label).width + 32;
          ctx.fillStyle = "#0f172a";
          ctx.fillRect(x1, labelY - 24, labelWidth, 28);
          ctx.fillStyle = "#22c55e";
          ctx.fillText(label, x1 + 12, labelY - 6);
          ctx.fillStyle = "rgba(34, 197, 94, 0.18)";
        });

        const dataUrl = tempCanvas.toDataURL("image/png");
        setProcessedImages((prev) => [
          {
            id: `${Date.now()}`,
            label: file.name,
            dataUrl,
            faceCount: predictions.length,
            width,
            height,
          },
          ...prev.slice(0, 5),
        ]);

        URL.revokeObjectURL(objectUrl);
      };
    },
    [drawRoundedRect]
  );

  const handleSampleImage = useCallback(async () => {
    const sampleUrl =
      "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=1200&q=80";
    if (!modelRef.current) {
      return;
    }

    const image = new window.Image();
    image.crossOrigin = "anonymous";
    image.src = sampleUrl;
    image.onload = async () => {
      const width = image.width;
      const height = image.height;
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = width;
      tempCanvas.height = height;
      const ctx = tempCanvas.getContext("2d");

      if (!ctx) {
        return;
      }

      ctx.drawImage(image, 0, 0, width, height);
      const predictions = await modelRef.current!.estimateFaces(
        image as HTMLImageElement,
        false
      );

      ctx.lineWidth = Math.max(width, height) / 250;
      ctx.strokeStyle = "#facc15";
      ctx.fillStyle = "rgba(250, 204, 21, 0.18)";
      ctx.font = `${Math.max(width, height) / 40}px Inter, sans-serif`;

      predictions.forEach((prediction, index) => {
        const [x1, y1] = prediction.topLeft as [number, number];
        const [x2, y2] = prediction.bottomRight as [number, number];
        const boxWidth = x2 - x1;
        const boxHeight = y2 - y1;
        const label = `Face ${index + 1}`;

        drawRoundedRect(ctx, x1, y1, boxWidth, boxHeight, 18);
        ctx.fill();
        ctx.stroke();

        const labelY = Math.max(y1 - 18, 24);
        const labelWidth = ctx.measureText(label).width + 28;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(x1, labelY - 26, labelWidth, 30);
        ctx.fillStyle = "#facc15";
        ctx.fillText(label, x1 + 12, labelY - 8);
        ctx.fillStyle = "rgba(250, 204, 21, 0.18)";
      });

      const dataUrl = tempCanvas.toDataURL("image/png");
      setProcessedImages((prev) => [
        {
          id: `${Date.now()}`,
          label: "Sample Crowd",
          dataUrl,
          faceCount: predictions.length,
          width,
          height,
        },
        ...prev.slice(0, 5),
      ]);
    };
  }, [drawRoundedRect]);

  return (
    <section>
      <div
        className={[
          "status",
          status === "ready" ? "ready" : "",
          status === "error" ? "error" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span className="indicator" />
        <span>{statusMessage}</span>
      </div>

      <div className="controls">
        <button
          onClick={isCameraActive ? stopCamera : startCamera}
          disabled={status !== "ready"}
        >
          {isCameraActive ? "Stop Camera" : "Start Camera"}
        </button>
        <label>
          Upload Photo
          <input type="file" accept="image/*" onChange={handleUpload} />
        </label>
        <button onClick={handleSampleImage} disabled={status !== "ready"}>
          Try Sample Image
        </button>
        <button
          onClick={() => {
            setProcessedImages([]);
          }}
        >
          Clear Gallery
        </button>
      </div>

      <div className="faces-summary">
        <span>
          Live faces detected: <strong>{facesDetected}</strong>
        </span>
        <span>
          Gallery: <strong>{processedImages.length}</strong> images
        </span>
      </div>

      <div className="video-wrapper" style={{ minHeight: 320 }}>
        <video ref={videoRef} playsInline muted />
        <canvas ref={canvasRef} />
        {!isCameraActive && (
          <div className="placeholder">
            <p>Start your camera to detect faces in real time.</p>
          </div>
        )}
      </div>

      {processedImages.length > 0 ? (
        <div className="image-grid">
          {processedImages.map((item) => (
            <div className="image-card" key={item.id}>
              <h3>
                {item.label} · {item.faceCount}{" "}
                {item.faceCount === 1 ? "face" : "faces"}
              </h3>
              <NextImage
                src={item.dataUrl}
                alt={`Detection result for ${item.label}`}
                width={item.width}
                height={item.height}
                style={{ width: "100%", height: "auto", borderRadius: "8px" }}
                unoptimized
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="placeholder">
          <p>
            Upload an image or try the sample to see detection results with
            bounding boxes.
          </p>
        </div>
      )}
    </section>
  );
}
