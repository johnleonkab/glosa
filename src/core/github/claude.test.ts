import { describe, expect, it } from 'vitest';
import { readClaudeWorkflow } from './claude.ts';

const workflow = (on: string, withBlock = '') => `name: Claude
on:
${on}
jobs:
  claude:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: anthropics/claude-code-action@v1
        with:
          anthropic_api_key: \${{ secrets.ANTHROPIC_API_KEY }}
${withBlock}`;

describe('readClaudeWorkflow', () => {
  it('reads the standard workflow', () => {
    const source = workflow(
      '  issue_comment:\n    types: [created]\n  issues:\n    types: [opened, assigned]',
    );
    expect(readClaudeWorkflow('.github/workflows/claude.yml', source)).toEqual({
      trigger: '@claude',
      workflow: '.github/workflows/claude.yml',
      newThreads: true,
      replies: true,
    });
  });

  it('uses a custom trigger phrase', () => {
    const source = workflow('  issue_comment:', '          trigger_phrase: "/claude"\n');
    expect(readClaudeWorkflow('w.yml', source)).toMatchObject({
      trigger: '/claude',
      newThreads: false,
      replies: true,
    });
  });

  it('notices when new conversations are not listened to', () => {
    const source = workflow('  issues:\n    types: [assigned]\n  pull_request_review:');
    expect(readClaudeWorkflow('w.yml', source)).toMatchObject({
      newThreads: false,
      replies: false,
    });
  });

  it('ignores other workflows and broken files', () => {
    expect(
      readClaudeWorkflow('ci.yml', 'on: push\njobs:\n  b:\n    steps:\n      - run: npm test\n'),
    ).toBeNull();
    expect(readClaudeWorkflow('x.yml', 'on: [\n')).toBeNull();
  });
});
