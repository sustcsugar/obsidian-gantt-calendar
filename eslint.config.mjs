import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";
import { project } from "./scripts/project-rules.mjs";

// 本地复现 Obsidian 社区插件提交时官方审查使用的规则集。
// eslint-plugin-obsidianmd 0.6.0 的 recommended 已包含 ESLint core、
// typescript-eslint 类型检查、import/security/depend/json 规则，并按文件名
// 检查 package.json、manifest.json 与 LICENSE。
//
// 官方要求从项目根目录运行 `eslint .`，并为 eslint.config.* 配置 projectService，
// 否则不在 tsconfig 内的配置文件无法被类型感知规则检查。
export default defineConfig([
	globalIgnores([
		"node_modules",
		"dist",
		"main.js",
		"esbuild.config.mjs",
		"version-bump.mjs",
		// 测试/文档工具与运行产物不是插件源码，且不在 tsconfig 内。
		"jest.config.js",
		"scripts/",
		"tests/browser/",
		"artifacts/",
		"example/",
		"example-vault/",
		"docs/",
		".worktrees/",
	]),
	...obsidianmd.configs.recommended,
	{
		languageOptions: {
			parserOptions: {
				projectService: {
					allowDefaultProject: ["eslint.config.*"],
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	{
		// 项目自定义约定只检查插件源码，不覆盖测试与工具脚本。
		files: ["main.ts", "src/**/*.{ts,tsx}"],
		ignores: ["**/__tests__/**", "**/*.test.ts", "**/*.test.tsx"],
		plugins: { project: { rules: { conventions: project } } },
		rules: { "project/conventions": "error" },
	},
	{
		// 测试运行在 Jest/Node 而非 Obsidian 中；recommended 已把测试排除在
		// Obsidian 运行环境规则外，这里补齐 Jest 全局变量。
		files: ["tests/**/*.ts", "src/**/__tests__/**/*.{ts,tsx}"],
		languageOptions: {
			globals: {
				describe: "readonly",
				it: "readonly",
				test: "readonly",
				expect: "readonly",
				jest: "readonly",
				beforeEach: "readonly",
				afterEach: "readonly",
				beforeAll: "readonly",
				afterAll: "readonly",
				fit: "readonly",
				xit: "readonly",
				xdescribe: "readonly",
			},
		},
	},
	{
		// 禁用 no-explicit-any 的自动修复（any→unknown 可能破坏构建）。
		// 0.6.0 会检查非 TS 文件，因此规则覆盖必须限定到 TypeScript 文件。
		files: ["**/*.{ts,cts,mts,tsx}"],
		rules: {
			"@typescript-eslint/no-explicit-any": "warn",
		},
	},
]);
