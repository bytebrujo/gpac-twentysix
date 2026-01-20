import { z } from "zod";

// ============================================================================
// Primitive Schemas
// ============================================================================

/** Rectangular bounds schema */
export const BoundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});

/** Time range schema */
export const TimeRangeSchema = z.object({
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
});

/** Hotspot type schema */
export const HotspotTypeSchema = z.enum(["button", "link", "product", "custom"]);

// ============================================================================
// Hotspot Schemas
// ============================================================================

/** Hotspot definition schema (for authoring) */
export const HotspotDefinitionSchema = z.object({
  id: z.string().min(1),
  type: HotspotTypeSchema,
  bounds: BoundsSchema,
  activeTimeRange: TimeRangeSchema,
  metadata: z.record(z.unknown()).optional().default({}),
});

/** Timeline marker schema */
export const TimelineMarkerSchema = z.object({
  id: z.string().min(1),
  timestamp: z.number().nonnegative(),
  label: z.string().optional(),
  hotspotIds: z.array(z.string()),
});

// ============================================================================
// Scene Operation Schemas (AOT Compiler Output)
// ============================================================================

/** Field value that can be set on a node */
export const FieldValueSchema = z.union([
  z.number(),
  z.string(),
  z.boolean(),
  z.object({
    x: z.number(),
    y: z.number(),
  }),
  z.object({
    r: z.number(),
    g: z.number(),
    b: z.number(),
    a: z.number().optional(),
  }),
]);

/** Set field operation */
export const SetFieldOpSchema = z.object({
  type: z.literal("setField"),
  nodeId: z.string(),
  field: z.string(),
  value: FieldValueSchema,
});

/** Get field operation */
export const GetFieldOpSchema = z.object({
  type: z.literal("getField"),
  nodeId: z.string(),
  field: z.string(),
  resultVar: z.string(),
});

/** Call operation */
export const CallOpSchema = z.object({
  type: z.literal("call"),
  function: z.string(),
  args: z.array(z.string()),
});

/** Scene operation union - using lazy for recursive types */
export const SceneOpSchema: z.ZodType<SceneOp> = z.lazy(() =>
  z.union([
    SetFieldOpSchema,
    GetFieldOpSchema,
    CallOpSchema,
    z.object({
      type: z.literal("conditional"),
      condition: z.string(),
      thenOps: z.array(SceneOpSchema),
      elseOps: z.array(SceneOpSchema).optional(),
    }),
    z.object({
      type: z.literal("loop"),
      collection: z.string(),
      iteratorVar: z.string(),
      body: z.array(SceneOpSchema),
    }),
  ])
);

/** Conditional operation schema (for direct use) */
export const ConditionalOpSchema = z.object({
  type: z.literal("conditional"),
  condition: z.string(),
  thenOps: z.array(SceneOpSchema),
  elseOps: z.array(SceneOpSchema).optional(),
});

/** Loop operation schema (for direct use) */
export const LoopOpSchema = z.object({
  type: z.literal("loop"),
  collection: z.string(),
  iteratorVar: z.string(),
  body: z.array(SceneOpSchema),
});

// ============================================================================
// Compile Request/Response Schemas
// ============================================================================

/** Interaction trigger schema */
export const InteractionTriggerSchema = z.object({
  hotspotId: z.string(),
  eventType: z.enum(["click", "hover", "focus"]),
  actions: z.array(SceneOpSchema),
});

/** Source format schema */
export const SourceFormatSchema = z.enum(["bt", "xmt", "bifs"]);

/** Compile request schema */
export const CompileRequestSchema = z.object({
  videoId: z.string().min(1),
  sceneSource: z.string().min(1),
  sourceFormat: SourceFormatSchema.default("bt"),
  scripts: z.array(z.object({
    id: z.string(),
    source: z.string(),
    language: z.literal("typescript").default("typescript"),
  })).optional(),
  interactions: z.array(InteractionTriggerSchema).optional(),
  hotspots: z.array(HotspotDefinitionSchema).optional(),
  markers: z.array(TimelineMarkerSchema).optional(),
});

