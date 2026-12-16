import {
	existsSync,
	linkSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmdirSync,
	unlinkSync,
	writeFileSync,
} from 'node:fs';
import { hostname, userInfo } from 'node:os';
import { randomUUID, createHash } from 'node:crypto';
import { join, dirname } from 'node:path';

const state = 'artifacts/tracker';
const lock = state + '/writer';
const host = hostname();
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function ensureDir(path) {
	try {
		mkdirSync(path, { mode: 0o700 });
	} catch (e) {
		if (e.code !== 'EEXIST') throw e;
	}
	if (!lstatSync(path).isDirectory()) throw Error('Unsafe directory ' + path);
}

function owner(retries = 3) {
	try {
		if (!lstatSync(lock).isDirectory()) return;
		const [token] = readdirSync(lock);
		if (!token) return;
		const value = JSON.parse(readFileSync(join(lock, token), 'utf8'));
		if (value.token === token) return value;
	} catch (error) {
		// Windows may deny scandir briefly while another writer releases the directory.
		// Read the entire identity again. Never treat a permission error as an absent owner.
		if (error.code === 'EPERM' && retries > 0) {
			pause(10);
			return owner(retries - 1);
		}
		if (error.code !== 'ENOENT') throw error;
	}
}
function exited(record) {
	if (record?.host !== host || !Number.isSafeInteger(record.pid) || record.pid <= 0) return false;
	try {
		process.kill(record.pid, 0);
		return false;
	} catch (error) {
		return error.code === 'ESRCH';
	}
}

// Only remove the token we inspected. A replacement owner has a different filename,
// and the kernel refuses to remove a non-empty directory.
function release(token) {
	if (owner()?.token !== token) return false;
	try {
		unlinkSync(join(lock, token));
		rmdirSync(lock);
	} catch (error) {
		if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error;
	}
	return true;
}
function acquire(timeout) {
	ensureDir('artifacts');
	ensureDir(state);
	const token = randomUUID();
	const candidate = join(state, token);
	ensureDir(candidate);
	const record = {
		token,
		owner: userInfo().username,
		host,
		pid: process.pid,
		started: new Date().toISOString(),
	};
	writeFileSync(join(candidate, token), JSON.stringify(record), { flag: 'wx' });
	const end = performance.now() + timeout;
	try {
		for (;;) {
			try {
				renameSync(candidate, lock);
				return token;
			} catch (error) {
				if (!['ENOTEMPTY', 'EEXIST', 'EPERM'].includes(error.code)) throw error;
			}
			const current = owner();
			if (exited(current) && release(current.token)) continue;
			if (performance.now() >= end)
				throw Error(
					'Writer timeout: ' +
						JSON.stringify(current) +
						'. Check owner and retry npm run tasks -- sync after exit.',
				);
			pause(15 + Math.random() * 30);
		}
	} catch (error) {
		unlinkSync(join(candidate, token));
		rmdirSync(candidate);
		throw error;
	}
}

const pending = state + '/pending.json';
const generation = state + '/generation';
const digest = (data) => (data === null ? null : createHash('sha256').update(data).digest('hex'));
const inputHash = (input) => digest(JSON.stringify(input));
let held;

export function safePath(file, internal = false) {
	const parts = file.split('/');
	if (
		parts.some((p) => !p || p === '.' || p === '..' || /^\.git$/i.test(p) || /[:\\\0]/.test(p)) ||
		(!internal && file.toLowerCase().startsWith(state + '/'))
	)
		throw Error('Unsafe path ' + file);
	let path = '';
	for (const [i, part] of parts.entries()) {
		path = path ? path + '/' + part : part;
		const stat = lstatSync(path, { throwIfNoEntry: false });
		if (!stat) break;
		if (i === parts.length - 1 ? !stat.isFile() : !stat.isDirectory())
			throw Error('Unsafe path ' + path);
	}
}
function bytes(file) {
	safePath(file, true);
	return existsSync(file) ? readFileSync(file) : null;
}
function assertOwner() {
	if (!held || owner()?.token !== held) throw Error('Lost writer ownership');
}
function replace(file, data, create = false) {
	assertOwner();
	safePath(file, true);
	if (data === null) return unlinkSync(file);
	mkdirSync(dirname(file), { recursive: true });
	const temp = file + '.' + randomUUID() + '.tmp';
	writeFileSync(temp, data, { flag: 'wx', flush: true });
	try {
		if (create) linkSync(temp, file);
		else renameSync(temp, file);
	} finally {
		if (existsSync(temp)) unlinkSync(temp);
	}
}
const receipt = (id) => state + '/completed-' + digest(id);
export function completed(id, input) {
	if (!id) return;
	const saved = bytes(receipt(id));
	if (!saved) return;
	const row = JSON.parse(saved);
	if (row.id !== id || row.input !== inputHash(input)) throw Error('Operation ID conflict ' + id);
	return row;
}

