import { bindSettingControls } from '../bindSettingControls';
import { addSettingChoice, addSettingSwitch, addSettingRange, addSettingDay } from '../settingChoice';
import { notifyTask } from '../../ui/mobile/feedback';
import { Setting, SettingGroup, Platform, requestUrl, setIcon } from 'obsidian';
import { showConfirmDialog } from '../../ui/modals/ConfirmDialog';
import { BaseBuilder } from './BaseBuilder';
import type { BuilderConfig, SyncConfiguration } from '../types';

import { FeishuOAuth } from '../../data-layer/sources/api/providers/feishu/FeishuOAuth';
import { FeishuHttpClient } from '../../data-layer/sources/api/providers/feishu/FeishuHttpClient';
import { FeishuUserApi } from '../../data-layer/sources/api/providers/feishu/FeishuUserApi';
import { FeishuTaskApi } from '../../data-layer/sources/api/providers/feishu/FeishuTaskApi';
import type { FeishuTaskList } from '../../data-layer/sources/api/providers/feishu/FeishuTypes';
import { FeishuProvider, ConfigUpdateData } from '../../data-layer/sources/api/providers/FeishuProvider';
import { syncConfirmation, TEST_SYNC_LIMIT } from '../../data-layer/feishu-sync/syncOptions';
import { createFeishuSyncService } from '../../data-layer/feishu-sync/syncService';
import { Logger } from '../../utils/logger';
import { FileSuggest } from '../components';
import { PushFilterConfig, DEFAULT_PUSH_FILTER } from '../../utils/taskFilter';
import { showSyncResultModal } from '../../ui/modals/SyncResultDialog';
import { syncFeishuTasks } from '../../commands/feishuCommands';
import { BLOCKS, bem, SettingsClasses, SyncHintClasses, SyncTasklistClasses } from '../../utils/bem';
import { i18n } from '../../i18n/i18n';

/**
 * Sync settings builder
 * Provides Feishu task sync configuration UI
 */
export class SyncSettingsBuilder extends BaseBuilder {
	// Temporary storage for pending authorization code
	private pendingAuthCode: string = '';

	constructor(config: BuilderConfig) {
		super(config);
	}

	private runAsync(action: () => Promise<void>): void {
		try {
			const pending = action();
			void pending.catch(error => {
				Logger.error('SyncSettingsBuilder', 'Settings action failed', error);
			});
		} catch (error) {
			Logger.error('SyncSettingsBuilder', 'Settings action failed', error);
		}
	}

