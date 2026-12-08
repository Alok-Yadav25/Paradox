import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  getBezierPath,
  Handle,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeProps,
  type EdgeTypes,
  type Node,
  type NodeProps,
  type NodeTypes,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  CalendarClock,
  CheckCircle2,
  Compass,
  FileText,
  Filter,
  FolderKanban,
  HelpCircle,
  Link2,
  MapPin,
  Maximize2,
  Plus,
  Redo2,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Trash2,
  Undo2,
  UserRound,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { audioEngine } from '../audio';
import { KnowledgeGraph } from '../game/core/graph';
import type { BoardEdgeLayout, BoardNodeLayout, GroundTruth } from '../game/core/types';
import { useGameStore } from '../stores/useGameStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import {
  BOARD_RELATION_ORDER,
  BOARD_RELATION_STYLES,
  decodeBoardEdgeLabel,
  decodeBoardNodeType,
  encodeBoardEdgeLabel,
  encodeBoardNodeType,
  getSafeEventLabel,
  getVisibleTimelineEvents,
  toBoardLayout,
  type BoardEntityType,
  type BoardRelationType,
} from './types';

export interface EvidenceBoardProps {
  caseDef?: GroundTruth;
  onSelectEntity?: (entityType: BoardEntityType, refId: string) => void;
  onInspectEvidence?: (evidenceId: string) => void;
  className?: string;
}

interface PaletteItem {
  id: string;
  entityType: BoardEntityType;
  refId: string;
  title: string;
  subtitle: string;
  accentColor: string;
  badge: string;
  isPinned?: boolean;
  isDiscovered?: boolean;
}

type BoardNodeData = {
  entityType: BoardEntityType;
  refId: string;
  title: string;
  subtitle: string;
  badge: string;
  accentColor: string;
  isPinned?: boolean;
  isInspected?: boolean;
  isForensicSolved?: boolean;
  clusterLabel?: string;
  onRemoveNode?: (nodeId: string) => void;
  onInspectEvidence?: (evidenceId: string) => void;
};

type BoardEdgeData = {
  relationType: BoardRelationType;
  customLabel: string;
  isValidatedContradiction: boolean;
  highlightContradictions: boolean;
  onDeleteEdge?: (edgeId: string) => void;
  onCycleRelation?: (edgeId: string) => void;
};

type BoardFlowNode = Node<BoardNodeData>;
type BoardFlowEdge = Edge<BoardEdgeData>;

interface BoardSnapshot {
  nodes: BoardNodeLayout[];
  edges: BoardEdgeLayout[];
}

interface BoardHistoryStacks {
  caseId: string | null;
  past: BoardSnapshot[];
  future: BoardSnapshot[];
}

const MAX_HISTORY_ENTRIES = 50;

const ENTITY_ACCENT: Record<BoardEntityType, string> = {
  character: '#D7BE91',
  evidence: '#527D87',
  location: '#7C93A6',
  event: '#B89B65',
  motive: '#8F303B',
  note: '#969BA8',
  cluster: '#B89B65',
};

const ENTITY_LABEL: Record<BoardEntityType, string> = {
  character: 'Character',
  evidence: 'Evidence',
  location: 'Location',
  event: 'Event',
  motive: 'Motive',
  note: 'Note',
  cluster: 'Cluster',
};

function renderRelationIcon(type: BoardRelationType, size = 13): React.ReactElement {
  switch (type) {
    case 'confirmed':
      return <ShieldCheck size={size} aria-hidden="true" />;
    case 'contradiction':
      return <Zap size={size} aria-hidden="true" />;
    case 'supporting':
      return <Link2 size={size} aria-hidden="true" />;
    case 'hypothesis':
    default:
      return <HelpCircle size={size} aria-hidden="true" />;
  }
}

function renderEntityIcon(entityType: BoardEntityType, size = 14): React.ReactElement {
  switch (entityType) {
    case 'character':
      return <UserRound size={size} aria-hidden="true" />;
    case 'evidence':
      return <Search size={size} aria-hidden="true" />;
    case 'location':
      return <MapPin size={size} aria-hidden="true" />;
    case 'event':
      return <CalendarClock size={size} aria-hidden="true" />;
    case 'motive':
      return <Scale size={size} aria-hidden="true" />;
    case 'cluster':
      return <FolderKanban size={size} aria-hidden="true" />;
    case 'note':
    default:
      return <StickyNote size={size} aria-hidden="true" />;
  }
}

