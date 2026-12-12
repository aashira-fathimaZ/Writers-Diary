import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Link, useBlocker, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  applyNodeChanges,
} from "@xyflow/react";
import type { Edge, Node, OnNodesChange } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import ThemeSelector from "../components/ThemeSelector";
import { getBoard, saveBoard } from "../services/boards";
import type {
  BoardConnection,
  ProjectBoard,
  VisionCard,
} from "../services/boards";
import "../styles/vision-board.css";

type CardNode = Node<{ card: VisionCard; label: string }>;

function cardLabel(card: VisionCard) {
  return card.type === "reference" ? card.caption : card.text;
}

function toNodes(board: ProjectBoard): CardNode[] {
  return board.content.items
    .filter((item): item is VisionCard => item.type !== "stroke")
    .map((card) => ({
      id: card.id,
      position: { x: card.x, y: card.y },
      data: { card, label: cardLabel(card) },
      ariaLabel: `${card.type} card: ${cardLabel(card)}`,
    }));
}

function shortLabel(node: CardNode) {
  return node.data.label.slice(0, 65);
}

function sourceUrl(value: string) {
  if (!value.trim()) return null;

  try {
    const url = new URL(value.trim());
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password
    ) {
      return url.href;
    }
  } catch {
    // The form displays the same message for invalid or unsupported URLs.
  }

  throw new Error("Enter a valid HTTPS source link without credentials.");
}

export default function VisionBoardPage({ userId }: { userId: string }) {
  const { projectId } = useParams();

  if (!projectId) return <Link to="/library">Return to bookshelf</Link>;

  return (
    <BoardLoader
      key={`${userId}:${projectId}`}
      projectId={projectId}
      userId={userId}
    />
  );
}

function BoardLoader({
  projectId,
  userId,
}: {
  projectId: string;
  userId: string;
}) {
  const board = useQuery({
    queryKey: ["project-board", userId, projectId, "vision"],
    queryFn: () => getBoard(projectId, "vision"),
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });

  // Wait for the opening request before initializing the editable snapshot.
  if (!board.isFetchedAfterMount && !board.isError) {
    return <p className="p-6" role="status">Opening vision board…</p>;
  }

  if (!board.data || board.isError) {
    return (
      <main className="grid gap-4 p-6">
        <h1>Unable to open this vision board.</h1>
        <button type="button" onClick={() => void board.refetch()}>Try again</button>
        <Link to={`/projects/${projectId}`}>Return to workspace</Link>
      </main>
    );
  }

  return <VisionEditor initial={board.data} userId={userId} />;
}