	render(): void {
		addSettingSwitch(this.containerEl,
			this.createSetting(i18n.t('settings.sync.masterName'), i18n.t('settings.sync.masterDescription')),
			!!this.plugin.settings.taskSyncEnabled, enabled => {
				this.runAsync(() => this.plugin.setTaskSyncEnabled(enabled));
				this.onRefreshSettings?.();
			});
		if (!this.plugin.settings.taskSyncEnabled) return;

		const syncConfig = this.getSyncConfiguration();

		// ===== Disclaimer Banner =====
		this.renderSyncWarningBanner();

		// ===== Group 1: Feishu Task Sync =====
		this.createSettingGroup(i18n.t('settings.sync.groupTitle'), (group) => {
			const container = this.containerEl;
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// Feishu account connection
			this.renderFeishuSettings(group, syncConfig);

			// Fetch task lists button
			addSetting(setting => {
				setting.setName(i18n.t('settings.sync.taskList.name'))
					.setDesc(i18n.t('settings.sync.taskList.description'))
					.addButton(button => button
						.setButtonText(i18n.t('settings.sync.taskList.buttonText'))
						.onClick(() => {
							this.runAsync(async () => {
								await this.fetchFeishuTaskLists();
							});
						}))
			});

			// Task list hints and cards
			this.renderTasklistCards(container, syncConfig);
		});

		// ===== Push Filter =====
		this.renderPushFilter();

		// ===== Group 2: Sync Config =====
		this.createSettingGroup(i18n.t('settings.sync.syncConfigGroupTitle'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// Feishu sync target file
			addSetting(setting => {
				setting.setName(i18n.t('settings.sync.targetFile.name'))
					.setDesc(i18n.t('settings.sync.targetFile.description'))
					.addSearch(cb => {
						new FileSuggest(this.plugin.app, cb.inputEl);
						// 搜索输入框默认 intrinsic 宽度过窄，长路径展示不全
						cb.inputEl.addClass(SettingsClasses.elements.syncTargetInput);
						cb.setPlaceholder('gantt-calendar-feishu-sync.md')
							.setValue(syncConfig.feishuSyncTargetFile || 'gantt-calendar-feishu-sync.md')
							.onChange((value: string) => {
								this.runAsync(async () => {
									this.updateSyncConfig({ feishuSyncTargetFile: value || 'gantt-calendar-feishu-sync.md' });
									await this.saveAndRefreshViews();
								});
							});
					})
			});

			// Sync direction
			addSetting(setting =>
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.sync.direction.name'))
					.setDesc(i18n.t('settings.sync.direction.description')), drop => drop
						.addOptions({
							'bidirectional': i18n.t('settings.sync.direction.options.bidirectional'),
							'import-only': i18n.t('settings.sync.direction.options.importOnly'),
							'export-only': i18n.t('settings.sync.direction.options.exportOnly')
						})
						.setValue(syncConfig.syncDirection)
						.onChange((value) => {
							this.runAsync(async () => {
								this.updateSyncConfig({ syncDirection: value as 'bidirectional' | 'import-only' | 'export-only' });
								await this.saveAndRefreshViews();
							});
						}))
			);

			// Conflict resolution
			addSetting(setting =>
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.sync.conflictResolution.name'))
					.setDesc(i18n.t('settings.sync.conflictResolution.description')), drop => drop
						.addOptions({
							'local-win': i18n.t('settings.sync.conflictResolution.options.localWin'),
							'remote-win': i18n.t('settings.sync.conflictResolution.options.remoteWin'),
							'newest-win': i18n.t('settings.sync.conflictResolution.options.newestWin'),
						})
						.setValue(syncConfig.conflictResolution)
						.onChange((value) => {
							this.runAsync(async () => {
								this.updateSyncConfig({ conflictResolution: value as 'local-win' | 'remote-win' | 'newest-win' });
								await this.saveAndRefreshViews();
							});
						}))
			);

			// Auto sync interval
			addSetting(setting =>
				addSettingRange(this.containerEl, setting.setName(i18n.t('settings.sync.autoSyncInterval.name'))
					.setDesc(i18n.t('settings.sync.autoSyncInterval.description')),
						0, 120, 5, syncConfig.syncInterval, (value: number) => {
							this.runAsync(async () => {
								this.updateSyncConfig({ syncInterval: value });
								await this.saveAndRefreshViews();
							});
						})
			);

			// Action buttons
			addSetting(setting => {
				setting.setName(i18n.t('settings.sync.manualSync.name'))
					.setDesc(i18n.t('settings.sync.manualSync.description'))
					.addButton(button => button
						.setButtonText(i18n.t('settings.sync.syncNow.button'))
						.setClass('mod-cta')
						.setDisabled(!syncConfig.api?.tasklistGuid)
						.onClick(() => {
							this.runAsync(async () => {
								const confirmed = await showConfirmDialog(
									this.plugin.app,
									i18n.t('settings.sync.syncNow.confirmTitle'),
									syncConfirmation(this.getSyncConfiguration().syncDirection, false),
									{ ownerDocument: this.containerEl.ownerDocument, confirmText: i18n.t('settings.sync.syncNow.confirmText'), cancelText: i18n.t('settings.sync.syncNow.cancelText') }
								);
								if (!confirmed) return;
								await this.runManualSync();
							});
						}))
					.addButton(button => button
						.setButtonText(i18n.t('settings.sync.testSync.button'))
						.setTooltip(i18n.t('settings.sync.testSync.tooltip'))
						.setDisabled(!syncConfig.api?.tasklistGuid)
						.onClick(() => {
							this.runAsync(async () => {
								const confirmed = await showConfirmDialog(
									this.plugin.app,
									i18n.t('settings.sync.testSync.confirmTitle'),
									syncConfirmation(this.getSyncConfiguration().syncDirection, true),
									{ ownerDocument: this.containerEl.ownerDocument, confirmText: i18n.t('settings.sync.testSync.confirmText'), cancelText: i18n.t('settings.sync.syncNow.cancelText') }
								);
								if (!confirmed) return;
								await this.runTestSync();
							});
						}))
			});
		});
	}

	// ==================== Disclaimer Banner ====================

	private renderSyncWarningBanner(): void {
		const banner = this.containerEl.createDiv(bem(BLOCKS.SETTINGS_SYNC_WARNING));

		const iconWrap = banner.createDiv(bem(BLOCKS.SETTINGS_SYNC_WARNING, 'icon'));
		setIcon(iconWrap, 'alert-triangle');

		const body = banner.createDiv(bem(BLOCKS.SETTINGS_SYNC_WARNING, 'body'));

		const title = body.createDiv(bem(BLOCKS.SETTINGS_SYNC_WARNING, 'title'));
		title.setText(i18n.t('settings.sync.disclaimer.title'));

		const desc = body.createDiv(bem(BLOCKS.SETTINGS_SYNC_WARNING, 'desc'));
		const line1 = desc.createDiv();
		line1.setText(i18n.t('settings.sync.disclaimer.warning'));

		const line2 = desc.createDiv();
		const strong = line2.createEl('strong');
		strong.setText(i18n.t('settings.sync.disclaimer.backupReminder'));
	}

	// ==================== Task List Cards ====================

	/**
	 * Render task list cards (within group)
	 */
	private renderTasklistCards(container: HTMLElement, syncConfig: SyncConfiguration): void {
		const taskLists = syncConfig.api?.taskLists as FeishuTaskList[] || [];
		const selectedGuid = syncConfig.api?.tasklistGuid || '';

		// Hint when no lists fetched
		if (taskLists.length === 0) {
			const hintEl = container.createDiv(SyncHintClasses.block);
			hintEl.setText(i18n.t('settings.sync.statusHint.fetchFirst'));
			return;
		}

		// Selection status hint
		if (!selectedGuid) {
			const hintEl = container.createDiv(`${SyncHintClasses.block} ${SyncHintClasses.modifiers.warning}`);
			hintEl.setText(i18n.t('settings.sync.statusHint.notSelected'));
		} else {
			const selectedList = taskLists.find((tl: FeishuTaskList) => tl.guid === selectedGuid);
			const hintEl = container.createDiv(`${SyncHintClasses.block} ${SyncHintClasses.modifiers.success}`);
			const listName = selectedList?.name || selectedGuid;
			hintEl.setText(i18n.t('settings.sync.statusHint.selected', { name: listName }));
			const nameSpan = hintEl.createSpan(SyncHintClasses.elements.listName);
			nameSpan.setText(listName);
			// nameSpan removed; text merged into withSelection line above
		}

		// Task list cards
		const taskListEl = container.createDiv(SyncTasklistClasses.block);

		const headerEl = taskListEl.createDiv(SyncTasklistClasses.elements.header);
		headerEl.textContent = i18n.t('settings.sync.statusHint.listTitle', { count: taskLists.length });

		const listEl = taskListEl.createDiv(SyncTasklistClasses.elements.grid);

		taskLists.forEach((tl) => {
			const isSelected = tl.guid === selectedGuid;
			const itemEl = listEl.createDiv(SyncTasklistClasses.elements.card);
			if (isSelected) {
				itemEl.addClass(SyncTasklistClasses.elements.cardSelected);
			}

			// Title
			const titleDiv = itemEl.createDiv(SyncTasklistClasses.elements.cardName);
			titleDiv.setText((isSelected ? '✓ ' : '') + tl.name);

			// GUID
			const idDiv = itemEl.createDiv(SyncTasklistClasses.elements.cardGuid);
			idDiv.setText(tl.guid);

			// Creator
			if (tl.creator) {
				const creatorDiv = itemEl.createDiv(SyncTasklistClasses.elements.cardMeta);
				creatorDiv.setText(i18n.t('settings.sync.taskListCards.creator', { id: tl.creator.id }));
			}

			// Members
			if (tl.members && tl.members.length > 0) {
				const memberDiv = itemEl.createDiv(SyncTasklistClasses.elements.cardMeta);
				memberDiv.setText(i18n.t('settings.sync.taskListCards.members', { count: tl.members.length }));
			}

			// Button row
			const btnRow = itemEl.createDiv(SyncTasklistClasses.elements.cardActions);

			// Select / Deselect button
			const selectBtn = btnRow.createEl('button');
			if (isSelected) {
				selectBtn.textContent = i18n.t('settings.sync.taskListCards.deselect');
				selectBtn.onclick = () => {
					this.runAsync(async () => {
						if (!syncConfig.api) syncConfig.api = {} as NonNullable<SyncConfiguration['api']>;
						syncConfig.api.tasklistGuid = '';
						await this.saveAndRefreshAll();
						notifyTask(i18n.t('settings.sync.taskListCards.deselectNotice'));
					});
				};
			} else {
				selectBtn.textContent = i18n.t('settings.sync.taskListCards.select');
				selectBtn.onclick = () => {
					this.runAsync(async () => {
						const switching = !!selectedGuid;
						if (switching) {
								const confirmed = await showConfirmDialog(
									this.plugin.app,
									i18n.t('settings.sync.taskListCards.switchConfirmTitle'),
									i18n.t('settings.sync.taskListCards.switchConfirmMessage', { name: tl.name }),
									{ ownerDocument: this.containerEl.ownerDocument, confirmText: i18n.t('settings.sync.taskListCards.switchConfirmButton'), cancelText: i18n.t('settings.sync.syncNow.cancelText') }
								);
							if (!confirmed) return;
						}
						if (!syncConfig.api) syncConfig.api = {} as NonNullable<SyncConfiguration['api']>;
						syncConfig.api.tasklistGuid = tl.guid;
						await this.saveAndRefreshAll();
						const msg = i18n.t('settings.sync.taskListCards.switchNotice', { name: tl.name });
						const suffix = switching ? i18n.t('settings.sync.taskListCards.switchNoticeFullSync') : '';
						notifyTask(msg + suffix);
					});
				};
			}

			// Test write
			const testBtn = btnRow.createEl('button');
			testBtn.textContent = i18n.t('settings.sync.taskListCards.testWrite');
			testBtn.title = i18n.t('settings.sync.taskListCards.testWriteTitle');
			testBtn.onclick = () => {
				this.runAsync(async () => {
					await this.testSyncToTasklist(tl.guid, tl.name);
				});
			};

			// Clear tasks
			const clearBtn = btnRow.createEl('button');
			clearBtn.textContent = i18n.t('settings.sync.taskListCards.clearTasks');
			clearBtn.title = i18n.t('settings.sync.taskListCards.clearTasksTitle');
			clearBtn.className = 'mod-warning';
			bindSettingControls(btnRow);
			clearBtn.onclick = () => {
				this.runAsync(async () => {
					const confirmed = await showConfirmDialog(
						this.plugin.app,
						i18n.t('settings.sync.taskListCards.clearConfirmTitle'),
						i18n.t('settings.sync.taskListCards.clearConfirmMessage', { name: tl.name }),
						{ ownerDocument: this.containerEl.ownerDocument, confirmText: i18n.t('settings.sync.taskListCards.clearConfirmButton'), cancelText: i18n.t('settings.sync.syncNow.cancelText'), isDestructive: true }
					);
					if (!confirmed) return;
					await this.clearFeishuTasklistTasks(tl.guid, tl.name);
				});
			};
		});
	}

	// ==================== Feishu Account Settings ====================

	private renderFeishuSettings(group: SettingGroup, syncConfig: SyncConfiguration): void {
		const addSetting = (cb: (setting: Setting) => void) => {
			group.addSetting(cb);
		};

		const isConnected = !!(syncConfig.api?.accessToken);

		// Connection status + authorize button
		addSetting(setting => {
			setting.setName(i18n.t('settings.sync.account.name'))
				.setDesc(isConnected ? i18n.t('settings.sync.account.connected') : i18n.t('settings.sync.account.disconnected'))
				.addButton(button => button
					.setButtonText(isConnected ? i18n.t('settings.sync.account.reconnect') : i18n.t('settings.sync.account.connect'))
					.setClass('mod-cta')
					.onClick(() => {
						this.initiateFeishuOAuth(syncConfig);
					}))
		});

		// App ID
		addSetting(setting => {
			setting.setName('App ID')
				.setDesc(i18n.t('settings.sync.oauth.appId.description'))
			.addText(text => text
				.setPlaceholder('Your app ID')
				.setValue(syncConfig.api?.clientId || syncConfig.api?.appId || '')
					.onChange((value: string) => {
						this.runAsync(async () => {
							this.updateSyncConfig({
								api: { ...syncConfig.api, clientId: value, appId: value }
							});
							await this.saveAndRefreshViews();
						});
					}))
		});

		// App Secret
		addSetting(setting => {
			setting.setName('App secret')
				.setDesc(i18n.t('settings.sync.oauth.appSecret.description'))
			.addText(text => text
				.setPlaceholder('Your app secret')
				.setValue(syncConfig.api?.clientSecret || syncConfig.api?.appSecret || '')
					.onChange((value: string) => {
						this.runAsync(async () => {
							this.updateSyncConfig({
								api: { ...syncConfig.api, clientSecret: value, appSecret: value }
							});
							await this.saveAndRefreshViews();
						});
					}))
				.then(setting => {
					const inputEl = setting.controlEl.querySelector('input');
					if (inputEl) {
						inputEl.type = 'password';
					}
				})
		});

		// Redirect URL
		addSetting(setting => {
			setting.setName(i18n.t('settings.sync.oauth.redirectUri.label'))
				.setDesc(i18n.t('settings.sync.oauth.redirectUri.description'))
			.addText(text => text
				.setPlaceholder('Enter redirect URL')
				.setValue(syncConfig.api?.redirectUri || FeishuOAuth.getDefaultRedirectUri())
					.onChange((value: string) => {
						this.runAsync(async () => {
							this.updateSyncConfig({
								api: { ...syncConfig.api, redirectUri: value }
							});
							await this.saveAndRefreshViews();
						});
					}))
		});

		// Authorization code input
		addSetting(setting => {
			setting.setName(i18n.t('settings.sync.oauth.authCode.label'))
				.setDesc(i18n.t('settings.sync.oauth.authCode.description'))
				.addText(text => text
					.setPlaceholder(i18n.t('settings.sync.oauth.authCode.placeholder'))
					.onChange((value: string) => {
						this.pendingAuthCode = value.trim();
					}))
				.addButton(button => button
					.setButtonText(i18n.t('settings.sync.oauth.getToken'))
					.setClass('mod-cta')
					.onClick(() => {
						this.runAsync(async () => {
							if (!this.pendingAuthCode || this.pendingAuthCode.length < 10) {
								notifyTask(i18n.t('settings.sync.oauth.invalidCodeNotice'));
								return;
							}
							await this.exchangeFeishuAuthCode(syncConfig, this.pendingAuthCode);
							this.pendingAuthCode = '';
							const nameEl = setting.nameEl;
							const inputEl = nameEl?.parentElement?.querySelector('input');
							if (inputEl) {
								inputEl.value = '';
							}
						});
					}))
		});

		// Authorized info
		if (isConnected && syncConfig.api?.accessToken) {
			if (syncConfig.api?.userName || syncConfig.api?.userId) {
				addSetting(setting => {
					setting.setName(i18n.t('settings.sync.oauth.authorizedUser.label'))
						.setDesc(syncConfig.api?.userName ? `${syncConfig.api?.userName} (${syncConfig.api?.userId || 'Unknown'})` : syncConfig.api?.userId || 'Unknown')
						.addExtraButton(button => button
							.setIcon('user')
							.setTooltip(i18n.t('settings.sync.oauth.testConnectionTooltip'))
							.onClick(() => this.runAsync(() => this.testFeishuConnection(syncConfig))))
				});
			}

			// Access Token (partially hidden)
			addSetting(setting => {
				setting.setName('Access token')
					.setDesc(i18n.t('settings.sync.oauth.accessToken.description'))
					.addText(text => text
						.setValue(this.maskToken(syncConfig.api?.accessToken ?? ''))
						.setDisabled(true))
					.addExtraButton(button => button
						.setIcon('copy')
						.setTooltip(i18n.t('settings.sync.oauth.copyTokenTooltip'))
						.onClick(() => {
							this.runAsync(() => navigator.clipboard.writeText(syncConfig.api?.accessToken ?? ''));
							notifyTask(i18n.t('settings.sync.oauth.copiedNotice'));
						}))
			});

			// Token expiration
			if (syncConfig.api?.tokenExpireAt) {
				const expireTime = new Date(syncConfig.api?.tokenExpireAt ?? 0);
				const isExpired = Date.now() > (syncConfig.api?.tokenExpireAt ?? 0);
				const remainingText = FeishuOAuth.formatExpireTime(syncConfig.api?.tokenExpireAt ?? 0);

				addSetting(setting => {
					setting.setName(i18n.t('settings.sync.oauth.tokenStatus.label'))
						.setDesc(isExpired ? i18n.t('settings.sync.oauth.tokenStatus.expired') : i18n.t('settings.sync.oauth.tokenStatus.expiresAt', { time: expireTime.toLocaleString(), remaining: remainingText }))
						.addExtraButton(button => button
							.setIcon(isExpired ? 'alert-triangle' : 'check-circle')
							.setTooltip(isExpired ? i18n.t('settings.sync.oauth.tokenStatus.expiredTooltip') : i18n.t('settings.sync.oauth.tokenStatus.validTooltip')))
						.addButton(btn => btn
							.setButtonText(i18n.t('settings.sync.oauth.refresh'))
							.setTooltip(isExpired ? i18n.t('settings.sync.oauth.reauthorize') : i18n.t('settings.sync.oauth.tryRefreshToken'))
							.onClick(() => {
								if (isExpired) {
									this.initiateFeishuOAuth(syncConfig);
								} else {
									this.runAsync(() => this.refreshFeishuToken(syncConfig));
								}
							}))
				});
			}
		}

		
			// Refresh token status
			if (syncConfig.api?.refreshToken) {
				addSetting(setting => {
					const hasExpireAt = !!syncConfig.api?.refreshTokenExpireAt;
					const isExpired = hasExpireAt && Date.now() > (syncConfig.api?.refreshTokenExpireAt ?? 0);
					const desc = hasExpireAt
						? (isExpired
							? i18n.t('settings.sync.oauth.refreshTokenStatus.expired')
							: i18n.t('settings.sync.oauth.refreshTokenStatus.valid', { time: new Date(syncConfig.api?.refreshTokenExpireAt ?? 0).toLocaleString(), remaining: FeishuOAuth.formatExpireTime(syncConfig.api?.refreshTokenExpireAt ?? 0) }))
						: i18n.t('settings.sync.oauth.refreshTokenStatus.unknown');
					setting.setName(i18n.t('settings.sync.oauth.refreshTokenStatus.label'))
						.setDesc(desc)
						.addExtraButton(button => button
							.setIcon(isExpired ? 'alert-triangle' : (hasExpireAt ? 'check-circle' : 'info'))
							.setTooltip(isExpired ? i18n.t('settings.sync.oauth.tokenStatus.expiredTooltip') : (hasExpireAt ? i18n.t('settings.sync.oauth.tokenStatus.validTooltip') : i18n.t('settings.sync.oauth.refreshTokenStatus.unknownTooltip'))));
				});
			}
			// Revoke authorization
		if (isConnected) {
			addSetting(setting => {
				setting.setName(i18n.t('settings.sync.oauth.resetAuth.label'))
					.setDesc(i18n.t('settings.sync.oauth.resetAuth.description'))
					.addButton(button => button
						.setButtonText(i18n.t('settings.sync.oauth.resetAuth.button'))
						.setDestructive()
						.onClick(() => {
							this.runAsync(async () => {
								this.updateSyncConfig({
									api: {
										...syncConfig.api,
										accessToken: undefined,
										refreshToken: undefined,
										tokenExpireAt: undefined,
										userId: undefined,
										userName: undefined,
									}
								});
								await this.saveAndRefreshViews();
								await this.saveAndRefreshAll();
								notifyTask(i18n.t('settings.sync.oauth.resetAuth.notice'));
							});
						}))
			});
		}
	}

	// ==================== OAuth Flow ====================

	private initiateFeishuOAuth(_syncConfig: SyncConfiguration): void {
		const currentSyncConfig = this.getSyncConfiguration();
		const apiConfig = currentSyncConfig.api;
		const clientId = apiConfig?.clientId || apiConfig?.appId;

		if (!clientId) {
			notifyTask(i18n.t('settings.sync.oauth.pleaseConfigureAppId'));
			return;
		}

		// 移动端 webview 中 window.open 授权页不可靠且无 obsidian:// 回调，OAuth 仅桌面端可用
		if (Platform.isMobile) {
			notifyTask(i18n.t('settings.sync.oauth.desktopOnly'));
			return;
		}

		const authUrl = FeishuOAuth.getAuthUrl({
			clientId: clientId,
			clientSecret: apiConfig?.clientSecret || apiConfig?.appSecret || '',
			redirectUri: apiConfig?.redirectUri || FeishuOAuth.getDefaultRedirectUri(),
		});

		window.open(authUrl, '_blank');
		notifyTask(i18n.t('settings.sync.oauth.completeAuthInBrowser'));
	}

	private async exchangeFeishuAuthCode(_syncConfig: SyncConfiguration, code: string): Promise<void> {
		try {
			notifyTask(i18n.t('settings.sync.oauth.exchangingCode'));

			const currentSyncConfig = this.getSyncConfiguration();
			const apiConfig = currentSyncConfig.api;

			const clientId = apiConfig?.clientId || apiConfig?.appId || '';
			const clientSecret = apiConfig?.clientSecret || apiConfig?.appSecret || '';

			if (!clientId) {
				notifyTask(i18n.t('settings.sync.oauth.pleaseConfigureAppIdAndSecret'));
				return;
			}

			const requestFetch = FeishuHttpClient.createRequestFetch(requestUrl);
			const tokenResponse = await FeishuOAuth.exchangeCodeForToken({
				clientId,
				clientSecret,
			}, code, requestFetch);

			if (!tokenResponse.access_token) {
				throw new Error(i18n.t('settings.sync.oauth.apiMissingAccessToken'));
			}

			const expiresIn = tokenResponse.expires_in || 7200;
			const tokenExpireAt = Date.now() + expiresIn * 1000;

			const updateData: Record<string, unknown> = {
				...apiConfig,
				accessToken: tokenResponse.access_token,
				refreshToken: tokenResponse.refresh_token,
				tokenExpireAt: tokenExpireAt,
				refreshTokenExpireAt: tokenResponse.refresh_token_expires_in
					? Date.now() + tokenResponse.refresh_token_expires_in * 1000
					: undefined,
			};

			try {
				const userInfo = await FeishuUserApi.getUserInfo(tokenResponse.access_token, requestFetch);
				if (userInfo) {
					updateData.userId = userInfo.userId;
					updateData.userOpenId = userInfo.openId;
					updateData.userName = userInfo.name;
				}
			} catch (e) {
				Logger.warn('SyncSettingsBuilder', i18n.t('settings.sync.notices.getUserInfoFailed'), e);
			}

			this.updateSyncConfig({ api: updateData });
			await this.saveAndRefreshViews();
			notifyTask(i18n.t('settings.sync.oauth.authSuccess'));
			await this.saveAndRefreshAll();
		} catch (error) {
			const errorMsg = error instanceof Error ? error.message : String(error);
			Logger.error('SyncSettingsBuilder', 'Authorization failed', error);
			if (errorMsg.includes('invalid_grant') || errorMsg.includes('expired') || errorMsg.includes('过期') || errorMsg.includes('invalid_grant')) {
				notifyTask(i18n.t('settings.sync.oauth.codeExpired'), 8000);
			} else {
				notifyTask(i18n.t('settings.sync.oauth.authFailed', { error: errorMsg }), 8000);
			}
		}
	}

	private async refreshFeishuToken(_syncConfig: SyncConfiguration): Promise<void> {
		try {
			notifyTask(i18n.t('settings.sync.oauth.tokenRefreshing'));

			const currentSyncConfig = this.getSyncConfiguration();
			const apiConfig = currentSyncConfig.api;

			const clientId = apiConfig?.clientId || apiConfig?.appId || '';
			const clientSecret = apiConfig?.clientSecret || apiConfig?.appSecret || '';
			const refreshToken = apiConfig?.refreshToken;

			if (!clientId) {
				notifyTask(i18n.t('settings.sync.oauth.pleaseConfigureAppId'));
				return;
			}

			if (!refreshToken) {
				notifyTask(i18n.t('settings.sync.oauth.noRefreshToken'));
				return;
			}

			const requestFetch = FeishuHttpClient.createRequestFetch(requestUrl);
			const tokenResponse = await FeishuOAuth.refreshAccessToken({
				clientId,
				clientSecret,
				refreshToken,
			}, requestFetch);

			if (!tokenResponse.access_token) {
				throw new Error(i18n.t('settings.sync.oauth.apiMissingAccessToken'));
			}

			const expiresIn = tokenResponse.expires_in || 7200;
			const tokenExpireAt = Date.now() + expiresIn * 1000;

			this.updateSyncConfig({
				api: {
					...apiConfig,
					accessToken: tokenResponse.access_token,
					refreshToken: tokenResponse.refresh_token || refreshToken,
					tokenExpireAt: tokenExpireAt,
					refreshTokenExpireAt: tokenResponse.refresh_token_expires_in
						? Date.now() + tokenResponse.refresh_token_expires_in * 1000
						: apiConfig.refreshTokenExpireAt,
				}
			});

			await this.saveAndRefreshViews();
			notifyTask(i18n.t('settings.sync.oauth.tokenRefreshSuccess'));
			await this.saveAndRefreshAll();
		} catch (error) {
			const errorMsg = error instanceof Error ? error.message : String(error);
			notifyTask(i18n.t('settings.sync.oauth.tokenRefreshFailed', { error: errorMsg }));
		}
	}

	private maskToken(token: string): string {
		if (!token || token.length < 20) {
			return token;
		}
		const prefix = token.substring(0, 8);
		const suffix = token.substring(token.length - 4);
		const maskedLength = Math.min(token.length - 12, 20);
		return `${prefix}${'*'.repeat(maskedLength)}${suffix}`;
	}

	// ==================== Connection Test ====================

	private async testFeishuConnection(syncConfig: SyncConfiguration): Promise<void> {
		const apiConfig = syncConfig.api;

		if (!apiConfig?.accessToken) {
			notifyTask(i18n.t('settings.sync.connectionTest.unauthorized'));
			return;
		}

		const isExpired = apiConfig.tokenExpireAt && Date.now() > apiConfig.tokenExpireAt;
		const expireInfo = apiConfig.tokenExpireAt
			? FeishuOAuth.formatExpireTime(apiConfig.tokenExpireAt)
			: i18n.t('settings.sync.connectionTest.expireUnknown');

		notifyTask(i18n.t('settings.sync.connectionTest.testing'));

		try {
			const requestFetch = FeishuHttpClient.createRequestFetch(requestUrl);
			const userInfo = await FeishuUserApi.getUserInfo(apiConfig.accessToken, requestFetch);

			const parts: string[] = [];
			parts.push(i18n.t('settings.sync.connectionTest.success'));
			parts.push('');
			parts.push(i18n.t('settings.sync.connectionTest.userInfo'));
			parts.push(i18n.t('settings.sync.connectionTest.userName', { name: userInfo.name }));
			if (userInfo.enName) parts.push(i18n.t('settings.sync.connectionTest.userEnName', { enName: userInfo.enName }));
			parts.push(i18n.t('settings.sync.connectionTest.userId', { userId: userInfo.userId }));
			parts.push(`  OpenID: ${userInfo.openId}`);
			if (userInfo.email) if (userInfo.email) parts.push(i18n.t('settings.sync.connectionTest.email', { email: userInfo.email }));

			parts.push('');
			parts.push(i18n.t('settings.sync.connectionTest.tokenInfo'));
			parts.push(i18n.t('settings.sync.connectionTest.expireTime', { time: new Date(apiConfig.tokenExpireAt ?? 0).toLocaleString() }));
			parts.push(isExpired ? i18n.t('settings.sync.connectionTest.tokenExpired') : i18n.t('settings.sync.connectionTest.tokenExpiredStatus', { status: i18n.t('settings.sync.oauth.tokenStatus.expiresAt', { time: new Date(apiConfig.tokenExpireAt ?? 0).toLocaleString(), remaining: expireInfo }) }));

			parts.push('');
			const taskListCount = syncConfig.api?.taskLists?.length || 0;
			parts.push(i18n.t('settings.sync.connectionTest.authorizedLists', { count: taskListCount }));
			if (syncConfig.api?.tasklistGuid) {
				const selectedList = syncConfig.api?.taskLists?.find((tl: FeishuTaskList) => tl.guid === syncConfig.api?.tasklistGuid);
				if (selectedList) {
					parts.push(i18n.t('settings.sync.connectionTest.currentList', { name: selectedList.name }));
				}
			}

			notifyTask(parts.join('\n'), 10000);
		} catch (error) {
			const errorMsg = error instanceof Error ? error.message : String(error);

			const parts: string[] = [];
			parts.push(i18n.t('settings.sync.connectionTest.failed'));
			parts.push('');
			parts.push(i18n.t('settings.sync.connectionTest.errorInfo', { error: errorMsg }));

			const codeMatch = errorMsg.match(/Error code[：:]\s*(\d+)/i) || errorMsg.match(/错误码[：:]\s*(\d+)/) || errorMsg.match(/code[：:]\s*(\d+)/i);
			if (codeMatch) {
				parts.push(i18n.t('settings.sync.connectionTest.errorCode', { code: codeMatch[1] }));
			}

			parts.push('');
			parts.push(i18n.t('settings.sync.connectionTest.tokenInfo'));
			if (apiConfig.tokenExpireAt) {
				parts.push(i18n.t('settings.sync.connectionTest.expireTime', { time: new Date(apiConfig.tokenExpireAt ?? 0).toLocaleString() }));
			}
			const tokenStatusText = isExpired ? i18n.t('settings.sync.oauth.tokenStatus.expired') : i18n.t('settings.sync.oauth.tokenStatus.expiresAt', { time: new Date(apiConfig.tokenExpireAt ?? 0).toLocaleString(), remaining: expireInfo });
			parts.push(i18n.t('settings.sync.connectionTest.tokenExpiredStatus', { status: tokenStatusText }));

			if (errorMsg.includes('401')) {
				parts.push('');
				parts.push(i18n.t('settings.sync.connectionTest.possible401'));
				parts.push(i18n.t('settings.sync.connectionTest.possible401'));
			} else if (errorMsg.includes('403')) {
				parts.push('');
				parts.push(i18n.t('settings.sync.connectionTest.possible403'));
				parts.push(i18n.t('settings.sync.connectionTest.possible403'));
			} else if (errorMsg.includes('network') || errorMsg.includes('fetch')) {
				parts.push('');
				parts.push(i18n.t('settings.sync.connectionTest.possibleNetwork'));
				parts.push(i18n.t('settings.sync.connectionTest.possibleNetwork'));
			}

			notifyTask(parts.join('\n'), 12000);
			Logger.error('SyncSettingsBuilder', 'Connection test failed', error);
		}
	}



	// ==================== Push Filter ====================

	/**
	 * Render push filter settings
	 * Provides combined filters across status, tags, priority, and path dimensions
	 */
	private renderPushFilter(): void {
		const syncConfig = this.getSyncConfiguration();
		const pushFilter: PushFilterConfig = syncConfig.pushFilter || DEFAULT_PUSH_FILTER;

		this.createSettingGroup(i18n.t('settings.sync.groupTitles.pushFilter'), (group) => {
			const addSetting = (cb: (setting: Setting) => void) => {
				group.addSetting(cb);
			};

			// Enable toggle
			addSetting(setting =>
				addSettingSwitch(this.containerEl, setting.setName(i18n.t('settings.sync.pushFilter.enabled.name'))
					.setDesc(i18n.t('settings.sync.pushFilter.enabled.description')),
						pushFilter.enabled, (value: boolean) => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) {
									syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								}
								syncConfig.pushFilter.enabled = value;
								await this.saveAndRefreshViews();
							});
						})
			);

			// Completion status filter
			addSetting(setting =>
				addSettingChoice(this.containerEl, setting.setName(i18n.t('settings.sync.pushFilter.completionStatus.name'))
					.setDesc(i18n.t('settings.sync.pushFilter.completionStatus.description')), drop => drop
						.addOptions({
							'all': i18n.t('settings.sync.pushFilter.completionStatus.options.all'),
							'incomplete-only': i18n.t('settings.sync.pushFilter.completionStatus.options.incompleteOnly'),
						})
						.setValue(pushFilter.completionStatus || 'all')
						.onChange((value: string) => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) {
									syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								}
								syncConfig.pushFilter.completionStatus = value as 'all' | 'incomplete-only';
								await this.saveAndRefreshViews();
							});
						}))
			);

			// Date filter
			addSetting(setting => {
				const dateSetting = setting.setName(i18n.t('settings.sync.pushFilter.dateFilter.name'))
					.setDesc(i18n.t('settings.sync.pushFilter.dateFilter.description'));
				const setDay = addSettingDay(this.containerEl, dateSetting, pushFilter.sinceDate || '', value => {
					this.runAsync(async () => {
						if (!syncConfig.pushFilter) syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
						syncConfig.pushFilter.sinceDate = value;
						updateActiveBtn();
						await this.plugin.saveSettings();
					});
				});
				const quickBtns: HTMLButtonElement[] = [];
				const updateActiveBtn = (activeEl?: HTMLButtonElement | null) => {
					for (const b of quickBtns) {
						if (activeEl && b === activeEl) {
							b.classList.add('mod-cta');
						} else {
							b.classList.remove('mod-cta');
						}
					}
				};
				dateSetting
					.addButton(btn => {
						btn.setButtonText(i18n.t('settings.sync.pushFilter.dateFilter.all'));
						quickBtns.push(btn.buttonEl);
						btn.onClick(() => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								syncConfig.pushFilter.sinceDate = '';
								setDay(syncConfig.pushFilter.sinceDate);
								updateActiveBtn(btn.buttonEl);
								await this.plugin.saveSettings();
							});
						});
					})
					.addButton(btn => {
						btn.setButtonText(i18n.t('settings.sync.pushFilter.dateFilter.lastWeek'));
						quickBtns.push(btn.buttonEl);
						btn.onClick(() => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								const d = new Date(); d.setDate(d.getDate() - 7);
								syncConfig.pushFilter.sinceDate = d.toISOString().slice(0, 10);
								setDay(syncConfig.pushFilter.sinceDate);
								updateActiveBtn(btn.buttonEl);
								await this.plugin.saveSettings();
							});
						});
					})
					.addButton(btn => {
						btn.setButtonText(i18n.t('settings.sync.pushFilter.dateFilter.lastMonth'));
						quickBtns.push(btn.buttonEl);
						btn.onClick(() => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								const d = new Date(); d.setDate(d.getDate() - 30);
								syncConfig.pushFilter.sinceDate = d.toISOString().slice(0, 10);
								setDay(syncConfig.pushFilter.sinceDate);
								updateActiveBtn(btn.buttonEl);
								await this.plugin.saveSettings();
							});
						});
					})
					.addButton(btn => {
						btn.setButtonText(i18n.t('settings.sync.pushFilter.dateFilter.last3Months'));
						quickBtns.push(btn.buttonEl);
						btn.onClick(() => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								const d = new Date(); d.setDate(d.getDate() - 90);
								syncConfig.pushFilter.sinceDate = d.toISOString().slice(0, 10);
								setDay(syncConfig.pushFilter.sinceDate);
								updateActiveBtn(btn.buttonEl);
								await this.plugin.saveSettings();
							});
						});
					})
					.addButton(btn => {
						btn.setButtonText(i18n.t('settings.sync.pushFilter.dateFilter.last6Months'));
						quickBtns.push(btn.buttonEl);
						btn.onClick(() => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								const d = new Date(); d.setDate(d.getDate() - 180);
								syncConfig.pushFilter.sinceDate = d.toISOString().slice(0, 10);
								setDay(syncConfig.pushFilter.sinceDate);
								updateActiveBtn(btn.buttonEl);
								await this.plugin.saveSettings();
							});
						});
					})
					.addButton(btn => {
						btn.setButtonText(i18n.t('settings.sync.pushFilter.dateFilter.lastYear'));
						quickBtns.push(btn.buttonEl);
						btn.onClick(() => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								const d = new Date(); d.setDate(d.getDate() - 365);
								syncConfig.pushFilter.sinceDate = d.toISOString().slice(0, 10);
								setDay(syncConfig.pushFilter.sinceDate);
								updateActiveBtn(btn.buttonEl);
								await this.plugin.saveSettings();
							});
						});
					});
				// Initial state: highlight "All" when no date filter
				if (!pushFilter.sinceDate && quickBtns.length > 0) {
					quickBtns[0].classList.add('mod-cta');
				}
			});
