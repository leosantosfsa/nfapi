// Distribuição DF-e complementar para CT-e (SEFAZ Nacional CTeDistribuicaoDFe) e
// NFS-e Nacional (Ambiente de Dados Nacional - ADN /contribuintes/DFe/{NSU}).
//
// Cada modelo mantém cursores independentes na tabela `settings` para não
// interferir no cursor da NF-e e ser automaticamente incluído no Backup & Restore.

import * as emissaoBanco from "../emissao/banco";
import { type Ambiente, nfseAmbiente } from "../fiscal/dados";
import { CODIGO_UF } from "../nfe/chave";
import { lerRetornoDistribuicao } from "../nfe/distribuicao";
import { base64ParaTexto, gunzipBase64, textoParaBase64 } from "../nfse";
import { OperacaoError, type Operacoes } from "../operacoes";
import * as store from "../store";
import * as banco from "./banco";
import { importarXmlsRecebidas } from "./importacao";

export type TipoDfeExtra = "cte" | "nfse";

export interface CursorDfeExtra {
	tipo: TipoDfeExtra;
	docId: string;
	environment: Ambiente;
	uf: string;
	auto: boolean;
	ultNsu: number;
	maxNsu: number;
	nextAt: number;
	lastAt: number | null;
	lastCode: string | null;
	lastMessage: string | null;
}

const PREFIXO_CURSOR = "dfe_cursor_";
const ESPERA_PADRAO_MS = 62 * 60_000;
const ESPERA_ADNFSE_MS = 30 * 60_000;
const NOVA_TENTATIVA_MS = 15 * 60_000;
const SERVICO_PARALISADO = new Set(["108", "109"]);

const CTE_DIST_URL: Record<Ambiente, string> = {
	producao: "https://www1.cte.fazenda.gov.br/CTeDistribuicaoDFe/CTeDistribuicaoDFe.asmx",
	homologacao: "https://hom1.cte.fazenda.gov.br/CTeDistribuicaoDFe/CTeDistribuicaoDFe.asmx",
};
const CTE_DIST_WSDL = "http://www.portalfiscal.inf.br/cte/wsdl/CTeDistribuicaoDFe";
const CTE_DIST_NS = "http://www.portalfiscal.inf.br/cte";
const nsu15 = (n: number) => String(n).padStart(15, "0");

const settingKey = (tipo: TipoDfeExtra, docId: string, environment: Ambiente) => `${PREFIXO_CURSOR}${tipo}:${docId}:${environment}`;

export async function getCursorExtra(
	db: D1Database,
	tipo: TipoDfeExtra,
	docId: string,
	environment: Ambiente,
): Promise<CursorDfeExtra | null> {
	const raw = await store.getSetting(db, settingKey(tipo, docId, environment));
	if (!raw) return null;
	try {
		const p = JSON.parse(raw) as Partial<CursorDfeExtra>;
		if (typeof p.docId !== "string" || (p.environment !== "producao" && p.environment !== "homologacao")) return null;
		return {
			tipo,
			docId: p.docId,
			environment: p.environment,
			uf: typeof p.uf === "string" ? p.uf : "SP",
			auto: Boolean(p.auto),
			ultNsu: typeof p.ultNsu === "number" ? p.ultNsu : 0,
			maxNsu: typeof p.maxNsu === "number" ? p.maxNsu : 0,
			nextAt: typeof p.nextAt === "number" ? p.nextAt : 0,
			lastAt: typeof p.lastAt === "number" ? p.lastAt : null,
			lastCode: typeof p.lastCode === "string" ? p.lastCode : null,
			lastMessage: typeof p.lastMessage === "string" ? p.lastMessage : null,
		};
	} catch {
		return null;
	}
}

export async function salvarCursorExtra(db: D1Database, cursor: CursorDfeExtra): Promise<CursorDfeExtra> {
	await store.setSetting(db, settingKey(cursor.tipo, cursor.docId, cursor.environment), JSON.stringify(cursor));
	return cursor;
}

export async function configurarCursorExtra(
	db: D1Database,
	k: { tipo: TipoDfeExtra; docId: string; environment: Ambiente },
	cfg: { uf: string; auto: boolean },
): Promise<CursorDfeExtra> {
	const atual = await getCursorExtra(db, k.tipo, k.docId, k.environment);
	const proximo: CursorDfeExtra = atual
		? { ...atual, uf: cfg.uf, auto: cfg.auto }
		: {
				tipo: k.tipo,
				docId: k.docId,
				environment: k.environment,
				uf: cfg.uf,
				auto: cfg.auto,
				ultNsu: 0,
				maxNsu: 0,
				nextAt: 0,
				lastAt: null,
				lastCode: null,
				lastMessage: null,
		  };
	return salvarCursorExtra(db, proximo);
}

