import { runArchitectureAction } from './run.js';

async function main(): Promise<void> {
  try {
    process.exitCode = await runArchitectureAction();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`Architecture review failed: ${message}\n`);
    process.exitCode = 1;
  }
}

void main();
