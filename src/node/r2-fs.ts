// Adaptador R2Bucket sobre o sistema de arquivos local (para volume Docker no Portainer).
// Grava os objetos em <rootDir>/objects/<key> com escrita atômica e metadados HTTP
// em <rootDir>/meta/<key>.json.

import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

interface SidecarMeta {
	httpMetadata?: R2HTTPMetadata;
}

function resolveSafePath(baseDir: string, key: string): string {
	if (!key || key.startsWith("/") || key.startsWith("\\") || key.includes("\0")) {
		throw new Error(`Chave de objeto inválida: ${key}`);
	}
	const segments = key.split("/");
	if (segments.some((s) => s === "" || s === "." || s === "..")) {
		throw new Error(`Chave de objeto inválida: ${key}`);
	}
	const base = path.resolve(baseDir);
	const resolved = path.resolve(base, ...segments);
	if (!resolved.startsWith(base + path.sep)) {
		throw new Error(`Chave fora do diretório do bucket: ${key}`);
	}
	return resolved;
}

async function toBytes(
	value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob | null,
): Promise<Uint8Array> {
	if (value === null) return new Uint8Array(0);
	if (typeof value === "string") return new TextEncoder().encode(value);
	if (value instanceof ArrayBuffer) return new Uint8Array(value);
	if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
	if (typeof Blob !== "undefined" && value instanceof Blob) return new Uint8Array(await value.arrayBuffer());
	return new Uint8Array(await new Response(value).arrayBuffer());
}

function normalizeSha256(expected: ArrayBuffer | ArrayBufferView | string): string {
	if (typeof expected === "string") return expected.toLowerCase();
	const bytes =
		expected instanceof ArrayBuffer
			? new Uint8Array(expected)
			: new Uint8Array(expected.buffer, expected.byteOffset, expected.byteLength);
	return Buffer.from(bytes).toString("hex").toLowerCase();
}

async function writeFileAtomic(targetPath: string, data: Uint8Array | string): Promise<void> {
	await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
	const tmpPath = `${targetPath}.tmp-${randomUUID()}`;
	try {
		await fs.promises.writeFile(tmpPath, data);
		await fs.promises.rename(tmpPath, targetPath);
	} catch (err) {
		await fs.promises.rm(tmpPath, { force: true }).catch(() => undefined);
		throw err;
	}
}

async function readSidecarMeta(metaPath: string): Promise<R2HTTPMetadata | undefined> {
	try {
		const raw = await fs.promises.readFile(metaPath, "utf8");
		const parsed = JSON.parse(raw) as SidecarMeta;
		return parsed.httpMetadata;
	} catch {
		return undefined;
	}
}

function makeR2Object(key: string, size: number, etag: string, uploaded: Date, httpMetadata?: R2HTTPMetadata): R2Object {
	return {
		key,
		version: "local",
		size,
		etag,
		httpEtag: `"${etag}"`,
		checksums: { toJSON: () => ({}) },
		uploaded,
		httpMetadata: httpMetadata ?? {},
		customMetadata: {},
		storageClass: "Standard",
		writeHttpMetadata(headers: Headers) {
			if (httpMetadata?.contentType) headers.set("content-type", httpMetadata.contentType);
			if (httpMetadata?.contentDisposition) headers.set("content-disposition", httpMetadata.contentDisposition);
			if (httpMetadata?.contentEncoding) headers.set("content-encoding", httpMetadata.contentEncoding);
			if (httpMetadata?.contentLanguage) headers.set("content-language", httpMetadata.contentLanguage);
			if (httpMetadata?.cacheControl) headers.set("cache-control", httpMetadata.cacheControl);
		},
	} as unknown as R2Object;
}

