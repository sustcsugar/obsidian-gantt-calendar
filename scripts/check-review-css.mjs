import stylelint from 'stylelint';
import config from './stylelint.scanner.config.mjs';

// Community warnings are advisory. Fail specifically on regressions from TSK-244.
const { results } = await stylelint.lint({ files: ['src/**/*.css', 'styles.css'], config });
for (const result of results) {
	for (const warning of result.warnings) {
		if (warning.rule === 'selector-pseudo-class-disallowed-list' ||
			(warning.rule === 'plugin/no-unsupported-browser-features' &&
				/multicolumn|css-display-contents/.test(warning.text))) {
			console.error(result.source, warning.line, warning.column, warning.text);
			process.exitCode = 1;
		}
	}
}
