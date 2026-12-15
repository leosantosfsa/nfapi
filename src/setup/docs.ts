// Central interativa de documentação da API do cofre (OpenAPI 3.1).
// Servida tanto no painel (#documentacao) quanto na rota pública /docs,
// 100% local (sem CDN externa, compatível com CSP script-src 'self').
//
// ATENÇÃO: DOCS_JS vive dentro de String.raw: nunca usar crase (`) nem cifrão
// seguido de chave (${) no JavaScript embutido, e nunca usar innerHTML.

import { VAULT_VERSION } from "../protocol";

export const DOCS_HTML = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Documentação da API · InterNF</title>
<link rel="icon" type="image/png" href="/setup/logo.png">
<link rel="stylesheet" href="/setup/app.css">
</head>
<body class="docs-page">
<header class="docs-topbar">
	<div class="docs-topbar-brand">
		<img src="/setup/logo.png" alt="InterNF — Soluções e Tecnologia" class="docs-topbar-logo">
		<span class="docs-topbar-sep" aria-hidden="true"></span>
		<span class="docs-topbar-title">Documentação da API</span>
		<span class="badge" data-tone="info">v${VAULT_VERSION}</span>
	</div>
	<div class="docs-topbar-actions">
		<a class="secondary small-button" href="/setup">Abrir painel</a>
		<button type="button" id="docs-theme-toggle" class="icon-button theme-toggle" aria-label="Alternar tema claro e escuro">
			<span class="theme-ico-moon"><svg class="ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg></span>
			<span class="theme-ico-sun"><svg class="ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg></span>
		</button>
	</div>
</header>
<main class="docs-standalone">
	<div id="docs-standalone-root"></div>
