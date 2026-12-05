#!/usr/bin/env node
/**
 * Launch electron-vite with a clean environment.
 *
 * Some sandboxed terminals (including DeepSeek Harness) export
 * ELECTRON_RUN_AS_NODE=1, which makes the Electron binary behave like plain
 * Node and prevents the desktop window from ever appearing.
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
delete env.ELECTRON_NO_ATTACH_CONSOLE

const mode = process.argv[2] === 'preview' ? 'preview' : 'dev'
const cli = path.join(root, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js')

// Inside the DeepSeek Harness process sandbox Chromium's own sandbox cannot
// initialise, so Electron dies with STATUS_BREAKPOINT. Disable it only there —
// a normal user terminal keeps the secure default.
const args = [cli, mode, ...process.argv.slice(3)]
if (process.env.DSH_SESSION_ID && !process.argv.includes('--noSandbox')) {
  args.push('--noSandbox')
}

const child = spawn(process.execPath, args, {
  cwd: root,
  stdio: 'inherit',
  env
})

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 0)
})
