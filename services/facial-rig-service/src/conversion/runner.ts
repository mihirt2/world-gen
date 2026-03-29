import { spawn } from 'node:child_process';
import type { CommandRunner, CommandSpec } from '../types.js';

export class SpawnCommandRunner implements CommandRunner {
  async run(spec: CommandSpec): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(spec.command, spec.args, {
        cwd: spec.cwd,
        env: { ...process.env, ...spec.env },
        stdio: 'pipe',
      });

      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`Command timed out: ${spec.command}`));
      }, spec.timeoutMs);

      let stderr = '';
      child.stderr.on('data', (chunk) => {
        stderr += chunk.toString();
      });

      child.on('error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });

      child.on('exit', (code) => {
        clearTimeout(timeout);
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(stderr || `Command failed with exit code ${code}`));
      });
    });
  }
}