// Path filter
			addSetting(setting => {
				setting.setName(i18n.t('settings.sync.pushFilter.pathFilter.name'))
					.setDesc(i18n.t('settings.sync.pushFilter.pathFilter.description'))
					.addTextArea(text => {
						text.setPlaceholder(i18n.t('settings.sync.pushFilter.pathFilter.placeholder'))
							.setValue(pushFilter.paths.join(String.fromCharCode(10)));
						text.inputEl.rows = 3;
						text.onChange((value: string) => {
							this.runAsync(async () => {
								if (!syncConfig.pushFilter) {
									syncConfig.pushFilter = { ...DEFAULT_PUSH_FILTER };
								}
								syncConfig.pushFilter.paths = value.split(String.fromCharCode(10)).map((p: string) => p.trim()).filter((p: string) => p.length > 0);
								await this.saveAndRefreshViews();
							});
						});
					})
			});
		});
	}

		private getSyncConfiguration(): SyncConfiguration {
		if (!this.plugin.settings.syncConfiguration) {
			this.plugin.settings.syncConfiguration = {
				enabledSources: {},
				syncDirection: 'bidirectional',
				syncInterval: 30,
				conflictResolution: 'local-win',
				feishuSyncTargetFile: 'gantt-calendar-feishu-sync.md',
			};
		}
		const config = this.plugin.settings.syncConfiguration;
		if (!config.pushFilter) {
			config.pushFilter = { ...DEFAULT_PUSH_FILTER };
		}
		return config;
	}

	private updateSyncConfig(updates: Partial<Omit<SyncConfiguration, 'api'>> & { api?: Partial<NonNullable<SyncConfiguration['api']>> }): void {
		const currentConfig = this.getSyncConfiguration();

		if (updates.api) {
			Logger.debug('SyncSettingsBuilder', 'updateSyncConfig', {
				currentApi: currentConfig.api,
				updatesApi: updates.api,
			});
		}

		this.plugin.settings.syncConfiguration = {
			...currentConfig,
			...updates,
			enabledSources: {
				...currentConfig.enabledSources,
				...(updates.enabledSources || {}),
			},
			api: updates.api !== undefined ? {
				...currentConfig.api,
				...updates.api,
			} as NonNullable<SyncConfiguration['api']> : currentConfig.api,
		};

		if (updates.api) {
			Logger.debug('SyncSettingsBuilder', 'Merged syncConfiguration.api', this.plugin.settings.syncConfiguration?.api ?? 'undefined');
		}
	}

	// ==================== Sync Operations ====================

		private async runManualSync(): Promise<void> {
		await syncFeishuTasks(this.plugin);
	}

	private async runTestSync(): Promise<void> {
		const lifetime = this.plugin.taskSyncSignal;
		if (!this.plugin.settings.taskSyncEnabled || this.plugin.settings.syncConfiguration?.enabledSources?.api === false || lifetime.aborted) return;
		try {
			const syncConfig = this.getSyncConfiguration();
			const apiConfig = syncConfig.api;

			if (!apiConfig?.accessToken) {
				notifyTask(i18n.t('settings.sync.notices.authRequired'));
				return;
			}

			const clientId = apiConfig.clientId || apiConfig.appId;
			const clientSecret = apiConfig.clientSecret || apiConfig.appSecret;

			if (!clientId || !clientSecret) {
				notifyTask(i18n.t('settings.sync.notices.configRequired'));
				return;
			}

			const tasklistGuid = apiConfig.tasklistGuid;
			if (!tasklistGuid) {
				notifyTask(i18n.t('settings.sync.notices.selectTaskList'));
				return;
			}

			const provider = new FeishuProvider({
				enabled: true,
				syncDirection: syncConfig.syncDirection,
				autoSync: false,
				syncInterval: 0,
				conflictResolution: syncConfig.conflictResolution,
				api: {
					provider: 'feishu',
					accessToken: apiConfig.accessToken,
					refreshToken: apiConfig.refreshToken,
					tokenExpireAt: apiConfig.tokenExpireAt,
					clientId,
					clientSecret,
					redirectUri: apiConfig.redirectUri,
				},
		});

			provider.setConfigUpdateCallback((data: ConfigUpdateData) => {
				this.runAsync(async () => {
					const api = syncConfig.api;
					if (api) {
						if (data.accessToken) api.accessToken = data.accessToken;
						if (data.refreshToken) api.refreshToken = data.refreshToken;
						if (data.tokenExpireAt) api.tokenExpireAt = data.tokenExpireAt;
					}
					await this.plugin.saveSettings();
				});
			});

			try {
				await provider.validateAuth();
			} catch {
				notifyTask(i18n.t('settings.sync.connectionTest.authExpired'), 8000);
				return;
			}

			if (lifetime.aborted) return;
			const syncEngine = createFeishuSyncService(this.plugin.app, provider, this.plugin.settings, syncConfig, lifetime);

			const result = await syncEngine.testSync(TEST_SYNC_LIMIT);
			if (lifetime.aborted) return;

			const parts: string[] = [];
			if (result.pushed > 0) parts.push(result.pushed + ' ' + i18n.t('modals.syncResult.pushed'));
			if (result.pulled > 0) parts.push(result.pulled + ' ' + i18n.t('modals.syncResult.pulled'));
			if (result.skipped > 0) parts.push(result.skipped + ' ' + i18n.t('modals.syncResult.skipped'));
			const summary = parts.length > 0 ? parts.join(', ') : i18n.t('modals.syncResult.noChange');

			// Show detailed result modal when changes exist
			if (result.details.length > 0) {
				showSyncResultModal(this.plugin.app, i18n.t('settings.sync.testSync.complete', { summary }), result);
			} else if (result.errors.length > 0) {
				notifyTask(i18n.t('settings.sync.testSync.completeWithErrors', { summary, errors: result.errors.join('\n') }), 10000);
			} else {
				notifyTask(i18n.t('settings.sync.testSync.complete', { summary }));
			}
		} catch (error) {
			const errorMsg = error instanceof Error ? error.message : String(error);
			notifyTask(i18n.t('settings.sync.testSync.error', { error: errorMsg }));
		}
	}

	// ==================== Task List Operations ====================

	private async fetchFeishuTaskLists(): Promise<void> {
		notifyTask(i18n.t('settings.sync.notices.fetchingTaskLists'));

		try {
			const config = this.getSyncConfiguration();
			const accessToken = config.api?.accessToken;

			if (!accessToken) {
				notifyTask(i18n.t('settings.sync.notices.authRequired'));
				return;
			}

			const requestFetch = FeishuHttpClient.createRequestFetch(requestUrl);
			const taskLists = await FeishuTaskApi.getAllTaskLists(accessToken, requestFetch);

			this.updateSyncConfig({
				api: {
					...config.api,
					taskLists: taskLists,
					taskListsFetchedAt: Date.now(),
				}
			});
			await this.saveAndRefreshViews();
			await this.saveAndRefreshAll();

			if (taskLists.length === 0) {
				notifyTask(i18n.t('settings.sync.notices.noTaskLists'));
			} else {
				notifyTask(i18n.t('settings.sync.notices.taskListsFetched', { count: taskLists.length }));
			}

			Logger.debug('SyncSettingsBuilder', 'Feishu task lists',
				taskLists.map((tl, index) => ({
					index: index + 1,
					name: tl.name,
					guid: tl.guid,
					creator: tl.creator?.id,
					memberCount: tl.members?.length || 0,
				}))
			);
		} catch (error) {
			const errorMsg = error instanceof Error ? error.message : String(error);

			if (errorMsg.includes('401') || errorMsg.includes('403')) {
				notifyTask(i18n.t('settings.sync.notices.authFailed401'));
			} else if (errorMsg.includes('network') || errorMsg.includes('fetch')) {
				notifyTask(i18n.t('settings.sync.notices.networkError'));
			} else {
				notifyTask(i18n.t('settings.sync.notices.fetchFailed', { error: errorMsg }));
			}

			Logger.error('SyncSettingsBuilder', 'Failed to fetch Feishu task lists', error);
		}
	}

	private async testSyncToTasklist(tasklistGuid: string, tasklistName: string): Promise<void> {
		const lifetime = this.plugin.taskSyncSignal;
		if (!this.plugin.settings.taskSyncEnabled || this.plugin.settings.syncConfiguration?.enabledSources?.api === false || lifetime.aborted) return;
		const syncConfig = this.getSyncConfiguration();
		const apiConfig = syncConfig?.api;

		if (!apiConfig?.accessToken) {
			notifyTask(i18n.t('settings.sync.notices.authRequired'));
			return;
		}

		const clientId = apiConfig.clientId || apiConfig.appId;
		const clientSecret = apiConfig.clientSecret || apiConfig.appSecret;

		if (!clientId || !clientSecret) {
			notifyTask(i18n.t('settings.sync.notices.configRequired'));
			return;
		}

			const confirmed = await showConfirmDialog(
				this.plugin.app,
				i18n.t('settings.sync.taskListCards.testWrite'),
				i18n.t('settings.sync.testWrite.confirmMessage', { name: tasklistName }),
				{ ownerDocument: this.containerEl.ownerDocument, confirmText: i18n.t('settings.sync.testWrite.confirmButton'), cancelText: i18n.t('settings.sync.syncNow.cancelText') }
			);
		if (!confirmed) return;

		try {
			const provider = new FeishuProvider({
				enabled: true,
				syncDirection: 'export-only',
				autoSync: false,
				syncInterval: 0,
				conflictResolution: 'local-win',
				api: {
					provider: 'feishu',
					accessToken: apiConfig.accessToken,
					refreshToken: apiConfig.refreshToken,
					tokenExpireAt: apiConfig.tokenExpireAt,
					clientId,
					clientSecret,
					redirectUri: apiConfig.redirectUri,
				},
			});

			provider.setConfigUpdateCallback((data: ConfigUpdateData) => {
				this.runAsync(async () => {
					const api = syncConfig.api;
					if (api) {
						if (data.accessToken) api.accessToken = data.accessToken;
						if (data.refreshToken) api.refreshToken = data.refreshToken;
						if (data.tokenExpireAt) api.tokenExpireAt = data.tokenExpireAt;
					}
					await this.plugin.saveSettings();
				});
			});

			notifyTask(i18n.t('settings.sync.testWrite.creating', { name: tasklistName }), 5000);

			let created = 0;
			let failed = 0;
			const now = Date.now();

			for (let i = 1; i <= 5; i++) {
				try {
					const payload: Record<string, unknown> = {
						summary: i18n.t('settings.sync.testWrite.virtualTaskTitle', { index: i, time: new Date().toLocaleString() }),
						description: i18n.t('settings.sync.testWrite.virtualTaskDesc'),
						due: { timestamp: String(now + i * 24 * 60 * 60 * 1000) },
						priority: i <= 2 ? 'high' : 'normal',
						completed: false,
					};

					if (apiConfig.userOpenId) {
						payload.assignee = { id: apiConfig.userOpenId, type: 'open_id' };
					}

					if (lifetime.aborted) return;
					await provider.createFeishuTask(payload, tasklistGuid);
					created++;

					if (i % 3 === 0) {
						notifyTask(i18n.t('settings.sync.testWrite.progress', { current: created }));
					}
				} catch (err) {
					failed++;
					Logger.warn('SyncSettingsBuilder', 'Test task failed: ' + i, err);
				}
			}

			const failedPart = failed > 0 ? i18n.t('settings.sync.testWrite.resultFailed', { failed }) : '';
				const msg = i18n.t('settings.sync.testWrite.result', { created, failed: failedPart }) + i18n.t('settings.sync.testWrite.listLabel', { name: tasklistName });
			notifyTask(msg, 8000);
			Logger.info('SyncSettingsBuilder', 'Test write result', { tasklistGuid, created, failed });
		} catch (error) {
			const errorMsg = error instanceof Error ? error.message : String(error);
			Logger.error('SyncSettingsBuilder', 'Test write failed', error);
			notifyTask(i18n.t('settings.sync.testWrite.failed', { error: errorMsg }));
		}
	}

	private async clearFeishuTasklistTasks(tasklistGuid: string, tasklistName: string): Promise<void> {
		const lifetime = this.plugin.taskSyncSignal;
		if (!this.plugin.settings.taskSyncEnabled || this.plugin.settings.syncConfiguration?.enabledSources?.api === false || lifetime.aborted) return;
		const syncConfig = this.getSyncConfiguration();
		const apiConfig = syncConfig?.api;

		if (!apiConfig?.accessToken) {
			notifyTask(i18n.t('settings.sync.notices.authRequired'));
			return;
		}

		const clientId = apiConfig.clientId || apiConfig.appId;
		const clientSecret = apiConfig.clientSecret || apiConfig.appSecret;

		if (!clientId || !clientSecret) {
			notifyTask(i18n.t('settings.sync.notices.configRequired'));
			return;
		}

		try {
			notifyTask(i18n.t('settings.sync.clearTasks.fetching', { name: tasklistName }));

			const requestFetch = FeishuHttpClient.createRequestFetch(requestUrl);
			const tasks = await FeishuTaskApi.getTasksByTaskList(
				apiConfig.accessToken,
				tasklistGuid,
				tasklistName,
				requestFetch
			);

			if (tasks.length === 0) {
				notifyTask(i18n.t('settings.sync.clearTasks.empty', { name: tasklistName }));
				return;
			}

			notifyTask(i18n.t('settings.sync.clearTasks.deleting', { count: tasks.length }));

			const provider = new FeishuProvider({
				enabled: true,
				syncDirection: 'export-only',
				autoSync: false,
				syncInterval: 0,
				conflictResolution: 'local-win',
				api: {
					provider: 'feishu',
					accessToken: apiConfig.accessToken,
					refreshToken: apiConfig.refreshToken,
					tokenExpireAt: apiConfig.tokenExpireAt,
					clientId,
					clientSecret,
					redirectUri: apiConfig.redirectUri,
				},
			});

			provider.setConfigUpdateCallback((data: ConfigUpdateData) => {
				this.runAsync(async () => {
					const api = syncConfig.api;
					if (api) {
						if (data.accessToken) api.accessToken = data.accessToken;
						if (data.refreshToken) api.refreshToken = data.refreshToken;
						if (data.tokenExpireAt) api.tokenExpireAt = data.tokenExpireAt;
					}
					await this.plugin.saveSettings();
				});
			});

			let deleted = 0;
			let failed = 0;

			for (const task of tasks) {
				try {
					if (lifetime.aborted) return;
					await provider.deleteFeishuTask(task.task_guid);
					deleted++;
					if (deleted % 10 === 0) {
						notifyTask(i18n.t('settings.sync.clearTasks.progress', { current: deleted, total: tasks.length }));
					}
				} catch (err) {
					failed++;
					Logger.warn('SyncSettingsBuilder', 'Failed to delete task: ' + task.task_guid, err);
				}
			}

			const failedPart = failed > 0 ? i18n.t('settings.sync.clearTasks.resultFailed', { failed }) : '';
				const msg = i18n.t('settings.sync.clearTasks.result', { deleted, failed: failedPart });
			notifyTask(msg, 8000);
			Logger.info('SyncSettingsBuilder', 'Clear tasklist result:', { deleted, failed });
		} catch (error) {
			const errorMsg = error instanceof Error ? error.message : String(error);
			Logger.error('SyncSettingsBuilder', 'Failed to clear tasklist tasks', error);
			notifyTask(i18n.t('settings.sync.clearTasks.failed', { error: errorMsg }));
		}
	}
}
