# AGENTS.md

**NCM Memories** - Modern Node.js TypeScript CLI

## Tech Stack

- **Runtime**: Node.js >= 20.0.0
- **Language**: TypeScript 5.6+
- **Modules**: Pure ESM (`"type": "module"`)
- **Package Manager**: pnpm >= 9.0.0

### Core Dependencies

- `commander` - CLI framework
- `picocolors` - Terminal colors (lightweight)

### Dev Tools

- `tsdown` - Bundler (Rolldown-based)
- `tsx` - TypeScript execution (no .js extensions needed)
- `vitest` - Testing
- `eslint` + `prettier` - Code quality
- `husky` + `lint-staged` - Git hooks

## Project Structure

```
src/
├── index.ts              # CLI entry
└── commands/
    ├── *.ts              # Commands
    └── *.test.ts         # Tests
```

## Key Conventions

### Module Imports

**IMPORTANT**: Pure ESM with **no file extensions** in imports:

```typescript
// Correct
import { helloCommand } from './commands/hello';

// Incorrect
import { helloCommand } from './commands/hello.js';
```

This works because:

- `tsx` handles TypeScript without extensions
- `tsdown` adds `.js` in build output
- `"moduleResolution": "bundler"` in tsconfig.json

### Code Style

- Semicolons: **Required**
- Quotes: **Single**
- Indentation: **2 spaces**
- Trailing commas: **ES5 style**

### Testing

- Files: `*.test.ts` or `*.spec.ts`
- Place tests next to source
- Use `describe`, `it`, `expect` from `vitest`

### CLI Commands

Use `commander.js`:

```typescript
import { Command } from 'commander';
import pc from 'picocolors';

export const myCommand = new Command('my-command')
  .description('Description')
  .argument('[arg]', 'Arg description', 'default')
  .option('-o, --option <value>', 'Option', 'default')
  .action((arg: string, options: { option: string }) => {
    console.log(pc.green('Success!'));
  });
```

### Terminal Colors

Use `picocolors`:

```typescript
import pc from 'picocolors';

pc.red('error');
pc.green('success');
pc.yellow('warning');
pc.blue('info');
pc.bold('bold');
pc.dim('dim');
```

## Development Workflow

```bash
pnpm dev [command]        # Run CLI
pnpm build                # Build (ESM output)
pnpm test                 # Test
pnpm lint / pnpm lint:fix # Lint
pnpm format               # Format
```

## Common Tasks

### Add New CLI Command

1. Create `src/commands/my-command.ts`
2. Import and add to `src/index.ts`: `program.addCommand(myCommand)`
3. Add tests: `src/commands/my-command.test.ts`

### Add Dependencies

```bash
pnpm add <package>        # Production
pnpm add -D <package>     # Dev
```

## Architecture Decisions

| Choice                  | Reason                                     |
| ----------------------- | ------------------------------------------ |
| `tsx` over `ts-node`    | No extensions needed, seamless ESM, faster |
| `tsdown` over `tsup`    | Rolldown-based, faster, modern             |
| `picocolors` over chalk | Smaller (14 vs 42 kB), zero deps           |
| Pure ESM                | Web standard, future-proof                 |
