// Runs a folder's Gradle wrapper with the given tasks, on Windows or elsewhere:
// node scripts/gradlew.mjs <folder> <task>...
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const [folder, ...tasks] = process.argv.slice(2);
if (!folder || tasks.length === 0) {
  console.error('usage: node scripts/gradlew.mjs <folder> <task>...');
  process.exit(2);
}
const cwd = resolve(folder);
const windows = process.platform === 'win32';
// The wrapper by its full path: Windows may not search the current folder for commands.
const wrapper = join(cwd, windows ? 'gradlew.bat' : 'gradlew');
const result = spawnSync(windows ? `"${wrapper}"` : wrapper, tasks, {
  cwd,
  stdio: 'inherit',
  shell: windows,
});
process.exit(result.status ?? 1);
