import { audit, worktree } from './documents.mjs';
const tree = worktree();
const { docs, errors, warnings } = audit(tree);
for (const message of [...warnings, ...errors]) console.error(message);
const excluded = Object.values(tree.excluded).reduce((sum, count) => sum + count, 0);
console.log('discovered=' + docs.size, 'checked=' + docs.size, 'excluded=' + excluded, tree.excluded, 'failed=' + errors.length);
if (errors.length) process.exitCode = 1;
