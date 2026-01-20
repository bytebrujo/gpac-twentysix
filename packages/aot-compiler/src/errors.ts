/** Compilation error with source location */
export interface CompilerError {
  code: string;
  message: string;
  line?: number;
  column?: number;
  file?: string;
}

/** Error thrown for forbidden patterns */
export class ForbiddenPatternError extends Error {
  constructor(
    public readonly pattern: string,
    public readonly line?: number,
    public readonly column?: number
  ) {
    super(`Forbidden pattern detected: ${pattern}`);
    this.name = "ForbiddenPatternError";
  }
}

/** Error thrown for unsupported syntax */
export class UnsupportedSyntaxError extends Error {
  constructor(
    public readonly syntax: string,
    public readonly line?: number,
    public readonly column?: number
  ) {
    super(`Unsupported syntax: ${syntax}`);
    this.name = "UnsupportedSyntaxError";
  }
}

/** Error thrown for invalid node reference */
export class InvalidNodeReferenceError extends Error {
  constructor(
    public readonly nodeId: string,
    public readonly line?: number,
    public readonly column?: number
  ) {
    super(`Invalid node reference: ${nodeId}`);
    this.name = "InvalidNodeReferenceError";
  }
}
