import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import axios from "axios";
import { Link, useBlocker, useParams } from "react-router-dom";

import ThemeSelector from "../components/ThemeSelector";
import { getBoard, saveBoard } from "../services/boards";
import type { PenStroke, ProjectBoard, TextCard } from "../services/boards";

type DrawingItem = PenStroke | TextCard;
type Point = [number, number];
type Tool = "pen" | "text" | "erase";

const WIDTH = 1200;
const HEIGHT = 720;
const buttonClass =
  "rounded-lg border border-[var(--border)] px-3 py-2 disabled:opacity-45";

function drawingItems(board: ProjectBoard): DrawingItem[] {
  return board.content.items.filter(
    (item): item is DrawingItem => item.type === "stroke" || item.type === "text"
  );
}

function Stroke({ item }: { item: PenStroke }) {
  const first = item.points[0];
  if (!first) return null;

  if (item.points.length === 1) {
    return (
      <circle
        data-item-id={item.id}
        cx={first[0]}
        cy={first[1]}
        r={item.width / 2}
        fill={item.color}
      />
    );
  }

  return (
    <polyline
      data-item-id={item.id}
      points={item.points.map(([x, y]) => `${x},${y}`).join(" ")}
      fill="none"
      stroke={item.color}
      strokeWidth={item.width}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}

export default function WhiteboardPage({ userId }: { userId: string }) {
  const { projectId } = useParams();

  if (!projectId) return <Link to="/library">Return to bookshelf</Link>;

  return <BoardLoader key={`${userId}:${projectId}`} projectId={projectId} />;
}

function BoardLoader({ projectId }: { projectId: string }) {
  const [board, setBoard] = useState<ProjectBoard | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");

    getBoard(projectId, "whiteboard")
      .then((result) => {
        if (active) setBoard(result);
      })
      .catch(() => {
        if (active) setError("Unable to open this whiteboard.");
      });

    return () => {
      active = false;
    };
  }, [projectId, attempt]);

  if (board) return <WhiteboardEditor initial={board} />;

  return (
    <main className="grid gap-4 p-6">
      <Link to={`/projects/${projectId}`}>← Workspace</Link>
      {error ? (
        <>
          <p role="alert">{error}</p>
          <button className={buttonClass} onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </>
      ) : (
        <p role="status">Opening whiteboard…</p>
      )}
    </main>
  );
}