function makeR2ObjectBody(
	key: string,
	bytes: Uint8Array,
	etag: string,
	uploaded: Date,
	httpMetadata?: R2HTTPMetadata,
): R2ObjectBody {
	const base = makeR2Object(key, bytes.byteLength, etag, uploaded, httpMetadata);
	return Object.assign(base, {
		get body(): ReadableStream<Uint8Array> {
			return new ReadableStream<Uint8Array>({
				start(controller) {
					controller.enqueue(new Uint8Array(bytes));
					controller.close();
				},
			});
		},
		bodyUsed: false,
		async arrayBuffer(): Promise<ArrayBuffer> {
			return bytes.slice().buffer;
		},
		async bytes(): Promise<Uint8Array> {
			return bytes.slice();
		},
		async text(): Promise<string> {
			return new TextDecoder().decode(bytes);
		},
		async json<T>(): Promise<T> {
			return JSON.parse(new TextDecoder().decode(bytes)) as T;
		},
		async blob(): Promise<Blob> {
			return new Blob([bytes.slice()], { type: httpMetadata?.contentType ?? "application/octet-stream" });
		},
	}) as unknown as R2ObjectBody;
}

/** Cria um R2Bucket persistido em disco local sob `rootDir`. */
export function createFsR2Bucket(rootDir: string): R2Bucket {
	const objectsDir = path.join(rootDir, "objects");
	const metaDir = path.join(rootDir, "meta");
	fs.mkdirSync(objectsDir, { recursive: true });
	fs.mkdirSync(metaDir, { recursive: true });

	const objectPath = (key: string) => resolveSafePath(objectsDir, key);
	const metaPath = (key: string) => `${resolveSafePath(metaDir, key)}.json`;

	const bucket: Pick<R2Bucket, "put" | "get" | "head" | "delete"> = {
		async put(key, value, options) {
			const dataPath = objectPath(key);
			const mPath = metaPath(key);
			const bytes = await toBytes(value);
			const sha256 = createHash("sha256").update(bytes).digest("hex");
			if (options?.sha256 !== undefined) {
				const expected = normalizeSha256(options.sha256);
				if (sha256 !== expected) {
					throw new Error(`SHA-256 divergente ao gravar ${key}.`);
				}
			}
			await writeFileAtomic(dataPath, bytes);
			const httpMetadata =
				options?.httpMetadata && !(options.httpMetadata instanceof Headers)
					? options.httpMetadata
					: options?.httpMetadata instanceof Headers
						? { contentType: options.httpMetadata.get("content-type") ?? undefined }
						: undefined;

			if (httpMetadata && Object.keys(httpMetadata).length > 0) {
				await writeFileAtomic(mPath, JSON.stringify({ httpMetadata } satisfies SidecarMeta));
			} else {
				await fs.promises.rm(mPath, { force: true }).catch(() => undefined);
			}
			const stat = await fs.promises.stat(dataPath);
			return makeR2Object(key, bytes.byteLength, sha256, stat.mtime, httpMetadata);
		},

		async get(key) {
			const dataPath = objectPath(key);
			const mPath = metaPath(key);
			let data: Buffer;
			let stat: fs.Stats;
			try {
				[data, stat] = await Promise.all([fs.promises.readFile(dataPath), fs.promises.stat(dataPath)]);
			} catch (err) {
				if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
				throw err;
			}
			const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
			const etag = createHash("sha256").update(bytes).digest("hex");
			const httpMetadata = await readSidecarMeta(mPath);
			return makeR2ObjectBody(key, bytes, etag, stat.mtime, httpMetadata);
		},

		async head(key) {
			const dataPath = objectPath(key);
			const mPath = metaPath(key);
			let stat: fs.Stats;
			try {
				stat = await fs.promises.stat(dataPath);
			} catch (err) {
				if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
				throw err;
			}
			const httpMetadata = await readSidecarMeta(mPath);
			return makeR2Object(key, stat.size, `${stat.size}-${Math.trunc(stat.mtimeMs)}`, stat.mtime, httpMetadata);
		},

		async delete(keys) {
			const list = Array.isArray(keys) ? keys : [keys];
			await Promise.all(
				list.flatMap((key) => [
					fs.promises.rm(objectPath(key), { force: true }),
					fs.promises.rm(metaPath(key), { force: true }),
				]),
			);
		},
	};

	return bucket as unknown as R2Bucket;
}
