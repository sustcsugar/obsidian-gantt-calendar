import { forwardRef, type ComponentPropsWithoutRef } from 'react';

type Intent = 'normal' | 'primary' | 'cancel' | 'danger' | 'icon' | 'undo';
type ButtonProps = ComponentPropsWithoutRef<'button'> & { intent?: Intent };

/** Keep native focus, disabled, form, drag and pointer semantics without an extra DOM wrapper. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
	{ type = 'button', intent, ...props }, ref,
) {
	const primary = props.className?.split(' ').includes('mod-cta');
	const danger = 'data-danger' in props || props.className?.split(' ').includes('mod-warning');
	return <button {...props} type={type} ref={ref} data-gc-control="button"
		data-intent={intent ?? (danger ? 'danger' : primary ? 'primary' : 'normal')}/>;
});

export const TextInput = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<'input'>>(function TextInput(
	{ type = 'text', ...props }, ref,
) {
	return <input {...props} type={type} ref={ref} data-gc-control={type}/>;
});

export const TextArea = forwardRef<HTMLTextAreaElement, ComponentPropsWithoutRef<'textarea'>>(function TextArea(props, ref) {
	return <textarea {...props} ref={ref} data-gc-control="textarea"/>;
});