function VisionEditor({
  initial,
  userId,
}: {
  initial: ProjectBoard;
  userId: string;
}) {
  const projectId = initial.project_id;
  const queryClient = useQueryClient();
  const queryKey = ["project-board", userId, projectId, "vision"] as const;

  const [nodes, setNodes] = useState<CardNode[]>(() => toNodes(initial));
  const [links, setLinks] = useState<BoardConnection[]>(initial.content.connections);
  const [version, setVersion] = useState(initial.version);
  const [selectedId, setSelectedId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const lock = useRef(false);

  const selected = nodes.find((node) => node.id === selectedId);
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

  function markChanged() {
    setDirty(true);
    setMessage("");
    setError("");
  }

  function select(id: string) {
    setSelectedId(id);
    setTargetId("");
    setError("");
  }

  const changeNodes: OnNodesChange<CardNode> = (changes) => {
    if (lock.current) return;
    setNodes((current) => applyNodeChanges(changes, current));

    // React Flow also reports selection and measurements. Only a real
    // position change affects the snapshot stored in PostgreSQL.
    if (changes.some((change) => change.type === "position" && change.position)) {
      markChanged();
    }
  };

  function addCard(type: VisionCard["type"]) {
    if (nodes.length >= 500) {
      setError("This board already has 500 cards.");
      return;
    }

    const id = crypto.randomUUID();
    const x = (nodes.length % 3) * 240;
    const y = Math.floor(nodes.length / 3) * 130;

    const card: VisionCard = type === "reference"
      ? { id, type, x, y, caption: "New reference", source_url: null }
      : { id, type, x, y, text: "New note", color: "#35291f" };

    setNodes((current) => [
      ...current,
      { id, position: { x, y }, data: { card, label: cardLabel(card) } },
    ]);

    select(id);
    markChanged();
  }

  function replaceCard(card: VisionCard) {
    setNodes((current) => current.map((node) =>
      node.id === card.id
        ? { ...node, data: { card, label: cardLabel(card) } }
        : node
    ));
    markChanged();
  }

  function removeCard() {
    if (!selected) return;
    if (!window.confirm(`Remove “${shortLabel(selected)}” and its connections?`)) {
      return;
    }

    setNodes((current) => current.filter((node) => node.id !== selected.id));
    setLinks((current) => current.filter(
      (link) => link.source_id !== selected.id && link.target_id !== selected.id
    ));
    select("");
    markChanged();
  }

  function connect() {
    if (!selected || !targetId || selected.id === targetId) return;
    if (!nodes.some((node) => node.id === targetId)) return;

    if (links.some((link) =>
      link.source_id === selected.id && link.target_id === targetId
    )) {
      setError("These cards already have that connection.");
      return;
    }
    if (links.length >= 1000) {
      setError("This board already has 1,000 connections.");
      return;
    }

    const link = {
      id: crypto.randomUUID(),
      source_id: selected.id,
      target_id: targetId,
    };
    setLinks((current) => [...current, link]);
    setTargetId("");
    markChanged();
  }

  function content() {
    return {
      items: nodes.map(({ data, position }) => ({
        ...data.card,
        x: position.x,
        y: position.y,
      })),
      connections: links,
    };
  }

  async function save() {
    if (lock.current || !dirty || conflict) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const saved = await saveBoard(projectId, "vision", version, content());
      queryClient.setQueryData(queryKey, saved);
      setVersion(saved.version);
      setDirty(false);
      setMessage(`Saved version ${saved.version}.`);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        setConflict(true);
        setError("A newer version exists. Your local layout is still visible.");
      } else if (axios.isAxiosError(err) && err.response?.status === 422) {
        setError("The server rejected this board. Check card text, links, and positions.");
      } else {
        setError("Couldn’t confirm the save. Your local layout is still here.");
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function reloadSaved() {
    if (lock.current) return;
    if (dirty && !window.confirm("Replace your local edits with the saved board?")) {
      return;
    }

    lock.current = true;
    setBusy(true);
    try {
      const latest = await getBoard(projectId, "vision");
      queryClient.setQueryData(queryKey, latest);
      setNodes(toNodes(latest));
      setLinks(latest.content.connections);
      setVersion(latest.version);
      setDirty(false);
      setConflict(false);
      select("");
      setMessage(`Loaded version ${latest.version}.`);
    } catch {
      setError("Couldn’t load the saved board. Your local layout is still here.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const edges: Edge[] = links.map((link) => ({
    id: link.id,
    source: link.source_id,
    target: link.target_id,
    markerEnd: { type: MarkerType.ArrowClosed, color: "var(--accent)" },
    style: { stroke: "var(--accent)", strokeWidth: 2 },
  }));

  return (
    <main className="vision-page">
      <header className="vision-header">
        <Link to={`/projects/${projectId}`}>← Workspace</Link>
        <h1>Vision board</h1>
        <ThemeSelector />
      </header>

      {blocker.state === "blocked" && (
        <div className="vision-toolbar" role="alert">
          <span>{busy ? "Finishing the request…" : "Leave with unsaved changes?"}</span>
          <button onClick={() => blocker.reset()}>Stay here</button>
          <button disabled={busy} onClick={() => blocker.proceed()}>Leave board</button>
        </div>
      )}

      <div className="vision-toolbar">
        <button disabled={busy} onClick={() => addCard("reference")}>+ Reference</button>
        <button disabled={busy} onClick={() => addCard("text")}>+ Text card</button>
        <button className="primary-button" disabled={!dirty || busy || conflict}
          onClick={() => void save()}>
          {busy ? "Working…" : "Save board"}
        </button>
        <span role="status">
          {dirty ? "Unsaved changes" : "Saved"} · Version {version}
        </span>
      </div>

      {message && <p className="vision-feedback" role="status">{message}</p>}
      {error && <p className="vision-feedback" role="alert">{error}</p>}
      {conflict && (
        <div className="vision-toolbar">
          <button disabled={busy} onClick={() => void reloadSaved()}>
            Load saved version
          </button>
        </div>
      )}

      <div className="vision-layout">
        <section className="vision-canvas" aria-label="Vision board canvas">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={changeNodes}
            onNodeClick={(_, node) => select(node.id)}
            nodesDraggable={!busy}
            nodesConnectable={false}
            deleteKeyCode={null}
            nodeExtent={[[-100000, -100000], [100000, 100000]]}
            fitView
            fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
            minZoom={0.05}
          >
            <Background gap={20} color="var(--border)" />
            <Controls showInteractive={false} />
          </ReactFlow>
        </section>

        <aside className="vision-inspector">
          <h2>Cards</h2>

          {nodes.length === 0 ? (
            <p>Add a reference or a text card to begin.</p>
          ) : (
            <label>
              Select a card
              <select disabled={busy} value={selectedId}
                onChange={(event) => select(event.target.value)}>
                <option value="">Choose a card</option>
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>{shortLabel(node)}</option>
                ))}
              </select>
            </label>
          )}

          {selected && (
            <fieldset disabled={busy}>
              <CardFields
                key={selected.id}
                card={selected.data.card}
                onChange={replaceCard}
                onError={setError}
              />

              <label>
                Connect to
                <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                  <option value="">Choose another card</option>
                  {nodes.filter((node) => node.id !== selected.id).map((node) => (
                    <option key={node.id} value={node.id}>{shortLabel(node)}</option>
                  ))}
                </select>
              </label>
              <button disabled={!targetId} onClick={connect}>Add connection</button>

              {links.filter((link) => link.source_id === selected.id).map((link) => {
                const target = nodes.find((node) => node.id === link.target_id);
                return (
                  <button key={link.id} onClick={() => {
                    setLinks((current) => current.filter((item) => item.id !== link.id));
                    markChanged();
                  }}>
                    Remove connection to {target ? shortLabel(target) : "card"}
                  </button>
                );
              })}

              <button onClick={removeCard}>Remove card</button>
            </fieldset>
          )}
        </aside>
      </div>
    </main>
  );
}

