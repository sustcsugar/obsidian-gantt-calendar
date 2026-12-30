import { forwardRef, type ComponentPropsWithoutRef } from 'react';
import { Tooltip } from './Tooltip';

type Intent = 'normal' | 'primary' | 'cancel' | 'danger' | 'icon' | 'undo';
type ControlProps<T extends 'button' | 'input' | 'textarea'> = Omit<ComponentPropsWithoutRef<T>, 'title'> & { tooltip?: string };
type ButtonProps = ControlProps<'button'> & { intent?: Intent };

// Untyped integrations and object spreads can still supply a legacy title at runtime.
function controlProps<T extends {tooltip?: string}>(props: T & {title?: string}) {
	const {title, tooltip = title, ...attributes} = props;
	return {tooltip, attributes};
}

/** Keep native focus, disabled, form, drag and pointer semantics without an extra DOM wrapper. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
	{ type = 'button', intent, ...props }, ref,
) {
	const primary = props.className?.split(' ').includes('mod-cta');
	const danger = 'data-danger' in props || props.className?.split(' ').includes('mod-warning');
	const {tooltip, attributes} = controlProps(props);
	return <Tooltip text={tooltip}><button {...attributes} type={type} ref={ref} data-gc-control="button"
		data-intent={intent ?? (danger ? 'danger' : primary ? 'primary' : 'normal')}/></Tooltip>;
});

export const TextInput = forwardRef<HTMLInputElement, ControlProps<'input'>>(function TextInput(
	{ type = 'text', ...props }, ref,
) {
	const {tooltip, attributes} = controlProps(props);
	return <Tooltip text={tooltip}><input {...attributes} type={type} ref={ref} data-gc-control={type}/></Tooltip>;
});

export const TextArea = forwardRef<HTMLTextAreaElement, ControlProps<'textarea'>>(function TextArea(props, ref) {
	const {tooltip, attributes} = controlProps(props);
	return <Tooltip text={tooltip}><textarea {...attributes} ref={ref} data-gc-control="textarea"/></Tooltip>;
});
