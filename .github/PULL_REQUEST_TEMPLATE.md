---
name: Pull Request
about: Pull request template
---

## Description

Brief description of the changes.

## Type of Change

- [ ] Bug fix (non-breaking change that fixes an issue)
- [ ] New feature (non-breaking change that adds functionality)
- [ ] New tool (adds an MCP tool)
- [ ] Breaking change (fix or feature that would cause existing functionality to not work as expected)
- [ ] Documentation update

## Changes Made

- List specific files changed and why

## Testing

- [ ] All existing tests pass (`npm test`)
- [ ] New tests added for new functionality
- [ ] Build succeeds with zero errors (`npm run build`)
- [ ] Tested with a real device or emulator (if applicable)

## Checklist

- [ ] My code follows the project's code style
- [ ] I have added JSDoc comments to public functions
- [ ] I have used `createLogger()` for logging (not `console.log`)
- [ ] ADB commands use argument arrays (not shell strings)
- [ ] MCP tool inputs use Zod schemas
- [ ] Security-sensitive inputs go through `validator.ts`
