import { readFileSync } from 'node:fs';
import { relative } from 'node:path';

const baseline = JSON.parse(readFileSync(new URL('./lint-debt.json', import.meta.url), 'utf8'));
const rules = {
	bem: 'Use src/utils/bem.ts',
	regex: 'Use src/utils/RegularExpressions.ts',
	dom: 'Use React props, effects or a host bridge',
	tooltip: 'Use the shared Tooltip or a visible label instead of a native HTML title',
};
const operations = new Set([
	'createEl',
	'createDiv',
	'createSpan',
	'createElement',
	'createElementNS',
	'appendChild',
	'replaceChildren',
	'insertBefore',
	'addEventListener',
	'removeEventListener',
	'setAttribute',
	'removeAttribute',
]);
export const project = {
	meta: { type: 'problem', schema: [], messages: rules },
	create(context) {
		const file = relative(context.cwd, context.filename).replaceAll('\\', '/');
		const react =
			file.endsWith('.tsx') &&
			!['src/ui/components/Icon.tsx', 'src/ui/components/Modal.tsx'].includes(file);
		const seen = new Map();
		function report(node, messageId) {
			const key = messageId + ' ' + context.sourceCode.getText(node);
			const number = (seen.get(key) || 0) + 1;
			seen.set(key, number);
			if (number > (baseline[file]?.[key] ?? 0)) context.report({ node, messageId });
		}
		function checkClass(node, text) {
			if (file === 'src/utils/bem.ts' || !/(?:^|[\s.])gc-[a-z][\w-]*(?:$|\s|[.#:[])/.test(text)) return;
			for (let p = node.parent; p; p = p.parent) {
				if (
					(p.type === 'JSXAttribute' && ['className', 'class'].includes(p.name.name)) ||
					(p.type === 'Property' &&
						['cls', 'className', 'class'].includes(p.key.name || p.key.value)) ||
					(p.type === 'AssignmentExpression' && p.left.property?.name === 'className') ||
					(p.type === 'CallExpression' &&
						([
							'addClass',
							'removeClass',
							'hasClass',
							'toggleClass',
							'querySelector',
							'querySelectorAll',
							'closest',
							'matches',
							'getElementsByClassName',
							'classNames',
							'clsx',
						].includes(p.callee.property?.name || p.callee.name) ||
							p.callee.object?.property?.name === 'classList' ||
							(p.callee.property?.name === 'setAttribute' &&
								p.arguments[0]?.value === 'class'))) ||
					(p.type === 'VariableDeclarator' && /class|cls/i.test(p.id.name))
				) {
					report(node, 'bem');
					break;
				}
				if (p.type.endsWith('Statement') || p.type === 'JSXElement') break;
			}
		}
		function regex(node) {
			if (file !== 'src/utils/RegularExpressions.ts') report(node, 'regex');
		}
		// Type information catches aliases, computed literal keys and props supplied via spreads.
		// Menu models, dialog headings, notes and synchronization records also use the word title.
		const services = context.sourceCode.parserServices;
		const checker = services.program.getTypeChecker();
		const typeOf = node => checker.getTypeAtLocation(services.esTreeNodeToTSNodeMap.get(node));
		const nameOf = node => node?.value ?? (node && typeOf(node).value);
		const isDom = node => {
			const type = typeOf(node);
			return type.getProperty('nodeType') && type.getProperty('setAttribute');
		};
		const html = node => {
			const tag = node.parent.name.name;
			return typeof tag === 'string' && (/^[a-z]/.test(tag) ||
				['Button','TextInput','TextArea','Icon','TagPillSpan','TaskMenuButton'].includes(tag));
		};
		return {
			JSXAttribute(node) {
				if (html(node) && node.name.name.toLowerCase() === 'title') report(node, 'tooltip');
			},
			JSXSpreadAttribute(node) {
				if (html(node) && typeOf(node.argument).getProperty('title')) report(node, 'tooltip');
			},
			Literal(node) {
				if (node.regex) regex(node);
				else if (typeof node.value === 'string') checkClass(node, node.value);
			},
			TemplateElement(node) {
				checkClass(node, node.value.raw);
			},
			NewExpression(node) {
				if (node.callee.name === 'RegExp') regex(node);
			},
			CallExpression(node) {
				if (node.callee.name === 'RegExp') regex(node);
				const prop = node.callee.property;
				const method = prop?.name ?? prop?.value;
				const [first, second] = node.arguments;
				if ((['setAttr','setAttribute','setAttributeNS'].includes(method) &&
					nameOf(method === 'setAttributeNS' ? second : first)?.toLowerCase?.() === 'title') ||
					(method === 'setAttrs' && first && typeOf(first).getProperty('title')) ||
					(['createEl','createDiv','createSpan','createElement','assign'].includes(method) &&
						node.arguments.some(arg => {
							const type = typeOf(arg);
							const attr = type.getProperty('attr');
							return (attr && checker.getTypeOfSymbol(attr).getProperty('title')) ||
								(type.getProperty('title') && ((method === 'assign' && arg !== first && isDom(first)) ||
								(method === 'createElement' && arg === second && typeof nameOf(first) === 'string')));
						}))) report(node, 'tooltip');
				if (react && operations.has(prop?.name ?? prop?.value) && node.callee.object.name !== 'React')
					report(node.callee, 'dom');
			},
			AssignmentExpression(node) {
				if (node.left.type === 'MemberExpression' &&
					(node.left.computed ? nameOf(node.left.property) : node.left.property.name) === 'title' &&
					isDom(node.left.object)) report(node.left, 'tooltip');
				if (react && ['innerHTML', 'outerHTML', 'textContent'].includes(node.left.property?.name))
					report(node.left, 'dom');
			},
		};
	},
};