function CardFields({
  card,
  onChange,
  onError,
}: {
  card: VisionCard;
  onChange: (card: VisionCard) => void;
  onError: (message: string) => void;
}) {
  // Allow an empty field while typing. Only valid edits enter the board.
  // The Apply button makes the boundary between form and canvas explicit.
  const [text, setText] = useState(cardLabel(card));
  const [url, setUrl] = useState(card.type === "reference" ? card.source_url ?? "" : "");

  function apply() {
    const value = text.trim();
    if (!value) {
      onError("Enter a caption or note before applying the edit.");
      return;
    }

    try {
      if (card.type === "reference") {
        onChange({ ...card, caption: value, source_url: sourceUrl(url) });
      } else {
        onChange({ ...card, text: value });
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Invalid source link.");
    }
  }

  return (
    <>
      <label>
        {card.type === "reference" ? "Caption" : "Note"}
        <textarea
          rows={4}
          value={text}
          maxLength={card.type === "reference" ? 500 : 4000}
          onChange={(event) => setText(event.target.value)}
        />
      </label>

      {card.type === "reference" && (
        <>
          <label>
            Source link
            <input type="url" value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://www.pinterest.com/pin/…" />
          </label>
          {card.source_url && (
            <a href={card.source_url} target="_blank" rel="noopener noreferrer">
              Open source ↗
            </a>
          )}
        </>
      )}

      <button type="button" onClick={apply}>Apply card edit</button>
    </>
  );
}