</main>
<script src="/setup/docs.js"></script>
</body>
</html>`;

export const DOCS_JS = String.raw`(function () {
	"use strict";

	var specCache = null;
	var specPromise = null;
	var apiKeyAtual = "";
	var incluirChaveNosExemplos = false;
	var snippetUpdaters = [];
	var METODOS = ["get", "post", "put", "delete", "patch"];

	function el(tag, props, children) {
		var node = document.createElement(tag);
		Object.keys(props || {}).forEach(function (k) {
			if (k === "text") node.textContent = props[k];
			else if (k === "onclick") node.addEventListener("click", props[k]);
			else if (k === "value") node.value = props[k];
			else if (k === "checked") node.checked = Boolean(props[k]);
			else node.setAttribute(k, props[k]);
		});
		(children || []).forEach(function (c) {
			if (typeof c === "string") node.appendChild(document.createTextNode(c));
			else if (c) node.appendChild(c);
		});
		return node;
	}

	function clear(node) {
		while (node.firstChild) node.removeChild(node.firstChild);
	}

	function selo(texto, tom) {
		return el("span", { class: "badge", "data-tone": tom || "neutral", text: texto });
	}

	async function copiarTexto(texto, botao, rotuloNormal, rotuloFeito) {
		try {
			if (navigator.clipboard && navigator.clipboard.writeText) {
				await navigator.clipboard.writeText(texto);
			} else {
				var tmp = document.createElement("textarea");
				tmp.value = texto;
				tmp.setAttribute("readonly", "readonly");
				document.body.appendChild(tmp);
				tmp.select();
				document.execCommand("copy");
				tmp.remove();
			}
			botao.textContent = rotuloFeito || "Copiado!";
			setTimeout(function () { botao.textContent = rotuloNormal; }, 1800);
		} catch (err) {
			botao.textContent = "Falhou ao copiar";
			setTimeout(function () { botao.textContent = rotuloNormal; }, 1800);
		}
	}

	function baixarBlob(nome, conteudo, tipo) {
		var blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo || "application/octet-stream" });
		var url = URL.createObjectURL(blob);
		var link = el("a", { href: url, download: nome });
		document.body.appendChild(link);
		link.click();
		link.remove();
		setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
	}

	function carregarSpec(forcar) {
		if (!forcar && specCache) return Promise.resolve(specCache);
		if (!forcar && specPromise) return specPromise;
		specPromise = fetch("/v1/openapi.json").then(function (res) {
			if (!res.ok) throw new Error("Não foi possível carregar o contrato OpenAPI (HTTP " + res.status + ").");
			return res.json();
		}).then(function (json) {
			specCache = json;
			return json;
		}).catch(function (err) {
			specPromise = null;
			throw err;
		});
		return specPromise;
	}

	// ---------- Resolução de $ref e exemplos OpenAPI ----------

	function buscarRef(spec, ref) {
		if (!ref || typeof ref !== "string" || ref.indexOf("#/") !== 0) return null;
		var partes = ref.slice(2).split("/");
		var atual = spec;
		for (var i = 0; i < partes.length; i++) {
			if (!atual || typeof atual !== "object") return null;
			atual = atual[partes[i]];
		}
		return atual || null;
	}

	function resolverSchema(spec, schema, profundidade) {
		var nivel = profundidade || 0;
		if (!schema || typeof schema !== "object") return {};
		if (nivel > 5) return { type: schema.type || "object", description: schema.description };

		var base = {};
		if (schema.$ref) {
			var alvo = buscarRef(spec, schema.$ref);
			if (alvo) base = resolverSchema(spec, alvo, nivel + 1);
		}

		var combinado = Object.assign({}, base, schema);
		delete combinado.$ref;

		if (Array.isArray(combinado.allOf)) {
			var props = Object.assign({}, combinado.properties || {});
			var reqs = Array.isArray(combinado.required) ? combinado.required.slice() : [];
			var desc = combinado.description;
			combinado.allOf.forEach(function (parte) {
				var r = resolverSchema(spec, parte, nivel + 1);
				if (r.properties) Object.assign(props, r.properties);
				if (Array.isArray(r.required)) {
					r.required.forEach(function (campo) {
						if (reqs.indexOf(campo) < 0) reqs.push(campo);
					});
				}
				if (!desc && r.description) desc = r.description;
			});
			combinado.type = combinado.type || "object";
			combinado.properties = props;
			if (reqs.length) combinado.required = reqs;
			if (desc) combinado.description = desc;
			delete combinado.allOf;
		}
		return combinado;
	}

	function descreverTipo(spec, schema) {
		var s = resolverSchema(spec, schema, 0);
		if (Array.isArray(s.enum) && s.enum.length) {
			return "enum (" + s.enum.map(function (v) { return String(v); }).join(" | ") + ")";
		}
		if (Array.isArray(s.oneOf) && s.oneOf.length) {
			return s.oneOf.map(function (o) { return descreverTipo(spec, o); }).slice(0, 3).join(" | ");
		}
		if (Array.isArray(s.anyOf) && s.anyOf.length) {
			return s.anyOf.map(function (o) { return descreverTipo(spec, o); }).slice(0, 3).join(" | ");
		}
		if (Array.isArray(s.type)) return s.type.join(" | ");
		if (s.type === "array") {
			return "array<" + (s.items ? descreverTipo(spec, s.items) : "any") + ">";
		}
		if (s.format) return (s.type || "string") + " (" + s.format + ")";
		return s.type || "object";
	}

	function sintetizarExemplo(spec, schema, nivel) {
		var depth = nivel || 0;
		if (depth > 4 || !schema) return {};
		var s = resolverSchema(spec, schema, depth);
		if (s.example !== undefined) return s.example;
		if (s.default !== undefined) return s.default;
		if (Array.isArray(s.enum) && s.enum.length) return s.enum[0];
		var tipo = Array.isArray(s.type) ? s.type[0] : s.type;
		if (tipo === "string") {
			if (s.format === "date") return "2026-12-10";
			if (s.format === "date-time") return "2026-12-10T12:00:00-03:00";
			return "string";
		}
		if (tipo === "number" || tipo === "integer") return 0;
		if (tipo === "boolean") return true;
		if (tipo === "array") return s.items ? [sintetizarExemplo(spec, s.items, depth + 1)] : [];
		if (s.properties) {
			var out = {};
			var nomes = Object.keys(s.properties);
			var obrig = Array.isArray(s.required) ? s.required : [];
			nomes.slice(0, 12).forEach(function (k) {
				if (obrig.indexOf(k) >= 0 || nomes.length <= 6) {
					out[k] = sintetizarExemplo(spec, s.properties[k], depth + 1);
				}
			});
			return out;
		}
		if (Array.isArray(s.anyOf) && s.anyOf.length) return sintetizarExemplo(spec, s.anyOf[0], depth + 1);
		if (Array.isArray(s.oneOf) && s.oneOf.length) return sintetizarExemplo(spec, s.oneOf[0], depth + 1);
		return {};
	}

	function exemploDoCorpo(spec, op) {
		var jsonBody = op.requestBody && op.requestBody.content && op.requestBody.content["application/json"];
		if (!jsonBody) return null;
		if (jsonBody.example !== undefined) return jsonBody.example;
		if (jsonBody.schema) return sintetizarExemplo(spec, jsonBody.schema, 0);
		return null;
	}

	// ---------- Geração de Collection Postman v2.1 ----------

	function montarPostmanCollection(spec, baseUrl) {
		var grupos = {};
		var ordemTags = (spec.tags || []).map(function (t) { return t.name; });

		Object.keys(spec.paths || {}).forEach(function (caminho) {
			var itemPath = spec.paths[caminho] || {};
			METODOS.forEach(function (metodo) {
				var op = itemPath[metodo];
				if (!op) return;
				var tag = (op.tags && op.tags[0]) || "Geral";
				if (!grupos[tag]) {
					grupos[tag] = [];
					if (ordemTags.indexOf(tag) < 0) ordemTags.push(tag);
				}

				var params = Array.isArray(op.parameters) ? op.parameters : [];
				var pathVars = [];
				var postmanPath = caminho.replace(/\{([^}]+)\}/g, function (_, nome) {
					pathVars.push({ key: nome, value: "", description: "Parâmetro de rota" });
					return ":" + nome;
				});
				var queryParams = params.filter(function (p) { return p.in === "query"; }).map(function (p) {
					var s = resolverSchema(spec, p.schema || {}, 0);
					return {
						key: p.name,
						value: s.default !== undefined ? String(s.default) : "",
						description: p.description || "",
						disabled: !p.required
					};
				});

				var urlObj = {
					raw: "{{baseUrl}}" + postmanPath,
					host: ["{{baseUrl}}"],
					path: postmanPath.split("/").filter(Boolean)
				};
				if (pathVars.length) urlObj.variable = pathVars;
				if (queryParams.length) urlObj.query = queryParams;

				var headers = [];
				var ehPublica = Array.isArray(op.security) && op.security.length === 0;
				var ex = exemploDoCorpo(spec, op);
				var req = {
					method: metodo.toUpperCase(),
					header: headers,
					url: urlObj,
					description: op.description || op.summary || ""
				};
				if (ehPublica) req.auth = { type: "noauth" };
				if (ex !== null) {
					headers.push({ key: "Content-Type", value: "application/json" });
					req.body = {
						mode: "raw",
						raw: JSON.stringify(ex, null, 2),
						options: { raw: { language: "json" } }
					};
				}

				grupos[tag].push({
					name: (op.summary ? op.summary + " " : "") + "(" + metodo.toUpperCase() + " " + caminho + ")",
					request: req
				});
			});
		});

		return {
			info: {
				name: (spec.info && spec.info.title ? spec.info.title : "InterNF") + " · API v" + ((spec.info && spec.info.version) || ""),
				description: (spec.info && spec.info.description) || "",
				schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
			},
			auth: {
				type: "bearer",
				bearer: [{ key: "token", value: "{{apiKey}}", type: "string" }]
			},
			variable: [
				{ key: "baseUrl", value: baseUrl, type: "string" },
				{ key: "apiKey", value: "nfapi_sua_chave_aqui", type: "string" }
			],
			item: ordemTags.filter(function (tag) { return grupos[tag] && grupos[tag].length; }).map(function (tag) {
				return { name: tag, item: grupos[tag] };
			})
		};
	}

	// ---------- Geração de snippets de código ----------

	function gerarSnippet(linguagem, dados) {
		var method = dados.method.toUpperCase();
		var url = dados.url;
		var bodyStr = dados.bodyText;
		var usaAuth = !dados.ehPublica;
		var chave = usaAuth ? (incluirChaveNosExemplos && apiKeyAtual ? apiKeyAtual : "nfapi_SUA_CHAVE_AQUI") : "";

		if (linguagem === "curl") {
			var linhas = ["curl -X " + method + ' "' + url + '"'];
			if (usaAuth) linhas.push('  -H "Authorization: Bearer ' + chave + '"');
			if (bodyStr !== null) {
				linhas.push('  -H "Content-Type: application/json"');
				linhas.push("  -d '" + bodyStr.replace(/'/g, "'\\''") + "'");
			}
			return linhas.join(" \\\n");
		}

		if (linguagem === "javascript") {
			var headers = [];
			if (usaAuth) headers.push('    "Authorization": "Bearer ' + chave + '"');
			if (bodyStr !== null) headers.push('    "Content-Type": "application/json"');
			var lines = ['const response = await fetch("' + url + '", {'];
			lines.push('  method: "' + method + '",');
			if (headers.length) {
				lines.push("  headers: {");
				lines.push(headers.join(",\n"));
				lines.push("  },");
			}
			if (bodyStr !== null) {
				lines.push("  body: JSON.stringify(" + bodyStr.split("\n").join("\n  ") + "),");
			}
			lines.push("});");
			lines.push("const data = await response.json();");
			lines.push("console.log(response.status, data);");
			return lines.join("\n");
		}

		if (linguagem === "python") {
			var py = ["import requests", ""];
			py.push('url = "' + url + '"');
			py.push("headers = {");
			if (usaAuth) py.push('    "Authorization": "Bearer ' + chave + '",');
			if (bodyStr !== null) py.push('    "Content-Type": "application/json",');
			py.push("}");
			if (bodyStr !== null) {
				py.push("payload = " + bodyStr);
				py.push('resp = requests.request("' + method + '", url, headers=headers, json=payload, timeout=30)');
			} else {
				py.push('resp = requests.request("' + method + '", url, headers=headers, timeout=30)');
			}
			py.push("print(resp.status_code, resp.text)");
			return py.join("\n");
		}

		if (linguagem === "php") {
			var php = ["<?php", '$ch = curl_init("' + url + '");'];
			php.push("$headers = [");
			if (usaAuth) php.push('  "Authorization: Bearer ' + chave + '",');
			if (bodyStr !== null) php.push('  "Content-Type: application/json",');
			php.push("];");
			php.push("curl_setopt_array($ch, [");
			php.push("  CURLOPT_RETURNTRANSFER => true,");
			php.push('  CURLOPT_CUSTOMREQUEST => "' + method + '",');
			php.push("  CURLOPT_HTTPHEADER => $headers,");
			if (bodyStr !== null) {
				php.push("  CURLOPT_POSTFIELDS => '" + bodyStr.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "',");
			}
			php.push("]);");
			php.push("$body = curl_exec($ch);");
			php.push("$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);");
			php.push("curl_close($ch);");
			php.push('echo $status . "\\n" . $body;');
			return php.join("\n");
		}

		// C# HttpClient
		var cs = [
			"using System.Net.Http;",
			"using System.Net.Http.Headers;",
			"using System.Text;",
			"",
			"using var client = new HttpClient();"
		];
		if (usaAuth) {
			cs.push('client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", "' + chave + '");');
		}
		cs.push('using var req = new HttpRequestMessage(new HttpMethod("' + method + '"), "' + url + '");');
		if (bodyStr !== null) {
			var escapado = bodyStr.replace(/"/g, '""');
			cs.push('var json = @"' + escapado + '";');
			cs.push('req.Content = new StringContent(json, Encoding.UTF8, "application/json");');
		}
		cs.push("using var res = await client.SendAsync(req);");
		cs.push("var texto = await res.Content.ReadAsStringAsync();");
		cs.push('Console.WriteLine(((int)res.StatusCode) + ": " + texto);');
		return cs.join("\n");
	}

	// ---------- Renderização da árvore de schema ----------

	function renderSchemaTree(spec, schema, nivel, visitados) {
		var depth = nivel || 0;
		var seen = visitados || [];
		if (schema && schema.$ref) {
			if (seen.indexOf(schema.$ref) >= 0) {
				return el("p", { class: "muted small", text: "Referência circular (" + schema.$ref.split("/").pop() + ")." });
			}
			seen = seen.concat([schema.$ref]);
		}
		var s = resolverSchema(spec, schema, depth);
		if (!s || depth > 4) return null;

		if (s.type === "array" && s.items) {
			var boxArr = el("div", { class: "docs-schema-wrap" });
			boxArr.appendChild(el("p", { class: "small muted", text: "Lista (" + descreverTipo(spec, s) + ")" }));
			var innerArr = renderSchemaTree(spec, s.items, depth + 1, seen);
			if (innerArr) boxArr.appendChild(innerArr);
			return boxArr;
		}

		if (!s.properties) {
			var simples = el("p", { class: "small", text: descreverTipo(spec, s) + (s.description ? " — " + s.description : "") });
			return simples;
		}

		var reqSet = Array.isArray(s.required) ? s.required : [];
		var lista = el("ul", { class: "docs-schema-list" });
		Object.keys(s.properties).forEach(function (campo) {
			var propRaw = s.properties[campo];
			var prop = resolverSchema(spec, propRaw, depth + 1);
			var obrig = reqSet.indexOf(campo) >= 0;
			var head = el("div", { class: "docs-schema-row" }, [
				el("code", { class: "docs-field-name", text: campo }),
				el("span", { class: "docs-field-type", text: descreverTipo(spec, propRaw) }),
				obrig ? selo("obrigatório", "warning") : selo("opcional", "neutral")
			]);
			var li = el("li", {}, [head]);
			if (prop.description) {
				li.appendChild(el("p", { class: "docs-field-desc", text: prop.description }));
			}
			var temFilhos = Boolean(prop.properties || (prop.type === "array" && prop.items && resolverSchema(spec, prop.items, depth + 1).properties));
			if (temFilhos && depth < 3) {
				var det = el("details", { class: "docs-subschema" }, [
					el("summary", { text: "Ver campos de " + campo })
				]);
				var subTree = renderSchemaTree(spec, propRaw, depth + 1, seen);
				if (subTree) det.appendChild(subTree);
				li.appendChild(det);
			}
			lista.appendChild(li);
		});
		return lista;
	}

	// ---------- Renderização do corpo expandido de um endpoint ----------

	function formatarCaminho(caminho) {
		var span = el("span", { class: "docs-path" });
		var partes = caminho.split(/(\{[^}]+\})/g);
		partes.forEach(function (p) {
			if (!p) return;
			if (p.charAt(0) === "{" && p.charAt(p.length - 1) === "}") {
				span.appendChild(el("span", { class: "docs-param-token", text: p }));
			} else {
				span.appendChild(document.createTextNode(p));
			}
		});
		return span;
	}

	function sugestaoParametro(p, s) {
		if (s.default !== undefined) return String(s.default);
		if (Array.isArray(s.enum) && s.enum.length) return String(s.enum[0]);
		if (p.name === "uf") return "SP";
		if (p.name === "modelo") return "nfe";
		if (p.name === "ambiente") return "homologacao";
		if (p.format === "date") return "2026-12-01";
		return "";
	}

	function montarCorpoOperacao(spec, caminho, metodo, op, baseUrl) {
		var container = el("div", { class: "docs-op-body" });
		var ehPublica = Array.isArray(op.security) && op.security.length === 0;
		var params = Array.isArray(op.parameters) ? op.parameters : [];
		var paramInputs = {};
		var exObj = exemploDoCorpo(spec, op);
		var exemploJson = exObj !== null ? JSON.stringify(exObj, null, 2) : null;

		if (op.description) {
			container.appendChild(el("p", { class: "docs-desc", text: op.description }));
		}

		// 1. Parâmetros
		if (params.length) {
			container.appendChild(el("h4", { class: "docs-sec-title", text: "Parâmetros" }));
			var tbody = el("tbody");
			params.forEach(function (p) {
				var s = resolverSchema(spec, p.schema || {}, 0);
				tbody.appendChild(el("tr", {}, [
					el("td", {}, [el("code", { text: p.name })]),
					el("td", {}, [selo(p.in || "query", p.in === "path" ? "info" : "neutral")]),
					el("td", {}, [p.required ? selo("obrigatório", "warning") : selo("opcional", "neutral")]),
					el("td", { class: "mono", text: descreverTipo(spec, s) }),
					el("td", { text: p.description || (s.default !== undefined ? "Padrão: " + s.default : "—") })
				]));
			});
			container.appendChild(el("div", { class: "table-wrap docs-table-wrap" }, [
				el("table", { class: "data" }, [
					el("thead", {}, [el("tr", {}, [
						el("th", { text: "Nome" }),
						el("th", { text: "Onde" }),
						el("th", { text: "Exigência" }),
						el("th", { text: "Tipo" }),
						el("th", { text: "Descrição" })
					])]),
					tbody
				])
			]));
		}

		// 2. Corpo da requisição (schema + JSON de exemplo)
		var jsonSchema = op.requestBody && op.requestBody.content && op.requestBody.content["application/json"] && op.requestBody.content["application/json"].schema;
		if (jsonSchema || exemploJson !== null) {
			container.appendChild(el("h4", { class: "docs-sec-title", text: "Corpo da requisição (application/json)" }));
			if (jsonSchema) {
				var detSchema = el("details", { class: "docs-schema-box" }, [
					el("summary", { text: "Explorar estrutura e campos aceitos" })
				]);
				var tree = renderSchemaTree(spec, jsonSchema, 0, []);
				if (tree) detSchema.appendChild(tree);
				container.appendChild(detSchema);
			}
			if (exemploJson !== null) {
				var exWrap = el("div", { class: "docs-code-wrap" });
				var btnCopyEx = el("button", { type: "button", class: "secondary small-button", text: "Copiar JSON" });
				btnCopyEx.addEventListener("click", function () { copiarTexto(exemploJson, btnCopyEx, "Copiar JSON", "Copiado!"); });
				exWrap.appendChild(el("div", { class: "docs-code-bar" }, [
					el("span", { class: "muted small", text: "Exemplo de payload" }),
					btnCopyEx
				]));
				exWrap.appendChild(el("pre", { class: "docs-code" }, [el("code", { text: exemploJson })]));
				container.appendChild(exWrap);
			}
		}

		// 3. Respostas
		if (op.responses) {
			container.appendChild(el("h4", { class: "docs-sec-title", text: "Respostas" }));
			var respList = el("ul", { class: "docs-resp-list" });
			Object.keys(op.responses).forEach(function (status) {
				var r = op.responses[status] || {};
				var tom = status.charAt(0) === "2" ? "success" : (status.charAt(0) === "5" ? "danger" : "warning");
				var tipos = r.content ? Object.keys(r.content).join(", ") : "";
				respList.appendChild(el("li", {}, [
					selo(status, tom),
					el("span", { text: r.description || "" }),
					tipos ? el("code", { class: "muted small", text: tipos }) : null
				]));
			});
			container.appendChild(respList);
		}

		// Auxiliar para montar a URL a partir dos parâmetros do Testar na hora
		function urlAtual(paraExecucao) {
			var p = caminho;
			params.filter(function (item) { return item.in === "path"; }).forEach(function (item) {
				var val = paramInputs[item.name] ? paramInputs[item.name].value.trim() : "";
				if (val) p = p.replace("{" + item.name + "}", encodeURIComponent(val));
				else if (!paraExecucao) p = p.replace("{" + item.name + "}", "{" + item.name + "}");
			});
			var qs = [];
			params.filter(function (item) { return item.in === "query"; }).forEach(function (item) {
				var val = paramInputs[item.name] ? paramInputs[item.name].value.trim() : "";
				if (val) qs.push(encodeURIComponent(item.name) + "=" + encodeURIComponent(val));
			});
			return baseUrl + p + (qs.length ? "?" + qs.join("&") : "");
		}

		// 4. Snippets prontos em múltiplas linguagens
		container.appendChild(el("h4", { class: "docs-sec-title", text: "Exemplos de integração" }));
		var langs = [
			["curl", "cURL"],
			["javascript", "JavaScript"],
			["python", "Python"],
			["php", "PHP"],
			["csharp", "C#"]
		];
		var langAtiva = "curl";
		var tabs = el("div", { class: "docs-tabs", role: "tablist" });
		var codePre = el("pre", { class: "docs-code" });
		var codeNode = el("code");
		codePre.appendChild(codeNode);
		var copyCodeBtn = el("button", { type: "button", class: "secondary small-button", text: "Copiar código" });
		var bodyTextarea = null;

		function atualizarSnippet() {
			var codigo = gerarSnippet(langAtiva, {
				method: metodo,
				url: urlAtual(false),
				ehPublica: ehPublica,
				bodyText: bodyTextarea ? bodyTextarea.value.trim() : exemploJson
			});
			codeNode.textContent = codigo;
		}
		snippetUpdaters.push(atualizarSnippet);

		langs.forEach(function (par) {
			var b = el("button", {
				type: "button",
				class: "docs-tab",
				role: "tab",
				"aria-selected": par[0] === langAtiva ? "true" : "false",
				text: par[1]
			});
			b.addEventListener("click", function () {
				langAtiva = par[0];
				tabs.querySelectorAll(".docs-tab").forEach(function (t) { t.setAttribute("aria-selected", "false"); });
				b.setAttribute("aria-selected", "true");
				atualizarSnippet();
			});
			tabs.appendChild(b);
		});

		copyCodeBtn.addEventListener("click", function () {
			copiarTexto(codeNode.textContent || "", copyCodeBtn, "Copiar código", "Copiado!");
		});

		container.appendChild(el("div", { class: "docs-code-wrap" }, [
			el("div", { class: "docs-code-bar" }, [tabs, copyCodeBtn]),
			codePre
		]));

		// 5. Playground "Testar na hora"
		var tryBox = el("div", { class: "docs-try" });
		tryBox.appendChild(el("div", { class: "docs-try-head" }, [
			el("h4", { class: "docs-sec-title", text: "Testar na hora" }),
			ehPublica ? selo("Rota pública (sem chave)", "success") : selo("Usa Bearer do topo", "info")
		]));

		if (params.length) {
			var pGrid = el("div", { class: "grid docs-try-params" });
			params.forEach(function (item) {
				var s = resolverSchema(spec, item.schema || {}, 0);
				var input = el("input", {
					type: "text",
					value: sugestaoParametro(item, s),
					placeholder: item.name + (item.required ? " (obrigatório)" : "")
				});
				input.addEventListener("input", atualizarSnippet);
				paramInputs[item.name] = input;
				pGrid.appendChild(el("div", { class: "field" }, [
					el("label", { text: item.name + (item.in === "path" ? " (rota)" : " (query)") + (item.required ? " *" : "") }),
					input
				]));
			});
			tryBox.appendChild(pGrid);
		}

		if (exemploJson !== null) {
			bodyTextarea = el("textarea", { rows: "10", class: "docs-try-json", spellcheck: "false" });
			bodyTextarea.value = exemploJson;
			bodyTextarea.addEventListener("input", atualizarSnippet);
			var btnReset = el("button", { type: "button", class: "secondary small-button", text: "Restaurar exemplo" });
			btnReset.addEventListener("click", function () {
				bodyTextarea.value = exemploJson;
				atualizarSnippet();
			});
			tryBox.appendChild(el("div", { class: "field" }, [
				el("div", { class: "docs-code-bar" }, [
					el("label", { text: "Payload JSON" }),
					btnReset
				]),
				bodyTextarea
			]));
		}

		var sendBtn = el("button", { type: "button", class: "primary", text: "Enviar requisição" });
		var respBox = el("div", { class: "docs-resp-box", hidden: "hidden" });
		tryBox.appendChild(el("div", { class: "row" }, [sendBtn]));
		tryBox.appendChild(respBox);
		container.appendChild(tryBox);

		atualizarSnippet();

		sendBtn.addEventListener("click", async function () {
			clear(respBox);
			respBox.hidden = false;

			// Confere parâmetros de rota obrigatórios
			var faltando = params.filter(function (item) {
				return item.in === "path" && (!paramInputs[item.name] || !paramInputs[item.name].value.trim());
			});
			if (faltando.length) {
				respBox.appendChild(el("p", { class: "alert", text: "Preencha o parâmetro de rota: " + faltando.map(function (f) { return f.name; }).join(", ") + "." }));
				return;
			}

			var init = { method: metodo.toUpperCase(), headers: {} };
			if (!ehPublica) {
				if (!apiKeyAtual) {
					respBox.appendChild(el("p", { class: "notice warning", text: "Cole uma chave de API no campo acima para testar rotas autenticadas (/v1/*)." }));
					return;
				}
				init.headers.authorization = "Bearer " + apiKeyAtual;
			}

			if (bodyTextarea) {
				var bruto = bodyTextarea.value.trim();
				var parsed = null;
				try {
					parsed = JSON.parse(bruto);
				} catch (err) {
					respBox.appendChild(el("p", { class: "alert", text: "JSON inválido no payload: " + err.message }));
					return;
				}
				if (["POST", "PUT", "DELETE"].indexOf(init.method) >= 0 && parsed && parsed.ambiente === "producao") {
					if (!confirm("Atenção: o payload aponta para o ambiente de PRODUÇÃO e pode transmitir documento fiscal real. Deseja continuar?")) {
						respBox.appendChild(el("p", { class: "muted small", text: "Envio cancelado." }));
						return;
					}
				}
				init.headers["content-type"] = "application/json";
				init.body = JSON.stringify(parsed);
			}

			sendBtn.disabled = true;
			respBox.appendChild(el("p", { class: "muted small", text: "Enviando para " + urlAtual(true) + "…" }));
			var inicio = performance.now();
			try {
				var res = await fetch(urlAtual(true), init);
				var ms = Math.round(performance.now() - inicio);
				var ct = res.headers.get("content-type") || "application/octet-stream";
				clear(respBox);
				var tomStatus = res.status >= 500 ? "danger" : (res.status >= 400 ? "warning" : "success");
				respBox.appendChild(el("div", { class: "docs-resp-meta" }, [
					selo("HTTP " + res.status, tomStatus),
					el("span", { class: "muted small mono", text: ms + " ms" }),
					el("span", { class: "muted small mono", text: ct })
				]));

				if (ct.indexOf("application/json") >= 0) {
					var txtJson = await res.text();
					var formatado = txtJson;
					try { formatado = JSON.stringify(JSON.parse(txtJson), null, 2); } catch (e) {}
					respBox.appendChild(el("pre", { class: "docs-code" }, [el("code", { text: formatado })]));
				} else if (ct.indexOf("xml") >= 0 || ct.indexOf("text/") >= 0) {
					var txt = await res.text();
					respBox.appendChild(el("pre", { class: "docs-code" }, [el("code", { text: txt })]));
				} else {
					var blob = await res.blob();
					var ext = ct.indexOf("pdf") >= 0 ? "pdf" : (ct.indexOf("zip") >= 0 ? "zip" : (ct.indexOf("png") >= 0 ? "png" : "bin"));
					var btnDown = el("button", { type: "button", class: "secondary small-button", text: "Baixar arquivo (" + blob.size + " bytes)" });
					btnDown.addEventListener("click", function () { baixarBlob("resposta." + ext, blob, ct); });
					respBox.appendChild(el("div", { class: "row" }, [btnDown]));
				}
			} catch (err) {
				clear(respBox);
				respBox.appendChild(el("p", { class: "alert", text: "Erro na requisição: " + err.message }));
			} finally {
				sendBtn.disabled = false;
			}
		});

		return container;
	}

	// ---------- Montagem da central de documentação ----------

	function montarInterface(root, spec, opts) {
		clear(root);
		snippetUpdaters = [];
		var baseUrl = window.location.origin;
		var wrap = el("div", { class: "docs-root" });

		// 1. Guia rápido de integração
		var urlCode = el("code", { class: "mono docs-baseurl", text: baseUrl });
		var btnCopyUrl = el("button", { type: "button", class: "secondary small-button", text: "Copiar URL" });
		btnCopyUrl.addEventListener("click", function () { copiarTexto(baseUrl, btnCopyUrl, "Copiar URL", "Copiada!"); });

		var btnOpenApi = el("button", { type: "button", class: "secondary small-button", text: "Baixar openapi.json" });
		btnOpenApi.addEventListener("click", function () {
			baixarBlob("internf-openapi.json", JSON.stringify(spec, null, 2), "application/json; charset=utf-8");
		});

		var btnPostman = el("button", { type: "button", class: "primary small-button", text: "Baixar Collection Postman" });
		btnPostman.addEventListener("click", function () {
			var col = montarPostmanCollection(spec, baseUrl);
			baixarBlob("internf-postman-collection.json", JSON.stringify(col, null, 2), "application/json; charset=utf-8");
		});

		var acoes = [btnPostman, btnOpenApi];
		if (!opts.standalone && !opts.ehContador) {
			acoes.push(el("a", { href: "#chaves", class: "secondary small-button", text: "Gerenciar chaves de API" }));
		}
		if (!opts.standalone) {
			acoes.push(el("a", { href: "/docs", target: "_blank", rel: "noopener", class: "secondary small-button", text: "Abrir link público (/docs)" }));
		}

		var guia = el("section", { class: "card docs-hero" }, [
			el("div", { class: "docs-hero-head" }, [
				el("div", {}, [
					el("p", { class: "eyebrow", text: "Guia rápido de integração" }),
					el("h2", { text: "Conecte seu ERP ou PDV à InterNF" }),
					el("p", { class: "muted small", text: (spec.info && spec.info.description) || "" })
				]),
				el("div", { class: "docs-url-bar" }, [
					el("span", { class: "muted small", text: "URL base:" }),
					urlCode,
					btnCopyUrl
				])
			]),
			el("div", { class: "docs-quickgrid" }, [
				el("div", { class: "docs-quickitem" }, [
					el("strong", { text: "1. Autenticação Bearer" }),
					el("p", { class: "small muted", text: "Envie Authorization: Bearer nfapi_... em /v1/*. Use chaves de homologação para testes e libere produção apenas após homologar." })
				]),
				el("div", { class: "docs-quickitem" }, [
					el("strong", { text: "2. Idempotência (referencia)" }),
					el("p", { class: "small muted", text: "Informe referencia única por documento. Se a conexão cair, repetir o POST devolve a mesma nota sem duplicar numeração." })
				]),
				el("div", { class: "docs-quickitem" }, [
					el("strong", { text: "3. Erros padronizados" }),
					el("p", { class: "small muted", text: 'Respostas de falha seguem sempre { "erro": { "codigo", "mensagem" } }. Em NF-e/NFC-e, campo indica o atributo rejeitado.' })
				])
			]),
			el("div", { class: "row docs-actions" }, acoes)
		]);
		wrap.appendChild(guia);

		// 2. Barra de chave para testes interativos
		var keyInput = el("input", {
			type: "password",
			autocomplete: "off",
			value: apiKeyAtual,
			placeholder: "nfapi_... (opcional, para testar chamadas e preencher snippets)"
		});
		var keyToggle = el("button", { type: "button", class: "secondary small-button", text: "Mostrar" });
		var keyCheck = el("input", { type: "checkbox" });
		keyCheck.checked = incluirChaveNosExemplos;

		function atualizarSnippets() {
			snippetUpdaters.forEach(function (fn) { fn(); });
		}
		keyInput.addEventListener("input", function () {
			apiKeyAtual = keyInput.value.trim();
			atualizarSnippets();
		});
		keyToggle.addEventListener("click", function () {
			var mostrar = keyInput.type === "password";
			keyInput.type = mostrar ? "text" : "password";
			keyToggle.textContent = mostrar ? "Ocultar" : "Mostrar";
		});
		keyCheck.addEventListener("change", function () {
			incluirChaveNosExemplos = keyCheck.checked;
			atualizarSnippets();
		});

		wrap.appendChild(el("section", { class: "card docs-key-bar" }, [
			el("div", { class: "docs-key-grid" }, [
				el("div", { class: "field compact grow" }, [
					el("label", { text: "Chave de API para testes interativos" }),
					el("div", { class: "docs-key-row" }, [keyInput, keyToggle])
				]),
				el("label", { class: "check docs-key-check" }, [
					keyCheck,
					el("span", { class: "small", text: "Incluir chave nos exemplos de código" })
				])
			]),
			el("p", { class: "hint", text: "Mantida apenas em memória nesta aba; prefira uma chave de homologação para testes." })
		]));

		// 3. Coletar todas as operações agrupadas por tag
		var operacoes = [];
		var porTag = {};
		var ordemTags = (spec.tags || []).map(function (t) { return t.name; });

		Object.keys(spec.paths || {}).forEach(function (caminho) {
			var itemPath = spec.paths[caminho] || {};
			METODOS.forEach(function (metodo) {
				var op = itemPath[metodo];
				if (!op) return;
				var tag = (op.tags && op.tags[0]) || "Geral";
				if (!porTag[tag]) {
					porTag[tag] = [];
					if (ordemTags.indexOf(tag) < 0) ordemTags.push(tag);
				}
				var registro = {
					caminho: caminho,
					metodo: metodo,
					op: op,
					tag: tag,
					textoBusca: (metodo + " " + caminho + " " + (op.summary || "") + " " + (op.description || "") + " " + tag).toLowerCase()
				};
				porTag[tag].push(registro);
				operacoes.push(registro);
			});
		});

		// 4. Busca e filtro por tag
		var tagAtiva = "Todas";
		var searchInput = el("input", {
			type: "search",
			placeholder: "Buscar por rota, resumo ou método (ex.: /v1/nfe, cancelar, PDF, IBSCBS)..."
		});
		var countLabel = el("span", { class: "muted small" });
		var tagsBar = el("div", { class: "docs-tags" });
		var groupsContainer = el("div", { class: "docs-groups" });

		function renderTags() {
			clear(tagsBar);
			var todasBtn = el("button", {
				type: "button",
				class: "docs-tag-btn",
				"aria-pressed": tagAtiva === "Todas" ? "true" : "false",
				text: "Todas (" + operacoes.length + ")"
			});
			todasBtn.addEventListener("click", function () {
				tagAtiva = "Todas";
				renderTags();
				aplicarFiltro();
			});
			tagsBar.appendChild(todasBtn);

			ordemTags.forEach(function (tag) {
				var lista = porTag[tag] || [];
				if (!lista.length) return;
				var btn = el("button", {
					type: "button",
					class: "docs-tag-btn",
					"aria-pressed": tagAtiva === tag ? "true" : "false",
					text: tag + " (" + lista.length + ")"
				});
				btn.addEventListener("click", function () {
					tagAtiva = tag;
					renderTags();
					aplicarFiltro();
				});
				tagsBar.appendChild(btn);
			});
		}

		// Constrói os grupos e elementos <details> uma vez e apenas mostra/esconde no filtro
		var gruposDom = [];
		ordemTags.forEach(function (tag) {
			var lista = porTag[tag] || [];
			if (!lista.length) return;
			var sec = el("section", { class: "docs-group" });
			sec.appendChild(el("h2", { class: "docs-group-title", text: tag }));
			var items = [];
			lista.forEach(function (item) {
				var ehPublica = Array.isArray(item.op.security) && item.op.security.length === 0;
				var summary = el("summary", { class: "docs-op-head" }, [
					el("span", { class: "docs-method", "data-method": item.metodo.toUpperCase(), text: item.metodo.toUpperCase() }),
					formatarCaminho(item.caminho),
					el("span", { class: "docs-op-summary", text: item.op.summary || "" }),
					ehPublica ? selo("Público", "neutral") : null
				]);
				var details = el("details", { class: "docs-op" }, [summary]);
				var montado = false;
				details.addEventListener("toggle", function () {
					if (details.open && !montado) {
						montado = true;
						details.appendChild(montarCorpoOperacao(spec, item.caminho, item.metodo, item.op, baseUrl));
					}
				});
				sec.appendChild(details);
				items.push({ item: item, node: details });
			});
			groupsContainer.appendChild(sec);
			gruposDom.push({ tag: tag, node: sec, items: items });
		});

		function aplicarFiltro() {
			var termo = searchInput.value.trim().toLowerCase();
			var visiveis = 0;
			gruposDom.forEach(function (g) {
				var countGrupo = 0;
				g.items.forEach(function (entry) {
					var bateTag = tagAtiva === "Todas" || entry.item.tag === tagAtiva;
					var bateTexto = !termo || entry.item.textoBusca.indexOf(termo) >= 0;
					var mostrar = bateTag && bateTexto;
					entry.node.hidden = !mostrar;
					if (mostrar) {
						countGrupo++;
						visiveis++;
					}
				});
				g.node.hidden = countGrupo === 0;
			});
			countLabel.textContent = "Exibindo " + visiveis + " de " + operacoes.length + " endpoints";
		}

		searchInput.addEventListener("input", aplicarFiltro);
		renderTags();
		aplicarFiltro();

		wrap.appendChild(el("section", { class: "card docs-toolbar" }, [
			el("div", { class: "docs-search-row" }, [searchInput, countLabel]),
			tagsBar
		]));
		wrap.appendChild(groupsContainer);

		// 5. Tabela de códigos de erro estáveis (x-codigos)
		var codigos = spec.components &&
			spec.components.schemas &&
			spec.components.schemas.Erro &&
			spec.components.schemas.Erro.properties &&
			spec.components.schemas.Erro.properties.erro &&
			spec.components.schemas.Erro.properties.erro.properties &&
			spec.components.schemas.Erro.properties.erro.properties.codigo &&
			spec.components.schemas.Erro.properties.erro.properties.codigo["x-codigos"];

		if (codigos && typeof codigos === "object") {
			var chavesCodigos = Object.keys(codigos).sort();
			var erroFiltro = el("input", { type: "search", placeholder: "Filtrar códigos de erro (ex.: rejeicao, certificado, nfse)..." });
			var erroTbody = el("tbody");
			var linhasErro = chavesCodigos.map(function (c) {
				var tr = el("tr", {}, [
					el("td", {}, [el("code", { text: c })]),
					el("td", { text: String(codigos[c]) })
				]);
				erroTbody.appendChild(tr);
				return { texto: (c + " " + codigos[c]).toLowerCase(), tr: tr };
			});
			erroFiltro.addEventListener("input", function () {
				var q = erroFiltro.value.trim().toLowerCase();
				linhasErro.forEach(function (l) {
					l.tr.hidden = Boolean(q && l.texto.indexOf(q) < 0);
				});
			});
			var errCard = el("details", { class: "card docs-errors" }, [
				el("summary", { text: "Tabela de códigos de erro (" + chavesCodigos.length + ")" }),
				el("div", { class: "docs-errors-body" }, [
					erroFiltro,
					el("div", { class: "table-wrap docs-table-wrap" }, [
						el("table", { class: "data" }, [
							el("thead", {}, [el("tr", {}, [el("th", { text: "Código" }), el("th", { text: "Significado" })])]),
							erroTbody
						])
					])
				])
			]);
			wrap.appendChild(errCard);
		}

		root.appendChild(wrap);
	}

	async function mount(root, opts) {
		if (!root) return;
		var opcoes = opts || { standalone: false, ehContador: false };
		clear(root);
		root.appendChild(el("section", { class: "card" }, [
			el("p", { class: "muted", text: "Carregando documentação OpenAPI da API…" })
		]));
		try {
			var spec = await carregarSpec(false);
			montarInterface(root, spec, opcoes);
		} catch (err) {
			clear(root);
			var retry = el("button", { type: "button", class: "secondary", text: "Tentar novamente" });
			retry.addEventListener("click", function () {
				specCache = null;
				mount(root, opcoes);
			});
			root.appendChild(el("section", { class: "card" }, [
				el("p", { class: "alert", text: err.message }),
				el("div", { class: "row" }, [retry])
			]));
		}
	}

	window.InterNFDocs = { mount: mount };

	var THEME_KEY = "internf_theme";
	function temaEfetivoDocs() {
		var attr = document.documentElement.getAttribute("data-theme");
		if (attr === "light" || attr === "dark") return attr;
		return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
	}
	function aplicarTemaDocs(modo, salvar) {
		if (modo === "light" || modo === "dark") {
			document.documentElement.setAttribute("data-theme", modo);
			if (salvar) { try { localStorage.setItem(THEME_KEY, modo); } catch (e) {} }
		}
		var btn = document.getElementById("docs-theme-toggle");
		if (btn) {
			var texto = temaEfetivoDocs() === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro";
			btn.setAttribute("aria-label", texto);
			btn.setAttribute("title", texto);
		}
	}

	function autoMount() {
		try { aplicarTemaDocs(localStorage.getItem(THEME_KEY), false); } catch (e) { aplicarTemaDocs(null, false); }
		var btn = document.getElementById("docs-theme-toggle");
		if (btn) {
			btn.addEventListener("click", function () {
				aplicarTemaDocs(temaEfetivoDocs() === "dark" ? "light" : "dark", true);
			});
		}
		var standaloneRoot = document.getElementById("docs-standalone-root");
		if (standaloneRoot) mount(standaloneRoot, { standalone: true, ehContador: false });
	}
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", autoMount);
	else autoMount();
})();`;
