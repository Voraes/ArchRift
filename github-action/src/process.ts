import { execFile } from 'node:child_process';

export interface CommandResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface CommandRunner {
  run(command: string, args: readonly string[], cwd: string): Promise<CommandResult>;
}

export class ExecFileCommandRunner implements CommandRunner {
  run(command: string, args: readonly string[], cwd: string): Promise<CommandResult> {
    return new Promise((resolve, reject) => {
      execFile(
        command,
        [...args],
        { cwd, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
        (error, stdout, stderr) => {
          if (error && typeof error.code !== 'number') {
            reject(new Error(`Unable to run ${command}: ${error.message}`));
            return;
          }
          resolve({
            exitCode: error && typeof error.code === 'number' ? error.code : 0,
            stdout,
            stderr,
          });
        },
      );
    });
  }
}

export async function requireCommand(
  runner: CommandRunner,
  command: string,
  args: readonly string[],
  cwd: string,
): Promise<CommandResult> {
  const result = await runner.run(command, args, cwd);
  if (result.exitCode !== 0) {
    const detail =
      result.stderr.trim() || result.stdout.trim() || `exit code ${String(result.exitCode)}`;
    throw new Error(`${command} ${args[0] ?? ''} failed: ${detail}`);
  }
  return result;
}
