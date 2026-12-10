"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function SignaturePad({
  label,
  onChange,
}: {
  label: string;
  onChange: (value: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const moved = useRef(false);
  const [failed, setFailed] = useState(false);

  function prepare(canvas: HTMLCanvasElement) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * ratio));
    canvas.height = Math.max(1, Math.floor(rect.height * ratio));
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.lineWidth = 2.2;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = "#1c2e28";
  }

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  return (
    <div>
      <canvas
        ref={(node) => {
          canvasRef.current = node;
          if (node) prepare(node);
        }}
        className="h-28 w-full touch-none rounded-lg border border-dashed border-input bg-white"
        aria-label={label}
        onPointerDown={(event) => {
          const canvas = canvasRef.current;
          const context = canvas?.getContext("2d");
          if (!canvas || !context) return;
          drawing.current = true;
          moved.current = false;
          const cursor = point(event);
          context.beginPath();
          context.moveTo(cursor.x, cursor.y);
          canvas.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drawing.current) return;
          const context = canvasRef.current?.getContext("2d");
          if (!context) return;
          const cursor = point(event);
          context.lineTo(cursor.x, cursor.y);
          context.stroke();
          moved.current = true;
        }}
        onPointerUp={() => {
          if (!drawing.current) return;
          drawing.current = false;
          const canvas = canvasRef.current;
          if (!canvas || !moved.current) return;
          const value = canvas.toDataURL("image/png");
          if (value.length > 100_000) {
            setFailed(true);
            prepare(canvas);
            return;
          }
          setFailed(false);
          onChange(value);
        }}
      />
      {failed ? (
        <p className="mt-1 text-xs text-destructive">
          A assinatura ficou grande demais. Faça um traço menor.
        </p>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">Assine com o dedo ou o mouse.</p>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="mt-1 px-0"
        onClick={() => {
          const canvas = canvasRef.current;
          if (canvas) prepare(canvas);
          setFailed(false);
        }}
      >
        Limpar
      </Button>
    </div>
  );
}
