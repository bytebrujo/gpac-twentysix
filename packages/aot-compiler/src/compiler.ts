import ts from "typescript";
import type {
  SceneOp,
  SetFieldOp,
  GetFieldOp,
  ConditionalOp,
  LoopOp,
  CallOp,
  FieldValue,
} from "@gpac-interactive/shared";
import { analyzeSource, getNodePosition } from "./analyzer.js";
import type { CompilerError } from "./errors.js";

/** Result of compiling a script */
export interface CompileResult {
  success: boolean;
  operations: SceneOp[];
  errors: CompilerError[];
  warnings: CompilerError[];
}

/** Options for the compiler */
export interface CompilerOptions {
  /** Known node IDs in the scene (for validation) */
  knownNodes?: string[];
  /** Known field names per node type */
  knownFields?: Record<string, string[]>;
  /** Strict mode - fail on warnings */
  strict?: boolean;
}

/** Compile TypeScript source to scene operations */
export function compile(
  source: string,
  options: CompilerOptions = {}
): CompileResult {
  const errors: CompilerError[] = [];
  const warnings: CompilerError[] = [];
  const operations: SceneOp[] = [];

  // First, analyze for forbidden patterns
  const analysis = analyzeSource(source);
  errors.push(
    ...analysis.errors.map((e) => ({
      code: e.code,
      message: e.message,
      line: e.line,
      column: e.column,
    }))
  );
  warnings.push(
    ...analysis.warnings.map((w) => ({
      code: w.code,
      message: w.message,
      line: w.line,
      column: w.column,
    }))
  );

  // If there are analysis errors, bail early
  if (errors.length > 0) {
    return { success: false, operations: [], errors, warnings };
  }

  // Parse the source
  const sourceFile = ts.createSourceFile(
    "script.ts",
    source,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS
  );

  // Process statements
  for (const statement of sourceFile.statements) {
    try {
      const ops = processStatement(statement, sourceFile, options);
      operations.push(...ops);
    } catch (err) {
      const { line, column } = getNodePosition(sourceFile, statement);
      errors.push({
        code: "COMPILE_ERROR",
        message: err instanceof Error ? err.message : String(err),
        line,
        column,
      });
    }
  }

  const success = errors.length === 0 && (!options.strict || warnings.length === 0);

  return { success, operations, errors, warnings };
}

/** Process a single statement */
function processStatement(
  node: ts.Statement,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): SceneOp[] {
  // Expression statement (most common: node.field = value)
  if (ts.isExpressionStatement(node)) {
    return processExpression(node.expression, sourceFile, options);
  }

  // If statement
  if (ts.isIfStatement(node)) {
    return [processIfStatement(node, sourceFile, options)];
  }

  // For-of statement
  if (ts.isForOfStatement(node)) {
    return [processForOfStatement(node, sourceFile, options)];
  }

  // For statement (traditional for loop)
  if (ts.isForStatement(node)) {
    // Check if it's a simple bounded for loop
    return processForStatement(node, sourceFile, options);
  }

  // Block statement
  if (ts.isBlock(node)) {
    const ops: SceneOp[] = [];
    for (const stmt of node.statements) {
      ops.push(...processStatement(stmt, sourceFile, options));
    }
    return ops;
  }

  // Variable declaration (for intermediate values)
  if (ts.isVariableStatement(node)) {
    return processVariableStatement(node, sourceFile, options);
  }

  throw new Error(`Unsupported statement type: ${ts.SyntaxKind[node.kind]}`);
}

/** Process an expression */
function processExpression(
  node: ts.Expression,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): SceneOp[] {
  // Assignment expression: node.field = value
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
    const setOp = processAssignment(node, sourceFile, options);
    if (setOp) return [setOp];
  }

  // Call expression: someFunction(args)
  if (ts.isCallExpression(node)) {
    const callOp = processCallExpression(node, sourceFile, options);
    if (callOp) return [callOp];
  }

  // Property access for getting (standalone, might be for side effects)
  if (ts.isPropertyAccessExpression(node)) {
    // Treat as a getField if it looks like node.field
    const getOp = processPropertyAccess(node, sourceFile, options);
    if (getOp) return [getOp];
  }

  return [];
}

/** Process an assignment expression */
function processAssignment(
  node: ts.BinaryExpression,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): SetFieldOp | null {
  const left = node.left;
  const right = node.right;

  // Check if left side is a property access (node.field)
  if (!ts.isPropertyAccessExpression(left)) {
    throw new Error("Assignment target must be a property access (e.g., node.opacity)");
  }

  const nodeId = getNodeId(left.expression, sourceFile);
  const field = left.name.text;

  // Validate node ID if known nodes are provided
  if (options.knownNodes && !options.knownNodes.includes(nodeId)) {
    throw new Error(`Unknown node: ${nodeId}`);
  }

  const value = evaluateExpression(right, sourceFile);

  return {
    type: "setField",
    nodeId,
    field,
    value,
  };
}

/** Process property access as a getField operation */
function processPropertyAccess(
  node: ts.PropertyAccessExpression,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): GetFieldOp | null {
  const nodeId = getNodeId(node.expression, sourceFile);
  const field = node.name.text;

  return {
    type: "getField",
    nodeId,
    field,
    resultVar: `_${nodeId}_${field}`,
  };
}

