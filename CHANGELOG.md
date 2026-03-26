# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-03-26

### Added

#### Core
- MCP server with 37 tools across 7 controller groups
- Stdio transport for MCP client compatibility (Claude Desktop, Cursor, etc.)
- Centralized configuration via JSON file or environment variables
- Structured JSON logging (Winston)
- Graceful shutdown handling (SIGINT/SIGTERM)

#### ADB Engine
- Safe command execution via `execa` argument arrays (no shell injection)
- Device discovery, session tracking, multi-device support
- Input controls: `tap`, `swipe`, `long_press`, `double_tap`, `input_text`, `press_key`
- App management: `list_apps`, `open_app`, `close_app`, `install_apk`, `uninstall_app`, `get_current_app`
- File system: `list_files`, `pull_file`, `push_file`
- Automatic retry with exponential backoff for transient ADB errors

#### UIAutomator
- XML UI tree parsing with `fast-xml-parser`
- Element finding by text, resource-id, class, content-desc, clickable, enabled
- `click_element`, `wait_for_element`, `assert_element_exists`
- LRU element cache with TTL and screen-hash invalidation
- Full UI tree cache (2s TTL, auto-invalidate on mutations)

#### Vision
- Screenshot capture (`adb exec-out screencap`) with `sharp` processing
- Screen diffing (pixel-by-pixel RGB comparison)
- Visual analyzer returning screenshots as MCP image content for AI models
- Screenshot buffer cache (1s TTL) for fast verification

#### Accessibility & Smart Execution
- Accessibility bridge using `dumpsys` as UIAutomator fallback
- 4-tier smart execution: UIAutomator → Accessibility → Vision → Coordinates
- Full strategy chain metadata with per-tier failure reasons
- `requiresVerification` flag for coordinate-only clicks

#### Automation
- Action recording and replay (disk-persistent macros)
- Test scenario runner with assertions (`element_exists`, `text_visible`)
- Screenshot-on-failure for test steps
- Device state tracker (current app, screen history, action log)

#### Execution Intelligence
- Loop detection: blocks actions repeated ≥3 times on same screen within 30s
- Action deduplication: skips identical consecutive taps within 200ms
- Post-action verification: auto screen-hash comparison with retry
- `_execution` and `_context` metadata in every mutating tool response

#### Security
- Shell injection prevention with input validation
- Package name, file path, keycode, coordinate validation
- Token-bucket rate limiter (per-device, configurable)
- Device allowlist
- Destructive operations gated behind `allowDestructiveOps` flag

#### Extensibility
- Plugin system: drop `.js` files in `plugins/` for dynamic tool registration
- `list_plugins` tool to inspect loaded plugins
- Health check tool with ADB status, device count, config summary, metrics

#### Testing & Docs
- 69 unit tests across 11 test files (vitest)
- README with setup, configuration, tool reference
- CONTRIBUTING.md, LICENSE (MIT), CHANGELOG
- MCP client configuration.json
- GitHub issue templates (bug report, feature request)
