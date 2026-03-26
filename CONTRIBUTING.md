# Contributing to Android MCP Server

Thank you for your interest in contributing! This guide will help you get started.

## Development Setup

### Prerequisites

- **Node.js** 18+ and npm
- **Android SDK** with `adb` on your PATH
- A connected Android device or emulator

### Getting Started

```bash
git clone https://github.com/your-org/android-mcp.git
cd android-mcp
npm install
npm run build
npm test
```

### Project Structure

```
src/
├── mcp/           → Server entry + plugin loader
├── controllers/   → MCP tool registrations (7 files)
├── adb/           → ADB command execution, device/input/app/file mgmt
├── uiautomator/   → UI tree parsing, element finding, caching
├── vision/        → Screenshots, diffing, visual analysis, caching
├── accessibility/  → Accessibility bridge, smart 4-tier executor
├── automation/    → Recording, replay, test runner, state tracker, execution engine
├── security/      → Input validation, rate limiting
└── utils/         → Logger, config, errors, retry, metrics, tool-wrapper
tests/             → Unit tests (vitest)
plugins/           → Drop-in plugin .js files (auto-loaded at startup)
```

## How to Contribute

### Reporting Bugs

Use the **Bug Report** issue template. Include:
- Steps to reproduce
- Expected vs actual behavior
- Device/emulator info
- Server logs (run with `DEBUG=true`)

### Suggesting Features

Use the **Feature Request** issue template. Describe:
- What problem it solves
- Proposed solution
- Alternative approaches you've considered

### Submitting Code

1. **Fork** the repository
2. **Create a branch**: `git checkout -b feature/my-feature`
3. **Make your changes** following the code style below
4. **Add tests** for new functionality
5. **Run the full test suite**: `npm test`
6. **Build**: `npm run build` (must compile with zero errors)
7. **Submit a PR** — link related issues

### Writing Plugins

Plugins are the easiest way to extend the server. Create a `.js` file in `plugins/`:

```javascript
// plugins/my-custom-tool.js
export const name = 'my-custom-tool';
export const version = '1.0.0';
export const description = 'A custom tool example';

export function register(server, context) {
  server.registerTool('my_custom_tool', {
    description: 'Does something custom',
    inputSchema: {},
  }, async () => {
    const result = await context.adbShell(['getprop', 'ro.build.display.id']);
    return {
      content: [{ type: 'text', text: JSON.stringify({ build: result.stdout.trim() }) }],
    };
  });
}
```

## Code Style

- **TypeScript** with strict mode enabled
- **No `any`** types unless absolutely necessary
- **Argument arrays** for all ADB commands (never shell strings)
- **Zod schemas** for all MCP tool inputs
- Every public function must have a **JSDoc comment**
- Use the **`createLogger`** utility for all logging
- All security-sensitive inputs must go through **`validator.ts`**

## Testing

```bash
npm test              # Run all tests
npm run test:watch    # Watch mode
npm run test:coverage # With coverage
```

- Test files go in `tests/` named `*.test.ts`
- Use `vitest` with `vi.mock()` for mocking ADB calls
- Aim for tests that verify **behavior**, not implementation details

## Commit Messages

Use conventional commits:
```
feat: add pinch-to-zoom gesture support
fix: handle UIAutomator dump timeout gracefully
docs: add plugin development guide
test: add tests for screenshot cache invalidation
refactor: extract coordinate normalization to shared util
```

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
