const ignored = {
	'.git': 'git',
	node_modules: 'dependencies',
	dist: 'build',
	build: 'build',
	coverage: 'build',
	artifacts: 'tool',
	'.cache': 'tool',
	'.worktrees': 'tool',
	'.zcode': 'tool',
	'.codex': 'tool',
	'.claude': 'tool',
	'.idea': 'tool',
	'.obsidian': 'personal',
	'.env': 'personal',
	'data.json': 'personal',
	vault: 'personal',
	notes: 'personal',
	private: 'personal',
	'.vscode': 'personal',
};
export function exclusion(file) {
	for (const part of file.toLowerCase().split('/')) {
		if (Object.hasOwn(ignored, part)) return ignored[part];
		if (/^\.(?:env|netrc|npmrc)|secret|credential|private[-_]key|\.(?:key|pem)$/.test(part))
			return 'personal';
	}
}
