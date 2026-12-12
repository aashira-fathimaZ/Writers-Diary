import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
} from "@xyflow/react";
import type { Edge, Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import type { WorldEntry } from "../services/worldEntries";
import type { WorldRelationship } from "../services/worldRelationships";

interface Props {
  entries: WorldEntry[];
  relationships: WorldRelationship[];
  family: boolean;
  onOpen: (entryId: string) => void;
}

function positions(
  entries: WorldEntry[],
  relationships: WorldRelationship[],
  family: boolean
) {
  const result = new Map<string, { x: number; y: number }>();

  if (!family) {
    const columns = Math.max(1, Math.ceil(Math.sqrt(entries.length)));

    entries.forEach((entry, index) => {
      result.set(entry.id, {
        x: (index % columns) * 260,
        y: Math.floor(index / columns) * 160,
      });
    });

    return result;
  }

  // Place a child below all of its parents, including in multi-parent trees.
  const incoming = new Map(entries.map((entry) => [entry.id, 0]));
  const children = new Map<string, string[]>();
  const depth = new Map(entries.map((entry) => [entry.id, 0]));

  for (const edge of relationships) {
    const parent = edge.source_entry_id;
    const child = edge.target_entry_id;
    const list = children.get(parent) ?? [];
    list.push(child);
    children.set(parent, list);
    incoming.set(child, (incoming.get(child) ?? 0) + 1);
  }

  const queue = entries
    .filter((entry) => incoming.get(entry.id) === 0)
    .map((entry) => entry.id);

  for (let index = 0; index < queue.length; index++) {
    const parent = queue[index];

    for (const child of children.get(parent) ?? []) {
      depth.set(
        child,
        Math.max(depth.get(child) ?? 0, (depth.get(parent) ?? 0) + 1)
      );

      const remaining = (incoming.get(child) ?? 1) - 1;
      incoming.set(child, remaining);
      if (remaining === 0) queue.push(child);
    }
  }

  const nextColumn = new Map<number, number>();

  for (const entry of entries) {
    const row = depth.get(entry.id) ?? 0;
    const column = nextColumn.get(row) ?? 0;
    result.set(entry.id, { x: column * 250, y: row * 160 });
    nextColumn.set(row, column + 1);
  }

  return result;
}

export default function ConnectionGraph({
  entries,
  relationships,
  family,
  onOpen,
}: Props) {
  const visibleEntries = family
    ? entries.filter((entry) => entry.kind === "character")
    : entries;

  const ids = new Set(visibleEntries.map((entry) => entry.id));
  const visibleEdges = relationships.filter(
    (edge) =>
      ids.has(edge.source_entry_id) &&
      ids.has(edge.target_entry_id) &&
      (!family || edge.kind === "parent_of")
  );

  const layout = positions(visibleEntries, visibleEdges, family);

  const nodes: Node[] = visibleEntries.map((entry) => ({
    id: entry.id,
    position: layout.get(entry.id)!,
    data: { label: entry.name },
    ariaLabel: `${entry.name}, ${entry.kind}`,
    style: {
      width: 175,
      background: "var(--surface)",
      color: "var(--text)",
      border: "1px solid var(--accent)",
      borderRadius: 10,
      overflowWrap: "anywhere",
    },
  }));

  // Mira can both live in and govern Westmere. Combine labels for display
  // so two arrows with identical endpoints don't cover one another.
  const byPair = new Map<string, string[]>();

  for (const edge of visibleEdges) {
    const key = `${edge.source_entry_id}/${edge.target_entry_id}`;
    const labels = byPair.get(key) ?? [];
    labels.push(edge.label);
    byPair.set(key, labels);
  }

  const edges: Edge[] = Array.from(byPair, ([id, labels]) => {
    const [source, target] = id.split("/");

    return {
      id,
      source,
      target,
      label: labels.join(" · "),
      markerEnd: { type: MarkerType.ArrowClosed, color: "var(--accent)" },
      style: { stroke: "var(--accent)", strokeWidth: 2 },
      labelStyle: { fill: "var(--text)" },
      labelBgStyle: { fill: "var(--surface)" },
    };
  });

  if (nodes.length === 0) {
    return (
      <p>
        {family
          ? "Add a character in World building to start a family tree."
          : "Add an entry in World building to start your graph."}
      </p>
    );
  }

  // React Flow owns temporary drag positions. Rebuild its initial layout
  // when the displayed graph changes, including after an edit or deletion.
  const graphKey = JSON.stringify([
    family,
    visibleEntries.map((entry) => [entry.id, entry.name]),
    edges.map((edge) => [edge.id, edge.label]),
  ]);

  return (
    <div
      aria-label={family ? "Family tree" : "Project connections"}
      style={{
        height: "clamp(320px, 52vh, 560px)",
        width: "100%",
        border: "1px solid var(--border)",
        borderRadius: 12,
        overflow: "hidden",
        background: "var(--background)",
      }}
    >
      <ReactFlow
        key={graphKey}
        defaultNodes={nodes}
        defaultEdges={edges}
        fitView
        fitViewOptions={{ padding: 0.25, maxZoom: 1.2 }}
        minZoom={0.1}
        nodesConnectable={false}
        deleteKeyCode={null}
        onNodeClick={(_, node) => onOpen(node.id)}
      >
        <Background color="var(--border)" gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}