/** Compile error schema */
export const CompileErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  line: z.number().optional(),
  column: z.number().optional(),
  file: z.string().optional(),
});

/** Compile result schema */
export const CompileResultSchema = z.object({
  success: z.boolean(),
  outputUrl: z.string().url().optional(),
  previewGifUrl: z.string().url().optional(),
  duration: z.number().optional(),
  fileSize: z.number().optional(),
  errors: z.array(CompileErrorSchema).optional(),
});

/** Validate request schema */
export const ValidateRequestSchema = z.object({
  source: z.string().min(1),
  sourceFormat: SourceFormatSchema.default("bt"),
});

/** Validate result schema */
export const ValidateResultSchema = z.object({
  valid: z.boolean(),
  errors: z.array(CompileErrorSchema).optional(),
  warnings: z.array(CompileErrorSchema).optional(),
});

// ============================================================================
// Editor State Schemas
// ============================================================================

/** Editor tool schema */
export const EditorToolSchema = z.enum([
  "select",
  "pan",
  "hotspot-rect",
  "hotspot-circle",
  "marker",
]);

/** Editor view state schema */
export const EditorViewStateSchema = z.object({
  zoom: z.number().positive(),
  panX: z.number(),
  panY: z.number(),
  showGrid: z.boolean().default(false),
  showHotspots: z.boolean().default(true),
  showMarkers: z.boolean().default(true),
});

/** Project schema */
export const ProjectSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  videoUrl: z.string().url().optional(),
  videoDuration: z.number().nonnegative().optional(),
  sceneSource: z.string().default(""),
  sourceFormat: SourceFormatSchema.default("bt"),
  hotspots: z.array(HotspotDefinitionSchema).default([]),
  markers: z.array(TimelineMarkerSchema).default([]),
  scripts: z.array(z.object({
    id: z.string(),
    name: z.string(),
    source: z.string(),
  })).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

// ============================================================================
// Type Exports (inferred from schemas)
// ============================================================================

export type Bounds = z.infer<typeof BoundsSchema>;
export type TimeRange = z.infer<typeof TimeRangeSchema>;
export type HotspotType = z.infer<typeof HotspotTypeSchema>;
export type HotspotDefinition = z.infer<typeof HotspotDefinitionSchema>;
export type TimelineMarker = z.infer<typeof TimelineMarkerSchema>;
export type FieldValue = z.infer<typeof FieldValueSchema>;

/** Set field operation */
export interface SetFieldOp {
  type: "setField";
  nodeId: string;
  field: string;
  value: FieldValue;
}

/** Get field operation */
export interface GetFieldOp {
  type: "getField";
  nodeId: string;
  field: string;
  resultVar: string;
}

/** Conditional operation */
export interface ConditionalOp {
  type: "conditional";
  condition: string;
  thenOps: SceneOp[];
  elseOps?: SceneOp[];
}

/** Loop operation */
export interface LoopOp {
  type: "loop";
  collection: string;
  iteratorVar: string;
  body: SceneOp[];
}

/** Call operation */
export interface CallOp {
  type: "call";
  function: string;
  args: string[];
}

export type SceneOp = SetFieldOp | GetFieldOp | ConditionalOp | LoopOp | CallOp;

export type InteractionTrigger = z.infer<typeof InteractionTriggerSchema>;
export type SourceFormat = z.infer<typeof SourceFormatSchema>;
export type CompileRequest = z.infer<typeof CompileRequestSchema>;
export type CompileError = z.infer<typeof CompileErrorSchema>;
export type CompileResult = z.infer<typeof CompileResultSchema>;
export type ValidateRequest = z.infer<typeof ValidateRequestSchema>;
export type ValidateResult = z.infer<typeof ValidateResultSchema>;
export type EditorTool = z.infer<typeof EditorToolSchema>;
export type EditorViewState = z.infer<typeof EditorViewStateSchema>;
export type Project = z.infer<typeof ProjectSchema>;