export async function listCursoresExtra(db: D1Database, tipo?: TipoDfeExtra): Promise<CursorDfeExtra[]> {
	const prefixo = tipo ? `${PREFIXO_CURSOR}${tipo}:` : PREFIXO_CURSOR;
	const keys = await store.listSettingKeys(db, prefixo);
	const out: CursorDfeExtra[] = [];
	for (const k of keys) {
		const raw = await store.getSetting(db, k);
		if (!raw) continue;
		try {
			const p = JSON.parse(raw) as Partial<CursorDfeExtra>;
			if ((p.tipo === "cte" || p.tipo === "nfse") && typeof p.docId === "string" && (p.environment === "producao" || p.environment === "homologacao")) {
				out.push({
					tipo: p.tipo,
					docId: p.docId,
					environment: p.environment,
					uf: typeof p.uf === "string" ? p.uf : "SP",
					auto: Boolean(p.auto),
					ultNsu: typeof p.ultNsu === "number" ? p.ultNsu : 0,
					maxNsu: typeof p.maxNsu === "number" ? p.maxNsu : 0,
					nextAt: typeof p.nextAt === "number" ? p.nextAt : 0,
					lastAt: typeof p.lastAt === "number" ? p.lastAt : null,
					lastCode: typeof p.lastCode === "string" ? p.lastCode : null,
					lastMessage: typeof p.lastMessage === "string" ? p.lastMessage : null,
				});
			}
		} catch {
			// Ignora registro corrompido.
		}
	}
	return out.sort((a, b) => a.tipo.localeCompare(b.tipo) || b.environment.localeCompare(a.environment));
}

export const distribuicaoExtraJson = (c: CursorDfeExtra, agora = Date.now()) => ({
	tipo: c.tipo,
	cnpj: c.docId,
	ambiente: c.environment,
	uf: c.uf,
	consultaAutomatica: c.auto,
	ultimoNsu: c.ultNsu,
	maiorNsu: c.maxNsu,
	ultimaConsulta: c.lastAt ? new Date(c.lastAt).toISOString() : null,
	proximaConsulta: c.nextAt > agora ? new Date(c.nextAt).toISOString() : null,
	bloqueada: c.lastCode === "656" && c.nextAt > agora,
	mensagem: c.lastCode ? { codigo: c.lastCode, descricao: c.lastMessage ?? "" } : null,
});

export interface ResultadoSyncExtra {
	consultou: boolean;
	lotes: number;
	documentos: number;
	notasNovas: number;
	cursor: CursorDfeExtra;
}

export type FalhaSyncExtra = { ok: false; status: 409 | 422 | 502; codigo: string; mensagem: string };

function cteDistDFeInt(p: { ambiente: Ambiente; uf: string; cnpj: string; ultNsu: number }): string {
	const tpAmb = p.ambiente === "homologacao" ? "2" : "1";
	return (
		`<distDFeInt xmlns="${CTE_DIST_NS}" versao="1.00"><tpAmb>${tpAmb}</tpAmb>` +
		`<cUFAutor>${CODIGO_UF[p.uf] ?? "35"}</cUFAutor><CNPJ>${p.cnpj}</CNPJ>` +
		`<distNSU><ultNSU>${nsu15(p.ultNsu)}</ultNSU></distNSU></distDFeInt>`
	);
}

function cteSoapEnvelope(dados: string): string {
	return (
		`<?xml version="1.0" encoding="utf-8"?>` +
		`<soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body>` +
		`<cteDistDFeInteresse xmlns="${CTE_DIST_WSDL}"><cteDadosMsg xmlns="${CTE_DIST_WSDL}">${dados}</cteDadosMsg></cteDistDFeInteresse>` +
		`</soap12:Body></soap12:Envelope>`
	);
}

