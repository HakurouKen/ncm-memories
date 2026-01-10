import { Command } from 'commander';
import pc from 'picocolors';

export const helloCommand = new Command('hello')
  .description('Say hello')
  .argument('[name]', 'Name to greet', 'World')
  .action((name: string) => {
    console.log(pc.green(`Hello, ${name}!`));
  });
