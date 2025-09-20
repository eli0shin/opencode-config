#!/usr/bin/env node

/**
 * OpenCode Plugin: Claude Code Hooks
 *
 * Replicates the functionality of Claude Code's PostToolUse hooks:
 * - Runs prettier formatting after file edits
 * - Runs eslint checking after file edits
 * - Respects project-level overrides
 * - Graceful error handling
 */

import { existsSync, readFileSync } from 'fs'
import { join, extname } from 'path'

/**
 * Utility functions
 */
const utils = {
  /**
   * Check if prettier is configured in the project
   */
  hasPrettierConfig(projectDir) {
    // Check for prettier config files
    const prettierFiles = [
      '.prettierrc',
      '.prettierrc.json',
      '.prettierrc.yml',
      '.prettierrc.yaml',
      '.prettierrc.js',
      '.prettierrc.mjs',
      '.prettierrc.cjs',
      '.prettierrc.toml',
      'prettier.config.js',
      'prettier.config.mjs',
      'prettier.config.cjs',
    ]

    if (prettierFiles.some((file) => existsSync(join(projectDir, file)))) {
      return true
    }

    // Check package.json for prettier field
    const packageJsonPath = join(projectDir, 'package.json')
    if (existsSync(packageJsonPath)) {
      try {
        const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
        return 'prettier' in packageJson
      } catch (error) {
        return false
      }
    }

    return false
  },

  /**
   * Check if eslint is configured in the project
   */
  hasEslintConfig(projectDir) {
    // Check for eslint config files
    const eslintFiles = [
      '.eslintrc',
      '.eslintrc.json',
      '.eslintrc.yml',
      '.eslintrc.yaml',
      '.eslintrc.js',
      '.eslintrc.mjs',
      '.eslintrc.cjs',
      'eslint.config.js',
      'eslint.config.mjs',
      'eslint.config.cjs',
    ]

    if (eslintFiles.some((file) => existsSync(join(projectDir, file)))) {
      return true
    }

    // Check package.json for eslintConfig field
    const packageJsonPath = join(projectDir, 'package.json')
    if (existsSync(packageJsonPath)) {
      try {
        const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
        return 'eslintConfig' in packageJson
      } catch (error) {
        return false
      }
    }

    return false
  },

  /**
   * Check if file matches supported extensions
   */
  fileMatchesExtensions(filePath, extensions) {
    const ext = extname(filePath).slice(1) // Remove leading dot
    return extensions.includes(ext)
  },
}

/**
 * Run prettier formatting on a file
 */
async function runPrettier(projectDir, filePath, $) {
  // Check if project has prettier configured
  if (!utils.hasPrettierConfig(projectDir)) {
    return null
  }

  try {
    // Run prettier on the file - use .quiet() to suppress console output
    await $`cd ${projectDir} && bunx prettier --write ${filePath}`.quiet()
    return null
  } catch (error) {
    // Always silent, even on error
    return null
  }
}

/**
 * Run eslint checking on a file
 */
async function runEslint(projectDir, filePath, $) {
  // Check if project has eslint configured
  if (!utils.hasEslintConfig(projectDir)) {
    return null
  }

  try {
    // Run ESLint on the file - use .quiet() to suppress console output
    await $`cd ${projectDir} && bunx eslint ${filePath}`.quiet()
    return null
  } catch (error) {
    // Check exit code behavior
    if (error.exitCode === 1) {
      // Rule violations - return the error message
      return error.stderr || error.stdout
    } else {
      // Technical issues or unexpected - return null
      return null
    }
  }
}

/**
 * Run cli-lsp-client claude-code-hook
 */
async function runCliLspClient(projectDir, filePath, $) {
  try {
    // Transform opencode input to Claude Code schema
    const claudeCodeInput = {
      cwd: projectDir,
      tool_input: {
        file_path: filePath,
      },
    }

    // Convert to JSON and pipe to cli-lsp-client claude-code-hook
    const inputJson = JSON.stringify(claudeCodeInput)

    // Use .quiet() to suppress direct console output
    await $`echo ${inputJson} | bunx cli-lsp-client claude-code-hook`.quiet()

    return null
  } catch (error) {
    if (error.exitCode === 2) {
      // Only output errors when exit code is 2
      return error.stderr || error.stdout
    } else {
      // Silent for other exit codes
      return null
    }
  }
}

/**
 * Main plugin export
 */
export const ClaudeCodeHooks = async ({
  project,
  directory,
  $,
  client,
  worktree,
}) => {
  return {
    'tool.execute.after': async (...args) => {
      const [input, output] = args

      // Only run hooks for file editing tools
      const fileEditingTools = ['edit', 'write']
      if (!fileEditingTools.includes(input.tool)) {
        return
      }

      // Get file path - different location for edit vs write
      let filePath = output?.metadata?.filepath // for write tool
      if (input.tool === 'edit') {
        filePath = output.title
        // Ensure the path starts with /
        if (filePath && !filePath.startsWith('/')) {
          filePath = '/' + filePath
        }
      }

      // If we can't determine the file path, skip
      if (!filePath) {
        return
      }

      // Use the current working directory as project directory
      const projectDir = directory

      try {
        // Run all hooks and collect results (returns string or null)
        const [prettierError, eslintError, lspError] = await Promise.all([
          runPrettier(projectDir, filePath, $),
          runEslint(projectDir, filePath, $),
          runCliLspClient(projectDir, filePath, $),
        ])

        // Collect errors for output (only non-null strings)
        const errors = []

        if (prettierError) {
          errors.push(prettierError)
        }

        if (eslintError) {
          errors.push(eslintError)
        }

        if (lspError) {
          errors.push(lspError)
        }

        // Add errors to tool output if there are any
        if (errors.length > 0) {
          output.output += '\n\n' + errors.join('\n\n')
        }
      } catch (error) {
        // Fallback error handling
        output.output += `\n\n<validation_error>\nValidation hooks encountered an error: ${error.message}\n</validation_error>`
      }
    },
  }
}
