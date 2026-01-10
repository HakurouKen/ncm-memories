import { describe, it, expect } from 'vitest';
import { helloCommand } from './hello';

describe('helloCommand', () => {
  it('should have correct command name', () => {
    expect(helloCommand.name()).toBe('hello');
  });

  it('should have description', () => {
    expect(helloCommand.description()).toBeTruthy();
  });
});
