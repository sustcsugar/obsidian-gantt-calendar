import { project } from "./scripts/project-rules.mjs";
import obsidian from "eslint-plugin-obsidianmd";

// 本地复现 Obsidian 社区插件提交时官方 Review Bot 跑的校验
// (obsidianmd/eslint-plugin 的 recommended 规则集)。
// 该规则集自带 eslint:recommended、typescript-eslint parser 与规则、
// 以及 security / import / json 等全部提交校验规则。
//
// 两点关键背景(踩坑后确认):
// 1) recommended 在无 files 限制的全局块里启用了类型相关规则
//    (如 no-plugin-as-component / no-deprecated),要求每个被 lint 的文件
//    都具备 TS 类型信息——否则在 package.json / .js / .mjs 等非 TS 文件上崩溃。
//    因此只 lint .ts 源码(忽略所有非 TS 文件),并对 .ts 提供 projectService。
// 2) 这也是 recommended 强制 peer typescript-eslint 的原因,等价于 Bot 侧的
//    typed-linting 设置。
export default [
	{
		// 只 lint TypeScript 源码;忽略构建产物、example vault 副本、
		// git worktree 嵌套检出(同一份代码会被扫两遍)、
		// 根级配置/脚本、文档,以及任何非 .ts 文件(避免全局类型规则在无类型
		// 信息的文件上崩溃)
		ignores: [
			"node_modules/",
			"example/",
			"docs/",
			".worktrees/",
			"main.js",
			"**/*.mjs",
			"**/*.cjs",
			"**/*.js",
			"**/*.json",
		],
	},
	...obsidian.configs.recommended,
	{
		files: ["main.ts", "src/**/*.{ts,tsx}"],
		ignores: ["**/__tests__/**", "**/*.test.ts", "**/*.test.tsx"],
		plugins: { project: { rules: { conventions: project } } },
		rules: { "project/conventions": "error" },
	},
	{
		// 类型信息:供 recommended 里的类型相关规则(no-deprecated 等)在 .ts 上使用
		languageOptions: {
			parserOptions: {
				projectService: {
					defaultProject: "tsconfig.test.json",
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
	{
		// 性能基准脚本(node 直跑),打印结果就是其用途;
		// no-console 经 obsidianmd/rule-custom-message 包装,受保护规则
		// 禁止行内 disable,只能在配置层为 bench 放行 console(保留 no-new-func 包装);
		// 脚本仅由 npm run bench 在 Node 下单独打包运行,不进 main.js,
		// 因此声明 process 全局供 no-undef 识别
		files: ["tests/bench/**"],
		languageOptions: {
			globals: {
				process: "readonly",
			},
		},
		rules: {
			"no-console": "off",
			// bench 直接操作 jsdom/Node 对象做计数与计时，类型安全规则在这里只会制造噪音
			"@typescript-eslint/no-unsafe-argument": "off",
			"@typescript-eslint/no-unsafe-assignment": "off",
			"@typescript-eslint/no-unsafe-call": "off",
			"@typescript-eslint/no-unsafe-member-access": "off",
			"@typescript-eslint/unbound-method": "off",
			"@typescript-eslint/no-unnecessary-type-assertion": "off",
			"obsidianmd/no-nodejs-modules": "off",
			"obsidianmd/rule-custom-message": [
				"error",
				{
					"no-new-func": {
						messages: {
							"The Function constructor is eval":
								"Using the `Function` constructor is dangerous because it executes arbitrary code, similar to `eval()`",
						},
					},
				},
			],
		},
	},
	{
		// 测试文件:添加 Jest 全局变量
		files: ["tests/**/*.ts", "src/**/__tests__/**/*.ts"],
		languageOptions: {
			globals: {
				describe: "readonly",
				it: "readonly",
				expect: "readonly",
				beforeEach: "readonly",
				afterEach: "readonly",
				beforeAll: "readonly",
				afterAll: "readonly",
				jest: "readonly",
				setImmediate: "readonly",
				// 监听 unhandledRejection 以断言"无未处理拒绝"（tests/eventBus.test.ts）
				process: "readonly",
				test: "readonly",
				fit: "readonly",
				xit: "readonly",
				xdescribe: "readonly",
			},
		},
		rules: {
			// Jest 测试跑在 Node 环境,没有 window 可用;
			// 0.4.x 起该规则为受保护规则,禁止行内 disable,只能在配置层关闭
			"obsidianmd/prefer-window-timers": "off",
		},
	},
	{
		// jsdom 渲染测试：运行在 jsdom 而非 Obsidian 环境中，
		// 没有 createDiv/createEl 等 Obsidian 全局 DOM 助手，也不涉及 popout
		// window（globalThis 仅用于设置 React act 标志），因此在配置层放行这两条规则
		// tests/harness/** 本身就是「实现 Obsidian 那套 DOM 助手」的装置，
		// 必然直接调用 createElement / createElementNS
		files: ["tests/app.skeleton.test.ts", "tests/dayViewNarrowLayout.test.ts", "tests/harness/**"],
		rules: {
			"obsidianmd/prefer-create-el": "off",
			"obsidianmd/no-global-this": "off",
		},
	},
	{
		// i18n 键完整性守卫：需要读源码与 locale JSON 做静态对齐，
		// 只在 jest（node 环境）下运行，不进 main.js，因此放行 Node 内置模块；
		// `__dirname` 由 jest 提供，声明为全局供 no-undef 识别
		files: ["tests/i18nKeyIntegrity.test.ts"],
		languageOptions: {
			globals: {
				__dirname: "readonly",
			},
		},
		rules: {
			"obsidianmd/no-nodejs-modules": "off",
		},
	},
	{
		// 禁用 no-explicit-any 的自动修复(any→unknown 会破坏构建)
		rules: {
			"@typescript-eslint/no-explicit-any": "warn",
		},
	},
];
