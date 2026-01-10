#!/usr/bin/env node

import { Command } from 'commander';
import pc from 'picocolors';
import { helloCommand } from './commands/hello';

const program = new Command();

program
  .name('ncm-memories')
  .description('A Node.js TypeScript CLI')
  .version('0.0.1');

program.addCommand(helloCommand);

program.on('command:*', (operands) => {
  console.error(pc.red(`error: unknown command '${operands[0]}'`));
  console.log(
    `Run ${pc.cyan('ncm-memories --help')} for a list of available commands.`
  );
  process.exit(1);
});

program.parse();