/** Process a call expression */
function processCallExpression(
  node: ts.CallExpression,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): CallOp | null {
  const funcName = node.expression.getText(sourceFile);
  const args = node.arguments.map((arg) => arg.getText(sourceFile));

  return {
    type: "call",
    function: funcName,
    args,
  };
}

/** Process an if statement */
function processIfStatement(
  node: ts.IfStatement,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): ConditionalOp {
  const condition = node.expression.getText(sourceFile);
  const thenOps: SceneOp[] = [];
  const elseOps: SceneOp[] = [];

  // Process then branch
  if (ts.isBlock(node.thenStatement)) {
    for (const stmt of node.thenStatement.statements) {
      thenOps.push(...processStatement(stmt, sourceFile, options));
    }
  } else {
    thenOps.push(...processStatement(node.thenStatement, sourceFile, options));
  }

  // Process else branch
  if (node.elseStatement) {
    if (ts.isBlock(node.elseStatement)) {
      for (const stmt of node.elseStatement.statements) {
        elseOps.push(...processStatement(stmt, sourceFile, options));
      }
    } else {
      elseOps.push(...processStatement(node.elseStatement, sourceFile, options));
    }
  }

  return {
    type: "conditional",
    condition,
    thenOps,
    elseOps: elseOps.length > 0 ? elseOps : undefined,
  };
}

/** Process a for-of statement */
function processForOfStatement(
  node: ts.ForOfStatement,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): LoopOp {
  // Get iterator variable name
  let iteratorVar = "item";
  if (ts.isVariableDeclarationList(node.initializer)) {
    const decl = node.initializer.declarations[0];
    if (ts.isIdentifier(decl.name)) {
      iteratorVar = decl.name.text;
    }
  }

  const collection = node.expression.getText(sourceFile);
  const body: SceneOp[] = [];

  if (ts.isBlock(node.statement)) {
    for (const stmt of node.statement.statements) {
      body.push(...processStatement(stmt, sourceFile, options));
    }
  } else {
    body.push(...processStatement(node.statement, sourceFile, options));
  }

  return {
    type: "loop",
    collection,
    iteratorVar,
    body,
  };
}

/** Process a traditional for statement */
function processForStatement(
  node: ts.ForStatement,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): SceneOp[] {
  // Convert simple for loops to loop operations
  // for (let i = 0; i < arr.length; i++) becomes a loop over arr

  // This is a simplified implementation - in practice, we'd analyze the loop more carefully
  const { line, column } = getNodePosition(sourceFile, node);
  throw new Error(
    `Traditional for loops are not directly supported. Use for-of loops instead. ` +
    `Example: for (const item of items) { ... }`
  );
}

/** Process a variable statement */
function processVariableStatement(
  node: ts.VariableStatement,
  sourceFile: ts.SourceFile,
  options: CompilerOptions
): SceneOp[] {
  const ops: SceneOp[] = [];

  for (const decl of node.declarationList.declarations) {
    if (decl.initializer && ts.isIdentifier(decl.name)) {
      // If the initializer is a property access, generate a getField
      if (ts.isPropertyAccessExpression(decl.initializer)) {
        const nodeId = getNodeId(decl.initializer.expression, sourceFile);
        const field = decl.initializer.name.text;
        ops.push({
          type: "getField",
          nodeId,
          field,
          resultVar: decl.name.text,
        });
      }
    }
  }

  return ops;
}

/** Get the node ID from an expression */
function getNodeId(expr: ts.Expression, sourceFile: ts.SourceFile): string {
  if (ts.isIdentifier(expr)) {
    return expr.text;
  }
  if (ts.isPropertyAccessExpression(expr)) {
    // Handle chained access like scene.nodes.myNode
    return expr.getText(sourceFile);
  }
  return expr.getText(sourceFile);
}

/** Evaluate a constant expression to a FieldValue */
function evaluateExpression(expr: ts.Expression, sourceFile: ts.SourceFile): FieldValue {
  // Number literal
  if (ts.isNumericLiteral(expr)) {
    return parseFloat(expr.text);
  }

  // String literal
  if (ts.isStringLiteral(expr)) {
    return expr.text;
  }

  // Boolean literal
  if (expr.kind === ts.SyntaxKind.TrueKeyword) {
    return true;
  }
  if (expr.kind === ts.SyntaxKind.FalseKeyword) {
    return false;
  }

  // Object literal (for points, colors)
  if (ts.isObjectLiteralExpression(expr)) {
    const obj: Record<string, number | undefined> = {};
    for (const prop of expr.properties) {
      if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name)) {
        const key = prop.name.text;
        if (ts.isNumericLiteral(prop.initializer)) {
          obj[key] = parseFloat(prop.initializer.text);
        }
      }
    }

    // Check if it's a point
    if ("x" in obj && "y" in obj) {
      return { x: obj.x!, y: obj.y! };
    }

    // Check if it's a color
    if ("r" in obj && "g" in obj && "b" in obj) {
      return { r: obj.r!, g: obj.g!, b: obj.b!, a: obj.a };
    }
  }

  // Prefix unary (negative numbers)
  if (ts.isPrefixUnaryExpression(expr) && expr.operator === ts.SyntaxKind.MinusToken) {
    const inner = evaluateExpression(expr.operand, sourceFile);
    if (typeof inner === "number") {
      return -inner;
    }
  }

  // For complex expressions, return as string representation
  return expr.getText(sourceFile);
}
