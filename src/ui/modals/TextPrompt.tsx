import { TextInput } from '../components/Controls';
import { useRef } from 'react';
import { Modal } from '../components/Modal';
import { isMobileWorkspace } from '../utils/platform';
import { openReactModal } from './modalHost';
import { DialogActions } from '../components/DialogActions';
import { i18n } from '../../i18n/i18n';

function TextPrompt({ title, hint, finish }: { title: string; hint: string; finish: (text: string | null) => void }) {
	const input = useRef<HTMLInputElement>(null);
	const cancel = () => finish(null);
	return <Modal open title={title} mobileSheet={isMobileWorkspace()} onClose={cancel}>
		<form data-gc-prompt onSubmit={event => {
			event.preventDefault();
			finish(input.current?.value.trim() || null);
		}}>
			<TextInput ref={input} data-gc-initial-focus type="text" aria-label={title} placeholder={hint}
				onKeyDown={event => {
					if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault();
				}}/>
			<DialogActions onCancel={cancel} confirmText={i18n.t('common.ok')}/>
		</form>
	</Modal>;
}

export function promptForText(title: string, hint: string): Promise<string | null> {
	return new Promise(resolve => {
		const close = openReactModal(<TextPrompt title={title} hint={hint} finish={value => {
			close();
			resolve(value);
		}}/>);
	});
}