async function sincronizarCte(
	db: D1Database,
	docs: R2Bucket,
	ops: Operacoes,
	cursorInicial: CursorDfeExtra,
	agora: number,
): Promise<ResultadoSyncExtra | FalhaSyncExtra> {
	let cursor = { ...cursorInicial };
	let lotes = 0;
	let documentos = 0;
	let notasNovas = 0;
	const url = CTE_DIST_URL[cursor.environment];

	for (let volta = 0; volta < 5; volta++) {
		const dados = cteDistDFeInt({ ambiente: cursor.environment, uf: cursor.uf, cnpj: cursor.docId, ultNsu: cursor.ultNsu });
		let respostaHttp: Awaited<ReturnType<Operacoes["transmit"]>>;
		try {
			respostaHttp = await ops.transmit({
				url,
				method: "POST",
				headers: { "content-type": `application/soap+xml; charset=utf-8; action="${CTE_DIST_WSDL}/cteDistDFeInteresse"` },
				bodyB64: textoParaBase64(cteSoapEnvelope(dados)),
				timeoutMs: 60_000,
				ref: `cte-dist:${cursor.environment}`,
			});
		} catch (err) {
			cursor = await salvarCursorExtra(db, {
				...cursor,
				lastAt: agora,
				nextAt: agora + NOVA_TENTATIVA_MS,
				lastCode: "502",
				lastMessage: err instanceof Error ? err.message : "Falha na conexão com o CTeDistribuicaoDFe.",
			});
			if (err instanceof OperacaoError) return { ok: false, status: 502, codigo: err.code, mensagem: err.message };
			throw err;
		}
		lotes++;
		const corpo = base64ParaTexto(respostaHttp.bodyB64);
		const lido = await lerRetornoDistribuicao(respostaHttp.status, corpo);
		if (lido.tipo === "indefinida") {
			cursor = await salvarCursorExtra(db, {
				...cursor,
				lastAt: agora,
				nextAt: agora + NOVA_TENTATIVA_MS,
				lastCode: String(respostaHttp.status),
				lastMessage: lido.detalhe,
			});
			return { ok: false, status: 502, codigo: "sem_resposta_conclusiva", mensagem: lido.detalhe };
		}

		const ultNsu = lido.ultNsu ?? cursor.ultNsu;
		const maxNsu = lido.maxNsu ?? cursor.maxNsu;

		if (lido.documentos.length > 0) {
			const entradas = lido.documentos.map((d, idx) => ({
				nome: `cte-nsu-${d.nsu ?? idx}.xml`,
				xml: d.xml,
			}));
			const resImp = await importarXmlsRecebidas(db, docs, ops.holder, entradas, "distribuicao_cte", agora, { ambientePadrao: cursor.environment });
			documentos += lido.documentos.length;
			notasNovas += resImp.importadas;
		}

		if (SERVICO_PARALISADO.has(lido.codigo)) {
			cursor = await salvarCursorExtra(db, {
				...cursor,
				ultNsu,
				maxNsu,
				lastAt: agora,
				nextAt: agora + NOVA_TENTATIVA_MS,
				lastCode: lido.codigo,
				lastMessage: lido.motivo,
			});
			break;
		}
		if (lido.codigo === "137" || lido.codigo === "656" || (ultNsu >= maxNsu && maxNsu > 0) || lido.documentos.length === 0) {
			cursor = await salvarCursorExtra(db, {
				...cursor,
				ultNsu,
				maxNsu,
				lastAt: agora,
				nextAt: agora + ESPERA_PADRAO_MS,
				lastCode: lido.codigo,
				lastMessage: lido.motivo,
			});
			break;
		}
		cursor = await salvarCursorExtra(db, {
			...cursor,
			ultNsu,
			maxNsu,
			lastAt: agora,
			nextAt: volta === 4 ? agora + ESPERA_PADRAO_MS : 0,
			lastCode: lido.codigo,
			lastMessage: lido.motivo,
		});
	}

	return { consultou: true, lotes, documentos, notasNovas, cursor };
}

interface AdnDfeItem {
	NSU?: string | number;
	nsu?: string | number;
	TipoDocumento?: string;
	tipoDocumento?: string;
	ChaveAcesso?: string;
	chaveAcesso?: string;
	TipoEvento?: string | null;
	tipoEvento?: string | null;
	DataHoraGeracao?: string;
	dataHoraGeracao?: string;
	ArquivoXml?: string;
	arquivoXml?: string;
}

interface AdnDfeResponse {
	StatusProcessamento?: string;
	statusProcessamento?: string;
	LoteDFe?: AdnDfeItem[];
	loteDFe?: AdnDfeItem[];
	Erros?: Array<{ Codigo?: string; Descricao?: string }>;
	erros?: Array<{ codigo?: string; descricao?: string }>;
}

async function decodificarArquivoAdn(b64: string): Promise<string | null> {
	const limpo = b64.replace(/\s+/g, "");
	if (!limpo) return null;
	try {
		return await gunzipBase64(limpo);
	} catch {
		try {
			return base64ParaTexto(limpo);
		} catch {
			return null;
		}
	}
}

