// Main exports
export { compile, type CompileResult, type CompilerOptions } from "./compiler.js";
export { analyzeSource, type AnalysisResult } from "./analyzer.js";
export * from "./errors.js";

// Re-export relevant types from shared
export type {
  SceneOp,
  SetFieldOp,
  GetFieldOp,
  ConditionalOp,
  LoopOp,
  CallOp,
  FieldValue,
} from "@gpac-interactive/shared";