function inspect(change, replay) {
	const { file, before, after } = change;
	safePath(file);
	const current = digest(bytes(file));
	if (replay && current === after) return false;
	if (current !== before)
		throw Error(
			`Conflict at ${file}: expected ${before}, found ${current}, target ${after}. Preserve edits and reconcile before npm run tasks -- sync.`,
		);
	return current !== after;
}

function apply(plan) {
	const { changes, ...summary } = plan;
	for (const change of changes) {
		inspect(change, true);
		if (change.before === change.after) continue;
		const data = change.data === null ? null : Buffer.from(change.data, 'base64');
		if (digest(data) !== change.after) throw Error('Invalid recovery data for ' + change.file);
	}
	for (const change of changes) {
		if (!inspect(change, true)) continue;
		const data = change.data === null ? null : Buffer.from(change.data, 'base64');
		replace(change.file, data, change.before === null);
		if (process.send && process.env.TRACKER_PAUSE_AFTER === change.file) {
			process.send('paused');
			pause(30000);
		}
	}
	for (const change of changes)
		if (inspect(change, true)) throw Error('Write did not persist: ' + change.file);
	if (summary.explicit) replace(receipt(plan.id), JSON.stringify(summary));
	replace(generation, randomUUID());
	replace(pending, null);
	return plan.result;
}

export function commit(changes, { id, input, result } = {}) {
	assertOwner();
	const previous = completed(id, input);
	if (previous) return previous.result;
	const seen = new Set();
	const outputs = [];
	for (const { file, before, after } of changes) {
		if (seen.has(file)) throw Error('Duplicate output ' + file);
		seen.add(file);
		const change = { file, before: digest(before), after: digest(after) };
		// Unchanged inputs (including shared attachments) remain replay preconditions.
		if (inspect(change, false))
			change.data = after === null ? null : Buffer.from(after).toString('base64');
		outputs.push(change);
	}
	if (!id && outputs.every(({ before, after }) => before === after)) return result;
	const plan = {
		id: id ?? randomUUID(),
		explicit: Boolean(id),
		result,
		input: inputHash(input ?? outputs.map(({ file, before }) => [file, before])),
		changes: outputs,
	};
	replace(pending, JSON.stringify(plan), true);
	return apply(plan);
}

function snapshot() {
	const version = bytes(generation)?.toString();
	if (existsSync(lock))
		throw Error('Writer busy or interrupted. Retry npm run tasks -- sync after exit.');
	if (existsSync(pending)) throw Error('Interrupted operation. Recover via npm run tasks -- sync.');
	return version;
}

export function withLock(callback, { timeout = 30000, readOnly = false } = {}) {
	if (readOnly) {
		const version = snapshot();
		const result = callback();
		if (version !== snapshot()) throw Error('Checkout changed, retry query');
		return result;
	}
	if (!Number.isSafeInteger(timeout) || timeout < 0) throw Error('Invalid timeout');
	const token = acquire(timeout);
	held = token;
	try {
		const saved = bytes(pending);
		if (saved) apply(JSON.parse(saved));
		return callback();
	} finally {
		held = undefined;
		if (!release(token)) throw Error('Lost writer ownership. Inspect the checkout before retrying.');
	}
}