async function sincronizarNfse(
	db: D1Database,
	docs: R2Bucket,
	ops: Operacoes,
	cursorInicial: CursorDfeExtra,
	agora: number,
): Promise<ResultadoSyncExtra | FalhaSyncExtra> {
	let cursor = { ...cursorInicial };
	let lotes = 0;
	let documentos = 0;
	let notasNovas = 0;
	const baseAdn = nfseAmbiente(cursor.environment).adn;

	for (let volta = 0; volta < 5; volta++) {
		const url = `${baseAdn}/contribuintes/DFe/${cursor.ultNsu}?cnpjConsulta=${cursor.docId}&lote=true`;
		let respostaHttp: Awaited<ReturnType<Operacoes["transmit"]>>;
		try {
			respostaHttp = await ops.transmit({
				url,
				method: "GET",
				headers: { accept: "application/json" },
				timeoutMs: 60_000,
				ref: `nfse-adn:${cursor.environment}`,
			});
		} catch (err) {
			cursor = await salvarCursorExtra(db, {
				...cursor,
				lastAt: agora,
				nextAt: agora + NOVA_TENTATIVA_MS,
				lastCode: "502",
				lastMessage: err instanceof Error ? err.message : "Falha na conexão com o ADN NFS-e.",
			});
			if (err instanceof OperacaoError) return { ok: false, status: 502, codigo: err.code, mensagem: err.message };
			throw err;
		}
		lotes++;
		const corpo = base64ParaTexto(respostaHttp.bodyB64);

		if (respostaHttp.status === 404) {
			cursor = await salvarCursorExtra(db, {
				...cursor,
				lastAt: agora,
				nextAt: agora + ESPERA_ADNFSE_MS,
				lastCode: "NENHUM",
				lastMessage: "Nenhum documento localizado no ADN para este NSU.",
			});
			break;
		}

		let json: AdnDfeResponse | null = null;
		try {
			json = JSON.parse(corpo) as AdnDfeResponse;
		} catch {
			json = null;
		}
		if (respostaHttp.status >= 400 || !json) {
			const errMsg = json?.Erros?.[0]?.Descricao ?? json?.erros?.[0]?.descricao ?? `Resposta HTTP ${respostaHttp.status} do ADN NFS-e.`;
			const code = json?.Erros?.[0]?.Codigo ?? json?.erros?.[0]?.codigo ?? String(respostaHttp.status);
			cursor = await salvarCursorExtra(db, {
				...cursor,
				lastAt: agora,
				nextAt: agora + NOVA_TENTATIVA_MS,
				lastCode: code,
				lastMessage: errMsg,
			});
			if (respostaHttp.status >= 500 || respostaHttp.status === 429) {
				return { ok: false, status: 502, codigo: "sem_resposta_conclusiva", mensagem: errMsg };
			}
			return { ok: false, status: 422, codigo: "consulta_rejeitada", mensagem: errMsg };
		}

		const statusProc = json.StatusProcessamento ?? json.statusProcessamento ?? "";
		const lote = json.LoteDFe ?? json.loteDFe ?? [];
		if (statusProc === "NENHUM_DOCUMENTO_LOCALIZADO" || lote.length === 0) {
			cursor = await salvarCursorExtra(db, {
				...cursor,
				lastAt: agora,
				nextAt: agora + ESPERA_ADNFSE_MS,
				lastCode: statusProc || "NENHUM",
				lastMessage: "Nenhum documento novo localizado no ADN NFS-e.",
			});
			break;
		}

		let maiorNsuLote = cursor.ultNsu;
		const nfseXmls: Array<{ nome: string; xml: string }> = [];
		const eventosAdn: Array<{ nsu: number; chave: string; tipoEvento: string; dataHora: string | null; xml: string }> = [];

		for (const item of lote) {
			const nsuNum = Number(item.NSU ?? item.nsu ?? 0);
			if (Number.isFinite(nsuNum) && nsuNum > maiorNsuLote) maiorNsuLote = nsuNum;
			const rawXml = item.ArquivoXml ?? item.arquivoXml ?? "";
			const xml = rawXml ? await decodificarArquivoAdn(rawXml) : null;
			if (!xml) continue;
			const tipoDoc = (item.TipoDocumento ?? item.tipoDocumento ?? "").toUpperCase();
			if (tipoDoc === "EVENTO" || /<(?:evento|pedRegEvento|procEvento)\b/i.test(xml)) {
				const chave = item.ChaveAcesso ?? item.chaveAcesso ?? "";
				if (/^\d{50}$/.test(chave)) {
					eventosAdn.push({
						nsu: nsuNum || 0,
						chave,
						tipoEvento: item.TipoEvento ?? item.tipoEvento ?? "EVENTO_NFSE",
						dataHora: item.DataHoraGeracao ?? item.dataHoraGeracao ?? null,
						xml,
					});
				}
			} else {
				nfseXmls.push({ nome: `nfse-nsu-${nsuNum || "item"}.xml`, xml });
			}
		}

		if (nfseXmls.length > 0) {
			const resImp = await importarXmlsRecebidas(db, docs, ops.holder, nfseXmls, "distribuicao_nfse", agora, { ambientePadrao: cursor.environment });
			documentos += nfseXmls.length;
			notasNovas += resImp.importadas;
		}

		for (const ev of eventosAdn) {
			const ehCancelamento = /cancel/i.test(ev.tipoEvento) || /e101101|e105102/i.test(ev.xml);
			const nota = await banco.findRecebida(db, cursor.environment, ev.chave);
			if (!nota) {
				const emissao = await emissaoBanco.findByAccessKey(db, ev.chave);
				if (!emissao) continue;
				const isoDia = (ev.dataHora && /^\d{4}-\d{2}-\d{2}/.test(ev.dataHora)) ? ev.dataHora : new Date(agora).toISOString();
				const destino = `nfse/${cursor.environment}/${isoDia.slice(0, 4)}/${isoDia.slice(5, 7)}/${ev.chave}-evento-${ev.nsu || 1}.xml`;
				await store.putDocument(db, docs, {
					key: destino,
					body: new TextEncoder().encode(ev.xml).buffer as ArrayBuffer,
					contentType: "application/xml",
					meta: {
						tipo: "evento_cancelamento",
						chaveAcesso: ev.chave,
						emissao: emissao.id,
						ambiente: cursor.environment,
						origem: "adn_nfse",
					},
				});
				documentos++;
				if (ehCancelamento && emissao.status !== "cancelada") {
					await emissaoBanco.updateEmission(db, emissao.id, { status: "cancelada" });
				}
				continue;
			}
			const destino = `recebidas/${cursor.environment}/${ev.chave}/evento-nfse-${ev.nsu}.xml`;
			await store.putDocument(db, docs, {
				key: destino,
				body: new TextEncoder().encode(ev.xml).buffer as ArrayBuffer,
				contentType: "application/xml",
				meta: { tipo: "recebida_evento_nfse", chaveAcesso: ev.chave, origem: "adn_nfse", ambiente: cursor.environment },
			});
			const inserido = await banco.inserirDocumento(db, {
				docId: nota.docId,
				environment: cursor.environment,
				nsu: ev.nsu || null,
				schema: "nfse_evento_v1",
				kind: "evento",
				accessKey: ev.chave,
				eventType: ev.tipoEvento,
				eventSeq: ev.nsu || 1,
				detail: { descricao: ev.tipoEvento, em: ev.dataHora, protocolo: null, autor: null },
				documentKey: destino,
				receivedAt: agora,
			});
			if (inserido) documentos++;
			if (ehCancelamento) {
				await banco.salvarRecebida(db, { docId: nota.docId, environment: cursor.environment, accessKey: ev.chave }, { situation: "cancelada" }, agora);
			}
		}

		const novoUlt = maiorNsuLote;
		const novoMax = Math.max(cursor.maxNsu, novoUlt);
		const terminou = lote.length < 50 || novoUlt <= cursor.ultNsu;
		cursor = await salvarCursorExtra(db, {
			...cursor,
			ultNsu: novoUlt,
			maxNsu: novoMax,
			lastAt: agora,
			nextAt: terminou || volta === 4 ? agora + ESPERA_ADNFSE_MS : 0,
			lastCode: statusProc || "OK",
			lastMessage: `${lote.length} documento(s) localizado(s) no ADN.`,
		});
		if (terminou) break;
	}

	return { consultou: true, lotes, documentos, notasNovas, cursor };
}

export async function sincronizarDfeExtra(
	db: D1Database,
	docs: R2Bucket,
	ops: Operacoes,
	cursor: CursorDfeExtra,
	agora = Date.now(),
): Promise<ResultadoSyncExtra | FalhaSyncExtra> {
	if (cursor.environment === "producao" && !(await store.getAllowProduction(db))) {
		return { ok: false, status: 422, codigo: "producao_bloqueada", mensagem: "Este cofre está travado em homologação. Libere a produção na tela /setup." };
	}
	if (cursor.nextAt > agora) {
		return { consultou: false, lotes: 0, documentos: 0, notasNovas: 0, cursor };
	}
	return cursor.tipo === "cte"
		? sincronizarCte(db, docs, ops, cursor, agora)
		: sincronizarNfse(db, docs, ops, cursor, agora);
}
