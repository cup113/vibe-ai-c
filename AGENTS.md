# VibeAI - Agent Guidelines

## Project Overview
VibeAI is a browser-only, multi-vendor AI SDK with UI management tools. It's a minimal, zero-dependency library that supports OpenAI-compatible protocols. The project is written in TypeScript and built with Vite.

## Build Commands

### Development
```bash
npm run dev          # Start development server on port 5175
```

### Build
```bash
npm run build        # Build all distribution files
npm run build:types  # Generate TypeScript declaration files only
```

### Preview
```bash
npm run preview      # Preview production build
```

### Publishing
```bash
npm run prepublishOnly  # Build before publishing
```

## Project Structure
```
src/
├── main.ts          # Main entry point and exports
├── model.ts         # AI model class for chat completions
├── payload.ts       # Payload construction and management
├── provider.ts      # Provider API interactions
├── completion.ts    # Streaming/non-streaming completion handling
├── batch.ts         # Batch processing utilities
├── store.ts         # State management and preferences
├── ui.ts            # UI components and management
├── event-listener.ts # Event handling system
└── tsconfig.json    # TypeScript config for declarations
```

## Code Style Guidelines

### TypeScript Configuration
- Target: ES2020
- Strict mode enabled
- No unused locals/parameters
- ES modules with bundler resolution
- Declaration files generated to `dist/types/`

### Imports
- Use ES module imports with `.js` extension
- Group imports: external libraries first, then internal modules
- Use type imports for type-only dependencies
- Example:
```typescript
import { EventListener } from "./event-listener.js";
import type { VibeAIPayload } from "./payload.js";
```

### Naming Conventions
- **Classes**: PascalCase with `VibeAI` prefix (e.g., `VibeAIModel`, `VibeAIProvider`)
- **Interfaces**: PascalCase (e.g., `ModelDefinition`, `ProviderMeta`)
- **Types**: PascalCase (e.g., `ModelCapability`, `VibeAICompletionResult`)
- **Methods/Functions**: camelCase
- **Variables/Properties**: camelCase
- **Constants**: UPPER_SNAKE_CASE

### Formatting
- 2-space indentation
- Semicolons required
- Single quotes for strings
- Trailing commas in multiline objects/arrays
- Maximum line length: ~100 characters
- Braces on same line for control structures

### Error Handling
- Use `try/catch` for async operations
- Throw descriptive error messages
- Handle fetch errors with status codes
- Use AbortController for request timeouts
- Example:
```typescript
try {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`API_ERROR: ${response.status}`);
  return await response.json();
} catch (err) {
  // Update local state and re-throw or handle
  throw err;
}
```

### Type Definitions
- Use TypeScript interfaces for public APIs
- Export types separately from implementations
- Use descriptive JSDoc comments for public methods
- Example:
```typescript
/**
 * Represents a capability that a model may support.
 * - "reasoning": The model can perform reasoning tasks.
 * - "image-input": The model can accept images as input.
 */
export type ModelCapability = "reasoning" | "image-input";
```

### Event System
- Use the `EventListener` class for event handling
- Define callback types for each event
- Support chainable API for event registration
- Example:
```typescript
public on<K extends keyof VibeAICompletionCallbacks>(
  event: K,
  fn: VibeAICompletionCallbacks[K],
): this {
  this.eventListener.on(event, fn);
  return this;
}
```

### Security Practices
- Never store API keys in plaintext
- Use Web Crypto API for encryption when enabled
- Implement request timeouts (default: 15s)
- Validate input parameters
- Sanitize user-provided data

### Browser Compatibility
- Target modern browsers (ES2020+)
- Use Web APIs available in all major browsers
- Avoid Node.js-specific APIs
- Test in Chrome, Firefox, Safari

## Testing
**Note**: Currently no test framework configured. The `npm test` command returns an error.
```bash
npm test  # Returns "Error: no test specified"
```

Future test implementation should:
1. Use Vitest or Jest for unit testing
2. Test browser APIs with jsdom
3. Mock fetch requests
4. Test event system and state management

## Distribution Builds
The project builds three formats:
1. **ES Module** (`vibe-ai.es.js`) - For modern bundlers
2. **IIFE** (`vibe-ai.iife.min.js`) - For direct browser use
3. **UMD** (`vibe-ai.umd.min.js`) - For compatibility

All builds include sourcemaps and are minified where appropriate.

## Development Workflow
1. Run `npm run dev` for development
2. Edit files in `src/`
3. Check TypeScript errors in real-time
4. Test with `demo.html` (opens automatically)
5. Run `npm run build` before committing
6. Verify type declarations are generated

## Commit Guidelines
- Use descriptive commit messages
- Reference issue numbers when applicable
- Keep commits focused on single changes
- Test builds before committing
- Update version in package.json for releases

## Dependencies
- **Runtime**: None (zero-dependency)
- **Dev Dependencies**:
  - TypeScript ^5.9.3
  - Vite ^7.3.1
  - @types/node ^25.0.9 (for build tooling)

## Package Management
- Uses npm (package-lock.json)
- pnpm-lock.yaml also present (compatibility)
- No peer dependencies

## File Organization
- Source code in `src/`
- Build output in `dist/`
- Demo file: `demo.html`
- Configuration files in root
- Type declarations in `dist/types/`

## Notes for AI Agents
- This is a browser-only library - avoid Node.js APIs
- Focus on minimal, performant code
- Maintain backward compatibility with OpenAI API
- Keep bundle size small
- Use modern JavaScript features (ES2020+)
- Document public APIs thoroughly
- Follow existing patterns in the codebase