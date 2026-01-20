import ts from "typescript";

/** Patterns that are forbidden in AOT-compiled scripts */
const FORBIDDEN_PATTERNS = [
  { name: "eval", description: "eval() is not allowed" },
  { name: "Function", description: "new Function() is not allowed" },
  { name: "setTimeout", description: "setTimeout is not allowed" },
  { name: "setInterval", description: "setInterval is not allowed" },
  { name: "import", description: "dynamic import() is not allowed" },
];

/** Forbidden syntax kinds */
const FORBIDDEN_SYNTAX = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.WithStatement,
  ts.SyntaxKind.DeleteExpression,
]);

export interface AnalysisResult {
  valid: boolean;
  errors: Array<{
    code: string;
    message: string;
    line?: number;
    column?: number;
  }>;
  warnings: Array<{
    code: string;
    message: string;
    line?: number;
    column?: number;
  }>;
}

/** Analyze TypeScript source for forbidden patterns */
export function analyzeSource(source: string, fileName: string = "script.ts"): AnalysisResult {
  const errors: AnalysisResult["errors"] = [];
  const warnings: AnalysisResult["warnings"] = [];

  // Parse the source
  const sourceFile = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS
  );

  // Walk the AST looking for forbidden patterns
  function visit(node: ts.Node) {
    const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart());

    // Check for forbidden syntax kinds
    if (FORBIDDEN_SYNTAX.has(node.kind)) {
      errors.push({
        code: "FORBIDDEN_SYNTAX",
        message: `Forbidden syntax: ${ts.SyntaxKind[node.kind]}`,
        line: line + 1,
        column: character + 1,
      });
    }

    // Check for forbidden identifiers
    if (ts.isIdentifier(node)) {
      const name = node.text;
      const forbidden = FORBIDDEN_PATTERNS.find((p) => p.name === name);
      if (forbidden) {
        errors.push({
          code: "FORBIDDEN_PATTERN",
          message: forbidden.description,
          line: line + 1,
          column: character + 1,
        });
      }
    }

    // Check for dynamic property access (node[propName])
    if (ts.isElementAccessExpression(node)) {
      const arg = node.argumentExpression;
      // Allow literal access like node["opacity"], but not node[variable]
      if (!ts.isStringLiteral(arg) && !ts.isNumericLiteral(arg)) {
        errors.push({
          code: "DYNAMIC_PROPERTY_ACCESS",
          message: "Dynamic property access is not allowed (use direct property access)",
          line: line + 1,
          column: character + 1,
        });
      }
    }

    // Check for closures that capture scene references
    if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
      // Warn about closures (they could capture scene refs)
      warnings.push({
        code: "CLOSURE_WARNING",
        message: "Closures may capture scene references; ensure they are used safely",
        line: line + 1,
        column: character + 1,
      });
    }

    // Check for while loops (potentially unbounded)
    if (ts.isWhileStatement(node) || ts.isDoStatement(node)) {
      warnings.push({
        code: "UNBOUNDED_LOOP",
        message: "While/do loops may be unbounded; prefer for-of over known collections",
        line: line + 1,
        column: character + 1,
      });
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/** Get position info from a node */
export function getNodePosition(
  sourceFile: ts.SourceFile,
  node: ts.Node
): { line: number; column: number } {
  const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart());
  return { line: line + 1, column: character + 1 };
}
