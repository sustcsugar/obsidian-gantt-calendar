import { Button } from './Controls';
import { i18n } from '../../i18n/i18n';
import { bem, BLOCKS } from '../../utils/bem';

interface DialogActionsProps {
	onCancel: () => void;
	onConfirm?: () => void;
	cancelText?: string;
	confirmText?: string;
	isDestructive?: boolean;
	busy?: boolean;
	disabled?: boolean;
}

/** Omit onConfirm for native form submission, including Enter. */
export function DialogActions({ onCancel, onConfirm, cancelText, confirmText, isDestructive, busy, disabled }: DialogActionsProps) {
	const block = BLOCKS.CONFIRM_MODAL;
	return <div className={bem(block, 'actions')}>
		<Button disabled={busy} intent="cancel" className={[bem(block, 'button'), bem(block, 'button', 'ghost')].join(' ')} onClick={onCancel}>
			{cancelText ?? i18n.t('modals.confirm.cancel')}
		</Button>
		<Button disabled={disabled || busy} type={onConfirm ? 'button' : 'submit'} intent={isDestructive ? 'danger' : 'primary'}
			className={[bem(block, 'button'), bem(block, 'button', 'filled'), isDestructive && bem(block, 'button', 'destructive')].filter(Boolean).join(' ')}
			onClick={onConfirm}>
			{confirmText ?? i18n.t('modals.confirm.confirm')}
		</Button>
	</div>;
}