function WhiteboardEditor({ initial }: { initial: ProjectBoard }) {
  const projectId = initial.project_id;
  const [items, setItems] = useState(() => drawingItems(initial));
  const [savedItems, setSavedItems] = useState(items);
  const [history, setHistory] = useState<DrawingItem[][]>([]);
  const [version, setVersion] = useState(initial.version);

  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#35291f");
  const [width, setWidth] = useState(4);
  const [label, setLabel] = useState("");

  const [preview, setPreview] = useState<PenStroke | null>(null);
  const activeStroke = useRef<{ pointerId: number; stroke: PenStroke } | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");

  // Undo returns a previous immutable array, so undoing back to the saved
  // snapshot also returns the status to Saved.
  const dirty = items !== savedItems || preview !== null;
  const blocker = useBlocker(dirty || busy);

  useEffect(() => {
    if (!dirty) return;

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function commitEdit(next: DrawingItem[]) {
    setHistory((old) => [...old.slice(-39), items]);
    setItems(next);
    setError("");
  }

  function undo() {
    const previous = history[history.length - 1];
    if (!previous || lock.current || activeStroke.current) return;

    setItems(previous);
    setHistory((old) => old.slice(0, -1));
    setError("");
  }

  function point(event: ReactPointerEvent<SVGSVGElement>): Point | null {
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return null;

    const local = new DOMPoint(event.clientX, event.clientY)
      .matrixTransform(matrix.inverse());

    return [
      Math.round(Math.max(0, Math.min(WIDTH, local.x))),
      Math.round(Math.max(0, Math.min(HEIGHT, local.y))),
    ];
  }

  function pointCount() {
    return items.reduce(
      (total, item) => total + (item.type === "stroke" ? item.points.length : 0),
      0
    );
  }

  const pointBudget = useRef(0);

  function start(event: ReactPointerEvent<SVGSVGElement>) {
    if (lock.current || activeStroke.current || event.button !== 0) return;

    const position = point(event);
    if (!position) return;

    if (tool === "erase") {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const id = target.closest("[data-item-id]")?.getAttribute("data-item-id");
      if (id) commitEdit(items.filter((item) => item.id !== id));
      return;
    }

    if (items.length >= 500) {
      setError("This whiteboard already has 500 items. Erase an item to continue.");
      return;
    }

    if (tool === "text") {
      if (!label.trim()) {
        setError("Type your label, then click where it belongs.");
        return;
      }

      commitEdit([...items, {
        id: crypto.randomUUID(),
        type: "text",
        text: label.trim(),
        color,
        x: position[0],
        y: position[1],
      }]);
      setLabel("");
      return;
    }

    pointBudget.current = Math.min(3000, 50000 - pointCount());
    if (pointBudget.current <= 0) {
      setError("The drawing-point limit has been reached. Erase a stroke to continue.");
      return;
    }

    const stroke: PenStroke = {
      id: crypto.randomUUID(),
      type: "stroke",
      color,
      width,
      points: [position],
    };

    event.currentTarget.setPointerCapture(event.pointerId);
    activeStroke.current = { pointerId: event.pointerId, stroke };
    setPreview(stroke);
    setError("");
  }

  function extend(event: ReactPointerEvent<SVGSVGElement>) {
    const active = activeStroke.current;
    if (!active || active.pointerId !== event.pointerId) return;

    const next = point(event);
    const points = active.stroke.points;
    const last = points[points.length - 1];
    if (!next || points.length >= pointBudget.current) return;
    if (last && next[0] === last[0] && next[1] === last[1]) return;

    active.stroke = { ...active.stroke, points: [...points, next] };
    setPreview(active.stroke);
  }

  function finish(event: ReactPointerEvent<SVGSVGElement>) {
    const active = activeStroke.current;
    if (!active || active.pointerId !== event.pointerId) return;

    if (event.type === "pointerup") extend(event);
    activeStroke.current = null;
    setPreview(null);
    commitEdit([...items, active.stroke]);

    if (active.stroke.points.length === pointBudget.current) {
      setError("Stroke limit reached. Lift the pen and start another stroke.");
    }
  }

  async function save() {
    if (lock.current || activeStroke.current || !dirty || conflict) return;
    lock.current = true;
    setBusy(true);
    setError("");

    try {
      const result = await saveBoard(projectId, "whiteboard", version, {
        items,
        connections: [],
      });
      setSavedItems(items);
      setVersion(result.version);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        setConflict(true);
        setError("Another tab saved a newer version. Your drawing is still visible.");
      } else {
        setError("Couldn’t confirm the save. Keep this page open while you retry.");
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function loadSaved() {
    if (lock.current || activeStroke.current) return;
    if (!window.confirm("Replace this local drawing with the saved whiteboard?")) return;

    lock.current = true;
    setBusy(true);
    try {
      const latest = await getBoard(projectId, "whiteboard");
      const next = drawingItems(latest);
      setItems(next);
      setSavedItems(next);
      setHistory([]);
      setVersion(latest.version);
      setConflict(false);
      setError("");
    } catch {
      setError("Couldn’t load the saved version. Your drawing is still here.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] p-4">
        <Link to={`/projects/${projectId}`}>← Workspace</Link>
        <h1 className="text-2xl">Whiteboard</h1>
        <ThemeSelector />
      </header>

      <section className="mx-auto grid max-w-6xl gap-4 p-4">
        {blocker.state === "blocked" && (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <span>{busy ? "Finishing the request…" : "Leave with unsaved changes?"}</span>
            <button className={buttonClass} onClick={() => blocker.reset()}>Stay here</button>
            <button className={buttonClass} disabled={busy} onClick={() => blocker.proceed()}>
              Leave board
            </button>
          </div>
        )}

        <fieldset disabled={busy || preview !== null} className="flex flex-wrap items-center gap-3">
          {(["pen", "text", "erase"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={buttonClass}
              style={{ background: tool === value ? "var(--highlight)" : undefined }}
              aria-pressed={tool === value}
              onClick={() => setTool(value)}
            >
              {value === "pen" ? "Pen" : value === "text" ? "Text" : "Erase"}
            </button>
          ))}

          <label>
            Color{" "}
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>

          {tool === "pen" && (
            <label>
              Width{" "}
              <input
                type="range" min={1} max={20} value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
              />
              {" "}{width}
            </label>
          )}

          {tool === "text" && (
            <label>
              Label{" "}
              <input
                className="rounded border border-[var(--border)] bg-[var(--surface)] p-2"
                placeholder="Type, then click the board"
                value={label}
                maxLength={4000}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
          )}

          <button className={buttonClass} disabled={!history.length} onClick={undo}>Undo</button>
          <button className="primary-button" disabled={!dirty || conflict} onClick={() => void save()}>
            {busy ? "Working…" : "Save board"}
          </button>
        </fieldset>

        <p role="status">{dirty ? "Unsaved changes" : "Saved"} · Version {version}</p>
        {error && <p role="alert" className="text-[var(--danger)]">{error}</p>}
        {conflict && (
          <button className={buttonClass} disabled={busy} onClick={() => void loadSaved()}>
            Load saved version
          </button>
        )}

        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          aria-label="Story whiteboard drawing surface"
          onPointerDown={start}
          onPointerMove={extend}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
          style={{
            width: "100%",
            height: "auto",
            display: "block",
            touchAction: "none",
            userSelect: "none",
            background: "#fffdf8",
            border: "1px solid var(--border)",
            borderRadius: 12,
            cursor: tool === "text" ? "text" : "crosshair",
          }}
        >
          {items.map((item) => item.type === "stroke" ? (
            <Stroke key={item.id} item={item} />
          ) : (
            <text
              key={item.id}
              data-item-id={item.id}
              x={item.x}
              y={item.y}
              fill={item.color}
              fontSize={22}
              dominantBaseline="hanging"
            >
              {item.text}
            </text>
          ))}
          {preview && <Stroke item={preview} />}
        </svg>
      </section>
    </main>
  );
}