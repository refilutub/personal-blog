// Copies the stories and photos in CONTENT_DIR to the server: `npm run publish-stories`.
// Both settings come from .env.local:
//   CONTENT_DIR=/path/to/content
//   PUBLISH_TARGET=user@server:maaks-content/
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';

const { CONTENT_DIR, PUBLISH_TARGET } = process.env;

function stop(message) {
    console.error(message);
    process.exit(1);
}

if (!CONTENT_DIR || !PUBLISH_TARGET) stop('Set CONTENT_DIR and PUBLISH_TARGET in .env.local first.');
const places = join(CONTENT_DIR, 'places');
// An empty or missing folder is more likely a mistake than a wish to delete everything.
if (!existsSync(places) || !readdirSync(places).some((name) => !name.startsWith('.'))) {
    stop(`There are no places in ${places}, so nothing was published.`);
}

function rsync(...options) {
    const result = spawnSync('rsync', [
        '--archive', '--compress', '--delete', '--exclude=.trash',
        // The website runs as another user in Docker and must be able to read the files.
        '--chmod=D755,F644',
        ...options, `${CONTENT_DIR.replace(/\/+$/, '')}/`, PUBLISH_TARGET,
    ], { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] });
    if (result.error) stop(`Could not run rsync: ${result.error.message}`);
    if (result.status !== 0) stop('Publishing failed. Nothing more was copied.');
    return result.stdout.split('\n').filter(Boolean);
}

const changes = rsync('--dry-run', '--itemize-changes');
const deleted = changes.filter((line) => line.startsWith('*deleting')).map((line) => line.slice(9).trim());
const files = changes.filter((line) => line.startsWith('<f') || line.startsWith('>f'));

if (deleted.length) {
    console.log(`This deletes from the server:\n${deleted.map((name) => `  ${name}`).join('\n')}`);
    const prompt = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await prompt.question('Continue? (y/N) ');
    prompt.close();
    if (answer.trim().toLowerCase() !== 'y') stop('Nothing was published.');
}
rsync();
console.log(`Published: ${files.length} files copied, ${deleted.length} deleted.`);