function InvestigationCardNode({ id, data, selected }: NodeProps): React.ReactElement {
  const nodeData = data as BoardNodeData;
  const isCluster = nodeData.entityType === 'cluster';

  if (isCluster) {
    return (
      <div
        data-testid={`board-node-${id}`}
        className="min-w-[260px] rounded-md border-2 border-dashed px-3 py-2 shadow-lg transition-colors"
        style={{
          borderColor: selected ? '#D7BE91' : 'rgba(184, 155, 101, 0.45)',
          background: 'rgba(16, 18, 24, 0.68)',
        }}
      >
        <Handle type="target" position={Position.Left} className="!bg-[#B89B65]" />
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono-code text-xs uppercase tracking-wider text-[#D7BE91]">
            <FolderKanban size={13} aria-hidden="true" />
            {nodeData.clusterLabel || nodeData.title}
          </span>
          {nodeData.onRemoveNode && (
            <button
              type="button"
              onClick={() => nodeData.onRemoveNode?.(id)}
              className="nodrag rounded p-1 text-[#969BA8] hover:bg-[#252C36] hover:text-[#E9E3D8]"
              aria-label={`Remove cluster ${nodeData.title}`}
            >
              <Trash2 size={12} aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-[#969BA8]">{nodeData.subtitle}</p>
        <Handle type="source" position={Position.Right} className="!bg-[#B89B65]" />
      </div>
    );
  }

  return (
    <div
      data-testid={`board-node-${id}`}
      className="w-[228px] rounded-md border px-3 py-2.5 shadow-xl transition-colors"
      style={{
        background:
          'linear-gradient(155deg, rgba(23, 29, 41, 0.98) 0%, rgba(12, 14, 20, 0.98) 100%)',
        borderColor: selected ? '#D7BE91' : nodeData.accentColor,
        boxShadow: selected
          ? '0 0 0 2px rgba(215, 190, 145, 0.45)'
          : '0 10px 24px rgba(0,0,0,0.55)',
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        aria-label={`Connect into ${nodeData.title}`}
        className="!h-3 !w-3 !border !border-[#0A0B0F] !bg-[#D7BE91]"
      />
      <div className="flex items-start justify-between gap-2">
        <span
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
          style={{
            backgroundColor: 'rgba(10, 11, 15, 0.72)',
            color: nodeData.accentColor,
            border: `1px solid ${nodeData.accentColor}55`,
          }}
        >
          {renderEntityIcon(nodeData.entityType, 11)}
          {nodeData.badge}
        </span>

        <div className="flex items-center gap-1">
          {nodeData.entityType === 'evidence' && nodeData.onInspectEvidence && (
            <button
              type="button"
              onClick={() => nodeData.onInspectEvidence?.(nodeData.refId)}
              className="nodrag rounded px-1.5 py-0.5 text-[10px] text-[#527D87] hover:bg-[#252C36] hover:text-[#E9E3D8]"
              aria-label={`Inspect ${nodeData.title}`}
            >
              Inspect
            </button>
          )}
          {nodeData.onRemoveNode && (
            <button
              type="button"
              onClick={() => nodeData.onRemoveNode?.(id)}
              className="nodrag rounded p-1 text-[#969BA8] hover:bg-[#252C36] hover:text-[#E9E3D8]"
              aria-label={`Remove ${nodeData.title} from board`}
            >
              <Trash2 size={12} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        {nodeData.entityType === 'character' && (
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#B89B65]/50 text-xs font-bold text-[#E9E3D8]"
            style={{ backgroundColor: nodeData.accentColor }}
            aria-hidden="true"
          >
            {nodeData.title
              .split(' ')
              .map((part) => part[0])
              .join('')
              .slice(0, 2)}
          </span>
        )}
        <h4 className="line-clamp-2 text-sm font-semibold leading-snug text-[#E9E3D8]">
          {nodeData.title}
        </h4>
      </div>

      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#969BA8]">
        {nodeData.subtitle}
      </p>

      {(nodeData.isPinned || nodeData.isForensicSolved || nodeData.isInspected) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {nodeData.isPinned && (
            <span className="rounded bg-[#B89B65]/20 px-1.5 py-0.5 text-[10px] text-[#D7BE91]">
              Pinned
            </span>
          )}
          {nodeData.isInspected && (
            <span className="inline-flex items-center gap-0.5 rounded bg-[#527D87]/20 px-1.5 py-0.5 text-[10px] text-[#8AC4D0]">
              <CheckCircle2 size={10} aria-hidden="true" /> Inspected
            </span>
          )}
          {nodeData.isForensicSolved && (
            <span className="inline-flex items-center gap-0.5 rounded bg-[#B89B65]/20 px-1.5 py-0.5 text-[10px] text-[#D7BE91]">
              <Sparkles size={10} aria-hidden="true" /> Forensic Solved
            </span>
          )}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Right}
        aria-label={`Connect from ${nodeData.title}`}
        className="!h-3 !w-3 !border !border-[#0A0B0F] !bg-[#B89B65]"
      />
    </div>
  );
}

function InvestigationEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  data,
}: EdgeProps): React.ReactElement {
  const edgeData = (data ?? {
    relationType: 'hypothesis',
    customLabel: '',
    isValidatedContradiction: false,
    highlightContradictions: false,
  }) as BoardEdgeData;
  const styleCfg = BOARD_RELATION_STYLES[edgeData.relationType];

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  const isHighlightedContradiction =
    edgeData.highlightContradictions &&
    (edgeData.isValidatedContradiction || edgeData.relationType === 'contradiction');

  return (
    <>
      {isHighlightedContradiction && (
        <path
          d={edgePath}
          fill="none"
          stroke="#8F303B"
          strokeOpacity={0.38}
          strokeWidth={10}
          className="pointer-events-none"
        />
      )}
      <BaseEdge
        id={id}
        path={edgePath}
        style={{
          stroke: styleCfg.color,
          strokeWidth: selected ? styleCfg.strokeWidth + 1.5 : styleCfg.strokeWidth,
          strokeDasharray: styleCfg.strokeDasharray,
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan"
        >
          <div
            data-testid={`board-edge-label-${id}`}
            className="flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium shadow-md"
            style={{
              backgroundColor: '#101218',
              borderColor: isHighlightedContradiction ? '#D7BE91' : styleCfg.color,
              color: '#E9E3D8',
              boxShadow: isHighlightedContradiction
                ? '0 0 12px rgba(143, 48, 59, 0.7)'
                : '0 4px 12px rgba(0, 0, 0, 0.5)',
            }}
          >
            <span style={{ color: styleCfg.color }}>
              {renderRelationIcon(edgeData.relationType)}
            </span>
            <span style={{ color: styleCfg.color }}>{styleCfg.shortLabel}</span>
            {edgeData.customLabel && (
              <span className="max-w-[120px] truncate text-[#E9E3D8]">
                · {edgeData.customLabel}
              </span>
            )}
            {edgeData.isValidatedContradiction && (
              <span
                className="rounded bg-[#8F303B]/35 px-1 text-[9px] font-bold uppercase text-[#F3B2B9]"
                title="Corroborated contradiction"
              >
                Verified
              </span>
            )}
            {edgeData.onCycleRelation && (
              <button
                type="button"
                onClick={() => edgeData.onCycleRelation?.(id)}
                className="ml-0.5 rounded px-1 text-[10px] text-[#969BA8] hover:bg-[#252C36] hover:text-[#E9E3D8]"
                aria-label={`Change connection type for ${styleCfg.shortLabel}`}
                title="Cycle connection style"
              >
                ↻
              </button>
            )}
            {edgeData.onDeleteEdge && (
              <button
                type="button"
                onClick={() => edgeData.onDeleteEdge?.(id)}
                className="rounded px-1 text-[10px] text-[#969BA8] hover:bg-[#8F303B]/40 hover:text-[#E9E3D8]"
                aria-label={`Delete connection ${edgeData.customLabel || styleCfg.shortLabel}`}
              >
                ×
              </button>
            )}
          </div>
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const BOARD_NODE_TYPES: NodeTypes = {
  investigationCard: InvestigationCardNode,
};

const BOARD_EDGE_TYPES: EdgeTypes = {
  investigationEdge: InvestigationEdge,
};

function EvidenceBoardInner({
  caseDef: propCase,
  onSelectEntity,
  onInspectEvidence,
  className = '',
}: EvidenceBoardProps): React.ReactElement {
  const storeCase = useGameStore((s) => s.activeCase);
  const discoveredEvidenceIds = useGameStore((s) => s.discoveredEvidenceIds);
  const inspectedEvidenceIds = useGameStore((s) => s.inspectedEvidenceIds);
  const solvedForensicIds = useGameStore((s) => s.solvedForensicIds);
  const discoveredFactIds = useGameStore((s) => s.discoveredFactIds);
  const unlockedLocationIds = useGameStore((s) => s.unlockedLocationIds);
  const pinnedEvidenceIds = useGameStore((s) => s.pinnedEvidenceIds);
  const characterStates = useGameStore((s) => s.characterStates);
  const notes = useGameStore((s) => s.notes);
  const boardLayout = useGameStore((s) => s.boardLayout);
  const updateBoardLayout = useGameStore((s) => s.updateBoardLayout);
  const addNote = useGameStore((s) => s.addNote);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);

  const activeCase = propCase ?? storeCase;
  const reactFlow = useReactFlow();
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const [activeRelationType, setActiveRelationType] = useState<BoardRelationType>('hypothesis');
  const [filterType, setFilterType] = useState<BoardEntityType | 'all'>('all');
  const [paletteSearch, setPaletteSearch] = useState('');
  const [highlightContradictions, setHighlightContradictions] = useState(true);
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [newNoteText, setNewNoteText] = useState('');
  const [newClusterName, setNewClusterName] = useState('');
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectSourceId, setConnectSourceId] = useState('');
  const [connectTargetId, setConnectTargetId] = useState('');
  const [connectCustomLabel, setConnectCustomLabel] = useState('');

  const activeCaseId = activeCase?.caseId ?? null;
  const [historyStacks, setHistoryStacks] = useState<BoardHistoryStacks>({
    caseId: activeCaseId,
    past: [],
    future: [],
  });

  const history = useMemo(() => {
    const isSameCase = historyStacks.caseId === activeCaseId;
    return {
      past: isSameCase ? historyStacks.past : [],
      present: {
        nodes: boardLayout.nodes,
        edges: boardLayout.edges,
      },
      future: isSameCase ? historyStacks.future : [],
    };
  }, [historyStacks, activeCaseId, boardLayout.nodes, boardLayout.edges]);

  const commitLayout = useCallback(
    (nextLayout: BoardSnapshot, recordHistory = true) => {
      const sanitized = toBoardLayout(nextLayout.nodes, nextLayout.edges);
      const currentSnapshot: BoardSnapshot = {
        nodes: boardLayout.nodes,
        edges: boardLayout.edges,
      };
      if (recordHistory) {
        setHistoryStacks((prev) => {
          const basePast = prev.caseId === activeCaseId ? prev.past : [];
          return {
            caseId: activeCaseId,
            past: [...basePast.slice(-(MAX_HISTORY_ENTRIES - 1)), currentSnapshot],
            future: [],
          };
        });
      }
      updateBoardLayout(sanitized);
    },
    [activeCaseId, boardLayout.nodes, boardLayout.edges, updateBoardLayout],
  );

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const handleUndo = useCallback(() => {
    if (history.past.length === 0) return;
    const previous = history.past[history.past.length - 1];
    const currentSnapshot: BoardSnapshot = {
      nodes: boardLayout.nodes,
      edges: boardLayout.edges,
    };
    setHistoryStacks((prev) => {
      const basePast = prev.caseId === activeCaseId ? prev.past : [];
      const baseFuture = prev.caseId === activeCaseId ? prev.future : [];
      if (basePast.length === 0) return prev;
      return {
        caseId: activeCaseId,
        past: basePast.slice(0, -1),
        future: [currentSnapshot, ...baseFuture],
      };
    });
    updateBoardLayout(previous);
    audioEngine.playSfx('ui_select');
  }, [activeCaseId, boardLayout.nodes, boardLayout.edges, history.past, updateBoardLayout]);

  const handleRedo = useCallback(() => {
    if (history.future.length === 0) return;
    const next = history.future[0];
    const currentSnapshot: BoardSnapshot = {
      nodes: boardLayout.nodes,
      edges: boardLayout.edges,
    };
    setHistoryStacks((prev) => {
      const basePast = prev.caseId === activeCaseId ? prev.past : [];
      const baseFuture = prev.caseId === activeCaseId ? prev.future : [];
      if (baseFuture.length === 0) return prev;
      return {
        caseId: activeCaseId,
        past: [...basePast, currentSnapshot],
        future: baseFuture.slice(1),
      };
    });
    updateBoardLayout(next);
    audioEngine.playSfx('ui_select');
  }, [activeCaseId, boardLayout.nodes, boardLayout.edges, history.future, updateBoardLayout]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        handleUndo();
      } else if (
        (event.key.toLowerCase() === 'z' && event.shiftKey) ||
        event.key.toLowerCase() === 'y'
      ) {
        event.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Compute player-safe validated contradiction pairs from discovered clues & graph
  const validatedContradictionPairs = useMemo(() => {
    const pairs = new Set<string>();
    if (!activeCase) return pairs;

    const discoveredEvSet = new Set(discoveredEvidenceIds);
    const graph = new KnowledgeGraph(activeCase.knowledgeGraph);

    // 1. Discovered evidence contradicting a suspect testimony
    for (const testimony of activeCase.testimonies) {
      for (const evId of testimony.contradictedByEvidenceIds) {
        if (!discoveredEvSet.has(evId)) continue;
        pairs.add(`${evId}::${testimony.characterId}`);
        pairs.add(`${testimony.characterId}::${evId}`);
        pairs.add(`${evId}::${testimony.id}`);
        pairs.add(`${testimony.id}::${evId}`);
      }
    }

    // 2. Non-hidden KnowledgeGraph CONTRADICTS edges whose endpoints are known
    for (const link of graph.findContradictions()) {
      if (link.edge.isHidden) continue;
      const srcRef = link.sourceNode.refId;
      const tgtRef = link.targetNode.refId;
      const srcKnown = link.sourceNode.type !== 'Evidence' || discoveredEvSet.has(srcRef);
      const tgtKnown = link.targetNode.type !== 'Evidence' || discoveredEvSet.has(tgtRef);
      if (srcKnown && tgtKnown) {
        pairs.add(`${srcRef}::${tgtRef}`);
        pairs.add(`${tgtRef}::${srcRef}`);
        const testimony = activeCase.testimonies.find((t) => t.id === tgtRef || t.id === srcRef);
        if (testimony) {
          const otherRef = testimony.id === tgtRef ? srcRef : tgtRef;
          pairs.add(`${otherRef}::${testimony.characterId}`);
          pairs.add(`${testimony.characterId}::${otherRef}`);
        }
      }
    }

    return pairs;
  }, [activeCase, discoveredEvidenceIds]);

  const disclosedByChar = useMemo(() => {
    const out: Record<string, string[]> = {};
    for (const [charId, st] of Object.entries(characterStates)) {
      out[charId] = st.disclosedFactIds;
    }
    return out;
  }, [characterStates]);

  const paletteItems = useMemo<PaletteItem[]>(() => {
    if (!activeCase) return [];
    const items: PaletteItem[] = [];
    const discoveredEvSet = new Set(discoveredEvidenceIds);
    const discoveredFactSet = new Set(discoveredFactIds);
    const unlockedLocSet = new Set(unlockedLocationIds);
    const pinnedSet = new Set(pinnedEvidenceIds);

    for (const char of activeCase.characters) {
      items.push({
        id: `palette-char-${char.id}`,
        entityType: 'character',
        refId: char.id,
        title: char.name,
        subtitle: char.occupation,
        accentColor: char.outfitPalette.primary || ENTITY_ACCENT.character,
        badge: 'Suspect',
        isDiscovered: true,
      });
    }

    for (const ev of activeCase.evidence) {
      if (!discoveredEvSet.has(ev.id)) continue;
      items.push({
        id: `palette-ev-${ev.id}`,
        entityType: 'evidence',
        refId: ev.id,
        title: ev.name,
        subtitle: ev.description,
        accentColor: ENTITY_ACCENT.evidence,
        badge: ev.category,
        isPinned: pinnedSet.has(ev.id),
        isDiscovered: true,
      });
    }

    for (const loc of activeCase.locations) {
      if (!loc.unlockedByDefault && !unlockedLocSet.has(loc.id)) continue;
      items.push({
        id: `palette-loc-${loc.id}`,
        entityType: 'location',
        refId: loc.id,
        title: loc.name,
        subtitle: loc.zone,
        accentColor: ENTITY_ACCENT.location,
        badge: 'Location',
        isDiscovered: true,
      });
    }

    const visibleEvents = getVisibleTimelineEvents(
      activeCase,
      discoveredEvidenceIds,
      discoveredFactIds,
      disclosedByChar,
    );
    for (const evt of visibleEvents) {
      items.push({
        id: `palette-evt-${evt.id}`,
        entityType: 'event',
        refId: evt.id,
        title: getSafeEventLabel(activeCase, evt),
        subtitle: evt.description,
        accentColor: ENTITY_ACCENT.event,
        badge: evt.timestamp,
        isDiscovered: true,
      });
    }

    // Only expose motive hypothesis card if supporting facts or evidence have been uncovered
    const motiveUncovered =
      activeCase.motive.relatedEvidenceIds.some((id) => discoveredEvSet.has(id)) ||
      activeCase.motive.supportingFactIds.some((id) => discoveredFactSet.has(id));
    if (motiveUncovered) {
      items.push({
        id: `palette-mot-${activeCase.motive.id}`,
        entityType: 'motive',
        refId: activeCase.motive.id,
        title: `Motive Thread: ${activeCase.motive.category}`,
        subtitle: activeCase.motive.summary,
        accentColor: ENTITY_ACCENT.motive,
        badge: 'Motive',
        isDiscovered: true,
      });
    }

    for (const note of notes) {
      items.push({
        id: `palette-note-${note.id}`,
        entityType: 'note',
        refId: note.id,
        title: note.title || 'Field Note',
        subtitle: note.body,
        accentColor: ENTITY_ACCENT.note,
        badge: 'Note',
        isDiscovered: true,
      });
    }

    return items;
  }, [
    activeCase,
    discoveredEvidenceIds,
    discoveredFactIds,
    unlockedLocationIds,
    pinnedEvidenceIds,
    notes,
    disclosedByChar,
  ]);

  const resolveNodeDisplay = useCallback(
    (layoutNode: BoardNodeLayout): Omit<BoardNodeData, 'onRemoveNode' | 'onInspectEvidence'> => {
      const { entityType, clusterLabel } = decodeBoardNodeType(layoutNode.nodeType);
      if (entityType === 'cluster') {
        return {
          entityType: 'cluster',
          refId: layoutNode.refId,
          title: clusterLabel || 'Theory Cluster',
          clusterLabel: clusterLabel || 'Theory Cluster',
          subtitle: 'Spatial grouping frame',
          badge: 'Cluster',
          accentColor: ENTITY_ACCENT.cluster,
        };
      }

      if (activeCase) {
        if (entityType === 'character') {
          const char = activeCase.characters.find((c) => c.id === layoutNode.refId);
          if (char) {
            return {
              entityType: 'character',
              refId: char.id,
              title: char.name,
              subtitle: char.occupation,
              badge: 'Suspect',
              accentColor: char.outfitPalette.primary || ENTITY_ACCENT.character,
            };
          }
        }
        if (entityType === 'evidence') {
          const ev = activeCase.evidence.find((e) => e.id === layoutNode.refId);
          if (ev) {
            return {
              entityType: 'evidence',
              refId: ev.id,
              title: ev.name,
              subtitle: ev.description,
              badge: ev.category,
              accentColor: ENTITY_ACCENT.evidence,
              isPinned: pinnedEvidenceIds.includes(ev.id),
              isInspected: inspectedEvidenceIds.includes(ev.id),
              isForensicSolved: solvedForensicIds.includes(ev.id),
            };
          }
        }
        if (entityType === 'location') {
          const loc = activeCase.locations.find((l) => l.id === layoutNode.refId);
          if (loc) {
            return {
              entityType: 'location',
              refId: loc.id,
              title: loc.name,
              subtitle: loc.zone,
              badge: 'Location',
              accentColor: ENTITY_ACCENT.location,
            };
          }
        }
        if (entityType === 'event') {
          const evt = activeCase.canonicalTimeline.find((e) => e.id === layoutNode.refId);
          if (evt) {
            return {
              entityType: 'event',
              refId: evt.id,
              title: getSafeEventLabel(activeCase, evt, { allowHiddenWindowTitle: false }),
              subtitle:
                evt.visibility === 'hidden' ? 'Unverified timeline reference' : evt.description,
              badge: evt.timestamp,
              accentColor: ENTITY_ACCENT.event,
            };
          }
        }
        if (entityType === 'motive' && activeCase.motive.id === layoutNode.refId) {
          return {
            entityType: 'motive',
            refId: activeCase.motive.id,
            title: `Motive: ${activeCase.motive.category}`,
            subtitle: activeCase.motive.summary,
            badge: 'Motive',
            accentColor: ENTITY_ACCENT.motive,
          };
        }
      }

      const note = notes.find((n) => n.id === layoutNode.refId);
      if (note) {
        return {
          entityType: 'note',
          refId: note.id,
          title: note.title || 'Field Note',
          subtitle: note.body,
          badge: 'Note',
          accentColor: ENTITY_ACCENT.note,
        };
      }

      return {
        entityType,
        refId: layoutNode.refId,
        title: layoutNode.refId,
        subtitle: 'Pinned investigative card',
        badge: ENTITY_LABEL[entityType],
        accentColor: ENTITY_ACCENT[entityType],
      };
    },
    [activeCase, notes, pinnedEvidenceIds, inspectedEvidenceIds, solvedForensicIds],
  );

  const handleRemoveNode = useCallback(
    (nodeId: string) => {
      const nextNodes = history.present.nodes.filter((n) => n.id !== nodeId);
      const nextEdges = history.present.edges.filter(
        (e) => e.source !== nodeId && e.target !== nodeId,
      );
      commitLayout({ nodes: nextNodes, edges: nextEdges });
      audioEngine.playSfx('ui_select');
    },
    [history.present, commitLayout],
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      const nextEdges = history.present.edges.filter((e) => e.id !== edgeId);
      commitLayout({ nodes: history.present.nodes, edges: nextEdges });
      if (selectedEdgeId === edgeId) setSelectedEdgeId(null);
      audioEngine.playSfx('ui_select');
    },
    [history.present, commitLayout, selectedEdgeId],
  );

  const handleCycleEdgeRelation = useCallback(
    (edgeId: string) => {
      const nextEdges = history.present.edges.map((edge) => {
        if (edge.id !== edgeId) return edge;
        const decoded = decodeBoardEdgeLabel(edge.label);
        const currentIndex = BOARD_RELATION_ORDER.indexOf(decoded.relationType);
        const nextType = BOARD_RELATION_ORDER[(currentIndex + 1) % BOARD_RELATION_ORDER.length];
        return {
          ...edge,
          label: encodeBoardEdgeLabel(nextType, decoded.text),
        };
      });
      commitLayout({ nodes: history.present.nodes, edges: nextEdges });
      audioEngine.playSfx('ui_select');
    },
    [history.present, commitLayout],
  );

  const flowNodes = useMemo<BoardFlowNode[]>(() => {
    return history.present.nodes.map((layoutNode) => {
      const display = resolveNodeDisplay(layoutNode);
      return {
        id: layoutNode.id,
        type: 'investigationCard',
        position: layoutNode.position,
        hidden: filterType !== 'all' && display.entityType !== filterType,
        data: {
          ...display,
          onRemoveNode: handleRemoveNode,
          onInspectEvidence,
        },
      };
    });
  }, [history.present.nodes, resolveNodeDisplay, filterType, handleRemoveNode, onInspectEvidence]);

  const flowEdges = useMemo<BoardFlowEdge[]>(() => {
    const nodeRefMap = new Map(history.present.nodes.map((n) => [n.id, n.refId]));
    const visibleIds = new Set(flowNodes.filter((n) => !n.hidden).map((n) => n.id));

    return history.present.edges.map((layoutEdge) => {
      const decoded = decodeBoardEdgeLabel(layoutEdge.label);
      const srcRef = nodeRefMap.get(layoutEdge.source) ?? '';
      const tgtRef = nodeRefMap.get(layoutEdge.target) ?? '';
      const isValidatedContradiction = validatedContradictionPairs.has(`${srcRef}::${tgtRef}`);
      const styleCfg = BOARD_RELATION_STYLES[decoded.relationType];

      return {
        id: layoutEdge.id,
        source: layoutEdge.source,
        target: layoutEdge.target,
        type: 'investigationEdge',
        hidden: !visibleIds.has(layoutEdge.source) || !visibleIds.has(layoutEdge.target),
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: styleCfg.color,
        },
        data: {
          relationType: decoded.relationType,
          customLabel: decoded.text,
          isValidatedContradiction,
          highlightContradictions,
          onDeleteEdge: handleDeleteEdge,
          onCycleRelation: handleCycleEdgeRelation,
        },
      };
    });
  }, [
    history.present.edges,
    history.present.nodes,
    flowNodes,
    validatedContradictionPairs,
    highlightContradictions,
    handleDeleteEdge,
    handleCycleEdgeRelation,
  ]);

  const addBoardEntity = useCallback(
    (
      entityType: BoardEntityType,
      refId: string,
      position?: { x: number; y: number },
      clusterLabel?: string,
    ) => {
      const existing = history.present.nodes.find(
        (n) => decodeBoardNodeType(n.nodeType).entityType === entityType && n.refId === refId,
      );
      if (existing && entityType !== 'cluster') {
        onSelectEntity?.(entityType, refId);
        return;
      }

      const count = history.present.nodes.length;
      const defaultPos = {
        x: 80 + (count % 4) * 260,
        y: 60 + Math.floor(count / 4) * 165,
      };
      const nextNode: BoardNodeLayout = {
        id: `bn-${entityType}-${refId}-${count + 1}-${Date.now().toString(36)}`,
        position: position ?? defaultPos,
        nodeType: encodeBoardNodeType(entityType, clusterLabel),
        refId,
      };
      commitLayout({
        nodes: [...history.present.nodes, nextNode],
        edges: history.present.edges,
      });
      audioEngine.playSfx('paper_rustle');
    },
    [history.present, commitLayout, onSelectEntity],
  );

  const handleCreateCustomNote = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = newNoteText.trim();
      if (!trimmed) return;
      const noteId = addNote('Corkboard Note', trimmed, []);
      addBoardEntity('note', noteId);
      setNewNoteText('');
    },
    [newNoteText, addNote, addBoardEntity],
  );

  const handleCreateCluster = useCallback(() => {
    const label = newClusterName.trim() || `Theory Cluster ${history.present.nodes.length + 1}`;
    addBoardEntity('cluster', `cluster-${Date.now().toString(36)}`, { x: 120, y: 120 }, label);
    setNewClusterName('');
  }, [newClusterName, history.present.nodes.length, addBoardEntity]);

  const handleAutoClusterByCategory = useCallback(() => {
    if (history.present.nodes.length === 0) return;
    const categoryColumns: BoardEntityType[] = [
      'character',
      'evidence',
      'event',
      'location',
      'motive',
      'note',
      'cluster',
    ];
    const buckets = new Map<BoardEntityType, BoardNodeLayout[]>();
    for (const node of history.present.nodes) {
      const { entityType } = decodeBoardNodeType(node.nodeType);
      const list = buckets.get(entityType) ?? [];
      list.push(node);
      buckets.set(entityType, list);
    }

    const repositioned: BoardNodeLayout[] = [];
    let colIdx = 0;
    for (const cat of categoryColumns) {
      const items = buckets.get(cat);
      if (!items || items.length === 0) continue;
      items.forEach((item, rowIdx) => {
        repositioned.push({
          ...item,
          position: { x: 60 + colIdx * 280, y: 60 + rowIdx * 165 },
        });
      });
      colIdx += 1;
    }

    commitLayout({ nodes: repositioned, edges: history.present.edges });
    audioEngine.playSfx('ui_select');
  }, [history.present, commitLayout]);

  const handleAutoPopulateKnown = useCallback(() => {
    const existingKeys = new Set(
      history.present.nodes.map((n) => `${decodeBoardNodeType(n.nodeType).entityType}:${n.refId}`),
    );
    const additions: BoardNodeLayout[] = [];
    const itemsToAdd = paletteItems.filter((item) => {
      if (
        item.entityType === 'evidence' ||
        item.entityType === 'character' ||
        item.entityType === 'motive'
      ) {
        return !existingKeys.has(`${item.entityType}:${item.refId}`);
      }
      return false;
    });

    itemsToAdd.forEach((item, index) => {
      const offset = history.present.nodes.length + index;
      additions.push({
        id: `bn-${item.entityType}-${item.refId}-${offset}`,
        position: {
          x: 70 + (offset % 3) * 265,
          y: 60 + Math.floor(offset / 3) * 170,
        },
        nodeType: item.entityType,
        refId: item.refId,
      });
    });

    if (additions.length > 0) {
      commitLayout({
        nodes: [...history.present.nodes, ...additions],
        edges: history.present.edges,
      });
      audioEngine.playSfx('evidence_discovery');
    }
  }, [history.present, paletteItems, commitLayout]);

  const onNodesChange = useCallback<OnNodesChange<BoardFlowNode>>(
    (changes) => {
      // Apply position/selection updates cleanly; commit to undo stack only on drag end or removal
      const updatedFlow = changes.applyTo(flowNodes);
      const changeList = changes.toArray();
      const hasRemoval = changeList.some((c) => c.type === 'remove');
      const hasDragEnd = changeList.some((c) => c.type === 'position' && c.dragging === false);
      const nextNodes: BoardNodeLayout[] = updatedFlow.map((fn) => {
        const orig = history.present.nodes.find((n) => n.id === fn.id);
        return {
          id: fn.id,
          position: fn.position,
          nodeType: orig?.nodeType ?? fn.data.entityType,
          refId: orig?.refId ?? fn.data.refId,
        };
      });

      if (hasRemoval || hasDragEnd) {
        commitLayout({ nodes: nextNodes, edges: history.present.edges }, true);
      } else if (changeList.some((c) => c.type === 'position')) {
        commitLayout({ nodes: nextNodes, edges: history.present.edges }, false);
      }
    },
    [flowNodes, history.present, commitLayout],
  );

  const onEdgesChange = useCallback<OnEdgesChange<BoardFlowEdge>>(
    (changes) => {
      const changeList = changes.toArray();
      const hasRemoval = changeList.some((c) => c.type === 'remove');
      if (!hasRemoval) return;
      const updatedFlow = changes.applyTo(flowEdges);
      const nextEdges: BoardEdgeLayout[] = updatedFlow.map((fe) => ({
        id: fe.id,
        source: fe.source,
        target: fe.target,
        label: encodeBoardEdgeLabel(
          fe.data?.relationType ?? 'hypothesis',
          fe.data?.customLabel ?? '',
        ),
      }));
      commitLayout({ nodes: history.present.nodes, edges: nextEdges }, true);
    },
    [flowEdges, history.present, commitLayout],
  );

  const createConnection = useCallback(
    (source: string, target: string, relationType: BoardRelationType, customLabel = '') => {
      if (!source || !target || source === target) return;
      const newEdgeId = `be-${source}-${target}-${Date.now().toString(36)}`;
      const encodedLabel = encodeBoardEdgeLabel(relationType, customLabel);
      const existingCheck = history.present.edges.some(
        (e) => e.source === source && e.target === target && e.label === encodedLabel,
      );
      if (existingCheck) return;

      const merged = addEdge(
        {
          id: newEdgeId,
          source,
          target,
          label: encodedLabel,
        },
        history.present.edges,
      );

      commitLayout({ nodes: history.present.nodes, edges: merged }, true);
      if (relationType === 'contradiction') {
        audioEngine.playSfx('contradiction_sting');
      } else {
        audioEngine.playSfx('ui_select');
      }
    },
    [history.present, commitLayout],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      createConnection(connection.source, connection.target, activeRelationType);
    },
    [createConnection, activeRelationType],
  );

  const handleQuickLink = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!connectSourceId || !connectTargetId) return;
      createConnection(connectSourceId, connectTargetId, activeRelationType, connectCustomLabel);
      setConnectCustomLabel('');
    },
    [connectSourceId, connectTargetId, activeRelationType, connectCustomLabel, createConnection],
  );

  const handleDragStartPalette = (event: React.DragEvent, item: PaletteItem) => {
    event.dataTransfer.setData(
      'application/paradox-board-item',
      JSON.stringify({ entityType: item.entityType, refId: item.refId }),
    );
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverCanvas = (event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  };

  const handleDropCanvas = (event: React.DragEvent) => {
    event.preventDefault();
    const raw = event.dataTransfer.getData('application/paradox-board-item');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as { entityType: BoardEntityType; refId: string };
      const position = reactFlow.screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });
      addBoardEntity(parsed.entityType, parsed.refId, position);
    } catch {
      // Ignore invalid drag payload
    }
  };

  const handleSelectionChange = useCallback(
    (sel: { nodes: BoardFlowNode[]; edges: BoardFlowEdge[] }) => {
      const nextIds = sel.nodes.map((n) => n.id);
      setSelectedNodeIds((prev) =>
        prev.length === nextIds.length && prev.every((id, i) => id === nextIds[i]) ? prev : nextIds,
      );
      const nextEdgeId = sel.edges[0]?.id ?? null;
      setSelectedEdgeId((prev) => (prev === nextEdgeId ? prev : nextEdgeId));
    },
    [],
  );

  const filteredPalette = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return paletteItems.filter((item) => {
      if (filterType !== 'all' && item.entityType !== filterType) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.badge.toLowerCase().includes(q)
      );
    });
  }, [paletteItems, paletteSearch, filterType]);

  const validatedCount = flowEdges.filter((e) => e.data?.isValidatedContradiction).length;

  if (!activeCase) {
    return (
      <section className={`noir-panel p-6 text-center text-[#969BA8] ${className}`}>
        Load an active investigation case to open the Evidence Corkboard.
      </section>
    );
  }

  return (
    <section
      aria-label="Evidence Corkboard"
      className={`noir-panel flex h-[680px] min-h-[540px] flex-col overflow-hidden ${className}`}
    >
      {/* Top Corkboard Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#252C36] bg-[#101218] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Compass size={18} className="text-[#B89B65]" aria-hidden="true" />
          <div>
            <h2 className="font-display text-sm font-semibold tracking-wider text-[#E9E3D8]">
              EVIDENCE CORKBOARD
            </h2>
            <p className="text-xs text-[#969BA8]">
              {history.present.nodes.length} pinned cards · {history.present.edges.length} links
              {validatedCount > 0 && (
                <span className="ml-2 text-[#D7BE91]">
                  · {validatedCount} corroborated contradiction{validatedCount === 1 ? '' : 's'}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Relationship Mode Selector (Color + SVG Icon + Text Badge) */}
        <div
          role="group"
          aria-label="Connection relationship type"
          className="flex flex-wrap items-center gap-1.5"
        >
          {BOARD_RELATION_ORDER.map((relType) => {
            const cfg = BOARD_RELATION_STYLES[relType];
            const active = activeRelationType === relType;
            return (
              <button
                key={relType}
                type="button"
                onClick={() => setActiveRelationType(relType)}
                aria-pressed={active}
                className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium transition-colors"
                style={{
                  borderColor: active ? cfg.color : '#252C36',
                  backgroundColor: active ? `${cfg.color}24` : '#171D29',
                  color: active ? '#E9E3D8' : '#969BA8',
                }}
              >
                <span style={{ color: cfg.color }}>{renderRelationIcon(relType)}</span>
                <span>{cfg.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* History, Clustering & Contradiction Highlight Actions */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo board action"
            className="inline-flex items-center gap-1 rounded border border-[#252C36] bg-[#171D29] px-2.5 py-1 text-xs text-[#E9E3D8] disabled:opacity-40"
          >
            <Undo2 size={13} aria-hidden="true" /> Undo
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            aria-label="Redo board action"
            className="inline-flex items-center gap-1 rounded border border-[#252C36] bg-[#171D29] px-2.5 py-1 text-xs text-[#E9E3D8] disabled:opacity-40"
          >
            <Redo2 size={13} aria-hidden="true" /> Redo
          </button>
          <button
            type="button"
            onClick={() => setHighlightContradictions((v) => !v)}
            aria-pressed={highlightContradictions}
            className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs ${
              highlightContradictions
                ? 'border-[#8F303B] bg-[#8F303B]/25 text-[#E9E3D8]'
                : 'border-[#252C36] bg-[#171D29] text-[#969BA8]'
            }`}
          >
            <Zap size={13} aria-hidden="true" /> Highlight Contradictions
          </button>
          <button
            type="button"
            onClick={handleAutoClusterByCategory}
            className="inline-flex items-center gap-1 rounded border border-[#252C36] bg-[#171D29] px-2.5 py-1 text-xs text-[#D7BE91] hover:border-[#B89B65]"
          >
            <FolderKanban size={13} aria-hidden="true" /> Cluster
          </button>
          <button
            type="button"
            onClick={handleAutoPopulateKnown}
            className="inline-flex items-center gap-1 rounded border border-[#B89B65]/40 bg-[#B89B65]/15 px-2.5 py-1 text-xs text-[#D7BE91] hover:bg-[#B89B65]/25"
          >
            <Plus size={13} aria-hidden="true" /> Populate Leads
          </button>
          <button
            type="button"
            onClick={() => setShowMiniMap((v) => !v)}
            aria-pressed={showMiniMap}
            className="rounded border border-[#252C36] bg-[#171D29] px-2 py-1 text-xs text-[#969BA8] hover:text-[#E9E3D8]"
          >
            Map
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left Dossier Palette */}
        <aside className="flex w-full shrink-0 flex-col border-b border-[#252C36] bg-[#101218]/95 lg:w-72 lg:border-b-0 lg:border-r">
          <div className="space-y-2 border-b border-[#252C36] p-3">
            <div className="relative">
              <Search
                size={13}
                className="pointer-events-none absolute left-2.5 top-2.5 text-[#969BA8]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={paletteSearch}
                onChange={(e) => setPaletteSearch(e.target.value)}
                placeholder="Filter leads, clues, notes..."
                aria-label="Filter corkboard cards"
                className="w-full rounded border border-[#252C36] bg-[#0A0B0F] py-1.5 pl-8 pr-2.5 text-xs text-[#E9E3D8] placeholder:text-[#969BA8]/70"
              />
            </div>

            <div
              className="flex flex-wrap items-center gap-1"
              role="group"
              aria-label="Filter by node type"
            >
              <Filter size={12} className="mr-1 text-[#969BA8]" aria-hidden="true" />
              {(
                ['all', 'character', 'evidence', 'location', 'event', 'motive', 'note'] as const
              ).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilterType(type)}
                  aria-pressed={filterType === type}
                  className={`rounded px-2 py-0.5 text-[11px] capitalize ${
                    filterType === type
                      ? 'bg-[#B89B65]/25 text-[#D7BE91] ring-1 ring-[#B89B65]/50'
                      : 'bg-[#171D29] text-[#969BA8] hover:text-[#E9E3D8]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          {/* Palette Cards */}
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {filteredPalette.map((item) => {
              const onBoard = history.present.nodes.some(
                (n) =>
                  decodeBoardNodeType(n.nodeType).entityType === item.entityType &&
                  n.refId === item.refId,
              );
              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => handleDragStartPalette(e, item)}
                  className="rounded border border-[#252C36] bg-[#171D29]/85 p-2.5 transition-colors hover:border-[#B89B65]/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: item.accentColor }}
                    >
                      {renderEntityIcon(item.entityType, 11)}
                      {item.badge}
                    </span>
                    <button
                      type="button"
                      onClick={() => addBoardEntity(item.entityType, item.refId)}
                      className="rounded border border-[#B89B65]/40 bg-[#0A0B0F] px-2 py-0.5 text-[11px] text-[#D7BE91] hover:bg-[#B89B65]/20"
                      aria-label={`Add ${item.title} to board`}
                    >
                      {onBoard ? 'Focus' : '+ Pin'}
                    </button>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[#E9E3D8]">{item.title}</div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-[#969BA8]">{item.subtitle}</p>
                </div>
              );
            })}
            {filteredPalette.length === 0 && (
              <p className="text-xs text-[#969BA8]">No discovered items match the active filter.</p>
            )}
          </div>

          {/* Quick Note + Cluster Creator */}
          <div className="space-y-2 border-t border-[#252C36] bg-[#0A0B0F]/70 p-3">
            <form onSubmit={handleCreateCustomNote} className="flex gap-1.5">
              <input
                type="text"
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Quick hypothesis note..."
                aria-label="New corkboard note"
                className="min-w-0 flex-1 rounded border border-[#252C36] bg-[#101218] px-2 py-1 text-xs text-[#E9E3D8]"
              />
              <button
                type="submit"
                className="rounded border border-[#B89B65]/50 bg-[#B89B65]/20 px-2.5 py-1 text-xs font-medium text-[#D7BE91]"
              >
                + Note
              </button>
            </form>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={newClusterName}
                onChange={(e) => setNewClusterName(e.target.value)}
                placeholder="Cluster label..."
                aria-label="New cluster label"
                className="min-w-0 flex-1 rounded border border-[#252C36] bg-[#101218] px-2 py-1 text-xs text-[#E9E3D8]"
              />
              <button
                type="button"
                onClick={handleCreateCluster}
                className="rounded border border-[#252C36] bg-[#171D29] px-2.5 py-1 text-xs text-[#E9E3D8] hover:border-[#B89B65]"
              >
                + Cluster
              </button>
            </div>
          </div>
        </aside>

        {/* Main ReactFlow Corkboard Canvas */}
        <div
          ref={wrapperRef}
          className="relative min-h-[360px] flex-1 bg-[#0A0B0F]"
          onDragOver={handleDragOverCanvas}
          onDrop={handleDropCanvas}
        >
          <ReactFlow
            nodes={flowNodes}
            edges={flowEdges}
            nodeTypes={BOARD_NODE_TYPES}
            edgeTypes={BOARD_EDGE_TYPES}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onSelectionChange={handleSelectionChange}
            fitView
            deleteKeyCode={['Backspace', 'Delete']}
            proOptions={{ hideAttribution: true }}
            className="paradox-corkboard"
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#252C36" />
            <Controls showInteractive className="!border-[#252C36] !bg-[#101218] !text-[#E9E3D8]" />
            {showMiniMap && (
              <MiniMap
                pannable
                zoomable
                bgColor="#101218"
                maskColor="rgba(10, 11, 15, 0.72)"
                nodeColor="#B89B65"
              />
            )}

            {/* Accessible Keyboard Linker & Zoom Panel */}
            <Panel position="top-right" className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-1 rounded border border-[#252C36] bg-[#101218]/95 p-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => void reactFlow.zoomIn({ duration: reducedMotion ? 0 : 180 })}
                  aria-label="Zoom in board"
                  className="rounded p-1.5 text-[#E9E3D8] hover:bg-[#171D29]"
                >
                  <ZoomIn size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void reactFlow.zoomOut({ duration: reducedMotion ? 0 : 180 })}
                  aria-label="Zoom out board"
                  className="rounded p-1.5 text-[#E9E3D8] hover:bg-[#171D29]"
                >
                  <ZoomOut size={14} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => void reactFlow.fitView({ duration: reducedMotion ? 0 : 220 })}
                  aria-label="Fit board view"
                  className="rounded p-1.5 text-[#E9E3D8] hover:bg-[#171D29]"
                >
                  <Maximize2 size={14} aria-hidden="true" />
                </button>
              </div>
            </Panel>

            {history.present.nodes.length === 0 && (
              <Panel position="top-center" className="pointer-events-none mt-8">
                <div className="rounded-md border border-[#252C36] bg-[#101218]/90 px-4 py-3 text-center shadow-lg">
                  <FileText size={18} className="mx-auto text-[#B89B65]" aria-hidden="true" />
                  <p className="mt-1 text-xs font-medium text-[#E9E3D8]">
                    Drag cards from the dossier tray or click + Pin to map connections.
                  </p>
                </div>
              </Panel>
            )}
          </ReactFlow>

          {/* Accessible Keyboard Connection Bar */}
          {history.present.nodes.length >= 2 && (
            <form
              onSubmit={handleQuickLink}
              aria-label="Keyboard connection builder"
              className="flex flex-wrap items-center gap-2 border-t border-[#252C36] bg-[#101218]/95 px-3 py-2 text-xs"
            >
              <span className="font-mono-code text-[11px] uppercase tracking-wider text-[#D7BE91]">
                Link Cards:
              </span>
              <select
                value={connectSourceId}
                onChange={(e) => setConnectSourceId(e.target.value)}
                aria-label="Source board card"
                className="max-w-[160px] rounded border border-[#252C36] bg-[#0A0B0F] px-2 py-1 text-xs text-[#E9E3D8]"
              >
                <option value="">Source card...</option>
                {flowNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.data.title}
                  </option>
                ))}
              </select>
              <span className="text-[#969BA8]">→</span>
              <select
                value={connectTargetId}
                onChange={(e) => setConnectTargetId(e.target.value)}
                aria-label="Target board card"
                className="max-w-[160px] rounded border border-[#252C36] bg-[#0A0B0F] px-2 py-1 text-xs text-[#E9E3D8]"
              >
                <option value="">Target card...</option>
                {flowNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.data.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={connectCustomLabel}
                onChange={(e) => setConnectCustomLabel(e.target.value)}
                placeholder="Optional note on link..."
                aria-label="Connection label"
                className="min-w-[130px] flex-1 rounded border border-[#252C36] bg-[#0A0B0F] px-2 py-1 text-xs text-[#E9E3D8]"
              />
              <button
                type="submit"
                disabled={
                  !connectSourceId || !connectTargetId || connectSourceId === connectTargetId
                }
                className="rounded border border-[#B89B65] bg-[#B89B65]/20 px-3 py-1 text-xs font-semibold text-[#D7BE91] disabled:opacity-40"
              >
                Connect ({BOARD_RELATION_STYLES[activeRelationType].shortLabel})
              </button>
              {selectedNodeIds.length > 0 && (
                <span className="text-[11px] text-[#969BA8]">
                  Selected: {selectedNodeIds.length}
                </span>
              )}
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

export function EvidenceBoard(props: EvidenceBoardProps): React.ReactElement {
  return (
    <ReactFlowProvider>
      <EvidenceBoardInner {...props} />
    </ReactFlowProvider>
  );
}
