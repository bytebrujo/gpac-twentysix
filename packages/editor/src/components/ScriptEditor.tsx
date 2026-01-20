import { type Component, createSignal, createMemo, Show, For } from "solid-js";
import { projectStore } from "../stores/project.js";
import { ScriptList } from "./ScriptList.js";

/**
 * Compiler error type (matches AOT compiler output)
 */
interface CompilerError {
  code: string;
  message: string;
  line?: number;
  column?: number;
}

/**
 * Analysis result from the AOT compiler
 */
interface AnalysisResult {
  valid: boolean;
  errors: CompilerError[];
  warnings: CompilerError[];
}

/**
 * Basic TypeScript source analysis (client-side validation)
 *
 * Checks for obviously forbidden patterns without full compilation.
 * Full AOT compilation happens server-side via the compiler service.
 */
function analyzeSourceBasic(source: string): AnalysisResult {
  const errors: CompilerError[] = [];
  const warnings: CompilerError[] = [];
  const lines = source.split("\n");

  lines.forEach((line, index) => {
    const lineNum = index + 1;
    const trimmed = line.trim();

    // Check for eval
    if (/\beval\s*\(/.test(line)) {
      errors.push({
        code: "FORBIDDEN_PATTERN",
        message: "eval() is not allowed",
        line: lineNum,
        column: line.indexOf("eval") + 1,
      });
    }

    // Check for new Function
    if (/new\s+Function\s*\(/.test(line)) {
      errors.push({
        code: "FORBIDDEN_PATTERN",
        message: "new Function() is not allowed",
        line: lineNum,
        column: line.indexOf("Function") + 1,
      });
    }

    // Check for setTimeout/setInterval
    if (/\b(setTimeout|setInterval)\s*\(/.test(line)) {
      const match = line.match(/\b(setTimeout|setInterval)/);
      errors.push({
        code: "FORBIDDEN_PATTERN",
        message: `${match![1]} is not allowed`,
        line: lineNum,
        column: line.indexOf(match![1]) + 1,
      });
    }

    // Check for while loops (warning)
    if (/^\s*(while|do)\s*[({]/.test(trimmed)) {
      warnings.push({
        code: "UNBOUNDED_LOOP",
        message: "While/do loops may be unbounded; prefer for-of over known collections",
        line: lineNum,
        column: 1,
      });
    }

    // Check for dynamic property access
    if (/\[\s*[a-zA-Z_]\w*\s*\]/.test(line) && !/\[\s*['"`]/.test(line)) {
      warnings.push({
        code: "DYNAMIC_PROPERTY_ACCESS",
        message: "Dynamic property access detected (consider using direct property access)",
        line: lineNum,
        column: line.indexOf("[") + 1,
      });
    }
  });

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * ScriptEditor - Main script editing panel
 */
export const ScriptEditor: Component = () => {
  const { state, actions } = projectStore;
  const [errors, setErrors] = createSignal<CompilerError[]>([]);
  const [warnings, setWarnings] = createSignal<CompilerError[]>([]);
  const [validationStatus, setValidationStatus] = createSignal<
    "idle" | "validating" | "valid" | "invalid"
  >("idle");

  const selectedScript = createMemo(() =>
    state.project.scripts.find((s) => s.id === state.selectedScriptId)
  );

  const handleSourceChange = (newSource: string) => {
    const script = selectedScript();
    if (script) {
      actions.updateScript(script.id, { source: newSource });
      // Reset validation status when source changes
      setValidationStatus("idle");
      setErrors([]);
      setWarnings([]);
    }
  };

  const handleNameChange = (newName: string) => {
    const script = selectedScript();
    if (script) {
      actions.updateScript(script.id, { name: newName });
    }
  };

  const handleValidate = () => {
    const script = selectedScript();
    if (!script) return;

    setValidationStatus("validating");

    // Run client-side analysis
    const result = analyzeSourceBasic(script.source);
    setErrors(result.errors);
    setWarnings(result.warnings);
    setValidationStatus(result.valid ? "valid" : "invalid");
  };

  const handleDelete = () => {
    const script = selectedScript();
    if (script && confirm(`Delete script "${script.name}"?`)) {
      actions.removeScript(script.id);
    }
  };

  return (
    <div class="script-editor">
      <ScriptList />

      <Show
        when={selectedScript()}
        fallback={
          <div class="script-editor-empty">
            <p>Select a script from the list or create a new one.</p>
          </div>
        }
      >
        {(script) => (
          <div class="script-editor-content">
            <div class="script-editor-header">
              <input
                type="text"
                class="script-name-input"
                value={script().name}
                onInput={(e) => handleNameChange(e.currentTarget.value)}
                placeholder="Script name"
              />
              <div class="script-editor-actions">
                <button
                  class={`validate-button ${validationStatus()}`}
                  onClick={handleValidate}
                  disabled={validationStatus() === "validating"}
                >
                  {validationStatus() === "validating"
                    ? "Validating..."
                    : validationStatus() === "valid"
                      ? "Valid"
                      : validationStatus() === "invalid"
                        ? "Invalid"
                        : "Validate"}
                </button>
                <button class="delete-script-button" onClick={handleDelete}>
                  Delete
                </button>
              </div>
            </div>

            <textarea
              class="script-source-editor"
              value={script().source}
              onInput={(e) => handleSourceChange(e.currentTarget.value)}
              spellcheck={false}
              placeholder="// Write your interaction script here..."
            />

            <Show when={errors().length > 0 || warnings().length > 0}>
              <div class="script-diagnostics">
                <For each={errors()}>
                  {(error) => (
                    <div class="diagnostic-item error">
                      <span class="diagnostic-icon">&#x26A0;</span>
                      <span class="diagnostic-location">
                        {error.line ? `Line ${error.line}` : ""}
                        {error.column ? `:${error.column}` : ""}
                      </span>
                      <span class="diagnostic-message">{error.message}</span>
                      <span class="diagnostic-code">[{error.code}]</span>
                    </div>
                  )}
                </For>
                <For each={warnings()}>
                  {(warning) => (
                    <div class="diagnostic-item warning">
                      <span class="diagnostic-icon">&#x26A0;</span>
                      <span class="diagnostic-location">
                        {warning.line ? `Line ${warning.line}` : ""}
                        {warning.column ? `:${warning.column}` : ""}
                      </span>
                      <span class="diagnostic-message">{warning.message}</span>
                      <span class="diagnostic-code">[{warning.code}]</span>
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        )}
      </Show>
    </div>
  );
};
