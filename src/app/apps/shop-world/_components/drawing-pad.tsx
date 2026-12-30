"use client";

import { Button } from "@ui-sdk/react/button";
import { Input } from "@ui-sdk/react/input";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import {
  Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack,
} from "@ui-sdk/react/slider";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from "react";
import { LIMITS, type Piece } from "../_lib/types";
import { BuildsOn, isRight, Pad, Sending } from "./pad";
import { useTools } from "./shop-context";
import { Room } from "./text-field";
import { Trouble } from "./trouble";
import { packDrawing } from "./upload";
import { useAdd } from "./use-add";
import { useSending } from "./use-sending";

const WIDTH = 960;
const HEIGHT = 630;
/** Real colors, because they end up in the picture. */
const PAPER = "#fff";
const PENS = [
  ["Ink", "#26344a"], ["Red", "#c8431b"], ["Blue", "#2459aa"], ["Green", "#0b6b52"], ["Yellow", "#ffd35c"],
] as const;

type Stroke = { color: string; width: number; points: [x: number, y: number][] };

function drawStroke(pen: CanvasRenderingContext2D, { color, width, points }: Stroke) {
  pen.lineCap = pen.lineJoin = "round";
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.beginPath();
  const [[x, y]] = points;
  // A tap is a dot, and a line of no length isn't drawn.
  pen.moveTo(x, y + 0.1);
  for (const point of points) pen.lineTo(...point);
  pen.stroke();
}

/** `strength`: how well the picture underneath shows. Less while drawing, so that the lines stand out. */
function drawPage(
  canvas: HTMLCanvasElement, strokes: Stroke[], under: HTMLImageElement | null, strength: number,
) {
  const pen = canvas.getContext("2d");
  if (!pen) return;
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  if (under) {
    const fit = Math.min(WIDTH / under.naturalWidth, HEIGHT / under.naturalHeight);
    const [w, h] = [under.naturalWidth * fit, under.naturalHeight * fit];
    pen.globalAlpha = strength;
    pen.drawImage(under, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
    pen.globalAlpha = 1;
  }
  for (const stroke of strokes) drawStroke(pen, stroke);
}

function packPage(strokes: Stroke[], under: HTMLImageElement | null): Promise<Blob> {
  const page = document.createElement("canvas");
  page.width = WIDTH;
  page.height = HEIGHT;
  drawPage(page, strokes, under, 1);
  return packDrawing(page, under !== null);
}

/** Paper, five pens and undo. On top of a card with a picture, that picture shows through. */
export function DrawingPad({
  areaId, from, onClose,
}: {
  areaId: number;
  from: Piece | null;
  onClose(): void;
}) {
  const { fail } = useTools();
  const { busy, send } = useSending();
  const { add, part } = useAdd(areaId, from, onClose);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [under, setUnder] = useState<HTMLImageElement | null>(null);
  const [color, setColor] = useState<string>(PENS[0][1]);
  const [width, setWidth] = useState(7);
  const [title, setTitle] = useState("");
  const current = useRef<{ id: number; stroke: Stroke } | null>(null);
  const packed = useRef<{ strokes: Stroke[]; blob: Blob } | null>(null);
  const below = from?.picture ?? null;

  useEffect(() => {
    if (!below) return;
    const image = new Image();
    image.onload = () => setUnder(image);
    image.src = below;
    return () => {
      image.onload = null;
    };
  }, [below]);

  useEffect(() => {
    if (canvas.current) drawPage(canvas.current, strokes, under, 0.5);
  }, [strokes, under]);

  const pointOf = (event: { clientX: number; clientY: number }, board: HTMLElement): [number, number] => {
    const edge = board.getBoundingClientRect();
    // The border isn't paper.
    const w = board.clientWidth;
    const h = board.clientHeight;
    return [
      ((event.clientX - edge.left - board.clientLeft) * WIDTH) / w,
      ((event.clientY - edge.top - board.clientTop) * HEIGHT) / h,
    ];
  };
  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    // The palm of a hand holding a pen touches the paper too.
    if (current.current || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const stroke: Stroke = { color, width, points: [pointOf(event, event.currentTarget)] };
    current.current = { id: event.pointerId, stroke };
    const pen = event.currentTarget.getContext("2d");
    if (pen) drawStroke(pen, stroke);
  };
  const draw = (event: PointerEvent<HTMLCanvasElement>) => {
    const line = current.current;
    if (line?.id !== event.pointerId) return;
    const board = event.currentTarget;
    const steps = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const step of steps.length > 0 ? steps : [event.nativeEvent])
      line.stroke.points.push(pointOf(step, board));
    const pen = board.getContext("2d");
    if (pen) drawStroke(pen, line.stroke);
  };
  const finish = (event: PointerEvent<HTMLCanvasElement>) => {
    const line = current.current;
    if (line?.id !== event.pointerId) return;
    current.current = null;
    setStrokes((before) => [...before, line.stroke]);
  };

  const save = async () => {
    if (strokes.length === 0) {
      fail("Draw something first.");
      return false;
    }
    try {
      if (packed.current?.strokes !== strokes) packed.current = { strokes, blob: await packPage(strokes, under) };
    } catch {
      fail("This browser couldn’t save the drawing. Try another browser.");
      return false;
    }
    const name = title.trim() || "Untitled drawing";
    return add({ kind: "sketch", title: name, body: "", url: null, color: 0 }, packed.current.blob);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isRight(event.currentTarget)) void send(save);
  };

  return (
    <Pad title={below ? "Draw on top of it" : "New drawing"} keep={strokes.length > 0 || title !== ""} onClose={onClose}>
      <BuildsOn from={from} />
      <canvas
        ref={canvas}
        className="sw-paper"
        width={WIDTH}
        height={HEIGHT}
        aria-label="Drawing area"
        role="img"
        onPointerDown={start}
        onPointerMove={draw}
        onPointerUp={finish}
        onPointerCancel={finish}
      />
      <form onSubmit={submit}>
        <div className="sw-row">
          <RadioGroup className="sw-dots" aria-label="Pen" value={color} onValueChange={(next) => next && setColor(next)}>
            {PENS.map(([name, value]) => (
              <Radio
                key={value}
                value={value}
                className="sw-dot"
                aria-label={name}
                style={{ "--c": value } as CSSProperties}
              />
            ))}
          </RadioGroup>
          <div className="sw-thick">
            Thickness
            <Slider min={3} max={30} value={width} onValueChange={setWidth}>
              <SliderControl>
                <SliderTrack>
                  <SliderIndicator />
                  <SliderThumb aria-label="Thickness" />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </div>
          <Button disabled={strokes.length === 0} onClick={() => setStrokes(strokes.slice(0, -1))}>
            Undo
          </Button>
        </div>
        <Sending part={part} />
        <Trouble busy={busy} />
        <div className="sw-line">
          <Input
            aria-label="Name your drawing"
            placeholder="Name your drawing"
            aria-invalid={title.trim().length > LIMITS.title || undefined}
            autoComplete="off"
            value={title}
            onValueChange={setTitle}
          />
          <Button type="submit" data-variant="solid" disabled={busy}>
            Put it up
          </Button>
        </div>
        <Room text={title} most={LIMITS.title} />
      </form>
    </Pad>
  );
}
