# Claude Code Hooks Plugin

This plugin replicates the functionality of Claude Code's PostToolUse hooks for opencode.

## Features

- **Prettier Formatting**: Automatically formats files with prettier after edits (if prettier is configured)
- **ESLint Checking**: Validates code with eslint after edits (if eslint is configured)
- **CLI-LSP-Client Integration**: Runs LSP diagnostics via `cli-lsp-client claude-code-hook`
- **Project Overrides**: Respects project-level `.claude/settings.json` to disable global hooks
- **Agent Error Reporting**: Reports validation results directly to the AI agent via tool output modification
- **Graceful Error Handling**: Doesn't block operations when tools encounter issues

## How it Works

The plugin hooks into opencode's `tool.execute.after` event and runs after `edit` and `write` operations. It accesses the file path from `output.metadata.filePath` following the correct opencode plugin API.

## Error Reporting to Agent

The plugin reports validation results directly to the AI agent by modifying the tool output. Results are appended in a `<validation_results>` section that includes:

- ✓ Success indicators for passed validations
- ⚠ Warning indicators for rule violations (ESLint errors)
- ℹ Info indicators for technical issues
- Detailed error messages and suggestions

This ensures the agent sees validation feedback and can take appropriate action, such as fixing ESLint errors or addressing formatting issues.

### Prettier Integration
- Checks for prettier configuration in the project
- Runs `bunx prettier --write <file>` on edited files
- Silently fails if prettier encounters issues

### ESLint Integration  
- Checks for eslint configuration in the project
- Only runs on supported file extensions: `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, `.cjs`, `.mts`, `.cts`
- Reports rule violations but doesn't block operations
- Silently handles technical errors

### CLI-LSP-Client Integration
- Runs `cli-lsp-client claude-code-hook` after file edits
- Transforms opencode plugin input to Claude Code schema format
- Provides LSP diagnostics and analysis for edited files
- Runs non-blocking to avoid impacting opencode performance

### Project Overrides
Projects can disable these hooks by having a `.claude/settings.json` file with PostToolUse hooks that reference the same tools.

## Installation

The plugin is automatically loaded from `~/.config/opencode/plugin/claude-code-hooks.js`.

## Configuration

No additional configuration required. The plugin automatically detects:
- Prettier config files (`.prettierrc*`, `prettier.config.*`, or `prettier` field in `package.json`)
- ESLint config files (`.eslintrc*`, `eslint.config.*`, or `eslintConfig` field in `package.json`)