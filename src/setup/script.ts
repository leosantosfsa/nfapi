// Comportamento do painel do emitente. Texto vindo do servidor entra sempre por
// textContent. Este arquivo vive dentro de String.raw: não usar crase nem
// cifrão seguido de chave no código abaixo.

export const SETUP_JS = String.raw`(function () {
	"use strict";
	var secret = "";
	var state = null;
	var atualizacao = null;
	var distribuicoes = [];
	var distribuicoesCte = [];
	var distribuicoesNfse = [];
	var $ = function (id) { return document.getElementById(id); };
	var ehContador = function () { return Boolean(state && state.perfil === "contador"); };

	// ---------- Utilidades ----------

	function el(tag, props, children) {
		var node = document.createElement(tag);
		Object.keys(props || {}).forEach(function (k) {
			if (k === "text") node.textContent = props[k];
			else if (k === "onclick") node.addEventListener("click", props[k]);
			else node.setAttribute(k, props[k]);
		});
		(children || []).forEach(function (c) { if (c) node.appendChild(c); });
		return node;
	}
	function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
	function date(iso) { return iso ? new Date(iso).toLocaleString("pt-BR") : "—"; }
	function dia(iso) { return iso ? new Date(iso).toLocaleDateString("pt-BR") : "—"; }
	function hora(iso) { return iso ? new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : ""; }
	function dinheiro(v) { return v === null || v === undefined ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
	function plural(n, um, varios) { return n + " " + (n === 1 ? um : varios); }
	function dois(n) { return String(n).padStart(2, "0"); }
	function isoDia(d) { return d.getFullYear() + "-" + dois(d.getMonth() + 1) + "-" + dois(d.getDate()); }
	function documento(doc) {
		if (!doc) return "";
		if (/^\d{14}$/.test(doc)) return doc.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
		if (/^\d{11}$/.test(doc)) return doc.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
		return doc;
	}
	function selo(texto, tom) { return el("span", { class: "badge", "data-tone": tom || "neutral", text: texto }); }

	async function api(method, path, body) {
		var init = { method: method, headers: { authorization: "Bearer " + secret } };
		if (body instanceof FormData) init.body = body;
		else if (body instanceof Blob) {
			// Arquivo enviado como está (o logotipo).
			init.headers["content-type"] = body.type || "application/octet-stream";
			init.body = body;
		} else if (body !== undefined) {
			init.headers["content-type"] = "application/json";
			init.body = JSON.stringify(body);
		}
		var res = await fetch(path, init);
		var json = await res.json().catch(function () { return null; });
		if (!res.ok) {
			var detalhe = json && ((json.error && json.error.message) || (json.erro && json.erro.mensagem));
			throw new Error(detalhe || ("Erro HTTP " + res.status));
		}
		return json;
	}

	async function busy(button, task) {
		// Formulário enviado pelo teclado pode não informar o botão.
		if (button) button.disabled = true;
		try { return await task(); } finally { if (button) button.disabled = false; }
	}

	// Mensagem de resultado de uma ação (some quando o texto é vazio).
	function message(id, text, kind) {
		var node = $(id);
		node.textContent = text;
		node.className = kind || "";
	}
	// Erro de carregamento de uma tela.
	function erro(id, text) {
		$(id).textContent = text || "";
		$(id).hidden = !text;
	}

	async function copiar(campo, botao, feito) {
		campo.select();
		try {
			await navigator.clipboard.writeText(campo.value);
			botao.textContent = feito;
		} catch (e) {
			document.execCommand("copy");
		}
	}

	async function baixarDe(caminho, nome) {
		var res = await fetch(caminho, { headers: { authorization: "Bearer " + secret } });
		if (!res.ok) throw new Error("Não foi possível baixar o arquivo (HTTP " + res.status + ").");
		var url = URL.createObjectURL(await res.blob());
		var link = el("a", { href: url, download: nome });
		document.body.appendChild(link);
		link.click();
		link.remove();
		URL.revokeObjectURL(url);
	}

	// Período escolhido num seletor: devolve os dias inicial e final (AAAA-MM-DD), ou nada para "todo o histórico".
	function periodo(prefixo) {
		var valor = $(prefixo + "-periodo").value;
		var hoje = new Date();
		if (valor === "tudo") return {};
		if (valor === "datas") return { de: $(prefixo + "-de").value || undefined, ate: $(prefixo + "-ate").value || undefined };
		if (valor === "mes") return { de: isoDia(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), ate: isoDia(hoje) };
		if (valor === "mes-passado") return { de: isoDia(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)), ate: isoDia(new Date(hoje.getFullYear(), hoje.getMonth(), 0)) };
		if (valor === "ano") return { de: isoDia(new Date(hoje.getFullYear(), 0, 1)), ate: isoDia(hoje) };
		var inicio = new Date(hoje);
		inicio.setDate(hoje.getDate() - (Number(valor) - 1));
		return { de: isoDia(inicio), ate: isoDia(hoje) };
	}
	function consulta(campos) {
		var partes = [];
		Object.keys(campos).forEach(function (k) {
			if (campos[k] !== undefined && campos[k] !== null && campos[k] !== "") partes.push(k + "=" + encodeURIComponent(campos[k]));
		});
		return partes.length ? "?" + partes.join("&") : "";
	}
	// Mostra os campos de data só quando o período é "Escolher datas".
	function ligarDatas(prefixo) {
		var ajustar = function () {
			var escolher = $(prefixo + "-periodo").value === "datas";
			$(prefixo + "-filtros").querySelectorAll("[data-datas]").forEach(function (campo) { campo.hidden = !escolher; });
		};
		$(prefixo + "-periodo").addEventListener("change", ajustar);
		ajustar();
	}
	function paginas(id, r, ir) {
		var box = $(id);
		clear(box);
		var total = Math.max(Math.ceil(r.total / r.porPagina), 1);
		if (r.total <= r.porPagina) return;
		var anterior = el("button", { type: "button", class: "secondary small-button", text: "Anterior" });
		var proxima = el("button", { type: "button", class: "secondary small-button", text: "Próxima" });
		anterior.disabled = r.pagina <= 1;
		proxima.disabled = r.pagina >= total;
		anterior.addEventListener("click", function () { ir(r.pagina - 1); });
		proxima.addEventListener("click", function () { ir(r.pagina + 1); });
		box.appendChild(el("span", { text: "Página " + r.pagina + " de " + total }));
		box.appendChild(el("div", { class: "row" }, [anterior, proxima]));
	}
	// Linha de tabela que abre o detalhe com o clique ou com Enter.
	function linha(celulas, abrir) {
		var tr = el("tr", { tabindex: "0" }, celulas);
		tr.addEventListener("click", function () { abrir(tr); });
		tr.addEventListener("keydown", function (ev) { if (ev.key === "Enter") abrir(tr); });
		return tr;
	}
	function celula(principal, secundario, classe) {
		var td = el("td", classe ? { class: classe } : {});
		td.appendChild(document.createTextNode(principal));
		if (secundario) td.appendChild(el("span", { class: "sub", text: secundario }));
		return td;
	}

	// ---------- Detalhe (painel lateral) ----------

	var linhaAberta = null;
	function abrirDetalhe(rotulo, titulo, tr, largo) {
		if (linhaAberta) linhaAberta.removeAttribute("aria-selected");
		linhaAberta = tr || null;
		if (linhaAberta) linhaAberta.setAttribute("aria-selected", "true");
		$("drawer-kicker").textContent = rotulo;
		$("drawer-title").textContent = titulo;
		clear($("drawer-body"));
		$("drawer-body").appendChild(el("p", { class: "muted", text: "Carregando…" }));
		if (largo) $("drawer").classList.add("wide");
		else $("drawer").classList.remove("wide");
		$("drawer").hidden = false;
		$("backdrop").hidden = false;
		$("backdrop").classList.add("over");
		$("drawer-close").focus();
		return $("drawer-body");
	}
	function fecharDetalhe() {
		if (linhaAberta) { linhaAberta.removeAttribute("aria-selected"); linhaAberta.focus(); }
		linhaAberta = null;
		$("drawer").hidden = true;
		$("drawer").classList.remove("wide");
		$("backdrop").classList.remove("over");
		$("backdrop").hidden = !$("sidebar").classList.contains("open");
	}
	function dados(pares) {
		var dl = el("dl");
		pares.forEach(function (p) {
			if (p[1] === null || p[1] === undefined || p[1] === "") return;
			dl.appendChild(el("dt", { text: p[0] }));
			dl.appendChild(el("dd", p[2] ? { class: p[2], text: String(p[1]) } : { text: String(p[1]) }));
		});
		return dl;
	}
	function aviso(corpo, id) {
		var p = el("p", { id: id, role: "status" });
		corpo.appendChild(p);
		return p;
	}

	// ---------- Visão geral ----------

	var MODELOS = { nfse: "NFS-e", nfe: "NF-e", nfce: "NFC-e" };

	function indicador(rotulo, valor, detalhe, destaque) {
		return el("div", { class: "metric" + (destaque ? " featured" : "") }, [
			el("span", { text: rotulo }), el("strong", { text: valor }), el("small", { text: detalhe })
		]);
	}

	function grafico(r) {
		var box = $("vg-chart");
		clear(box);
		var antigo = box.parentNode.querySelector(".chart-axis");
		if (antigo) antigo.remove();
		var porDia = {};
		r.emitidas.porDia.forEach(function (d) { porDia[d.dia] = d; });
		var inicio = new Date(r.periodo.de + "T12:00:00");
		var fim = new Date(r.periodo.ate + "T12:00:00");
		var dias = Math.round((fim - inicio) / 86400000) + 1;
		// Períodos longos são somados por mês.
		var porMes = dias > 92;
		var pontos = [];
		var cursor = new Date(inicio);
		while (cursor <= fim) {
			var chave = isoDia(cursor);
			var d = porDia[chave] || { quantidade: 0, valor: 0 };
			var rotulo = porMes ? cursor.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }) : dois(cursor.getDate()) + "/" + dois(cursor.getMonth() + 1);
			var ultimo = pontos[pontos.length - 1];
			if (porMes && ultimo && ultimo.rotulo === rotulo) { ultimo.quantidade += d.quantidade; ultimo.valor += d.valor; }
			else pontos.push({ rotulo: rotulo, quantidade: d.quantidade, valor: d.valor });
			cursor.setDate(cursor.getDate() + 1);
		}
		var maior = pontos.reduce(function (m, p) { return Math.max(m, p.valor); }, 0);
		var vazio = r.emitidas.autorizadas.quantidade === 0;
		$("vg-chart-empty").hidden = !vazio;
		box.hidden = vazio;
		$("vg-chart-total").textContent = vazio ? "" : plural(r.emitidas.autorizadas.quantidade, "nota", "notas") + " · " + dinheiro(r.emitidas.autorizadas.valor);
		if (vazio) return;
		pontos.forEach(function (p) {
			var barra = el("span");
			// A altura entra pela propriedade (a CSP do cofre não aceita atributo style).
			barra.style.height = (maior > 0 ? Math.max((p.valor / maior) * 100, p.valor > 0 ? 2 : 0) : 0) + "%";
			box.appendChild(el("div", { class: "bar" + (p.valor > 0 ? "" : " zero"), title: p.rotulo + ": " + dinheiro(p.valor) + " em " + plural(p.quantidade, "nota", "notas") }, [barra]));
		});
		box.parentNode.insertBefore(el("div", { class: "chart-axis" }, [
			el("span", { text: pontos[0].rotulo }), el("span", { text: pontos[pontos.length - 1].rotulo })
		]), box.nextSibling);
	}

	function atencao(r) {
		var lista = $("vg-atencao");
		clear(lista);
		var item = function (tom, titulo, texto, destino, rotulo) {
			var li = el("li", { "data-tone": tom }, [el("strong", { text: titulo })]);
			if (texto) li.appendChild(document.createTextNode(texto + " "));
			if (destino) li.appendChild(el("a", { href: destino, text: rotulo }));
			lista.appendChild(li);
		};
		var cert = r.certificado;
		if (!cert) item("danger", "Sem certificado digital", "O cofre não emite nem consulta nada sem ele.", ehContador() ? null : "#configuracao", "Instalar");
		else {
			var faltam = Math.floor((new Date(cert.notAfter) - Date.now()) / 86400000);
			if (faltam < 0) item("danger", "Certificado vencido", "Venceu em " + dia(cert.notAfter) + ".", ehContador() ? null : "#configuracao", "Trocar");
			else if (faltam < 30) item("warning", "Certificado vence em " + plural(faltam, "dia", "dias"), "Instale o novo antes de " + dia(cert.notAfter) + ".", ehContador() ? null : "#configuracao", "Trocar");
		}
		if (!r.producaoLiberada) item("info", "Produção bloqueada", "O cofre só emite documentos de homologação.", ehContador() ? null : "#configuracao", "Liberar");
		if (r.contingenciaPendente > 0) item("warning", plural(r.contingenciaPendente, "NFC-e em contingência", "NFC-e em contingência"), "Aguardando a transmissão à SEFAZ; o cofre tenta sozinho a cada 5 minutos.");
		if (r.emitidas.pendentes.quantidade > 0) item("warning", plural(r.emitidas.pendentes.quantidade, "nota sem resposta conclusiva", "notas sem resposta conclusiva"), "No período escolhido.", "#emitidas", "Ver notas");
		r.distribuicoes.forEach(function (d) {
			var onde = d.ambiente === "producao" ? "produção" : "homologação";
			if (d.bloqueada) item("warning", "Consulta de notas recebidas bloqueada", "O Ambiente Nacional só aceita nova consulta em " + onde + " a partir de " + date(d.proximaConsulta) + ".", "#recebidas", "Ver");
			if (d.documentosARecuperar > 0) item("info", plural(d.documentosARecuperar, "documento a recuperar", "documentos a recuperar"), "Outro sistema consultou este CNPJ na frente; o cofre busca um a um o que ficou para trás.", "#recebidas", "Ver");
		});
		if (r.recebidas.semXml > 0) item("info", plural(r.recebidas.semXml, "nota recebida só com o resumo", "notas recebidas só com o resumo"), "O XML completo chega depois da manifestação.", "#recebidas", "Ver notas");
		if (!ehContador() && atualizacao && atualizacao.haAtualizacao) item("info", "Versão " + atualizacao.publicada + " disponível", "Este cofre está na " + atualizacao.instalada + ".", "#atualizacao", "Atualizar");
		if (!ehContador() && atualizacao && atualizacao.suportaGatilho !== false && !atualizacao.gatilhoConfigurado) item("warning", "Falta um passo da instalação", "Configure a atualização por um clique.", "#atualizacao", "Configurar");
		if (r.resumosPendentes > 0) item("neutral", "Organizando o histórico", plural(r.resumosPendentes, "nota antiga ainda aparece", "notas antigas ainda aparecem") + " sem o destinatário na listagem.");
		$("vg-atencao-vazio").hidden = lista.children.length > 0;
		var side = document.querySelector(".overview-side");
		if (side) {
			if (lista.children.length > 0) side.classList.add("has-alerts");
			else side.classList.remove("has-alerts");
		}
	}

	async function renderVisao() {
		erro("vg-erro", "");
		var p = periodo("vg");
		var r;
		try {
			r = await api("GET", "/admin/painel/resumo" + consulta({ ambiente: $("vg-ambiente").value, de: p.de, ate: p.ate }));
		} catch (err) {
			return erro("vg-erro", err.message);
		}
		var e = r.emitidas;
		var kpis = $("vg-kpis");
		clear(kpis);
		kpis.appendChild(indicador("Autorizadas no período", dinheiro(e.autorizadas.valor), plural(e.autorizadas.quantidade, "nota", "notas"), true));
		kpis.appendChild(indicador("Canceladas", String(e.canceladas.quantidade), dinheiro(e.canceladas.valor)));
		kpis.appendChild(indicador("Não autorizadas", String(e.naoAutorizadas.quantidade), "Rejeitadas, denegadas ou não enviadas"));
		kpis.appendChild(indicador("Recebidas no período", String(r.recebidas.quantidade), dinheiro(r.recebidas.valor)));
		grafico(r);

		var corpo = $("vg-modelos");
		clear(corpo);
		Object.keys(MODELOS).forEach(function (modelo) {
			var soma = function (situacoes) {
				return e.porModelo.filter(function (t) { return t.modelo === modelo && situacoes.indexOf(t.situacao) >= 0; })
					.reduce(function (s, t) { return { quantidade: s.quantidade + t.quantidade, valor: s.valor + t.valor }; }, { quantidade: 0, valor: 0 });
			};
			var autorizadas = soma(["autorizada"]);
			corpo.appendChild(el("tr", {}, [
				el("td", { text: MODELOS[modelo] }),
				el("td", { class: "num", text: String(autorizadas.quantidade) }),
				el("td", { class: "num", text: dinheiro(autorizadas.valor) }),
				el("td", { class: "num", text: String(soma(["cancelada"]).quantidade) }),
				el("td", { class: "num", text: String(soma(["rejeitada", "denegada", "erro"]).quantidade) })
			]));
		});
		$("vg-periodo-texto").textContent = dia(r.periodo.de + "T12:00:00") + " a " + dia(r.periodo.ate + "T12:00:00") + " · " + (r.ambiente === "producao" ? "produção" : "homologação");
		atencao(r);
	}

	// ---------- Notas emitidas ----------

	var SITUACOES = {
		autorizada: ["Autorizada", "success"], cancelada: ["Cancelada", "danger"], rejeitada: ["Rejeitada", "danger"],
		denegada: ["Denegada", "danger"], contingencia: ["Em contingência", "warning"], indefinida: ["Sem resposta", "warning"],
		processando: ["Em andamento", "info"], erro: ["Não enviada", "neutral"]
	};
	var ARQUIVOS = {
		nfse: "XML da NFS-e", nfe: "XML da NF-e", nfce: "XML da NFC-e", dps: "XML da DPS",
		carta_correcao: "Carta de correção", cancelamento: "Evento de cancelamento"
	};
	var emPagina = 1;

	function tituloDaEmitida(n) {
		return (MODELOS[n.modelo] || "Nota") + (n.numero ? " nº " + n.numero : (n.numeroDps ? " (DPS " + n.numeroDps + ")" : ""));
	}

	async function renderEmitidas() {
		erro("em-erro", "");
		var p = periodo("em");
		var r;
		try {
			r = await api("GET", "/admin/painel/emitidas" + consulta({
				de: p.de, ate: p.ate, modelo: $("em-modelo").value, situacao: $("em-situacao").value,
				ambiente: $("em-ambiente").value, busca: $("em-busca").value.trim(), pagina: emPagina
			}));
		} catch (err) {
			return erro("em-erro", err.message);
		}
		var corpo = $("em-linhas");
		clear(corpo);
		$("em-vazio").hidden = r.itens.length > 0;
		$("em-resumo").textContent = plural(r.total, "nota", "notas") + " · " + dinheiro(r.valor) +
			(r.resumosPendentes > 0 ? " · organizando o histórico: " + plural(r.resumosPendentes, "nota antiga", "notas antigas") + " ainda sem destinatário" : "");
		r.itens.forEach(function (n) {
			var s = SITUACOES[n.situacao] || [n.situacao, "neutral"];
			var quem = n.destinatario ? (n.destinatario.nome || documento(n.destinatario.documento)) : "Não identificado";
			corpo.appendChild(linha([
				celula(dia(n.emitidaEm), hora(n.emitidaEm), "nowrap"),
				celula(tituloDaEmitida(n), "série " + n.serie + " · " + (n.ambiente === "producao" ? "produção" : "homologação")),
				celula(quem, n.destinatario && n.destinatario.nome ? documento(n.destinatario.documento) : ""),
				el("td", { class: "num", text: dinheiro(n.valor) }),
				el("td", {}, [selo(s[0], s[1])])
			], function (tr) { abrirEmitida(n, tr); }));
		});
		paginas("em-paginas", r, function (numero) { emPagina = numero; renderEmitidas(); });
	}

	function formCancelar(nota, corpo, recarregar) {
		var motivo = el("select", {}, [
			el("option", { value: "erro_emissao", text: "Erro na emissão" }),
			el("option", { value: "servico_nao_prestado", text: "Serviço não prestado" }),
			el("option", { value: "outros", text: "Outros" })
		]);
		var justificativa = el("textarea", { rows: "2", maxlength: "255", placeholder: "Explique o motivo (mínimo de 15 caracteres)" });
		var confirmar = el("button", { type: "button", class: "danger", text: "Confirmar cancelamento" });
		var desistir = el("button", { type: "button", class: "secondary", text: "Voltar" });
		// Só a NFS-e pede o motivo; NF-e e NFC-e pedem apenas a justificativa.
		var comMotivo = nota.modelo === "nfse";
		var form = el("div", { class: "inline-form" }, (comMotivo ? [el("div", { class: "field" }, [el("label", { text: "Motivo" }), motivo])] : []).concat([
			el("div", { class: "field" }, [el("label", { text: "Justificativa" }), justificativa]),
			el("div", { class: "row" }, [confirmar, desistir])
		]));
		desistir.addEventListener("click", function () { form.remove(); });
		confirmar.addEventListener("click", async function () {
			if (justificativa.value.trim().length < 15) return message("drawer-message", "A justificativa precisa ter ao menos 15 caracteres.", "error");
			if (!confirm("Cancelar esta nota? O cancelamento é registrado no governo e não pode ser desfeito.")) return;
			message("drawer-message", "Registrando o cancelamento…");
			try {
				await busy(confirmar, function () {
					var pedido = { chaveAcesso: nota.chaveAcesso, justificativa: justificativa.value.trim() };
					if (comMotivo) pedido.motivo = motivo.value;
					return api("POST", "/admin/notas/cancelar", pedido);
				});
				await recarregar("Nota cancelada.");
			} catch (err) {
				message("drawer-message", err.message, "error");
			}
		});
		corpo.appendChild(form);
		justificativa.focus();
	}

	function formCartaCorrecao(nota, corpo, recarregar) {
		var correcao = el("textarea", { rows: "3", maxlength: "1000", placeholder: "Descreva a correção (15 a 1000 caracteres). Não pode alterar valores, impostos, emitente/destinatário nem datas." });
		var confirmar = el("button", { type: "button", class: "primary", text: "Registrar CC-e" });
		var desistir = el("button", { type: "button", class: "secondary", text: "Voltar" });
		var form = el("div", { class: "inline-form" }, [
			el("div", { class: "field" }, [el("label", { text: "Correção" }), correcao]),
			el("div", { class: "row" }, [confirmar, desistir])
		]);
		desistir.addEventListener("click", function () { form.remove(); });
		confirmar.addEventListener("click", async function () {
			var texto = correcao.value.trim();
			if (texto.length < 15) return message("drawer-message", "A correção precisa ter ao menos 15 caracteres.", "error");
			if (!confirm("Registrar esta Carta de Correção na SEFAZ?")) return;
			message("drawer-message", "Registrando Carta de Correção…");
			try {
				await busy(confirmar, function () {
					return api("POST", "/admin/notas/carta-correcao", { chaveAcesso: nota.chaveAcesso, correcao: texto });
				});
				await recarregar("Carta de correção registrada.");
			} catch (err) {
				message("drawer-message", err.message, "error");
			}
		});
		corpo.appendChild(form);
		correcao.focus();
	}

	function pct(v) { return v === null || v === undefined ? "—" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%"; }
	function numFmt(v, casas) {
		if (v === null || v === undefined) return "—";
		return Number(v).toLocaleString("pt-BR", { minimumFractionDigits: casas || 2, maximumFractionDigits: casas || 2 });
	}
	function kpiNfe(rotulo, valor, detalhe, destaque) {
		return el("div", { class: "nfe-kpi" + (destaque ? " accent" : "") }, [
			el("span", { text: rotulo }),
			el("strong", { text: valor }),
			detalhe ? el("small", { text: detalhe }) : null
		]);
	}
	function formatarEnderecoCompleto(e) {
		if (!e) return "—";
		var partes = [e.logradouro, e.numero, e.complemento, e.bairro].filter(Boolean).join(", ");
		var cid = [e.municipio, e.uf].filter(Boolean).join(" / ");
		return [partes, cid].filter(Boolean).join(" — ") || "—";
	}
	function cardParty(titulo, p, extra) {
		var pares = [
			["Razão social", p.nome],
			["Nome fantasia", p.fantasia],
			["CNPJ / CPF", p.documento ? documento(p.documento) : null, "mono"],
			["Inscrição estadual", p.ie, "mono"]
		].concat(extra || []).concat([
			["Endereço", formatarEnderecoCompleto(p.endereco)],
			["Município / UF", [p.endereco && p.endereco.municipio, p.endereco && p.endereco.uf].filter(Boolean).join(" / ")],
			["Código IBGE mun.", p.endereco && p.endereco.codigoMunicipio, "mono"],
			["CEP", p.endereco && p.endereco.cep, "mono"],
			["Telefone", p.endereco && p.endereco.fone]
		]);
		return el("div", { class: "nfe-party" }, [el("h3", { text: titulo }), dados(pares)]);
	}
	function cardTributoItem(titulo, cst, bc, aliq, valor, extra) {
		return el("div", { class: "nfe-tax-card" }, [
			el("strong", { text: titulo + (cst ? " (CST " + cst + ")" : "") }),
			el("span", { text: "Base: " + dinheiro(bc) + " · Alíq: " + pct(aliq) }),
			el("span", { text: "Valor: " + dinheiro(valor) + (extra ? " · " + extra : "") })
		]);
	}

	function renderAnaliticoNfe(corpo, a, opts) {
		clear(corpo);
		$("drawer").classList.add("wide");

		// Barra superior estilo Portal: situação, ambiente, chave copiável e ações.
		var badges = el("div", { class: "nfe-badges" }, [
			selo(opts.situacaoSelo[0], opts.situacaoSelo[1]),
			selo(a.geral.ambiente === "producao" ? "Produção" : "Homologação", a.geral.ambiente === "producao" ? "info" : "neutral"),
			selo(a.geral.modelo === "65" ? "NFC-e 65" : "NF-e 55", "neutral"),
			a.geral.tipoOperacaoLabel !== "—" ? selo(a.geral.tipoOperacaoLabel, "neutral") : null
		]);
		var copiarBtn = el("button", { type: "button", class: "secondary small-button", text: "Copiar chave" });
		copiarBtn.addEventListener("click", async function () {
			try {
				await navigator.clipboard.writeText(a.geral.chave);
				copiarBtn.textContent = "Copiada";
				setTimeout(function () { copiarBtn.textContent = "Copiar chave"; }, 2000);
			} catch (e) {}
		});
		var toolbar = el("div", { class: "nfe-toolbar" }, [
			el("div", { class: "nfe-toolbar-left" }, [
				badges,
				el("div", { class: "nfe-chave-bar" }, [
					el("span", { class: "nfe-chave", text: a.geral.chaveFormatada || a.geral.chave }),
					copiarBtn
				])
			]),
			el("div", { class: "nfe-toolbar-acts" }, opts.acoesTop || [])
		]);
		corpo.appendChild(toolbar);

		if (opts.avisoTopo) corpo.appendChild(opts.avisoTopo);
		aviso(corpo, "drawer-message");
		if (opts.feito) message("drawer-message", opts.feito, "ok");
		var actionSlot = el("div", { id: "drawer-action-slot" });
		corpo.appendChild(actionSlot);

		// Abas internas estilo Portal Nacional NF-e
		var tabsDef = [
			["resumo", "Resumo e Impostos"],
			["partes", "Emitente e Destinatário"],
			["itens", "Produtos e Tributos (" + a.itens.length + ")"],
			["transporte", "Transporte e Cobrança"],
			["eventos", "Informações e Eventos"]
		];
		var tabBar = el("div", { class: "nfe-tabs", role: "tablist", "aria-label": "Seções da nota" });
		var panels = {};

		function ativarAba(chave) {
			Array.prototype.slice.call(tabBar.children).forEach(function (b) {
				var on = b.getAttribute("data-nfe-tab") === chave;
				b.setAttribute("aria-selected", on ? "true" : "false");
			});
			Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== chave; });
		}

		tabsDef.forEach(function (t, i) {
			var btn = el("button", { type: "button", class: "nfe-tab", role: "tab", "data-nfe-tab": t[0], "aria-selected": i === 0 ? "true" : "false", text: t[1] });
			btn.addEventListener("click", function () { ativarAba(t[0]); });
			tabBar.appendChild(btn);
			var p = el("div", { class: "nfe-panel" });
			p.hidden = i !== 0;
			panels[t[0]] = p;
		});
		corpo.appendChild(tabBar);
		Object.keys(panels).forEach(function (k) { corpo.appendChild(panels[k]); });

		// --- Aba 1: Resumo e Impostos ---
		var pRes = panels.resumo;
		var t = a.totais;
		pRes.appendChild(el("div", { class: "nfe-kpis" }, [
			kpiNfe("Valor total da NF (vNF)", dinheiro(t.vNF), t.vNFTot !== null ? "vNFTot (RTC): " + dinheiro(t.vNFTot) : null, true),
			kpiNfe("Produtos (vProd)", dinheiro(t.vProd), t.vDesc > 0 ? "Desconto: " + dinheiro(t.vDesc) : null),
			kpiNfe("Frete / Seg. / Outras", dinheiro(t.vFrete + t.vSeg + t.vOutro), t.vFrete > 0 ? "Frete: " + dinheiro(t.vFrete) : null),
			kpiNfe("Tributos destacados", dinheiro(t.totalTributosDestacados), "Carga s/ vNF: " + pct(t.cargaTributariaPct)),
			kpiNfe("Tributos aprox. (Lei 12.741)", dinheiro(t.vTotTrib), "vTotTrib informado")
		]));

		pRes.appendChild(el("div", { class: "nfe-sec" }, [
			el("h3", { text: "Dados gerais da operação" }),
			dados([
				["Natureza da operação", a.geral.naturezaOperacao],
				["Modelo / Série / Número", (a.geral.modelo || "55") + " · série " + a.geral.serie + " · nº " + a.geral.numero],
				["Emissão", a.geral.emitidaEm ? date(a.geral.emitidaEm) : null],
				["Saída / Entrada", a.geral.saidaEm ? date(a.geral.saidaEm) : null],
				["Destino da operação", a.geral.destinoOperacaoLabel],
				["Finalidade", a.geral.finalidadeLabel],
				["Presença do comprador", a.geral.presencaLabel],
				["Protocolo", a.geral.protocolo ? a.geral.protocolo + (a.geral.autorizadaEm ? " (" + date(a.geral.autorizadaEm) + ")" : "") : null, "mono"],
				["DigestValue", a.geral.digestValue, "mono"]
			].concat(opts.dadosExtrasResumo || []))
		]));

		// Matriz Tributária Analítica
		var tributosLinhas = [
			["ICMS Próprio", t.vBC, t.vICMS, true],
			["ICMS-ST", t.vBCST, t.vST, true],
			["FCP / FCP-ST", 0, t.vFCP + t.vFCPST, (t.vFCP + t.vFCPST) > 0],
			["ICMS Desonerado", 0, t.vICMSDeson, t.vICMSDeson > 0],
			["IPI", 0, t.vIPI, true],
			["PIS", 0, t.vPIS, true],
			["COFINS", 0, t.vCOFINS, true],
			["Imposto de Importação (II)", 0, t.vII, t.vII > 0],
			["IBS (UF + Município)", t.vBCIBSCBS, t.vIBS, t.vIBS > 0 || t.vBCIBSCBS > 0],
			["CBS", t.vBCIBSCBS, t.vCBS, t.vCBS > 0 || t.vBCIBSCBS > 0],
			["Imposto Seletivo (IS)", 0, t.vIS, t.vIS > 0]
		].filter(function (row) { return row[3] || row[2] > 0 || row[1] > 0; });

		var tbTrib = el("tbody", {}, tributosLinhas.map(function (row) {
			var pNf = t.vNF > 0 ? (row[2] / t.vNF) * 100 : 0;
			return el("tr", {}, [
				el("td", { text: row[0] }),
				el("td", { class: "num", text: row[1] > 0 ? dinheiro(row[1]) : "—" }),
				el("td", { class: "num", text: dinheiro(row[2]) }),
				el("td", { class: "num", text: pct(pNf) })
			]);
		}));
		pRes.appendChild(el("div", { class: "nfe-sec flush" }, [
			el("h3", { text: "Matriz tributária da nota" }),
			el("div", { class: "table-wrap" }, [
				el("table", { class: "data" }, [
					el("thead", {}, [el("tr", {}, [
						el("th", { text: "Tributo" }),
						el("th", { class: "num", text: "Base de cálculo" }),
						el("th", { class: "num", text: "Valor destacado" }),
						el("th", { class: "num", text: "% s/ vNF" })
					])]),
					tbTrib
				])
			])
		]));

		// Quadro Analítico pelo Regime Tributário
		var ar = a.analiseRegime;
		var regimeChildren = [
			el("div", { class: "nfe-regime-head" }, [
				el("strong", { text: ar.titulo }),
				ar.regimeConfigurado ? selo(ar.regimeConfigurado, "info") : (ehContador() ? selo("Regime não configurado", "neutral") : el("a", { href: "#configuracao", class: "small", text: "Configurar regime" }))
			]),
			el("p", { text: ar.resumo })
		];
		if (ar.creditosEstimados) {
			var cr = ar.creditosEstimados;
			regimeChildren.push(el("div", { class: "nfe-regime-credits" }, [
				el("span", { class: "nfe-credit-pill" }, [document.createTextNode("Crédito ICMS nominal: "), el("strong", { text: dinheiro(cr.icms) })]),
				el("span", { class: "nfe-credit-pill" }, [document.createTextNode("Crédito PIS/COFINS: "), el("strong", { text: dinheiro(cr.pisCofins) })]),
				(cr.ibsCbs > 0 ? el("span", { class: "nfe-credit-pill" }, [document.createTextNode("Crédito IBS/CBS: "), el("strong", { text: dinheiro(cr.ibsCbs) })]) : null)
			]));
			regimeChildren.push(el("p", { class: "muted small", text: cr.observacao }));
		}
		if (ar.alertas && ar.alertas.length > 0) {
			regimeChildren.push(el("ul", { class: "nfe-alerts" }, ar.alertas.map(function (al) { return el("li", { text: al }); })));
		}
		pRes.appendChild(el("div", { class: "nfe-regime-box" }, regimeChildren));

		// Resumos por CFOP e por CST/CSOSN
		if (a.resumoCfop.length > 0 || a.resumoCst.length > 0) {
			var splitResumo = el("div", { class: "nfe-split" });
			if (a.resumoCfop.length > 0) {
				splitResumo.appendChild(el("div", { class: "nfe-sec flush" }, [
					el("h3", { text: "Resumo por CFOP" }),
					el("div", { class: "table-wrap" }, [
						el("table", { class: "data" }, [
							el("thead", {}, [el("tr", {}, [
								el("th", { text: "CFOP" }), el("th", { class: "num", text: "Itens" }),
								el("th", { class: "num", text: "Produtos" }), el("th", { class: "num", text: "ICMS" }),
								el("th", { class: "num", text: "ICMS-ST" }), el("th", { class: "num", text: "IPI" })
							])]),
							el("tbody", {}, a.resumoCfop.map(function (r) {
								return el("tr", {}, [
									el("td", { class: "mono", text: r.cfop }),
									el("td", { class: "num", text: String(r.itens) }),
									el("td", { class: "num", text: dinheiro(r.vProd) }),
									el("td", { class: "num", text: dinheiro(r.vICMS) }),
									el("td", { class: "num", text: dinheiro(r.vST) }),
									el("td", { class: "num", text: dinheiro(r.vIPI) })
								]);
							}))
						])
					])
				]));
			}
			if (a.resumoCst.length > 0) {
				splitResumo.appendChild(el("div", { class: "nfe-sec flush" }, [
					el("h3", { text: "Resumo por CST / CSOSN" }),
					el("div", { class: "table-wrap" }, [
						el("table", { class: "data" }, [
							el("thead", {}, [el("tr", {}, [
								el("th", { text: "CST / CSOSN" }), el("th", { class: "num", text: "Itens" }),
								el("th", { class: "num", text: "Base ICMS" }), el("th", { class: "num", text: "ICMS" }),
								el("th", { class: "num", text: "ICMS-ST" })
							])]),
							el("tbody", {}, a.resumoCst.map(function (r) {
								return el("tr", {}, [
									el("td", { class: "mono", text: r.cst }),
									el("td", { class: "num", text: String(r.itens) }),
									el("td", { class: "num", text: dinheiro(r.vBC) }),
									el("td", { class: "num", text: dinheiro(r.vICMS) }),
									el("td", { class: "num", text: dinheiro(r.vST) })
								]);
							}))
						])
					])
				]));
			}
			pRes.appendChild(splitResumo);
		}

		// --- Aba 2: Emitente e Destinatário ---
		var pPartes = panels.partes;
		var partiesGrid = el("div", { class: "nfe-parties" }, [
			cardParty("Emitente", a.emitente, [
				["CRT", a.emitente.crtLabel],
				["Inscrição municipal", a.emitente.im, "mono"],
				["CNAE", a.emitente.cnae, "mono"],
				["IE Substituto", a.emitente.iest, "mono"]
			]),
			a.destinatario
				? cardParty("Destinatário", a.destinatario, [
						["Indicador IE", a.destinatario.indIeDestLabel],
						["E-mail", a.destinatario.email]
				  ])
				: el("div", { class: "nfe-party" }, [
						el("h3", { text: "Destinatário / Consumidor" }),
						el("p", { class: "muted", text: "Documento emitido sem identificação do destinatário (comum em NFC-e ao consumidor final)." })
				  ])
		]);
		pPartes.appendChild(partiesGrid);

		// --- Aba 3: Produtos e Tributos ---
		var pItens = panels.itens;
		var toggleTodosBtn = el("button", { type: "button", class: "secondary small-button", text: "Expandir todos os tributos" });
		var todosExpandidos = false;
		var detalhesRows = [];
		var itensTbody = el("tbody");
		a.itens.forEach(function (it) {
			var icms = it.impostos.icms;
			var btnExp = el("button", { type: "button", class: "secondary small-button", text: "Detalhes" });
			var trMain = el("tr", { class: "nfe-item-row" }, [
				el("td", { class: "mono", text: String(it.nItem) }),
				celula(it.descricao || it.codigo, (it.codigo ? "Cód. " + it.codigo : "") + (it.ncm ? " · NCM " + it.ncm : "") + (it.cest ? " · CEST " + it.cest : "")),
				el("td", { class: "mono", text: it.cfop || "—" }),
				el("td", { class: "mono", text: (icms.orig !== null ? icms.orig : "") + (icms.cst || "—") }),
				celula(numFmt(it.quantidade, 4) + " " + it.unidade, "Unit. " + dinheiro(it.valorUnitario), "num"),
				celula(dinheiro(it.valorBruto), it.desconto > 0 ? "Desc. " + dinheiro(it.desconto) : null, "num"),
				el("td", { class: "num", text: dinheiro(it.impostos.totalTributosItem) }),
				el("td", {}, [btnExp])
			]);

			var cardsTrib = [
				cardTributoItem("ICMS" + (icms.tipo ? " (" + icms.tipo + ")" : ""), (icms.orig !== null ? icms.orig + "/" : "") + (icms.cst || "—"), icms.vBC, icms.pICMS, icms.vICMS, icms.vCredICMSSN > 0 ? "Créd. SN: " + dinheiro(icms.vCredICMSSN) : null),
				(icms.vICMSST > 0 || icms.vBCST > 0 || icms.vFCPST > 0 || icms.vFCP > 0)
					? cardTributoItem("ICMS-ST / FCP", icms.cst, icms.vBCST, icms.pICMSST, icms.vICMSST, (icms.vFCP + icms.vFCPST) > 0 ? "FCP: " + dinheiro(icms.vFCP + icms.vFCPST) : null)
					: null,
				cardTributoItem("IPI", it.impostos.ipi.cst, it.impostos.ipi.vBC, it.impostos.ipi.aliquota, it.impostos.ipi.valor),
				cardTributoItem("PIS", it.impostos.pis.cst, it.impostos.pis.vBC, it.impostos.pis.aliquota, it.impostos.pis.valor),
				cardTributoItem("COFINS", it.impostos.cofins.cst, it.impostos.cofins.vBC, it.impostos.cofins.aliquota, it.impostos.cofins.valor),
				it.impostos.ibscbs
					? cardTributoItem("IBS / CBS", it.impostos.ibscbs.cst, it.impostos.ibscbs.vBC, it.impostos.ibscbs.pIBSUF + it.impostos.ibscbs.pIBSMun + it.impostos.ibscbs.pCBS, it.impostos.ibscbs.vIBS + it.impostos.ibscbs.vCBS, "IBS " + dinheiro(it.impostos.ibscbs.vIBS) + " · CBS " + dinheiro(it.impostos.ibscbs.vCBS))
					: null,
				it.impostos.is
					? cardTributoItem("Imposto Seletivo (IS)", it.impostos.is.cst, it.impostos.is.vBC, it.impostos.is.pIS, it.impostos.is.vIS)
					: null
			].filter(Boolean);

			var trDet = el("tr", { class: "nfe-item-detail" }, [
				el("td", { colspan: "8" }, [
					el("div", { class: "nfe-tax-grid" }, cardsTrib),
					it.infAdProd ? el("p", { class: "muted small", text: "Info adicional do item: " + it.infAdProd }) : null
				])
			]);
			trDet.hidden = true;
			detalhesRows.push({ trDet: trDet, btn: btnExp });

			function alternarItem(ev) {
				if (ev) ev.stopPropagation();
				trDet.hidden = !trDet.hidden;
				btnExp.textContent = trDet.hidden ? "Detalhes" : "Ocultar";
			}
			trMain.addEventListener("click", function () { alternarItem(); });
			btnExp.addEventListener("click", alternarItem);
			itensTbody.appendChild(trMain);
			itensTbody.appendChild(trDet);
		});
		toggleTodosBtn.addEventListener("click", function () {
			todosExpandidos = !todosExpandidos;
			detalhesRows.forEach(function (x) {
				x.trDet.hidden = !todosExpandidos;
				x.btn.textContent = todosExpandidos ? "Ocultar" : "Detalhes";
			});
			toggleTodosBtn.textContent = todosExpandidos ? "Recolher todos os tributos" : "Expandir todos os tributos";
		});
		pItens.appendChild(el("div", { class: "nfe-sec flush" }, [
			el("div", { class: "nfe-sec-head" }, [
				el("h3", { text: "Discriminação analítica dos produtos e serviços" }),
				a.itens.length > 0 ? toggleTodosBtn : null
			]),
			a.itens.length === 0
				? el("p", { class: "muted", text: "Nenhum item detalhado encontrado neste XML." })
				: el("div", { class: "table-wrap" }, [
						el("table", { class: "data nfe-items-table" }, [
							el("thead", {}, [el("tr", {}, [
								el("th", { text: "#" }),
								el("th", { text: "Produto / NCM / CEST" }),
								el("th", { text: "CFOP" }),
								el("th", { text: "CST" }),
								el("th", { class: "num", text: "Qtd / Unit." }),
								el("th", { class: "num", text: "Vl. Produto" }),
								el("th", { class: "num", text: "Tributos" }),
								el("th", { text: "" })
							])]),
							itensTbody
						])
				  ])
		]));

		// --- Aba 4: Transporte e Cobrança ---
		var pTransp = panels.transporte;
		var transpFilhos = [
			el("h3", { text: "Transporte" }),
			dados([
				["Modalidade do frete", a.transporte.modFreteLabel],
				["Transportadora", a.transporte.transportadora ? [a.transporte.transportadora.nome, documento(a.transporte.transportadora.documento)].filter(Boolean).join(" · ") : null],
				["IE / Endereço transp.", a.transporte.transportadora ? [a.transporte.transportadora.ie, a.transporte.transportadora.endereco, a.transporte.transportadora.municipio, a.transporte.transportadora.uf].filter(Boolean).join(" · ") : null],
				["Veículo", a.transporte.veiculo ? [a.transporte.veiculo.placa, a.transporte.veiculo.uf, a.transporte.veiculo.rntc ? "RNTC " + a.transporte.veiculo.rntc : null].filter(Boolean).join(" · ") : null]
			])
		];
		if (a.transporte.volumes.length > 0) {
			transpFilhos.push(el("div", { class: "table-wrap" }, [
				el("table", { class: "data" }, [
					el("thead", {}, [el("tr", {}, [
						el("th", { class: "num", text: "Volumes" }), el("th", { text: "Espécie" }), el("th", { text: "Marca / Numeração" }),
						el("th", { class: "num", text: "Peso líquido" }), el("th", { class: "num", text: "Peso bruto" })
					])]),
					el("tbody", {}, a.transporte.volumes.map(function (v) {
						return el("tr", {}, [
							el("td", { class: "num", text: v.quantidade !== null ? String(v.quantidade) : "—" }),
							el("td", { text: v.especie || "—" }),
							el("td", { text: [v.marca, v.numeracao].filter(Boolean).join(" / ") || "—" }),
							el("td", { class: "num", text: v.pesoLiquido !== null ? numFmt(v.pesoLiquido, 3) + " kg" : "—" }),
							el("td", { class: "num", text: v.pesoBruto !== null ? numFmt(v.pesoBruto, 3) + " kg" : "—" })
						]);
					}))
				])
			]));
		}
		pTransp.appendChild(el("div", { class: "nfe-sec" }, transpFilhos));

		var cobrFilhos = [el("h3", { text: "Cobrança e Pagamentos" })];
		if (a.cobranca.fatura) {
			cobrFilhos.push(dados([
				["Fatura", a.cobranca.fatura.numero],
				["Valor original", dinheiro(a.cobranca.fatura.valorOriginal)],
				["Desconto", a.cobranca.fatura.desconto > 0 ? dinheiro(a.cobranca.fatura.desconto) : null],
				["Valor líquido", dinheiro(a.cobranca.fatura.valorLiquido)]
			]));
		}
		if (a.cobranca.duplicatas.length > 0) {
			cobrFilhos.push(el("div", { class: "table-wrap" }, [
				el("table", { class: "data" }, [
					el("thead", {}, [el("tr", {}, [
						el("th", { text: "Duplicata / Parcela" }), el("th", { text: "Vencimento" }), el("th", { class: "num", text: "Valor" })
					])]),
					el("tbody", {}, a.cobranca.duplicatas.map(function (dp) {
						return el("tr", {}, [
							el("td", { class: "mono", text: dp.numero || "—" }),
							el("td", { text: dp.vencimento ? dia(dp.vencimento + "T12:00:00") : "—" }),
							el("td", { class: "num", text: dinheiro(dp.valor) })
						]);
					}))
				])
			]));
		}
		if (a.cobranca.pagamentos.length > 0) {
			cobrFilhos.push(el("div", { class: "table-wrap" }, [
				el("table", { class: "data" }, [
					el("thead", {}, [el("tr", {}, [
						el("th", { text: "Meio de pagamento" }), el("th", { text: "Data" }),
						el("th", { text: "Autorização" }), el("th", { class: "num", text: "Valor" })
					])]),
					el("tbody", {}, a.cobranca.pagamentos.map(function (pg) {
						return el("tr", {}, [
							el("td", { text: pg.tPagLabel }),
							el("td", { text: pg.dataPagamento ? dia(pg.dataPagamento + "T12:00:00") : "—" }),
							el("td", { class: "mono", text: pg.autorizacao || "—" }),
							el("td", { class: "num", text: dinheiro(pg.valor) })
						]);
					}))
				])
			]));
			if (a.cobranca.vTroco > 0) cobrFilhos.push(el("p", { class: "muted small", text: "Troco informado (vTroco): " + dinheiro(a.cobranca.vTroco) }));
		}
		if (!a.cobranca.fatura && a.cobranca.duplicatas.length === 0 && a.cobranca.pagamentos.length === 0) {
			cobrFilhos.push(el("p", { class: "muted", text: "Sem dados de cobrança ou pagamento informados neste XML." }));
		}
		pTransp.appendChild(el("div", { class: "nfe-sec" }, cobrFilhos));

		// --- Aba 5: Informações e Eventos ---
		var pEv = panels.eventos;
		if (a.informacoesAdicionais.infCpl || a.informacoesAdicionais.infAdFisco) {
			var infoNodes = [el("h3", { text: "Informações complementares e do Fisco" })];
			if (a.informacoesAdicionais.infCpl) infoNodes.push(el("pre", { class: "nfe-pre", text: a.informacoesAdicionais.infCpl }));
			if (a.informacoesAdicionais.infAdFisco) {
				infoNodes.push(el("h3", { text: "Informações adicionais de interesse do Fisco" }));
				infoNodes.push(el("pre", { class: "nfe-pre", text: a.informacoesAdicionais.infAdFisco }));
			}
			pEv.appendChild(el("div", { class: "nfe-sec" }, infoNodes));
		}
		if (opts.montarAbaEventos) opts.montarAbaEventos(pEv);

		return actionSlot;
	}

	async function abrirEmitida(resumo, tr, feito) {
		var corpo = abrirDetalhe((MODELOS[resumo.modelo] || "Nota") + " · " + (resumo.ambiente === "producao" ? "produção" : "homologação"), tituloDaEmitida(resumo) + " · série " + resumo.serie, tr, resumo.modelo !== "nfse" || resumo.xmlDisponivel);
		var d;
		try {
			d = await api("GET", "/admin/painel/emitidas/" + encodeURIComponent(resumo.id));
		} catch (err) {
			clear(corpo);
			corpo.appendChild(el("p", { class: "alert", text: err.message }));
			return;
		}
		var n = d.nota;
		var s = SITUACOES[n.situacao] || [n.situacao, "neutral"];
		var cancelada = n.situacao === "cancelada";

		if (d.analitico) {
			var acoesTop = [];
			d.arquivos.forEach(function (a) {
				if (a.tipo === "nfe" || a.tipo === "nfce") {
					var btnXml = el("button", { type: "button", class: "secondary small-button", text: "Baixar XML" });
					btnXml.addEventListener("click", function () {
						busy(btnXml, function () { return baixarDe("/admin/notas/arquivo?key=" + encodeURIComponent(a.key), a.nome); })
							.catch(function (err) { message("drawer-message", err.message, "error"); });
					});
					var btnPdf = el("button", { type: "button", class: "secondary small-button", text: a.tipo === "nfce" ? "DANFE NFC-e (PDF)" : "DANFE (PDF)" });
					btnPdf.addEventListener("click", function () {
						busy(btnPdf, function () { return baixarDe("/admin/notas/pdf?key=" + encodeURIComponent(a.key) + (cancelada ? "&cancelada=1" : ""), a.nome.replace(/\.xml$/, ".pdf")); })
							.catch(function (err) { message("drawer-message", err.message, "error"); });
					});
					acoesTop.push(btnXml, btnPdf);
				}
			});
			var slotRef = null;
			if (!ehContador() && n.modelo === "nfe" && n.situacao === "autorizada" && n.chaveAcesso && (n.cartasCorrecao || 0) < 20) {
				var btnCce = el("button", { type: "button", class: "secondary small-button", text: "Registrar CC-e" });
				btnCce.addEventListener("click", function () {
					if (!slotRef) return;
					clear(slotRef);
					formCartaCorrecao(n, slotRef, async function (texto) {
						await renderEmitidas();
						await abrirEmitida(resumo, null, texto);
					});
				});
				acoesTop.push(btnCce);
			}
			if (!ehContador() && n.situacao === "autorizada" && n.chaveAcesso) {
				var btnCanc = el("button", { type: "button", class: "danger small-button", text: "Cancelar nota" });
				btnCanc.addEventListener("click", function () {
					if (!slotRef) return;
					clear(slotRef);
					formCancelar(n, slotRef, async function (texto) {
						await renderEmitidas();
						await abrirEmitida(resumo, null, texto);
					});
				});
				acoesTop.push(btnCanc);
			}

			slotRef = renderAnaliticoNfe(corpo, d.analitico, {
				situacaoSelo: s,
				acoesTop: acoesTop,
				feito: feito,
				dadosExtrasResumo: [
					["Referência API", n.referencia, "mono"],
					["Cartas de correção", n.cartasCorrecao > 0 ? n.cartasCorrecao : null]
				],
				montarAbaEventos: function (pEv) {
					if (n.contingencia) {
						pEv.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: "Contingência NFC-e" }),
							dados([
								["Desde", n.contingencia.desde ? date(n.contingencia.desde) : null],
								["Motivo", n.contingencia.motivo],
								["Tentativas", n.contingencia.tentativasDeTransmissao],
								["Falha na conferência", n.contingencia.falhaNaConferencia]
							])
						]));
					}
					if (n.mensagens && n.mensagens.length > 0) {
						pEv.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: n.situacao === "autorizada" || n.situacao === "cancelada" ? "Avisos do governo" : "Motivo" }),
							el("ul", { class: "timeline" }, n.mensagens.map(function (m) {
								return el("li", {}, [el("strong", { text: m.codigo }), document.createTextNode(" " + m.descricao)]);
							}))
						]));
					}
					if (d.arquivos.length > 0) {
						var actsArq = el("div", { class: "row" });
						d.arquivos.forEach(function (a) {
							var bXml = el("button", { type: "button", class: "secondary small-button", text: ARQUIVOS[a.tipo] || a.nome });
							bXml.addEventListener("click", function () {
								busy(bXml, function () { return baixarDe("/admin/notas/arquivo?key=" + encodeURIComponent(a.key), a.nome); })
									.catch(function (err) { message("drawer-message", err.message, "error"); });
							});
							actsArq.appendChild(bXml);
							if (a.tipo === "nfe" || a.tipo === "nfce" || a.tipo === "carta_correcao") {
								var rotPdf = a.tipo === "carta_correcao" ? "DACCE (PDF)" : (a.tipo === "nfce" ? "DANFE NFC-e (PDF)" : "DANFE (PDF)");
								var bPdf = el("button", { type: "button", class: "secondary small-button", text: rotPdf });
								bPdf.addEventListener("click", function () {
									busy(bPdf, function () { return baixarDe("/admin/notas/pdf?key=" + encodeURIComponent(a.key) + (cancelada ? "&cancelada=1" : ""), a.nome.replace(/\.xml$/, ".pdf")); })
										.catch(function (err) { message("drawer-message", err.message, "error"); });
								});
								actsArq.appendChild(bPdf);
							}
						});
						pEv.appendChild(el("div", { class: "nfe-sec" }, [el("h3", { text: "Todos os arquivos arquivados" }), actsArq]));
					}
				}
			});
			return;
		}

		if (d.analiticoNfse) {
			var acoesNfse = [];
			d.arquivos.forEach(function (a) {
				if (a.tipo === "nfse") {
					var btnXmlNfse = el("button", { type: "button", class: "secondary small-button", text: "Baixar XML" });
					btnXmlNfse.addEventListener("click", function () {
						busy(btnXmlNfse, function () { return baixarDe("/admin/notas/arquivo?key=" + encodeURIComponent(a.key), a.nome); })
							.catch(function (err) { message("drawer-message", err.message, "error"); });
					});
					var btnPdfNfse = el("button", { type: "button", class: "secondary small-button", text: "DANFSe (PDF)" });
					btnPdfNfse.addEventListener("click", function () {
						busy(btnPdfNfse, function () { return baixarDe("/admin/notas/pdf?key=" + encodeURIComponent(a.key) + (cancelada ? "&cancelada=1" : ""), a.nome.replace(/\.xml$/, ".pdf")); })
							.catch(function (err) { message("drawer-message", err.message, "error"); });
					});
					acoesNfse.push(btnXmlNfse, btnPdfNfse);
				}
			});
			var slotNfseRef = null;
			if (!ehContador() && n.situacao === "autorizada" && n.chaveAcesso) {
				var btnCancNfse = el("button", { type: "button", class: "danger small-button", text: "Cancelar nota" });
				btnCancNfse.addEventListener("click", function () {
					if (!slotNfseRef) return;
					clear(slotNfseRef);
					formCancelar(n, slotNfseRef, async function (texto) {
						await renderEmitidas();
						await abrirEmitida(resumo, null, texto);
					});
				});
				acoesNfse.push(btnCancNfse);
			}

			slotNfseRef = renderAnaliticoNfse(corpo, d.analiticoNfse, {
				situacaoSelo: s,
				acoesTop: acoesNfse,
				feito: feito,
				dadosExtrasResumo: [
					["Referência API", n.referencia, "mono"]
				],
				montarAbaEventos: function (pServ) {
					if (n.mensagens && n.mensagens.length > 0) {
						pServ.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: n.situacao === "autorizada" || n.situacao === "cancelada" ? "Avisos do governo" : "Motivo" }),
							el("ul", { class: "timeline" }, n.mensagens.map(function (m) {
								return el("li", {}, [el("strong", { text: m.codigo }), document.createTextNode(" " + m.descricao)]);
							}))
						]));
					}
					if (d.arquivos.length > 0) {
						var actsArqNfse = el("div", { class: "row" });
						d.arquivos.forEach(function (a) {
							var bXml = el("button", { type: "button", class: "secondary small-button", text: ARQUIVOS[a.tipo] || a.nome });
							bXml.addEventListener("click", function () {
								busy(bXml, function () { return baixarDe("/admin/notas/arquivo?key=" + encodeURIComponent(a.key), a.nome); })
									.catch(function (err) { message("drawer-message", err.message, "error"); });
							});
							actsArqNfse.appendChild(bXml);
							if (a.tipo === "nfse") {
								var bPdf = el("button", { type: "button", class: "secondary small-button", text: "DANFSe (PDF)" });
								bPdf.addEventListener("click", function () {
									busy(bPdf, function () { return baixarDe("/admin/notas/pdf?key=" + encodeURIComponent(a.key) + (cancelada ? "&cancelada=1" : ""), a.nome.replace(/\.xml$/, ".pdf")); })
										.catch(function (err) { message("drawer-message", err.message, "error"); });
								});
								actsArqNfse.appendChild(bPdf);
							}
						});
						pServ.appendChild(el("div", { class: "nfe-sec" }, [el("h3", { text: "Todos os arquivos arquivados" }), actsArqNfse]));
					}
				}
			});
			return;
		}

		$("drawer").classList.remove("wide");
		clear(corpo);
		corpo.appendChild(el("p", {}, [selo(s[0], s[1])]));
		corpo.appendChild(dados([
			["Emissão", date(n.emitidaEm)],
			["Autorização", n.autorizadaEm ? date(n.autorizadaEm) : null],
			["Valor", dinheiro(n.valor)],
			[n.modelo === "nfse" ? "Tomador" : "Destinatário", n.destinatario ? [n.destinatario.nome, documento(n.destinatario.documento)].filter(Boolean).join(" · ") : "Não identificado"],
			["Chave de acesso", n.chaveAcesso, "mono"],
			["Protocolo", n.protocolo, "mono"],
			["DPS", n.numeroDps],
			["Referência", n.referencia, "mono"],
			["Cartas de correção", n.cartasCorrecao > 0 ? n.cartasCorrecao : null]
		]));
		if (n.contingencia) {
			corpo.appendChild(el("h3", { text: "Contingência" }));
			corpo.appendChild(dados([
				["Desde", n.contingencia.desde ? date(n.contingencia.desde) : null],
				["Motivo", n.contingencia.motivo],
				["Tentativas", n.contingencia.tentativasDeTransmissao],
				["Falha na conferência", n.contingencia.falhaNaConferencia]
			]));
		}
		if (n.mensagens.length > 0) {
			corpo.appendChild(el("h3", { text: n.situacao === "autorizada" || n.situacao === "cancelada" ? "Avisos do governo" : "Motivo" }));
			corpo.appendChild(el("ul", { class: "timeline" }, n.mensagens.map(function (m) {
				return el("li", {}, [el("strong", { text: m.codigo }), document.createTextNode(" " + m.descricao)]);
			})));
		}
		if (d.arquivos.length > 0) {
			corpo.appendChild(el("h3", { text: "Arquivos" }));
			var acts = el("div", { class: "row" });
			d.arquivos.forEach(function (a) {
				var botao = el("button", { type: "button", class: "secondary small-button", text: ARQUIVOS[a.tipo] || a.nome });
				botao.addEventListener("click", function () {
					busy(botao, function () { return baixarDe("/admin/notas/arquivo?key=" + encodeURIComponent(a.key), a.nome); })
						.catch(function (err) { message("drawer-message", err.message, "error"); });
				});
				acts.appendChild(botao);
				if (a.tipo === "nfe" || a.tipo === "nfce" || a.tipo === "nfse" || a.tipo === "carta_correcao") {
					var rotuloPdf = a.tipo === "nfe" ? "DANFE (PDF)" : a.tipo === "nfce" ? "DANFE NFC-e (PDF)" : a.tipo === "nfse" ? "DANFSe (PDF)" : "DACCE (PDF)";
					var pdf = el("button", { type: "button", class: "secondary small-button", text: rotuloPdf });
					pdf.addEventListener("click", function () {
						busy(pdf, function () { return baixarDe("/admin/notas/pdf?key=" + encodeURIComponent(a.key) + (cancelada ? "&cancelada=1" : ""), a.nome.replace(/\.xml$/, ".pdf")); })
							.catch(function (err) { message("drawer-message", err.message, "error"); });
					});
					acts.appendChild(pdf);
				}
			});
			corpo.appendChild(acts);
		}
		aviso(corpo, "drawer-message");
		if (feito) message("drawer-message", feito, "ok");
		if (!ehContador() && n.modelo === "nfe" && n.situacao === "autorizada" && n.chaveAcesso && (n.cartasCorrecao || 0) < 20) {
			corpo.appendChild(el("h3", { text: "Carta de correção (CC-e)" }));
			var corrigir = el("button", { type: "button", class: "secondary small-button", text: "Registrar CC-e" });
			corrigir.addEventListener("click", function () {
				var existente = corpo.querySelector(".inline-form");
				if (existente) existente.remove();
				formCartaCorrecao(n, corpo, async function (texto) {
					await renderEmitidas();
					await abrirEmitida(resumo, null, texto);
				});
			});
			corpo.appendChild(corrigir);
		}
		if (!ehContador() && n.situacao === "autorizada" && n.chaveAcesso) {
			corpo.appendChild(el("h3", { text: "Cancelamento" }));
			var cancelar = el("button", { type: "button", class: "danger small-button", text: "Cancelar nota" });
			cancelar.addEventListener("click", function () {
				var existente = corpo.querySelector(".inline-form");
				if (existente) existente.remove();
				formCancelar(n, corpo, async function (texto) {
					await renderEmitidas();
					await abrirEmitida(resumo, null, texto);
				});
			});
			corpo.appendChild(cancelar);
		}
	}

	// ---------- Notas recebidas (distribuição de DF-e e manifestação do destinatário) ----------

	var UFS = ["AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"];
	var MANIFESTACOES = {
		ciencia: "Ciência da operação", confirmacao: "Confirmação da operação",
		desconhecimento: "Desconhecimento da operação", nao_realizada: "Operação não realizada"
	};
	var rcPagina = 1;
	UFS.forEach(function (uf) {
		$("dfe-uf").appendChild(el("option", { value: uf, text: uf }));
		if ($("dfe-cte-uf")) $("dfe-cte-uf").appendChild(el("option", { value: uf, text: uf }));
	});

	// Mostra no formulário a configuração do ambiente escolhido.
	function preencherDistribuicao() {
		var atual = distribuicoes.filter(function (d) { return d.ambiente === $("dfe-ambiente").value; })[0];
		if (atual) $("dfe-uf").value = atual.uf;
		$("dfe-auto").checked = !!(atual && atual.consultaAutomatica);
		$("dfe-ciencia").checked = !!(atual && atual.cienciaAutomatica);
		$("dfe-ciencia").disabled = !$("dfe-auto").checked;
		$("dfe-sync").hidden = !atual;

		if ($("dfe-cte-ambiente")) {
			var atualCte = distribuicoesCte.filter(function (d) { return d.ambiente === $("dfe-cte-ambiente").value; })[0];
			if (atualCte) $("dfe-cte-uf").value = atualCte.uf;
			$("dfe-cte-auto").checked = !!(atualCte && atualCte.consultaAutomatica);
			$("dfe-cte-sync").hidden = !atualCte;
		}
		if ($("dfe-nfse-ambiente")) {
			var atualNfse = distribuicoesNfse.filter(function (d) { return d.ambiente === $("dfe-nfse-ambiente").value; })[0];
			$("dfe-nfse-auto").checked = !!(atualNfse && atualNfse.consultaAutomatica);
			$("dfe-nfse-sync").hidden = !atualNfse;
		}
	}

	async function sincronizarExtra(tipo, ambiente, botao, destino) {
		var rotulo = tipo === "cte" ? "SEFAZ Nacional (CT-e)" : "ADN (NFS-e Nacional)";
		message(destino, "Consultando " + rotulo + "… a primeira conexão pode levar alguns segundos.");
		try {
			var r = await busy(botao, function () { return api("POST", "/admin/distribuicao/" + tipo + "/sincronizar", { ambiente: ambiente }); });
			var d = r.distribuicao;
			var texto = !r.consultou
				? "Nada foi consultado: " + (d.proximaConsulta ? "aguardando até " + date(d.proximaConsulta) + "." : "já em dia.")
				: (r.documentos > 0
					? plural(r.documentos, "documento recebido", "documentos recebidos") + ", " + plural(r.notasNovas, "documento novo", "documentos novos") + "."
					: "Nenhum documento novo" + (d.mensagem ? " (" + d.mensagem.codigo + ": " + d.mensagem.descricao + ")" : "") + ".");
			await renderDistribuicao();
			message(destino, texto, r.consultou && !d.bloqueada ? "ok" : "warn");
			if ($("rc-linhas").isConnected && !document.querySelector('[data-view="recebidas"]').hidden) await renderRecebidas();
		} catch (err) {
			message(destino, err.message, "error");
		}
	}

	async function sincronizar(ambiente, botao, destino) {
		message(destino, "Consultando o Ambiente Nacional… a primeira conexão pode levar alguns segundos.");
		try {
			var r = await busy(botao, function () { return api("POST", "/admin/distribuicao/sincronizar", { ambiente: ambiente }); });
			var d = r.distribuicao;
			var texto = !r.consultou
				? "Nada foi consultado: " + (d.proximaConsulta ? "o Ambiente Nacional só aceita nova consulta a partir de " + date(d.proximaConsulta) + "." : "já há uma consulta em andamento.")
				: (r.documentos > 0
					? plural(r.documentos, "documento recebido", "documentos recebidos") + ", " + plural(r.notasNovas, "nota nova", "notas novas") + "."
					: "Nenhum documento novo" + (d.mensagem ? " (" + d.mensagem.codigo + ": " + d.mensagem.descricao + ")" : "") + ".");
			if (d.documentosARecuperar > 0) texto += " Faltam " + plural(d.documentosARecuperar, "documento", "documentos") + " a recuperar; o cofre continua sozinho.";
			await renderDistribuicao();
			message(destino, texto, r.consultou && !d.bloqueada ? "ok" : "warn");
			if ($("rc-linhas").isConnected && !document.querySelector('[data-view="recebidas"]').hidden) await renderRecebidas();
		} catch (err) {
			message(destino, err.message, "error");
		}
	}

	async function renderDistribuicao() {
		var data = await api("GET", "/admin/distribuicao");
		distribuicoes = data.distribuicoes || [];
		distribuicoesCte = data.distribuicoesCte || [];
		distribuicoesNfse = data.distribuicoesNfse || [];
		var estado = $("dfe-status");
		clear(estado);
		var totalCursores = distribuicoes.length + distribuicoesCte.length + distribuicoesNfse.length;
		$("dfe-vazio").hidden = totalCursores > 0;
		distribuicoes.forEach(function (d) {
			var partes = [d.consultaAutomatica ? "consulta automática ligada" + (d.cienciaAutomatica ? ", com ciência automática" : "") : "consulta só quando pedida"];
			if (d.ultimaConsulta) partes.push("última consulta em " + date(d.ultimaConsulta) + (d.mensagem ? " (" + d.mensagem.codigo + ": " + d.mensagem.descricao + ")" : ""));
			if (d.proximaConsulta) partes.push((d.bloqueada ? "bloqueada pelo Ambiente Nacional até " : "próxima consulta a partir de ") + date(d.proximaConsulta));
			if (d.documentosARecuperar > 0) partes.push(plural(d.documentosARecuperar, "documento", "documentos") + " a recuperar: outro sistema consultou este CNPJ na frente, e o cofre busca um a um o que ficou para trás");
			var consultar = el("button", { type: "button", class: "secondary small-button", text: "Consultar agora" });
			consultar.addEventListener("click", function () { sincronizar(d.ambiente, consultar, "dfe-message"); });
			estado.appendChild(el("li", {}, [
				el("span", {}, [
					el("strong", { text: "NF-e · " + (d.ambiente === "producao" ? "Produção" : "Homologação") + " · CNPJ " + documento(d.cnpj) + " · " + d.uf }),
					el("span", { class: "detail", text: partes.join(" · ") })
				]),
				el("span", { class: "acts" }, [
					selo(d.bloqueada ? "Bloqueada" : (d.consultaAutomatica ? "Automática" : "Manual"), d.bloqueada ? "danger" : (d.consultaAutomatica ? "success" : "neutral")),
					ehContador() ? null : consultar
				])
			]));
		});
		distribuicoesCte.concat(distribuicoesNfse).forEach(function (d) {
			var mod = d.tipo === "cte" ? "CT-e" : "NFS-e ADN";
			var partes = [d.consultaAutomatica ? "consulta automática ligada" : "consulta manual", "NSU " + d.ultimoNsu + (d.maiorNsu > 0 ? " / " + d.maiorNsu : "")];
			if (d.ultimaConsulta) partes.push("última em " + date(d.ultimaConsulta) + (d.mensagem ? " (" + d.mensagem.codigo + ": " + d.mensagem.descricao + ")" : ""));
			if (d.proximaConsulta) partes.push("próxima a partir de " + date(d.proximaConsulta));
			var consultar = el("button", { type: "button", class: "secondary small-button", text: "Consultar agora" });
			consultar.addEventListener("click", function () { sincronizarExtra(d.tipo, d.ambiente, consultar, "dfe-message"); });
			estado.appendChild(el("li", {}, [
				el("span", {}, [
					el("strong", { text: mod + " · " + (d.ambiente === "producao" ? "Produção" : "Homologação") + " · CNPJ " + documento(d.cnpj) + (d.tipo === "cte" ? " · " + d.uf : "") }),
					el("span", { class: "detail", text: partes.join(" · ") })
				]),
				el("span", { class: "acts" }, [
					selo(d.bloqueada ? "Bloqueada" : (d.consultaAutomatica ? "Automática" : "Manual"), d.bloqueada ? "danger" : (d.consultaAutomatica ? "success" : "neutral")),
					ehContador() ? null : consultar
				])
			]));
		});
		preencherDistribuicao();
	}

	function situacaoDaRecebida(n) {
		if (n.situacao === "cancelada") return ["Cancelada", "danger"];
		if (n.situacao === "denegada") return ["Denegada", "danger"];
		return n.xmlDisponivel ? ["XML completo", "success"] : ["Só o resumo", "warning"];
	}

	async function renderRecebidas() {
		erro("rc-erro", "");
		if ($("rc-import-card")) $("rc-import-card").hidden = ehContador();
		try {
			await renderDistribuicao();
			var p = periodo("rc");
			var r = await api("GET", "/admin/painel/recebidas" + consulta({
				de: p.de, ate: p.ate, situacao: $("rc-situacao").value, xml: $("rc-xml").value,
				modelo: $("rc-modelo") ? $("rc-modelo").value : "",
				ambiente: $("rc-ambiente").value, busca: $("rc-busca").value.trim(), pagina: rcPagina
			}));
		} catch (err) {
			return erro("rc-erro", err.message);
		}
		var corpo = $("rc-linhas");
		clear(corpo);
		$("rc-vazio").hidden = r.itens.length > 0;
		$("rc-resumo").textContent = plural(r.total, "documento", "documentos") + " · " + dinheiro(r.valor) + (r.semXml > 0 ? " · " + r.semXml + " só com o resumo" : "");
		r.itens.forEach(function (n) {
			var s = situacaoDaRecebida(n);
			var docRotulo = (n.modelo === "cte" ? "CT-e nº " : (n.modelo === "nfse" ? "NFS-e nº " : "NF-e nº ")) + n.numero;
			var manifTexto = n.modelo === "cte"
				? "Não se aplica (CT-e)"
				: (n.modelo === "nfse"
					? "Não se aplica (NFS-e)"
					: (n.manifestacao ? MANIFESTACOES[n.manifestacao.tipo] : (n.papel === "terceiro" ? "Não se aplica" : "Sem manifestação")));
			corpo.appendChild(linha([
				celula(dia(n.emitidaEm), hora(n.emitidaEm), "nowrap"),
				celula(docRotulo, "série " + n.serie + " · " + (n.ambiente === "producao" ? "produção" : "homologação")),
				celula(n.emitente.nome || "Emitente", documento(n.emitente.documento)),
				el("td", { class: "num", text: dinheiro(n.valor) }),
				el("td", {}, [selo(s[0], s[1])]),
				celula(manifTexto, n.manifestacao ? dia(n.manifestacao.registradaEm) : "")
			], function (tr) { abrirRecebida(n, tr); }));
		});
		paginas("rc-paginas", r, function (numero) { rcPagina = numero; renderRecebidas(); });
	}

	function formManifestar(nota, corpo, recarregar) {
		var tipo = el("select", {}, Object.keys(MANIFESTACOES).map(function (t) { return el("option", { value: t, text: MANIFESTACOES[t] }); }));
		var justificativa = el("textarea", { rows: "2", maxlength: "255", placeholder: "Por que a operação não se realizou (mínimo de 15 caracteres)" });
		var campoJustificativa = el("div", { class: "field" }, [el("label", { text: "Justificativa" }), justificativa]);
		var confirmar = el("button", { type: "button", class: "primary", text: "Registrar manifestação" });
		var desistir = el("button", { type: "button", class: "secondary", text: "Voltar" });
		var form = el("div", { class: "inline-form" }, [
			el("div", { class: "field" }, [el("label", { text: "Manifestação" }), tipo]), campoJustificativa, el("div", { class: "row" }, [confirmar, desistir])
		]);
		function ajustar() { campoJustificativa.hidden = tipo.value !== "nao_realizada"; }
		tipo.addEventListener("change", ajustar);
		ajustar();
		desistir.addEventListener("click", function () { form.remove(); });
		confirmar.addEventListener("click", async function () {
			var pedido = { id: nota.id, tipo: tipo.value };
			if (tipo.value === "nao_realizada") {
				if (justificativa.value.trim().length < 15) return message("drawer-message", "A justificativa precisa ter ao menos 15 caracteres.", "error");
				pedido.justificativa = justificativa.value.trim();
			}
			var pergunta = "Registrar \"" + MANIFESTACOES[tipo.value] + "\" para esta nota?" +
				(nota.ambiente === "producao" ? " É um evento fiscal em nome da empresa, registrado no Ambiente Nacional." : "");
			if (!confirm(pergunta)) return;
			message("drawer-message", "Registrando a manifestação…");
			try {
				var r = await busy(confirmar, function () { return api("POST", "/admin/recebidas/manifestar", pedido); });
				await recarregar(r.repetido ? "Esta manifestação já estava registrada." : "Manifestação registrada.");
			} catch (err) {
				message("drawer-message", err.message, "error");
			}
		});
		corpo.appendChild(form);
	}

	function cardParticipanteCte(titulo, p) {
		if (!p) return null;
		return cardParty(titulo, p, [
			["CRT", p.crt || null],
			["E-mail", p.email || null]
		]);
	}

	function renderAnaliticoCte(corpo, c, opts) {
		clear(corpo);
		$("drawer").classList.add("wide");

		var badges = el("div", { class: "nfe-badges" }, [
			selo(opts.situacaoSelo[0], opts.situacaoSelo[1]),
			selo(c.geral.ambiente === "producao" ? "Produção" : "Homologação", c.geral.ambiente === "producao" ? "info" : "neutral"),
			selo(c.geral.modelo === "67" ? "CT-e OS 67" : "CT-e 57", "neutral"),
			c.geral.modalLabel !== "—" ? selo(c.geral.modalLabel, "neutral") : null
		]);
		var copiarBtn = el("button", { type: "button", class: "secondary small-button", text: "Copiar chave" });
		copiarBtn.addEventListener("click", async function () {
			try {
				await navigator.clipboard.writeText(c.geral.chave);
				copiarBtn.textContent = "Copiada";
				setTimeout(function () { copiarBtn.textContent = "Copiar chave"; }, 2000);
			} catch (e) {}
		});
		corpo.appendChild(el("div", { class: "nfe-toolbar" }, [
			el("div", { class: "nfe-toolbar-left" }, [
				badges,
				el("div", { class: "nfe-chave-bar" }, [
					el("span", { class: "nfe-chave", text: c.geral.chaveFormatada || c.geral.chave }),
					copiarBtn
				])
			]),
			el("div", { class: "nfe-toolbar-acts" }, opts.acoesTop || [])
		]));
		aviso(corpo, "drawer-message");
		if (opts.feito) message("drawer-message", opts.feito, "ok");
		var actionSlot = el("div", { class: "nfe-action-slot" });
		corpo.appendChild(actionSlot);

		var tabsDef = [
			["resumo", "Resumo e Impostos"],
			["partes", "Participantes"],
			["carga", "Carga e NF-es (" + c.documentosOriginarios.nfes.length + ")"],
			["eventos", "Observações e Eventos"]
		];
		var tabBar = el("div", { class: "nfe-tabs", role: "tablist", "aria-label": "Seções do CT-e" });
		var panels = {};
		function ativarAbaCte(chave) {
			Array.prototype.slice.call(tabBar.children).forEach(function (b) {
				b.setAttribute("aria-selected", b.getAttribute("data-nfe-tab") === chave ? "true" : "false");
			});
			Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== chave; });
		}
		tabsDef.forEach(function (t, i) {
			var btn = el("button", { type: "button", class: "nfe-tab", role: "tab", "data-nfe-tab": t[0], "aria-selected": i === 0 ? "true" : "false", text: t[1] });
			btn.addEventListener("click", function () { ativarAbaCte(t[0]); });
			tabBar.appendChild(btn);
			var p = el("div", { class: "nfe-panel" });
			p.hidden = i !== 0;
			panels[t[0]] = p;
		});
		corpo.appendChild(tabBar);
		Object.keys(panels).forEach(function (k) { corpo.appendChild(panels[k]); });

		// Aba 1: Resumo, Componentes do Frete e Impostos
		var pRes = panels.resumo;
		var pr = c.prestacao;
		var imp = c.impostos;
		var percurso = [c.geral.inicio && c.geral.inicio.municipio ? c.geral.inicio.municipio + "/" + (c.geral.inicio.uf || "") : null, c.geral.fim && c.geral.fim.municipio ? c.geral.fim.municipio + "/" + (c.geral.fim.uf || "") : null].filter(Boolean).join(" → ");
		pRes.appendChild(el("div", { class: "nfe-kpis" }, [
			kpiNfe("Valor total da prestação", dinheiro(pr.vTPrest), pr.vTotDFe !== null ? "vTotDFe: " + dinheiro(pr.vTotDFe) : null, true),
			kpiNfe("Valor a receber (vRec)", dinheiro(pr.vRec), "Tomador: " + c.geral.tomadorPapel),
			kpiNfe("Valor da carga", dinheiro(c.carga.vCarga), c.carga.produtoPredominante || null),
			kpiNfe("ICMS / Tributos", dinheiro(imp.totalTributosDestacados), "Carga s/ frete: " + pct(imp.cargaTributariaPct)),
			kpiNfe("Tributos aprox. (Lei 12.741)", dinheiro(imp.vTotTrib), "vTotTrib informado")
		]));
		pRes.appendChild(el("div", { class: "nfe-sec" }, [
			el("h3", { text: "Dados gerais do CT-e" }),
			dados([
				["CFOP", c.geral.cfop, "mono"],
				["Natureza da operação", c.geral.naturezaOperacao],
				["Percurso (Início → Fim)", percurso || null],
				["Emissão", c.geral.emitidaEm ? date(c.geral.emitidaEm) : null],
				["Tipo do CT-e", c.geral.tipoCteLabel],
				["Tipo do serviço", c.geral.tipoServicoLabel],
				["Modal / Série / Nº", c.geral.modalLabel + " · série " + c.geral.serie + " · nº " + c.geral.numero],
				["Tomador do serviço", c.geral.tomadorPapel],
				["Protocolo", c.geral.protocolo ? c.geral.protocolo + (c.geral.autorizadaEm ? " (" + date(c.geral.autorizadaEm) + ")" : "") : null, "mono"],
				["DigestValue", c.geral.digestValue, "mono"]
			].concat(opts.dadosExtrasResumo || []))
		]));

		if (pr.componentes.length > 0) {
			pRes.appendChild(el("div", { class: "nfe-sec flush" }, [
				el("h3", { text: "Componentes do valor da prestação" }),
				el("div", { class: "table-wrap" }, [
					el("table", { class: "data" }, [
						el("thead", {}, [el("tr", {}, [el("th", { text: "Componente" }), el("th", { class: "num", text: "Valor" })])]),
						el("tbody", {}, pr.componentes.map(function (cp) {
							return el("tr", {}, [el("td", { text: cp.nome }), el("td", { class: "num", text: dinheiro(cp.valor) })]);
						}))
					])
				])
			]));
		}

		var tribCteRows = [
			["ICMS (" + (imp.icms.tipo || "—") + (imp.icms.cst ? " · CST " + imp.icms.cst : "") + ")", imp.icms.vBC, imp.icms.pICMS, imp.icms.vICMS]
		];
		if (imp.ibscbs) {
			tribCteRows.push(["IBS (UF + Mun)", imp.ibscbs.vBC, imp.ibscbs.pIBSUF + imp.ibscbs.pIBSMun, imp.ibscbs.vIBS]);
			tribCteRows.push(["CBS", imp.ibscbs.vBC, imp.ibscbs.pCBS, imp.ibscbs.vCBS]);
		}
		pRes.appendChild(el("div", { class: "nfe-sec flush" }, [
			el("h3", { text: "Matriz tributária do CT-e" }),
			el("div", { class: "table-wrap" }, [
				el("table", { class: "data" }, [
					el("thead", {}, [el("tr", {}, [
						el("th", { text: "Tributo" }), el("th", { class: "num", text: "Base" }),
						el("th", { class: "num", text: "Alíquota" }), el("th", { class: "num", text: "Valor" })
					])]),
					el("tbody", {}, tribCteRows.map(function (rw) {
						return el("tr", {}, [
							el("td", { text: rw[0] }),
							el("td", { class: "num", text: rw[1] > 0 ? dinheiro(rw[1]) : "—" }),
							el("td", { class: "num", text: pct(rw[2]) }),
							el("td", { class: "num", text: dinheiro(rw[3]) })
						]);
					}))
				])
			])
		]));

		var ar = c.analiseRegime;
		var regFilhos = [
			el("div", { class: "nfe-regime-head" }, [
				el("strong", { text: ar.titulo }),
				ar.regimeConfigurado ? selo(ar.regimeConfigurado, "info") : (ehContador() ? selo("Regime não configurado", "neutral") : el("a", { href: "#configuracao", class: "small", text: "Configurar regime" }))
			]),
			el("p", { text: ar.resumo })
		];
		if (ar.creditosEstimados) {
			regFilhos.push(el("div", { class: "nfe-regime-credits" }, [
				el("span", { class: "nfe-credit-pill" }, [document.createTextNode("Crédito ICMS frete: "), el("strong", { text: dinheiro(ar.creditosEstimados.icms) })]),
				(ar.creditosEstimados.ibsCbs > 0 ? el("span", { class: "nfe-credit-pill" }, [document.createTextNode("Crédito IBS/CBS: "), el("strong", { text: dinheiro(ar.creditosEstimados.ibsCbs) })]) : null)
			]));
			regFilhos.push(el("p", { class: "muted small", text: ar.creditosEstimados.observacao }));
		}
		if (ar.alertas && ar.alertas.length > 0) {
			regFilhos.push(el("ul", { class: "nfe-alerts" }, ar.alertas.map(function (al) { return el("li", { text: al }); })));
		}
		pRes.appendChild(el("div", { class: "nfe-regime-box" }, regFilhos));

		// Aba 2: Participantes
		var pPartes = panels.partes;
		var cardsPartes = [
			cardParticipanteCte("Transportadora (Emitente)", c.emitente),
			cardParticipanteCte("Destinatário", c.destinatario),
			cardParticipanteCte("Remetente", c.remetente),
			cardParticipanteCte("Expedidor", c.expedidor),
			cardParticipanteCte("Recebedor", c.recebedor),
			cardParticipanteCte("Tomador (Outros)", c.tomadorOutros)
		].filter(Boolean);
		pPartes.appendChild(el("div", { class: "nfe-parties" }, cardsPartes));

		// Aba 3: Carga e NF-es transportadas
		var pCarga = panels.carga;
		var cargaNodes = [
			el("h3", { text: "Informações da carga" }),
			dados([
				["Valor total da carga", dinheiro(c.carga.vCarga)],
				["Produto predominante", c.carga.produtoPredominante],
				["Outras características", c.carga.outrasCaracteristicas]
			])
		];
		if (c.carga.medidas.length > 0) {
			cargaNodes.push(el("div", { class: "table-wrap" }, [
				el("table", { class: "data" }, [
					el("thead", {}, [el("tr", {}, [el("th", { text: "Tipo de medida" }), el("th", { text: "Unidade" }), el("th", { class: "num", text: "Quantidade" })])]),
					el("tbody", {}, c.carga.medidas.map(function (m) {
						return el("tr", {}, [el("td", { text: m.tipo }), el("td", { text: m.unidade }), el("td", { class: "num", text: numFmt(m.quantidade, 4) })]);
					}))
				])
			]));
		}
		pCarga.appendChild(el("div", { class: "nfe-sec" }, cargaNodes));

		if (c.documentosOriginarios.nfes.length > 0) {
			pCarga.appendChild(el("div", { class: "nfe-sec flush" }, [
				el("h3", { text: "NF-es vinculadas a este CT-e (" + c.documentosOriginarios.nfes.length + ")" }),
				el("div", { class: "table-wrap" }, [
					el("table", { class: "data" }, [
						el("thead", {}, [el("tr", {}, [el("th", { text: "Chave de acesso NF-e" }), el("th", { text: "Série / Nº" }), el("th", { text: "" })])]),
						el("tbody", {}, c.documentosOriginarios.nfes.map(function (ch) {
							var bCop = el("button", { type: "button", class: "secondary small-button", text: "Copiar" });
							bCop.addEventListener("click", async function () {
								try {
									await navigator.clipboard.writeText(ch);
									bCop.textContent = "Copiada";
									setTimeout(function () { bCop.textContent = "Copiar"; }, 2000);
								} catch (e) {}
							});
							return el("tr", {}, [
								el("td", { class: "mono", text: ch }),
								el("td", { text: "série " + Number(ch.slice(22, 25)) + " · nº " + Number(ch.slice(25, 34)) }),
								el("td", {}, [bCop])
							]);
						}))
					])
				])
			]));
		}
		if (c.documentosOriginarios.outros.length > 0) {
			pCarga.appendChild(el("div", { class: "nfe-sec flush" }, [
				el("h3", { text: "Outros documentos transportados" }),
				el("div", { class: "table-wrap" }, [
					el("table", { class: "data" }, [
						el("thead", {}, [el("tr", {}, [el("th", { text: "Tipo" }), el("th", { text: "Número" }), el("th", { class: "num", text: "Valor" })])]),
						el("tbody", {}, c.documentosOriginarios.outros.map(function (o) {
							return el("tr", {}, [el("td", { text: o.tipo }), el("td", { class: "mono", text: o.numero || "—" }), el("td", { class: "num", text: o.valor !== null ? dinheiro(o.valor) : "—" })]);
						}))
					])
				])
			]));
		}

		// Aba 4: Observações e Eventos
		var pEv = panels.eventos;
		if (c.complemento.caracteristicaAdicional || c.complemento.caracteristicaServico || c.complemento.observacoes || c.complemento.infAdFisco) {
			var obsNodes = [el("h3", { text: "Observações e características" })];
			obsNodes.push(dados([
				["Caract. adicional", c.complemento.caracteristicaAdicional],
				["Caract. serviço", c.complemento.caracteristicaServico]
			]));
			if (c.complemento.observacoes) obsNodes.push(el("pre", { class: "nfe-pre", text: c.complemento.observacoes }));
			if (c.complemento.infAdFisco) obsNodes.push(el("pre", { class: "nfe-pre", text: c.complemento.infAdFisco }));
			pEv.appendChild(el("div", { class: "nfe-sec" }, obsNodes));
		}
		if (opts.montarAbaEventos) opts.montarAbaEventos(pEv);
	}

	function renderAnaliticoNfse(corpo, nf, opts) {
		clear(corpo);
		$("drawer").classList.add("wide");

		var badges = el("div", { class: "nfe-badges" }, [
			selo(opts.situacaoSelo[0], opts.situacaoSelo[1]),
			selo(nf.geral.ambiente === "producao" ? "Produção" : "Homologação", nf.geral.ambiente === "producao" ? "info" : "neutral"),
			selo("NFS-e Nacional", "neutral")
		]);
		var copiarBtn = el("button", { type: "button", class: "secondary small-button", text: "Copiar chave" });
		copiarBtn.addEventListener("click", async function () {
			try {
				await navigator.clipboard.writeText(nf.geral.chave);
				copiarBtn.textContent = "Copiada";
				setTimeout(function () { copiarBtn.textContent = "Copiar chave"; }, 2000);
			} catch (e) {}
		});
		corpo.appendChild(el("div", { class: "nfe-toolbar" }, [
			el("div", { class: "nfe-toolbar-left" }, [
				badges,
				el("div", { class: "nfe-chave-bar" }, [
					el("span", { class: "nfe-chave", text: nf.geral.chaveFormatada || nf.geral.chave }),
					copiarBtn
				])
			]),
			el("div", { class: "nfe-toolbar-acts" }, opts.acoesTop || [])
		]));
		aviso(corpo, "drawer-message");
		if (opts.feito) message("drawer-message", opts.feito, "ok");
		var actionSlot = el("div", { class: "nfe-action-slot" });
		corpo.appendChild(actionSlot);

		var tabsDef = [
			["resumo", "Resumo e Retenções"],
			["partes", "Prestador e Tomador"],
			["servico", "Serviço e Eventos"]
		];
		var tabBar = el("div", { class: "nfe-tabs", role: "tablist", "aria-label": "Seções da NFS-e" });
		var panels = {};
		function ativarAbaNfse(chave) {
			Array.prototype.slice.call(tabBar.children).forEach(function (b) {
				b.setAttribute("aria-selected", b.getAttribute("data-nfe-tab") === chave ? "true" : "false");
			});
			Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== chave; });
		}
		tabsDef.forEach(function (t, i) {
			var btn = el("button", { type: "button", class: "nfe-tab", role: "tab", "data-nfe-tab": t[0], "aria-selected": i === 0 ? "true" : "false", text: t[1] });
			btn.addEventListener("click", function () { ativarAbaNfse(t[0]); });
			tabBar.appendChild(btn);
			var p = el("div", { class: "nfe-panel" });
			p.hidden = i !== 0;
			panels[t[0]] = p;
		});
		corpo.appendChild(tabBar);
		Object.keys(panels).forEach(function (k) { corpo.appendChild(panels[k]); });

		var v = nf.valores;
		var pRes = panels.resumo;
		pRes.appendChild(el("div", { class: "nfe-kpis" }, [
			kpiNfe("Valor do serviço", dinheiro(v.vServ), v.vDescIncond + v.vDescCond > 0 ? "Desconto: " + dinheiro(v.vDescIncond + v.vDescCond) : null, true),
			kpiNfe("Valor líquido", dinheiro(v.vLiq), v.vTotalRet > 0 ? "Retenções: " + dinheiro(v.vTotalRet) : "Sem retenções"),
			kpiNfe("ISSQN", dinheiro(v.vISSQN), v.issRetido ? "Retido na fonte" : "Devido pelo prestador"),
			kpiNfe("Tributos federais", dinheiro(v.vPis + v.vCofins + v.vRetCP + v.vRetIRRF + v.vRetCSLL), "Carga total: " + pct(v.cargaTributariaPct))
		]));
		pRes.appendChild(el("div", { class: "nfe-sec" }, [
			el("h3", { text: "Dados gerais da NFS-e" }),
			dados([
				["Número NFS-e", nf.geral.numero],
				["DPS / Série", (nf.geral.numeroDps || "—") + " · série " + (nf.geral.serieDps || "—")],
				["Competência", nf.geral.competencia],
				["Emissão / Processamento", (nf.geral.emitidaEm ? date(nf.geral.emitidaEm) : "—") + (nf.geral.processadaEm ? " · proc. " + date(nf.geral.processadaEm) : "")],
				["Locais (Emissão / Prestação / Incid.)", [nf.geral.localEmissao, nf.geral.localPrestacao, nf.geral.localIncidencia].filter(Boolean).join(" · ")],
				["Tributação nacional", [nf.geral.codigoTributacao, nf.geral.descricaoTributacao].filter(Boolean).join(" — ")],
				["nDFSe", nf.geral.nDFSe, "mono"]
			].concat(opts.dadosExtrasResumo || []))
		]));

		var linhasTrib = [
			["ISSQN (Alíq. " + pct(v.pAliqAplic) + ")", v.vBC, v.vISSQN, v.issRetido ? "Retido" : "Próprio"],
			["PIS", 0, v.vPis, "Federal"],
			["COFINS", 0, v.vCofins, "Federal"],
			["INSS / CP Retido", 0, v.vRetCP, "Retenção"],
			["IRRF Retido", 0, v.vRetIRRF, "Retenção"],
			["CSLL Retido", 0, v.vRetCSLL, "Retenção"],
			["IBS (Reforma Tributária)", 0, v.vIBS, "RTC"],
			["CBS (Reforma Tributária)", 0, v.vCBS, "RTC"]
		].filter(function (row, idx) { return idx === 0 || row[2] > 0; });
		pRes.appendChild(el("div", { class: "nfe-sec flush" }, [
			el("h3", { text: "Tributos e retenções na fonte" }),
			el("div", { class: "table-wrap" }, [
				el("table", { class: "data" }, [
					el("thead", {}, [el("tr", {}, [
						el("th", { text: "Tributo" }), el("th", { text: "Natureza" }),
						el("th", { class: "num", text: "Base" }), el("th", { class: "num", text: "Valor" })
					])]),
					el("tbody", {}, linhasTrib.map(function (rw) {
						return el("tr", {}, [
							el("td", { text: rw[0] }),
							el("td", { text: rw[3] }),
							el("td", { class: "num", text: rw[1] > 0 ? dinheiro(rw[1]) : "—" }),
							el("td", { class: "num", text: dinheiro(rw[2]) })
						]);
					}))
				])
			])
		]));

		var ar = nf.analiseRegime;
		var regNodes = [
			el("div", { class: "nfe-regime-head" }, [
				el("strong", { text: ar.titulo }),
				ar.regimeConfigurado ? selo(ar.regimeConfigurado, "info") : (ehContador() ? selo("Regime não configurado", "neutral") : el("a", { href: "#configuracao", class: "small", text: "Configurar regime" }))
			]),
			el("p", { text: ar.resumo })
		];
		if (ar.alertas && ar.alertas.length > 0) {
			regNodes.push(el("ul", { class: "nfe-alerts" }, ar.alertas.map(function (al) { return el("li", { text: al }); })));
		}
		pRes.appendChild(el("div", { class: "nfe-regime-box" }, regNodes));

		var pPartes = panels.partes;
		var cardsNfse = [
			cardParticipanteCte("Prestador do serviço", nf.prestador),
			cardParticipanteCte("Tomador do serviço", nf.tomador),
			cardParticipanteCte("Intermediário", nf.intermediario)
		].filter(Boolean);
		pPartes.appendChild(el("div", { class: "nfe-parties" }, cardsNfse));

		var pServ = panels.servico;
		pServ.appendChild(el("div", { class: "nfe-sec" }, [
			el("h3", { text: "Discriminação do serviço" }),
			dados([
				["Código nacional (cTribNac)", nf.geral.codigoTributacao, "mono"],
				["Código municipal (cTribMun)", nf.servico.codigoMunicipal, "mono"],
				["Código NBS", nf.servico.codigoNbs, "mono"]
			]),
			nf.servico.descricao ? el("pre", { class: "nfe-pre", text: nf.servico.descricao }) : null
		]));
		if (opts.montarAbaEventos) opts.montarAbaEventos(pServ);
		return actionSlot;
	}

	async function abrirRecebida(resumo, tr, feito) {
		var ehCte = resumo.modelo === "cte";
		var ehNfse = resumo.modelo === "nfse";
		var kicker = (ehCte ? "CT-e recebido" : (ehNfse ? "NFS-e recebida" : "NF-e recebida")) + " · " + (resumo.ambiente === "producao" ? "produção" : "homologação");
		var tituloDoc = (ehCte ? "CT-e nº " : (ehNfse ? "NFS-e nº " : "NF-e nº ")) + resumo.numero + " · série " + resumo.serie;
		var corpo = abrirDetalhe(kicker, tituloDoc, tr, resumo.xmlDisponivel);
		var d;
		try {
			d = await api("GET", "/admin/painel/recebidas/" + encodeURIComponent(resumo.id));
		} catch (err) {
			clear(corpo);
			corpo.appendChild(el("p", { class: "alert", text: err.message }));
			return;
		}
		var n = d.nota;
		var s = situacaoDaRecebida(n);

		if (d.analiticoNfse) {
			var btnXmlNfse = el("button", { type: "button", class: "secondary small-button", text: "XML da NFS-e" });
			btnXmlNfse.addEventListener("click", function () {
				busy(btnXmlNfse, function () { return baixarDe("/admin/recebidas/arquivo?id=" + encodeURIComponent(n.id), n.chaveAcesso + "-nfse.xml"); })
					.catch(function (err) { message("drawer-message", err.message, "error"); });
			});
			var btnPdfNfse = el("button", { type: "button", class: "secondary small-button", text: "DANFSe (PDF)" });
			btnPdfNfse.addEventListener("click", function () {
				busy(btnPdfNfse, function () { return baixarDe("/admin/recebidas/arquivo?id=" + encodeURIComponent(n.id) + "&tipo=danfe", n.chaveAcesso + "-danfse.pdf"); })
					.catch(function (err) { message("drawer-message", err.message, "error"); });
			});
			renderAnaliticoNfse(corpo, d.analiticoNfse, {
				situacaoSelo: s,
				acoesTop: [btnXmlNfse, btnPdfNfse],
				feito: feito,
				dadosExtrasResumo: [
					["Papel da empresa", n.papel === "terceiro" ? "Prestadora / Intermediária" : "Tomadora do serviço"],
					["Chegou ao cofre", date(n.recebidaEm)]
				],
				montarAbaEventos: function (pEv) {
					if (d.eventos.length > 0) {
						pEv.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: "Eventos registrados na NFS-e" }),
							el("ul", { class: "timeline" }, d.eventos.map(function (e) {
								return el("li", {}, [
									el("strong", { text: e.descricao || ("Evento " + e.codigo) }),
									el("span", { class: "sub", text: (e.registradoEm ? date(e.registradoEm) : "") })
								]);
							}))
						]));
					}
				}
			});
			return;
		}

		if (d.analiticoCte) {
			var btnXmlCte = el("button", { type: "button", class: "secondary small-button", text: "XML do CT-e" });
			btnXmlCte.addEventListener("click", function () {
				busy(btnXmlCte, function () { return baixarDe("/admin/recebidas/arquivo?id=" + encodeURIComponent(n.id), n.chaveAcesso + "-cte.xml"); })
					.catch(function (err) { message("drawer-message", err.message, "error"); });
			});
			renderAnaliticoCte(corpo, d.analiticoCte, {
				situacaoSelo: s,
				acoesTop: [btnXmlCte],
				feito: feito,
				dadosExtrasResumo: [
					["Papel da empresa", n.papel === "terceiro" ? "Participante (remetente/expedidor/recebedor)" : "Destinatária / Tomadora"],
					["Chegou ao cofre", date(n.recebidaEm)]
				],
				montarAbaEventos: function (pEv) {
					if (d.eventos.length > 0) {
						pEv.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: "Eventos registrados no CT-e" }),
							el("ul", { class: "timeline" }, d.eventos.map(function (e) {
								return el("li", {}, [
									el("strong", { text: e.descricao || ("Evento " + e.codigo) }),
									el("span", { class: "sub", text: (e.registradoEm ? date(e.registradoEm) : "") + (e.protocolo ? " · protocolo " + e.protocolo : "") })
								]);
							}))
						]));
					} else {
						pEv.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: "Eventos registrados" }),
							el("p", { class: "muted", text: "Nenhum evento vinculado a este CT-e." })
						]));
					}
				}
			});
			return;
		}

		if (d.analitico) {
			var btnXml = el("button", { type: "button", class: "secondary small-button", text: "XML da NF-e" });
			btnXml.addEventListener("click", function () {
				busy(btnXml, function () { return baixarDe("/admin/recebidas/arquivo?id=" + encodeURIComponent(n.id), n.chaveAcesso + "-nfe.xml"); })
					.catch(function (err) { message("drawer-message", err.message, "error"); });
			});
			var btnPdf = el("button", { type: "button", class: "secondary small-button", text: "DANFE (PDF)" });
			btnPdf.addEventListener("click", function () {
				busy(btnPdf, function () { return baixarDe("/admin/recebidas/arquivo?id=" + encodeURIComponent(n.id) + "&tipo=danfe", n.chaveAcesso + "-danfe.pdf"); })
					.catch(function (err) { message("drawer-message", err.message, "error"); });
			});
			var acoesTop = [btnXml, btnPdf];
			var slotRef = null;
			if (!ehContador() && n.papel === "destinatario") {
				var btnManif = el("button", { type: "button", class: "primary small-button", text: "Manifestar" });
				btnManif.addEventListener("click", function () {
					if (!slotRef) return;
					clear(slotRef);
					formManifestar(n, slotRef, async function (texto) {
						await renderRecebidas();
						await abrirRecebida(resumo, null, texto);
					});
				});
				acoesTop.push(btnManif);
			}
			slotRef = renderAnaliticoNfe(corpo, d.analitico, {
				situacaoSelo: s,
				acoesTop: acoesTop,
				feito: feito,
				avisoTopo: n.cienciaAutomaticaRecusada ? el("p", { class: "notice warning", text: "Ciência automática recusada: " + n.cienciaAutomaticaRecusada.descricao }) : null,
				dadosExtrasResumo: [
					["Papel da empresa", n.papel === "terceiro" ? "Transportadora ou autorizada a baixar o XML" : "Destinatária"],
					["Chegou ao cofre", date(n.recebidaEm)]
				],
				montarAbaEventos: function (pEv) {
					if (n.manifestacoes.length > 0) {
						pEv.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: "Manifestações do destinatário" }),
							el("ul", { class: "timeline" }, n.manifestacoes.map(function (m) {
								return el("li", {}, [
									el("strong", { text: MANIFESTACOES[m.tipo] || m.tipo }),
									el("span", { class: "sub", text: date(m.registradaEm) + (m.protocolo ? " · protocolo " + m.protocolo : " · já estava registrada fora do cofre") + (m.justificativa ? " · " + m.justificativa : "") })
								]);
							}))
						]));
					}
					if (d.eventos.length > 0) {
						pEv.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: "Eventos registrados na NF-e" }),
							el("ul", { class: "timeline" }, d.eventos.map(function (e) {
								return el("li", {}, [
									el("strong", { text: e.descricao || ("Evento " + e.codigo) }),
									el("span", { class: "sub", text: (e.registradoEm ? date(e.registradoEm) : "") + (e.protocolo ? " · protocolo " + e.protocolo : "") })
								]);
							}))
						]));
					}
					if (n.manifestacoes.length === 0 && d.eventos.length === 0) {
						pEv.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: "Manifestações e Eventos" }),
							el("p", { class: "muted", text: "Nenhuma manifestação ou evento registrado para esta nota até o momento." })
						]));
					}
				}
			});
			return;
		}

		if (d.analiticoNfse) {
			var acoesNfse = [];
			d.arquivos.forEach(function (a) {
				if (a.tipo === "nfse") {
					var btnXmlNfse = el("button", { type: "button", class: "secondary small-button", text: "Baixar XML" });
					btnXmlNfse.addEventListener("click", function () {
						busy(btnXmlNfse, function () { return baixarDe("/admin/notas/arquivo?key=" + encodeURIComponent(a.key), a.nome); })
							.catch(function (err) { message("drawer-message", err.message, "error"); });
					});
					var btnPdfNfse = el("button", { type: "button", class: "secondary small-button", text: "DANFSe (PDF)" });
					btnPdfNfse.addEventListener("click", function () {
						busy(btnPdfNfse, function () { return baixarDe("/admin/notas/pdf?key=" + encodeURIComponent(a.key) + (cancelada ? "&cancelada=1" : ""), a.nome.replace(/\.xml$/, ".pdf")); })
							.catch(function (err) { message("drawer-message", err.message, "error"); });
					});
					acoesNfse.push(btnXmlNfse, btnPdfNfse);
				}
			});
			var slotNfseRef = null;
			if (!ehContador() && n.situacao === "autorizada" && n.chaveAcesso) {
				var btnCancNfse = el("button", { type: "button", class: "danger small-button", text: "Cancelar nota" });
				btnCancNfse.addEventListener("click", function () {
					if (!slotNfseRef) return;
					clear(slotNfseRef);
					formCancelar(n, slotNfseRef, async function (texto) {
						await renderEmitidas();
						await abrirEmitida(resumo, null, texto);
					});
				});
				acoesNfse.push(btnCancNfse);
			}

			slotNfseRef = renderAnaliticoNfse(corpo, d.analiticoNfse, {
				situacaoSelo: s,
				acoesTop: acoesNfse,
				feito: feito,
				dadosExtrasResumo: [
					["Referência API", n.referencia, "mono"]
				],
				montarAbaEventos: function (pServ) {
					if (n.mensagens && n.mensagens.length > 0) {
						pServ.appendChild(el("div", { class: "nfe-sec" }, [
							el("h3", { text: n.situacao === "autorizada" || n.situacao === "cancelada" ? "Avisos do governo" : "Motivo" }),
							el("ul", { class: "timeline" }, n.mensagens.map(function (m) {
								return el("li", {}, [el("strong", { text: m.codigo }), document.createTextNode(" " + m.descricao)]);
							}))
						]));
					}
					if (d.arquivos.length > 0) {
						var actsArqNfse = el("div", { class: "row" });
						d.arquivos.forEach(function (a) {
							var bXml = el("button", { type: "button", class: "secondary small-button", text: ARQUIVOS[a.tipo] || a.nome });
							bXml.addEventListener("click", function () {
								busy(bXml, function () { return baixarDe("/admin/notas/arquivo?key=" + encodeURIComponent(a.key), a.nome); })
									.catch(function (err) { message("drawer-message", err.message, "error"); });
							});
							actsArqNfse.appendChild(bXml);
							if (a.tipo === "nfse") {
								var bPdf = el("button", { type: "button", class: "secondary small-button", text: "DANFSe (PDF)" });
								bPdf.addEventListener("click", function () {
									busy(bPdf, function () { return baixarDe("/admin/notas/pdf?key=" + encodeURIComponent(a.key) + (cancelada ? "&cancelada=1" : ""), a.nome.replace(/\.xml$/, ".pdf")); })
										.catch(function (err) { message("drawer-message", err.message, "error"); });
								});
								actsArqNfse.appendChild(bPdf);
							}
						});
						pServ.appendChild(el("div", { class: "nfe-sec" }, [el("h3", { text: "Todos os arquivos arquivados" }), actsArqNfse]));
					}
				}
			});
			return;
		}

		$("drawer").classList.remove("wide");
		clear(corpo);
		corpo.appendChild(el("p", {}, [selo(s[0], s[1])]));
		corpo.appendChild(dados([
			["Emitente", [n.emitente.nome, documento(n.emitente.documento)].filter(Boolean).join(" · ")],
			["Inscrição estadual", n.emitente.ie],
			["Emissão", n.emitidaEm ? date(n.emitidaEm) : null],
			["Autorização", n.autorizadaEm ? date(n.autorizadaEm) : null],
			["Valor", dinheiro(n.valor)],
			["Operação", n.tipoOperacao === "entrada" ? "Entrada" : (n.tipoOperacao === "saida" ? "Saída" : null)],
			["Papel da empresa", n.papel === "terceiro" ? "Transportadora ou autorizada a baixar o XML" : "Destinatária"],
			["Chave de acesso", n.chaveAcesso, "mono"],
			["Protocolo", n.protocolo, "mono"],
			["Chegou ao cofre", date(n.recebidaEm)]
		]));
		if (n.cienciaAutomaticaRecusada) corpo.appendChild(el("p", { class: "notice warning", text: "Ciência automática recusada: " + n.cienciaAutomaticaRecusada.descricao }));

		corpo.appendChild(el("h3", { text: "Arquivos" }));
		var acts = el("div", { class: "row" });
		var arquivo = el("button", { type: "button", class: "secondary small-button", text: n.xmlDisponivel ? "XML da NF-e" : "Resumo (XML)" });
		arquivo.addEventListener("click", function () {
			busy(arquivo, function () { return baixarDe("/admin/recebidas/arquivo?id=" + encodeURIComponent(n.id), n.chaveAcesso + (n.xmlDisponivel ? "-nfe.xml" : "-resumo.xml")); })
				.catch(function (err) { message("drawer-message", err.message, "error"); });
		});
		if (n.xmlDisponivel || n.situacao) acts.appendChild(arquivo);
		if (n.xmlDisponivel) {
			var pdf = el("button", { type: "button", class: "secondary small-button", text: "DANFE (PDF)" });
			pdf.addEventListener("click", function () {
				busy(pdf, function () { return baixarDe("/admin/recebidas/arquivo?id=" + encodeURIComponent(n.id) + "&tipo=danfe", n.chaveAcesso + "-danfe.pdf"); })
					.catch(function (err) { message("drawer-message", err.message, "error"); });
			});
			acts.appendChild(pdf);
		}
		corpo.appendChild(acts);
		if (!n.xmlDisponivel && n.papel === "destinatario") corpo.appendChild(el("p", { class: "hint", text: "O XML completo (com visão analítica de itens e impostos) é liberado depois da manifestação ou pela importação manual do XML." }));

		if (n.manifestacoes.length > 0) {
			corpo.appendChild(el("h3", { text: "Manifestações" }));
			corpo.appendChild(el("ul", { class: "timeline" }, n.manifestacoes.map(function (m) {
				return el("li", {}, [
					el("strong", { text: MANIFESTACOES[m.tipo] || m.tipo }),
					el("span", { class: "sub", text: date(m.registradaEm) + (m.protocolo ? " · protocolo " + m.protocolo : " · já estava registrada fora do cofre") + (m.justificativa ? " · " + m.justificativa : "") })
				]);
			})));
		}
		if (d.eventos.length > 0) {
			corpo.appendChild(el("h3", { text: "Eventos da nota" }));
			corpo.appendChild(el("ul", { class: "timeline" }, d.eventos.map(function (e) {
				return el("li", {}, [
					el("strong", { text: e.descricao || ("Evento " + e.codigo) }),
					el("span", { class: "sub", text: (e.registradoEm ? date(e.registradoEm) : "") + (e.protocolo ? " · protocolo " + e.protocolo : "") })
				]);
			})));
		}
		aviso(corpo, "drawer-message");
		if (feito) message("drawer-message", feito, "ok");
		if (!ehContador() && n.papel === "destinatario") {
			corpo.appendChild(el("h3", { text: "Manifestação do destinatário" }));
			var manifestar = el("button", { type: "button", class: "secondary small-button", text: "Manifestar" });
			manifestar.addEventListener("click", function () {
				if (!corpo.querySelector(".inline-form")) formManifestar(n, corpo, async function (texto) {
					await renderRecebidas();
					await abrirRecebida(resumo, null, texto);
				});
			});
			corpo.appendChild(manifestar);
		}
	}

	// ---------- Relatórios e exportação ----------

	var TOTAIS = [
		["produtos", "Produtos"], ["servicos", "Serviços"], ["desconto", "Descontos"], ["frete", "Frete"],
		["icms", "ICMS"], ["icmsSt", "ICMS ST"], ["fcp", "FCP"], ["ipi", "IPI"], ["pis", "PIS"], ["cofins", "COFINS"],
		["ii", "Imposto de importação"], ["iss", "ISS"], ["issRetido", "ISS retido"],
		["irrf", "IRRF"], ["csll", "CSLL"], ["inss", "INSS / CP"],
		["ibs", "IBS"], ["cbs", "CBS"], ["is", "Imposto Seletivo"]
	];
	var relendo = null;

	// Preenche uma tabela; sem linhas, mostra uma só dizendo que não há nada.
	function tabela(id, linhas, colunas) {
		var corpo = $(id);
		clear(corpo);
		if (linhas.length === 0) corpo.appendChild(el("tr", {}, [el("td", { class: "vazio", colspan: String(colunas), text: "Nada no período." })]));
		linhas.forEach(function (celulas) {
			corpo.appendChild(el("tr", {}, celulas.map(function (c) {
				return Array.isArray(c) ? el("td", { class: "num", text: c[0] }) : el("td", { text: c });
			})));
		});
	}

	// Período do relatório; null (com o aviso na tela) quando as datas escolhidas estão incompletas.
	function periodoDoRelatorio() {
		var p = periodo("rl");
		if (!p.de || !p.ate) {
			erro("rl-erro", "Escolha a data inicial e a data final.");
			return null;
		}
		return { ambiente: $("rl-ambiente").value, de: p.de, ate: p.ate };
	}

	async function renderRelatorio() {
		erro("rl-erro", "");
		if (relendo) clearTimeout(relendo);
		var p = periodoDoRelatorio();
		if (!p) return;
		var r;
		try {
			r = await api("GET", "/admin/painel/relatorio" + consulta(p));
		} catch (err) {
			return erro("rl-erro", err.message);
		}
		var e = r.emitidas;
		var rc = r.recebidas;
		$("rl-periodo-texto").textContent = dia(r.periodo.de + "T12:00:00") + " a " + dia(r.periodo.ate + "T12:00:00") + " · " + (r.ambiente === "producao" ? "produção" : "homologação");
		// Enquanto houver XML por ler, os totais de impostos estão incompletos: o cofre continua e a tela se atualiza.
		$("rl-lendo").hidden = r.notasPorLer === 0;
		$("rl-lendo").textContent = "Lendo os XML do período para somar os impostos: " + plural(r.notasPorLer, "nota ainda por ler", "notas ainda por ler") + ". Os totais abaixo se completam sozinhos.";
		if (r.notasPorLer > 0) relendo = setTimeout(function () { if (telaAtual() === "relatorios") renderRelatorio(); }, 1500);

		var kpis = $("rl-kpis");
		clear(kpis);
		var im = e.autorizadas.impostos;
		var saidas = e.saidas || e.autorizadas;
		var entradas = e.entradas || { quantidade: 0, valor: 0 };
		kpis.appendChild(indicador("Saídas autorizadas", dinheiro(saidas.valor), plural(saidas.quantidade, "nota emitida", "notas emitidas"), true));
		kpis.appendChild(indicador("Entradas próprias", dinheiro(entradas.valor), plural(entradas.quantidade, "nota emitida", "notas emitidas")));
		kpis.appendChild(indicador("ICMS e ICMS ST", dinheiro(im.icms + im.icmsSt), "Notas emitidas autorizadas"));
		kpis.appendChild(indicador("IBS, CBS e Imposto Seletivo", dinheiro(im.ibs + im.cbs + im.is), "Notas emitidas autorizadas"));
		kpis.appendChild(indicador("Recebidas", dinheiro(rc.autorizadas.valor), plural(rc.autorizadas.quantidade, "nota", "notas") + ", " + rc.autorizadas.comXml + " com o XML completo"));

		tabela("rl-impostos", [["Valor total das notas", [dinheiro(e.autorizadas.valor)], [dinheiro(rc.autorizadas.valor)]]].concat(TOTAIS.map(function (t) {
			return [t[1], [dinheiro(im[t[0]])], [dinheiro(rc.autorizadas.impostos[t[0]])]];
		})), 3);
		tabela("rl-situacoes", e.porSituacao.map(function (s) {
			return [MODELOS[s.modelo] || s.modelo, (SITUACOES[s.situacao] || [s.situacao])[0], [String(s.quantidade)], [dinheiro(s.valor)]];
		}), 4);
		tabela("rl-cfops", e.porCfop.map(function (c) { return [c.cfop, [String(c.quantidade)], [dinheiro(c.valor)]]; }), 3);
		tabela("rl-naturezas", e.porNatureza.map(function (n) { return [n.natureza, [String(n.quantidade)], [dinheiro(n.valor)]]; }), 3);
		var pessoa = function (x) { return [(x.nome || "Não identificado") + (x.documento ? " · " + documento(x.documento) : ""), [String(x.quantidade)], [dinheiro(x.valor)]]; };
		tabela("rl-destinatarios", e.porDestinatario.map(pessoa), 3);
		tabela("rl-emitentes", rc.porEmitente.map(pessoa), 3);

		var tabNum = $("rl-numeracao");
		clear(tabNum);
		var lacunas = r.auditoriaNumeracao || [];
		if (lacunas.length === 0) {
			tabNum.appendChild(el("tr", {}, [el("td", { class: "vazio", colspan: "4", text: "Nenhuma quebra de sequência detectada no período." })]));
		} else {
			lacunas.forEach(function (l) {
				var faixa = l.numeroInicial === l.numeroFinal ? String(l.numeroInicial) : l.numeroInicial + " a " + l.numeroFinal;
				tabNum.appendChild(el("tr", {}, [
					el("td", { text: (MODELOS[l.modelo] || l.modelo) + " · série " + l.serie }),
					el("td", { class: "mono", text: faixa }),
					el("td", { class: "num", text: String(l.quantidade) }),
					el("td", {}, [selo(l.situacao === "inutilizada" ? "Inutilizada" : "Pendente", l.situacao === "inutilizada" ? "success" : "warning")])
				]));
			});
		}
	}

	var exportando = null;
	function mostrarExportacao(x) {
		$("ex-resultado").hidden = x.situacao !== "pronta";
		if (x.situacao !== "pronta") {
			message("ex-message", "Preparando: lendo os XML para a planilha (" + plural(x.notasPorLer, "nota por ler", "notas por ler") + ")…");
			exportando = setTimeout(async function () {
				try {
					mostrarExportacao(await api("GET", "/admin/painel/exportacoes/" + encodeURIComponent(x.id)));
				} catch (err) {
					message("ex-message", err.message, "error");
				}
			}, 1500);
			return;
		}
		message("ex-message", "");
		var c = x.conteudo;
		var partes = [];
		var emitidas = (c.nfse || 0) + (c.nfe || 0) + (c.nfce || 0);
		if (emitidas) partes.push(plural(emitidas, "nota emitida", "notas emitidas"));
		if (c.eventos) partes.push(plural(c.eventos, "evento", "eventos"));
		if (c.inutilizacoes) partes.push(plural(c.inutilizacoes, "inutilização", "inutilizações"));
		if (c.recebidas) partes.push(plural(c.recebidas, "nota recebida", "notas recebidas"));
		if (c.manifestacoes) partes.push(plural(c.manifestacoes, "manifestação", "manifestações"));
		if (c.eventosRecebidos) partes.push(plural(c.eventosRecebidos, "evento de nota recebida", "eventos de notas recebidas"));
		$("ex-resumo").textContent = x.arquivos === 0
			? "Não há XML neste período com o que foi marcado. A planilha sai só com o cabeçalho."
			: plural(x.arquivos, "arquivo", "arquivos") + ": " + partes.join(", ") + ".";
		var links = $("ex-links");
		clear(links);
		x.partes.forEach(function (p) {
			links.appendChild(el("a", { class: "primary", href: p.url, download: p.nome, text: x.partes.length > 1 ? "Baixar ZIP, parte " + p.parte + " de " + x.partes.length : "Baixar ZIP" }));
		});
		links.appendChild(el("a", { class: "secondary", href: x.planilha.url, download: x.planilha.nome, text: "Baixar só a planilha" }));
		$("ex-validade").textContent = "Os links valem até " + hora(x.linksValemAte) + ". Depois disso, gere de novo." +
			(x.partes.length > 1 ? " O ZIP sai em partes de até 400 arquivos; a planilha vai dentro da primeira." : "");
	}

	// ---------- Configuração ----------

	function renderCertificate() {
		var box = $("cert-status");
		clear(box);
		var cert = state.certificate;
		$("cert-remove").hidden = !cert;
		if (!cert) {
			box.appendChild(el("p", { text: "Nenhum certificado instalado.", class: "tone-warn" }));
			return;
		}
		var days = Math.floor((new Date(cert.notAfter) - Date.now()) / 86400000);
		var validity = date(cert.notAfter) + (days < 0 ? " — VENCIDO" : " — faltam " + days + " dias");
		box.appendChild(dados([
			["Titular", cert.commonName],
			[cert.holder.kind.toUpperCase(), documento(cert.holder.id)],
			["Emissor", cert.issuer],
			["Validade", validity, days < 30 ? "tone-warn" : ""],
			["Instalado em", date(cert.installedAt)]
		]));
	}

	function renderEnvironment() {
		var on = state.allowProduction;
		$("env-status").textContent = on
			? "Produção liberada: este cofre emite documentos com valor fiscal."
			: "Produção bloqueada: este cofre só emite documentos de homologação.";
		$("env-status").className = on ? "tone-ok" : "tone-warn";
		$("env-toggle").textContent = on ? "Bloquear produção" : "Liberar produção";
	}

	// Cabeçalho: ambiente e validade do certificado, sempre à vista.
	function renderTopo() {
		var cert = state.certificate;
		var contador = ehContador();
		$("brand-holder").textContent = cert ? cert.commonName : "Sem certificado";
		$("version").textContent = "v" + state.version;
		$("top-role").hidden = !contador;
		$("top-env").textContent = state.allowProduction ? "Produção liberada" : "Somente homologação";
		$("top-env").setAttribute("data-tone", state.allowProduction ? "info" : "neutral");
		var faltam = cert ? Math.floor((new Date(cert.notAfter) - Date.now()) / 86400000) : null;
		$("top-cert").textContent = !cert ? "Sem certificado" : (faltam < 0 ? "Certificado vencido" : (faltam < 30 ? "Certificado vence em " + plural(faltam, "dia", "dias") : "Certificado válido até " + dia(cert.notAfter)));
		$("top-cert").setAttribute("data-tone", !cert || faltam < 0 ? "danger" : (faltam < 30 ? "warning" : "success"));
		$("nav-group-cofre").hidden = contador;
		["configuracao", "chaves", "atualizacao", "atividade"].forEach(function (sec) {
			var link = document.querySelector('[data-nav="' + sec + '"]');
			if (link) link.hidden = contador;
		});
		$("nav-update").hidden = contador || !(atualizacao && (atualizacao.haAtualizacao || (atualizacao.suportaGatilho !== false && !atualizacao.gatilhoConfigurado) || paginaVelha()));
	}

	async function renderSeries() {
		var data = await api("GET", "/admin/series");
		var list = $("series");
		clear(list);
		$("series-empty").hidden = data.series.length > 0;
		data.series.forEach(function (s) {
			var titulo = (MODELOS[s.modelo] || s.modelo) + " · série " + s.serie + (s.descricao ? " · " + s.descricao : "");
			var detalhe = (s.ambiente === "producao" ? "produção" : "homologação") + " · próxima nota: " + s.proximoNumero;
			list.appendChild(el("li", {}, [el("span", {}, [el("strong", { text: titulo }), el("span", { class: "detail", text: detalhe })])]));
		});
	}

	var logoUrl = null;
	async function renderLogo() {
		var res = await fetch("/admin/logotipo", { headers: { authorization: "Bearer " + secret } });
		if (logoUrl) URL.revokeObjectURL(logoUrl);
		logoUrl = res.ok ? URL.createObjectURL(await res.blob()) : null;
		if (logoUrl) $("logo-preview").src = logoUrl;
		$("logo-preview").hidden = !logoUrl;
		$("logo-empty").hidden = !!logoUrl;
		$("logo-remove").hidden = !logoUrl;
	}

	async function renderContador() {
		var data = await api("GET", "/admin/contador");
		if (!data.configurado) {
			$("contador-status").textContent = "Nenhuma senha de Contador configurada.";
			$("contador-status").className = "muted";
		} else if (data.origem === "env") {
			$("contador-status").textContent = "Acesso ativo via variável de ambiente ACCOUNTANT_SECRET.";
			$("contador-status").className = "tone-ok";
		} else {
			$("contador-status").textContent = "Acesso ativo" + (data.atualizadaEm ? " · definido em " + date(data.atualizadaEm) : "") + ".";
			$("contador-status").className = "tone-ok";
		}
		$("contador-remover").hidden = data.origem !== "painel";
	}

	async function renderBackupsAutomaticos() {
		var box = $("backup-auto-box");
		if (!box) return;
		try {
			var data = await api("GET", "/admin/backup/automaticos");
			box.hidden = !data.suportado;
			if (!data.suportado) return;
			$("backup-auto-status").textContent = data.ativo
				? "Rotina diária ativa · retenção configurada para " + plural(data.retencaoDias, "dia", "dias") + "."
				: "Rotina diária inativa. Defina BACKUP_PASSWORD (mínimo 12 caracteres) nas variáveis de ambiente para ativar backups automáticos diários.";
			$("backup-auto-status").className = data.ativo ? "small tone-ok" : "small muted";
			$("backup-auto-run").hidden = !data.ativo;
			var lista = $("backup-auto-list");
			clear(lista);
			if (!data.arquivos || !data.arquivos.length) {
				lista.appendChild(el("li", { class: "muted small", text: "Nenhum arquivo salvo na pasta de backups do servidor." }));
				return;
			}
			data.arquivos.forEach(function (arq) {
				var kb = Math.max(1, Math.round(arq.tamanho / 1024));
				var baixar = el("button", { type: "button", class: "secondary small-button", text: "Baixar" });
				baixar.addEventListener("click", function () {
					busy(baixar, function () {
						return baixarDe("/admin/backup/automaticos/" + encodeURIComponent(arq.nome), arq.nome);
					}).catch(function (err) { message("backup-auto-message", err.message, "error"); });
				});
				var apagar = el("button", { type: "button", class: "danger small-button", text: "Excluir" });
				apagar.addEventListener("click", async function () {
					if (!confirm("Excluir o backup " + arq.nome + " do servidor?")) return;
					try {
						await busy(apagar, function () { return api("DELETE", "/admin/backup/automaticos/" + encodeURIComponent(arq.nome)); });
						await renderBackupsAutomaticos();
					} catch (err) {
						message("backup-auto-message", err.message, "error");
					}
				});
				lista.appendChild(el("li", {}, [
					el("div", {}, [
						el("strong", { class: "mono", text: arq.nome }),
						el("span", { class: "detail", text: date(arq.criadoEm) + " · " + kb + " KB" + (arq.automatico ? " · automático" : " · manual") })
					]),
					el("div", { class: "acts" }, [baixar, apagar])
				]));
			});
		} catch (err) {
			box.hidden = true;
		}
	}

	var cfgAbaAtiva = "geral";
	var cfgTabs = Array.prototype.slice.call(document.querySelectorAll(".cfg-tab"));
	function selecionarAbaConfig(aba) {
		var valida = cfgTabs.some(function (t) { return t.getAttribute("data-cfg-tab") === aba; });
		cfgAbaAtiva = valida ? aba : "geral";
		cfgTabs.forEach(function (t) {
			var ativa = t.getAttribute("data-cfg-tab") === cfgAbaAtiva;
			t.setAttribute("aria-selected", ativa ? "true" : "false");
			t.setAttribute("tabindex", ativa ? "0" : "-1");
			if (ativa && t.scrollIntoView) t.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
		});
		document.querySelectorAll(".cfg-panel").forEach(function (p) {
			p.hidden = p.getAttribute("data-cfg-panel") !== cfgAbaAtiva;
		});
	}
	cfgTabs.forEach(function (btn, idx) {
		btn.addEventListener("click", function () {
			selecionarAbaConfig(btn.getAttribute("data-cfg-tab"));
		});
		btn.addEventListener("keydown", function (ev) {
			var alvo = -1;
			if (ev.key === "ArrowRight") alvo = (idx + 1) % cfgTabs.length;
			else if (ev.key === "ArrowLeft") alvo = (idx - 1 + cfgTabs.length) % cfgTabs.length;
			else if (ev.key === "Home") alvo = 0;
			else if (ev.key === "End") alvo = cfgTabs.length - 1;
			if (alvo < 0) return;
			ev.preventDefault();
			selecionarAbaConfig(cfgTabs[alvo].getAttribute("data-cfg-tab"));
			cfgTabs[alvo].focus();
		});
	});

	function atualizarCamposRegime() {
		var tipo = $("regime-tipo").value;
		var simples = tipo === "simples_nacional";
		$("regime-anexo-wrap").hidden = !simples;
		$("regime-aliquota-wrap").hidden = !simples;
		var dicas = {
			mei: "MEI (CRT 4): dispensado de apuração normal de ICMS/PIS/COFINS; nas entradas o painel destaca alertas de DIFAL e ICMS-ST.",
			simples_nacional: "Simples Nacional (CRT 1): recolhimento unificado via PGDAS; sem crédito direto de ICMS/PIS/COFINS nas entradas.",
			lucro_presumido: "Lucro Presumido (CRT 3): PIS/COFINS cumulativos (sem crédito nas entradas) e apuração normal de ICMS/IPI.",
			lucro_real: "Lucro Real (CRT 3): regime não cumulativo de PIS/COFINS e crédito normal de ICMS/IPI/IBS/CBS nas aquisições elegíveis."
		};
		$("regime-hint").textContent = dicas[tipo] || "Selecione o regime tributário da empresa para ativar o painel analítico de créditos e alertas.";
	}

	function renderRegime() {
		var reg = state && state.regimeTributario;
		$("regime-tipo").value = reg ? reg.regime : "";
		$("regime-anexo").value = (reg && reg.anexoSimples) || "";
		$("regime-aliquota").value = reg && reg.aliquotaEfetiva !== null && reg.aliquotaEfetiva !== undefined ? String(reg.aliquotaEfetiva) : "";
		var badge = $("regime-crt-badge");
		if (reg) {
			var nomes = { mei: "MEI", simples_nacional: "Simples Nacional", lucro_presumido: "Lucro Presumido", lucro_real: "Lucro Real" };
			badge.textContent = (nomes[reg.regime] || reg.regime) + " · CRT " + reg.crt;
			badge.setAttribute("data-tone", "success");
		} else {
			badge.textContent = "Não configurado";
			badge.setAttribute("data-tone", "neutral");
		}
		atualizarCamposRegime();
	}

	async function renderConfiguracao() {
		selecionarAbaConfig(cfgAbaAtiva);
		renderCertificate();
		renderEnvironment();
		renderRegime();
		await renderSeries();
		await renderLogo();
		await renderDistribuicao();
		await renderContador();
		await renderBackupsAutomaticos();
		// O formulário abre no ambiente que já está configurado.
		var ha = function (ambiente) { return distribuicoes.some(function (d) { return d.ambiente === ambiente; }); };
		if (!ha($("dfe-ambiente").value) && distribuicoes[0]) {
			$("dfe-ambiente").value = distribuicoes[0].ambiente;
			preencherDistribuicao();
		}
	}

	// ---------- Chaves de API ----------

	async function renderKeys() {
		$("api-base").textContent = location.origin + "/v1";
		var data = await api("GET", "/admin/chaves");
		var list = $("apikeys");
		clear(list);
		if (data.chaves.length === 0) list.appendChild(el("li", { class: "muted", text: "Nenhuma chave criada ainda." }));
		data.chaves.forEach(function (k) {
			var detalhe = k.prefixo + "… · " + (k.escopo === "homologacao" ? "somente homologação" : "homologação e produção") +
				" · criada em " + date(k.criadaEm) +
				(k.revogadaEm ? " · revogada em " + date(k.revogadaEm) : (k.ultimoUso ? " · último uso " + date(k.ultimoUso) : " · nunca usada"));
			var item = el("li", {}, [el("span", {}, [el("strong", { text: k.nome }), el("span", { class: "detail", text: detalhe })])]);
			if (!k.revogadaEm) {
				item.appendChild(el("button", {
					type: "button", class: "danger small-button", text: "Revogar",
					onclick: async function (ev) {
						if (!confirm("Revogar a chave \"" + k.nome + "\"? O sistema que a usa deixa de conseguir emitir.")) return;
						await busy(ev.currentTarget, function () { return api("DELETE", "/admin/chaves/" + k.id); });
						await renderKeys();
					}
				}));
			} else item.appendChild(selo("Revogada", "neutral"));
			list.appendChild(item);
		});
	}

	// ---------- Atualização ----------

	// O que esta página carregou. Quando o cofre passa a responder por outra
	// versão (ou por outro build da mesma versão), a página aberta ficou velha.
	var paginaVersao = $("panel").getAttribute("data-versao");
	var paginaImplantacao = null;
	var vigia = null;
	var batidas = 0;
	var consultando = false;

	function paginaVelha() {
		if (!atualizacao) return false;
		return atualizacao.instalada !== paginaVersao ||
			Boolean(paginaImplantacao && atualizacao.implantacao && atualizacao.implantacao !== paginaImplantacao);
	}
	function decorrido(desde) {
		var s = Math.max(Math.floor((Date.now() - new Date(desde)) / 1000), 0);
		return s < 60 ? s + " s" : Math.floor(s / 60) + " min " + dois(s % 60) + " s";
	}
	function passo(estado, titulo, detalhe) {
		return el("li", { "data-state": estado }, [el("strong", { text: titulo }), detalhe ? el("small", { text: detalhe }) : null]);
	}

	// Faixa no alto de qualquer tela e o passo a passo na tela de atualização.
	function pintarAndamento() {
		var a = atualizacao && atualizacao.andamento;
		var velha = paginaVelha();
		var correndo = Boolean(a && a.situacao === "em_andamento") && !velha;
		var demorando = Boolean(a && a.situacao === "demorando") && !velha;
		var alvo = a && a.para ? "a versão " + a.para : "a versão nova";

		var faixa = $("update-banner");
		// Na tela de atualização o passo a passo já diz tudo.
		faixa.hidden = telaAtual() === "atualizacao" || !(velha || correndo || demorando);
		faixa.setAttribute("data-tone", velha ? "success" : (demorando ? "warning" : "info"));
		if (velha) $("update-banner-text").textContent = "A versão " + atualizacao.instalada + " do cofre já está no ar. Recarregue a página para usar o painel novo.";
		else if (demorando) $("update-banner-text").textContent = "A atualização do cofre está demorando mais que o normal (" + decorrido(a.iniciadaEm) + ").";
		else if (correndo) $("update-banner-text").textContent = "Atualizando o cofre para " + alvo + "… " + decorrido(a.iniciadaEm) + ".";
		$("update-banner-link").hidden = velha;
		$("update-banner-reload").hidden = !velha;

		var caixa = $("update-progress");
		var concluida = velha || Boolean(a && a.situacao === "concluida");
		caixa.hidden = !(a || velha);
		if (caixa.hidden) return;
		var passos = $("update-steps");
		clear(passos);
		$("update-progress-bar").setAttribute("data-state", concluida ? "done" : (demorando ? "late" : "running"));
		$("update-reload").hidden = !velha;
		if (a) passos.appendChild(passo("done", "Pedido enviado ao Cloudflare", "Às " + hora(a.iniciadaEm) + "."));
		if (concluida) {
			$("update-progress-title").textContent = "Atualização concluída";
			if (a) passos.appendChild(passo("done", "O Cloudflare compilou e publicou a versão nova"));
			passos.appendChild(passo("done", "Versão " + atualizacao.instalada + " no ar", a && a.concluidaEm ? "Desde as " + hora(a.concluidaEm) + "." : ""));
			$("update-progress-note").textContent = velha
				? "Esta página ainda é a da versão anterior. Recarregue para usar o painel novo; o cofre vai pedir o segredo de novo."
				: "Esta página já é a da versão nova.";
		} else if (demorando) {
			$("update-progress-title").textContent = "A atualização está demorando";
			passos.appendChild(passo("late", "O build ainda não terminou", "Começou há " + decorrido(a.iniciadaEm) + ". O normal é levar de 1 a 3 minutos."));
			passos.appendChild(passo("pending", "Versão nova no ar"));
			$("update-progress-note").textContent = "Veja o registro do build no painel do Cloudflare, na página deste Worker, em Implantações. Se o build falhou, o cofre continua funcionando na versão " + a.de + ". Esta tela avisa se a versão nova entrar no ar.";
		} else {
			$("update-progress-title").textContent = "Atualizando o cofre para " + alvo;
			passos.appendChild(passo("active", "O Cloudflare está compilando e publicando", "Há " + decorrido(a.iniciadaEm) + ". Costuma levar de 1 a 3 minutos."));
			passos.appendChild(passo("pending", "Versão nova no ar"));
			$("update-progress-note").textContent = "O cofre continua funcionando enquanto isso. Pode usar as outras telas: o painel avisa quando terminar.";
		}
	}

	// Acompanha a atualização pedida: o relógio anda a cada segundo e o cofre é
	// consultado a cada 5 segundos (a cada 30 quando o build demora).
	function vigiar() {
		if (vigia) return;
		batidas = 0;
		vigia = setInterval(async function () {
			var a = atualizacao && atualizacao.andamento;
			var ativo = a && (a.situacao === "em_andamento" || a.situacao === "demorando") && !paginaVelha();
			if (!secret || !ativo) {
				clearInterval(vigia);
				vigia = null;
				return;
			}
			batidas++;
			if (!consultando && batidas % (a.situacao === "demorando" ? 30 : 5) === 0) {
				consultando = true;
				try {
					pintarUpdate(await api("GET", "/admin/atualizacao"));
				} catch (err) {
					// Na troca de versão o cofre pode falhar por um instante: tenta de novo na próxima volta.
				}
				consultando = false;
			} else pintarAndamento();
		}, 1000);
	}

	function pintarUpdate(u) {
		atualizacao = u;
		var suportaGatilho = u.suportaGatilho !== false;
		var emCurso = Boolean(u.andamento && u.andamento.situacao === "em_andamento") && !paginaVelha();
		$("update-installed").textContent = "v" + u.instalada;
		$("update-published").textContent = u.publicada ? "v" + u.publicada : "Indisponível";
		$("update-channel").textContent = u.canal || "—";
		$("update-docker-hint").hidden = suportaGatilho;
		var texto = "Versão instalada: v" + u.instalada + ". ";
		if (!u.publicada) texto += "Não foi possível consultar a versão publicada agora.";
		else if (u.haAtualizacao) {
			texto += "Há uma versão nova disponível: v" + u.publicada + ".";
			if (!suportaGatilho) texto += " Atualize fazendo redeploy da stack no Portainer/Docker.";
		}
		else texto += "Este cofre está atualizado.";
		$("update-status").textContent = texto;
		$("update-status").className = u.haAtualizacao ? "tone-warn" : "";
		// Sem conseguir consultar a versão publicada, o botão continua disponível.
		$("update-run").hidden = !suportaGatilho || emCurso || !(u.gatilhoConfigurado && (u.haAtualizacao || !u.publicada));
		$("update-run").textContent = u.haAtualizacao ? "Atualizar para v" + u.publicada : "Atualizar agora";
		$("update-setup").hidden = !suportaGatilho;
		$("update-setup").open = suportaGatilho && !u.gatilhoConfigurado;
		$("update-setup").querySelector("summary").textContent = u.gatilhoConfigurado
			? "Trocar o gatilho de atualização"
			: "Configurar o gatilho de atualização";
		renderTopo();
		pintarAndamento();
		if (u.andamento && u.andamento.situacao !== "concluida") vigiar();
	}

	async function renderUpdate(verificar) {
		pintarUpdate(await api("GET", "/admin/atualizacao" + (verificar ? "?verificar=1" : "")));
	}

	// ---------- Atividade ----------

	async function renderAudit() {
		var data = await api("GET", "/admin/audit?limit=100");
		var body = $("audit");
		clear(body);
		data.entries.forEach(function (e) {
			body.appendChild(el("tr", {}, [
				el("td", { class: "nowrap", text: date(e.at) }),
				el("td", { text: e.action }),
				el("td", { text: e.actor }),
				el("td", {}, [selo(e.outcome === "ok" ? "Certo" : e.outcome, e.outcome === "ok" ? "success" : "danger")])
			]));
		});
	}

	// ---------- Documentação da API ----------

	async function renderDocumentacao() {
		if (window.InterNFDocs) {
			await window.InterNFDocs.mount($("docs-panel-root"), { standalone: false, ehContador: ehContador() });
		}
	}

	// ---------- Navegação ----------

	var TELAS = {
		"visao-geral": ["Visão geral", renderVisao],
		emitidas: ["Notas emitidas", renderEmitidas],
		recebidas: ["Notas recebidas", renderRecebidas],
		relatorios: ["Relatórios e exportação", renderRelatorio],
		configuracao: ["Configuração", renderConfiguracao],
		chaves: ["Chaves de API", renderKeys],
		atualizacao: ["Atualização", function () { return renderUpdate(false); }],
		atividade: ["Atividade", renderAudit],
		documentacao: ["Documentação da API", renderDocumentacao]
	};

	function fecharMenu() {
		$("sidebar").classList.remove("open");
		$("backdrop").hidden = $("drawer").hidden;
	}

	function telaAtual() {
		var nome = location.hash.slice(1);
		return TELAS[nome] ? nome : "visao-geral";
	}

	async function mostrar() {
		if (!secret) return;
		var nome = telaAtual();
		if (ehContador() && ["configuracao", "chaves", "atualizacao", "atividade"].indexOf(nome) >= 0) {
			location.hash = "#visao-geral";
			nome = "visao-geral";
		}
		document.querySelectorAll(".view").forEach(function (v) { v.hidden = v.getAttribute("data-view") !== nome; });
		document.querySelectorAll(".nav-item").forEach(function (a) {
			if (a.getAttribute("data-nav") === nome) a.setAttribute("aria-current", "page");
			else a.removeAttribute("aria-current");
		});
		var emPrincipal = false;
		document.querySelectorAll(".bottom-item[data-bnav]").forEach(function (a) {
			var ativa = a.getAttribute("data-bnav") === nome;
			if (ativa) { a.setAttribute("aria-current", "page"); emPrincipal = true; }
			else a.removeAttribute("aria-current");
		});
		if ($("bottom-more")) $("bottom-more").setAttribute("data-active", emPrincipal ? "false" : "true");
		$("crumb").textContent = "InterNF / " + TELAS[nome][0];
		document.title = TELAS[nome][0] + " · InterNF";
		if (!$("drawer").hidden) fecharDetalhe();
		fecharMenu();
		pintarAndamento();
		window.scrollTo(0, 0);
		try {
			await TELAS[nome][1]();
		} catch (err) {
			// As telas de listagem mostram o próprio erro; as demais, um aviso simples.
			console.error(err);
		}
	}

	// Recarrega o estado do cofre (certificado, ambiente) e a tela aberta.
	async function refresh() {
		state = await api("GET", "/admin/status");
		renderTopo();
		await mostrar();
	}

	window.addEventListener("hashchange", mostrar);
	function abrirMenuLateral() {
		$("sidebar").classList.add("open");
		$("backdrop").hidden = false;
	}
	$("menu").addEventListener("click", abrirMenuLateral);
	if ($("bottom-more")) $("bottom-more").addEventListener("click", abrirMenuLateral);
	$("backdrop").addEventListener("click", function () {
		if (!$("drawer").hidden) fecharDetalhe();
		fecharMenu();
	});
	$("drawer-close").addEventListener("click", fecharDetalhe);
	document.addEventListener("keydown", function (ev) {
		if (ev.key !== "Escape") return;
		if (!$("drawer").hidden) fecharDetalhe();
		else fecharMenu();
	});

	// ---------- Tema claro/escuro e Entrada ----------

	var THEME_KEY = "internf_theme";
	function temaEfetivo() {
		var attr = document.documentElement.getAttribute("data-theme");
		if (attr === "light" || attr === "dark") return attr;
		return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
	}
	function aplicarTema(modo, salvar) {
		if (modo === "light" || modo === "dark") {
			document.documentElement.setAttribute("data-theme", modo);
			if (salvar) { try { localStorage.setItem(THEME_KEY, modo); } catch (e) {} }
		}
		var atual = temaEfetivo();
		var texto = atual === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro";
		[$("theme-toggle"), $("theme-toggle-login")].forEach(function (btn) {
			if (!btn) return;
			btn.setAttribute("aria-label", texto);
			btn.setAttribute("title", texto);
		});
	}
	try { aplicarTema(localStorage.getItem(THEME_KEY), false); } catch (e) { aplicarTema(null, false); }
	[$("theme-toggle"), $("theme-toggle-login")].forEach(function (btn) {
		if (!btn) return;
		btn.addEventListener("click", function () {
			aplicarTema(temaEfetivo() === "dark" ? "light" : "dark", true);
		});
	});

	function definirVisibilidadeSegredo(visivel) {
		$("secret").type = visivel ? "text" : "password";
		$("eye-open").hidden = visivel;
		$("eye-closed").hidden = !visivel;
		$("secret-toggle").setAttribute("aria-pressed", visivel ? "true" : "false");
		$("secret-toggle").setAttribute("aria-label", visivel ? "Ocultar segredo" : "Mostrar segredo");
	}

	$("secret-toggle").addEventListener("click", function () {
		definirVisibilidadeSegredo($("secret").type === "password");
		$("secret").focus();
	});

	["keydown", "keyup"].forEach(function (evento) {
		$("secret").addEventListener(evento, function (ev) {
			$("caps-warning").hidden = !(ev.getModifierState && ev.getModifierState("CapsLock"));
		});
	});

	fetch("/health").then(function (res) {
		if (!res.ok) return null;
		return res.json();
	}).then(function (data) {
		if (data && data.ok && data.version) {
			$("login-health").textContent = "Serviço online · v" + data.version;
		}
	}).catch(function () {});

	$("login-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		secret = $("secret").value.trim();
		erro("login-error", "");
		try {
			state = await busy(ev.submitter, function () { return api("GET", "/admin/status"); });
			atualizacao = await api("GET", "/admin/atualizacao").catch(function () { return null; });
			paginaImplantacao = atualizacao ? atualizacao.implantacao : null;
			if (atualizacao && atualizacao.andamento && atualizacao.andamento.situacao !== "concluida") vigiar();
			$("secret").value = "";
			definirVisibilidadeSegredo(false);
			$("caps-warning").hidden = true;
			$("vg-ambiente").value = state.allowProduction ? "producao" : "homologacao";
			$("rl-ambiente").value = $("vg-ambiente").value;
			$("login").hidden = true;
			$("panel").hidden = false;
			renderTopo();
			await mostrar();
		} catch (err) {
			secret = "";
			erro("login-error", err.message);
		}
	});

	$("logout").addEventListener("click", function () {
		secret = "";
		state = null;
		definirVisibilidadeSegredo(false);
		$("caps-warning").hidden = true;
		$("panel").hidden = true;
		$("login").hidden = false;
		document.title = "InterNF";
		$("secret").focus();
	});

	// ---------- Filtros ----------

	$("vg-ambiente").addEventListener("change", renderVisao);
	$("vg-periodo").addEventListener("change", renderVisao);

	ligarDatas("em");
	$("em-filtros").addEventListener("submit", function (ev) { ev.preventDefault(); emPagina = 1; renderEmitidas(); });
	$("em-limpar").addEventListener("click", function () {
		$("em-filtros").reset();
		$("em-filtros").querySelectorAll("[data-datas]").forEach(function (campo) { campo.hidden = true; });
		emPagina = 1;
		renderEmitidas();
	});

	ligarDatas("rc");
	$("rc-filtros").addEventListener("submit", function (ev) { ev.preventDefault(); rcPagina = 1; renderRecebidas(); });
	$("rc-limpar").addEventListener("click", function () {
		$("rc-filtros").reset();
		$("rc-filtros").querySelectorAll("[data-datas]").forEach(function (campo) { campo.hidden = true; });
		rcPagina = 1;
		renderRecebidas();
	});

	var arquivosImportar = [];
	function selecionarArquivosImportacao(listaBruta) {
		arquivosImportar = Array.prototype.slice.call(listaBruta || []).filter(function (f) {
			return f && f.name && /\.xml$/i.test(f.name) && f.size > 0;
		});
		var info = $("rc-import-selected");
		if (arquivosImportar.length > 0) {
			var totalMb = arquivosImportar.reduce(function (s, f) { return s + f.size; }, 0) / (1024 * 1024);
			info.textContent = plural(arquivosImportar.length, "arquivo XML selecionado", "arquivos XML selecionados") + " (" + totalMb.toFixed(2) + " MB).";
			info.hidden = false;
		} else {
			info.textContent = "";
			info.hidden = true;
		}
	}
	$("rc-import-files").addEventListener("change", function () {
		if ($("rc-import-folder")) $("rc-import-folder").value = "";
		selecionarArquivosImportacao($("rc-import-files").files);
	});
	$("rc-import-folder-btn").addEventListener("click", function () {
		$("rc-import-folder").click();
	});
	$("rc-import-folder").addEventListener("change", function () {
		$("rc-import-files").value = "";
		selecionarArquivosImportacao($("rc-import-folder").files);
	});

	function prioridadeXmlNfe(cabecalho) {
		var limpo = (cabecalho || "").replace(/<\?xml[^?]*\?>/i, "");
		var m = /<([A-Za-z0-9_:]+)[\s>]/.exec(limpo);
		var root = m ? m[1].replace(/^.*:/, "") : "";
		if (root === "nfeProc" || root === "cteProc" || root === "NFSe" || root === "CompNFSe") return 0;
		if (root === "resNFe") return 1;
		if (root === "procEventoNFe" || root === "procEventoCTe") return 2;
		if (root === "resEvento") return 3;
		return -1;
	}

	$("rc-import-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		if (arquivosImportar.length === 0) return message("rc-import-message", "Selecione arquivos XML ou uma pasta para importar.", "error");
		var lista = $("rc-import-results");
		lista.hidden = true;
		clear(lista);
		var ambiente = $("rc-import-ambiente") ? $("rc-import-ambiente").value : "producao";
		var btnSubmit = $("rc-import-btn");
		var btnPasta = $("rc-import-folder-btn");
		btnPasta.disabled = true;

		try {
			await busy(btnSubmit, async function () {
				message("rc-import-message", "Classificando " + plural(arquivosImportar.length, "arquivo XML", "arquivos XML") + "…");
				var elegiveis = [];
				var ignoradosOutros = 0;
				for (var i = 0; i < arquivosImportar.length; i++) {
					var f = arquivosImportar[i];
					var head = await f.slice(0, 512).text();
					var prio = prioridadeXmlNfe(head);
					if (prio >= 0) elegiveis.push({ arquivo: f, prio: prio });
					else ignoradosOutros++;
				}
				if (elegiveis.length === 0) {
					message("rc-import-message", "Nenhum XML de NF-e ou CT-e encontrado" + (ignoradosOutros > 0 ? " (" + ignoradosOutros + " NFS-e/outros ignorados)." : "."), "warn");
					return;
				}
				elegiveis.sort(function (a, b) { return a.prio - b.prio; });

				var lotes = [];
				var loteAtual = [];
				var bytesAtual = 0;
				var MAX_POR_LOTE = 40;
				var MAX_BYTES_LOTE = 7 * 1024 * 1024;
				elegiveis.forEach(function (item) {
					if (loteAtual.length >= MAX_POR_LOTE || (loteAtual.length > 0 && bytesAtual + item.arquivo.size > MAX_BYTES_LOTE)) {
						lotes.push(loteAtual);
						loteAtual = [];
						bytesAtual = 0;
					}
					loteAtual.push(item.arquivo);
					bytesAtual += item.arquivo.size;
				});
				if (loteAtual.length > 0) lotes.push(loteAtual);

				var tot = { importadas: 0, atualizadas: 0, eventos: 0, jaExistiam: 0, erros: 0 };
				var itensExibicao = [];
				for (var l = 0; l < lotes.length; l++) {
					message("rc-import-message", "Importando lote " + (l + 1) + " de " + lotes.length + " (" + elegiveis.length + " documentos NF-e/CT-e)…");
					var fd = new FormData();
					fd.append("ambiente", ambiente);
					lotes[l].forEach(function (arq) { fd.append("xml", arq, arq.name); });
					var r = await api("POST", "/admin/recebidas/importar", fd);
					tot.importadas += r.importadas || 0;
					tot.atualizadas += r.atualizadas || 0;
					tot.eventos += r.eventos || 0;
					tot.jaExistiam += r.jaExistiam || 0;
					tot.erros += r.erros || 0;
					(r.itens || []).forEach(function (it) { itensExibicao.push(it); });
				}

				$("rc-import-files").value = "";
				$("rc-import-folder").value = "";
				arquivosImportar = [];
				$("rc-import-selected").hidden = true;

				var partes = [plural(tot.importadas, "importada", "importadas")];
				if (tot.atualizadas > 0) partes.push(plural(tot.atualizadas, "atualizada", "atualizadas"));
				if (tot.eventos > 0) partes.push(plural(tot.eventos, "evento", "eventos"));
				if (tot.jaExistiam > 0) partes.push(tot.jaExistiam + " já cadastrada(s)");
				if (tot.erros > 0) partes.push(plural(tot.erros, "recusada", "recusadas"));
				if (ignoradosOutros > 0) partes.push(ignoradosOutros + " NFS-e/outros ignorado(s)");
				var houveMudanca = tot.importadas + tot.atualizadas + tot.eventos > 0;
				message("rc-import-message", partes.join(" · ") + ".", tot.erros > 0 && !houveMudanca ? "error" : (tot.erros > 0 ? "warn" : "ok"));

				var statusMap = {
					importada: ["Importada", "success"],
					atualizada: ["Atualizada", "info"],
					evento: ["Evento", "info"],
					ja_existia: ["Já existia", "neutral"],
					erro: ["Recusada", "danger"]
				};
				itensExibicao.sort(function (a, b) {
					var oa = a.status === "erro" ? 0 : 1;
					var ob = b.status === "erro" ? 0 : 1;
					return oa - ob;
				});
				var limiteLista = 60;
				itensExibicao.slice(0, limiteLista).forEach(function (it) {
					var st = statusMap[it.status] || [it.status, "neutral"];
					lista.appendChild(el("li", {}, [
						el("span", {}, [
							el("strong", { text: it.arquivo }),
							el("span", { class: "detail", text: (it.chaveAcesso ? "Chave " + it.chaveAcesso + " · " : "") + it.mensagem })
						]),
						selo(st[0], st[1])
					]));
				});
				if (itensExibicao.length > limiteLista) {
					lista.appendChild(el("li", { class: "muted small", text: "Exibindo os primeiros " + limiteLista + " de " + itensExibicao.length + " itens processados (erros priorizados no topo)." }));
				}
				lista.hidden = itensExibicao.length === 0;
				if (houveMudanca) await renderRecebidas();
			});
		} catch (err) {
			message("rc-import-message", err.message, "error");
		} finally {
			btnPasta.disabled = false;
		}
	});

	ligarDatas("rl");
	$("rl-ambiente").addEventListener("change", renderRelatorio);
	$("rl-periodo").addEventListener("change", function () { if ($("rl-periodo").value !== "datas") renderRelatorio(); });
	$("rl-filtros").addEventListener("submit", function (ev) { ev.preventDefault(); renderRelatorio(); });

	$("ex-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		if (exportando) clearTimeout(exportando);
		var p = periodoDoRelatorio();
		if (!p) return;
		var incluir = [];
		if ($("ex-emitidas").checked) incluir.push("nfse", "nfe", "nfce");
		if ($("ex-eventos").checked) incluir.push("eventos");
		if ($("ex-inutilizacoes").checked) incluir.push("inutilizacoes");
		if ($("ex-recebidas").checked) incluir.push("recebidas");
		if (incluir.length === 0) return message("ex-message", "Marque ao menos um tipo de arquivo.", "error");
		$("ex-resultado").hidden = true;
		message("ex-message", "Reunindo os arquivos do período…");
		try {
			var x = await busy(ev.submitter, function () { return api("POST", "/admin/painel/exportacoes", { ambiente: p.ambiente, de: p.de, ate: p.ate, incluir: incluir }); });
			mostrarExportacao(x);
		} catch (err) {
			message("ex-message", err.message, "error");
		}
	});

	// ---------- Ações da configuração ----------

	$("cert-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var form = new FormData();
		form.append("pfx", $("pfx").files[0]);
		form.append("password", $("pfx-password").value);
		message("cert-message", "Lendo o certificado…");
		try {
			await busy(ev.submitter, function () { return api("POST", "/admin/certificate", form); });
			$("pfx").value = "";
			$("pfx-password").value = "";
			await refresh();
			message("cert-message", "Certificado instalado.", "ok");
		} catch (err) {
			message("cert-message", err.message, "error");
		}
	});

	$("cert-remove").addEventListener("click", async function (ev) {
		if (!confirm("Remover o certificado do cofre? As emissões param até você instalar outro.")) return;
		await busy(ev.currentTarget, function () { return api("DELETE", "/admin/certificate"); });
		await refresh();
		message("cert-message", "Certificado removido.", "warn");
	});

	$("selftest").addEventListener("click", async function (ev) {
		var list = $("selftest-results");
		clear(list);
		list.appendChild(el("li", { text: "Testando… a primeira conexão pode levar alguns segundos." }));
		try {
			var data = await busy(ev.currentTarget, function () { return api("POST", "/admin/selftest"); });
			clear(list);
			data.results.forEach(function (r) {
				list.appendChild(el("li", {}, [
					el("span", {}, [el("strong", { text: r.name }), el("span", { class: "detail", text: r.detail })]),
					selo(r.ok ? "Funcionou" : "Falhou", r.ok ? "success" : "danger")
				]));
			});
		} catch (err) {
			clear(list);
			list.appendChild(el("li", { class: "tone-bad", text: err.message }));
		}
	});

	$("env-toggle").addEventListener("click", async function (ev) {
		var next = !state.allowProduction;
		if (next && !confirm("Liberar a produção? A partir de agora o cofre emite notas com valor fiscal.")) return;
		await busy(ev.currentTarget, function () { return api("PUT", "/admin/settings", { allowProduction: next }); });
		await refresh();
	});

	$("regime-tipo").addEventListener("change", atualizarCamposRegime);
	$("regime-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var regime = $("regime-tipo").value;
		if (!regime) return message("regime-message", "Selecione o tipo de tributação da empresa.", "error");
		var pedido = { regime: regime };
		if (regime === "simples_nacional") {
			var anexo = $("regime-anexo").value;
			var aliqStr = $("regime-aliquota").value.trim();
			pedido.anexoSimples = anexo || null;
			pedido.aliquotaEfetiva = aliqStr ? Number(aliqStr) : null;
		} else {
			pedido.anexoSimples = null;
			pedido.aliquotaEfetiva = null;
		}
		try {
			var res = await busy(ev.submitter, function () { return api("PUT", "/admin/regime", pedido); });
			if (state) state.regimeTributario = res.regimeTributario;
			renderRegime();
			message("regime-message", "Regime tributário salvo.", "ok");
		} catch (err) {
			message("regime-message", err.message, "error");
		}
	});

	$("serie-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var pedido = {
			modelo: $("serie-modelo").value,
			ambiente: $("serie-ambiente").value,
			serie: Number($("serie-numero").value),
			descricao: $("serie-descricao").value.trim()
		};
		if ($("serie-proximo").value.trim()) pedido.proximoNumero = Number($("serie-proximo").value);
		try {
			await busy(ev.submitter, function () { return api("PUT", "/admin/series", pedido); });
			$("serie-proximo").value = "";
			$("serie-descricao").value = "";
			message("series-message", "Série salva.", "ok");
			await renderSeries();
		} catch (err) {
			message("series-message", err.message, "error");
		}
	});

	$("logo-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var arquivo = $("logo-file").files[0];
		if (!arquivo) return;
		try {
			await busy(ev.submitter, function () { return api("PUT", "/admin/logotipo", arquivo); });
			$("logo-file").value = "";
			message("logo-message", "Logotipo salvo.", "ok");
			await renderLogo();
		} catch (err) {
			message("logo-message", err.message, "error");
		}
	});

	$("logo-remove").addEventListener("click", async function (ev) {
		if (!confirm("Remover o logotipo? Os documentos passam a sair sem imagem.")) return;
		try {
			await busy(ev.currentTarget, function () { return api("DELETE", "/admin/logotipo"); });
			message("logo-message", "Logotipo removido.", "ok");
			await renderLogo();
		} catch (err) {
			message("logo-message", err.message, "error");
		}
	});

	$("dfe-ambiente").addEventListener("change", preencherDistribuicao);
	$("dfe-auto").addEventListener("change", function () {
		$("dfe-ciencia").disabled = !$("dfe-auto").checked;
		if (!$("dfe-auto").checked) $("dfe-ciencia").checked = false;
	});

	$("dfe-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var pedido = {
			ambiente: $("dfe-ambiente").value,
			uf: $("dfe-uf").value,
			consultaAutomatica: $("dfe-auto").checked,
			cienciaAutomatica: $("dfe-auto").checked && $("dfe-ciencia").checked
		};
		if (pedido.cienciaAutomatica && pedido.ambiente === "producao" &&
			!confirm("Ligar a ciência automática em produção? O cofre passa a registrar, em nome da empresa, a ciência de cada nota nova emitida contra o CNPJ.")) return;
		try {
			await busy(ev.submitter, function () { return api("PUT", "/admin/distribuicao", pedido); });
			await renderDistribuicao();
			message("dfe-config-message", "Configuração salva.", "ok");
		} catch (err) {
			message("dfe-config-message", err.message, "error");
		}
	});

	$("dfe-sync").addEventListener("click", function (ev) {
		sincronizar($("dfe-ambiente").value, ev.currentTarget, "dfe-config-message");
	});

	if ($("dfe-cte-form")) {
		$("dfe-cte-ambiente").addEventListener("change", preencherDistribuicao);
		$("dfe-cte-form").addEventListener("submit", async function (ev) {
			ev.preventDefault();
			var pedido = {
				ambiente: $("dfe-cte-ambiente").value,
				uf: $("dfe-cte-uf").value,
				consultaAutomatica: $("dfe-cte-auto").checked
			};
			try {
				await busy(ev.submitter, function () { return api("PUT", "/admin/distribuicao/cte", pedido); });
				await renderDistribuicao();
				message("dfe-cte-config-message", "Configuração de CT-e salva.", "ok");
			} catch (err) {
				message("dfe-cte-config-message", err.message, "error");
			}
		});
		$("dfe-cte-sync").addEventListener("click", function (ev) {
			sincronizarExtra("cte", $("dfe-cte-ambiente").value, ev.currentTarget, "dfe-cte-config-message");
		});
	}

	if ($("dfe-nfse-form")) {
		$("dfe-nfse-ambiente").addEventListener("change", preencherDistribuicao);
		$("dfe-nfse-form").addEventListener("submit", async function (ev) {
			ev.preventDefault();
			var pedido = {
				ambiente: $("dfe-nfse-ambiente").value,
				uf: "BA",
				consultaAutomatica: $("dfe-nfse-auto").checked
			};
			try {
				await busy(ev.submitter, function () { return api("PUT", "/admin/distribuicao/nfse", pedido); });
				await renderDistribuicao();
				message("dfe-nfse-config-message", "Configuração de NFS-e Nacional salva.", "ok");
			} catch (err) {
				message("dfe-nfse-config-message", err.message, "error");
			}
		});
		$("dfe-nfse-sync").addEventListener("click", function (ev) {
			sincronizarExtra("nfse", $("dfe-nfse-ambiente").value, ev.currentTarget, "dfe-nfse-config-message");
		});
	}

	$("contador-gerar").addEventListener("click", function () {
		var alfa = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
		var bytes = new Uint8Array(24);
		crypto.getRandomValues(bytes);
		var s = "cnt_";
		for (var i = 0; i < bytes.length; i++) s += alfa[bytes[i] % alfa.length];
		$("contador-senha").value = s;
		$("contador-senha").focus();
	});

	$("contador-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var senha = $("contador-senha").value.trim();
		if (senha.length < 16) return message("contador-message", "A senha do Contador precisa ter no mínimo 16 caracteres.", "error");
		try {
			await busy(ev.submitter, function () { return api("PUT", "/admin/contador", { senha: senha }); });
			message("contador-message", "Senha do Contador salva. Guarde-a e compartilhe apenas com a contabilidade.", "ok");
			await renderContador();
		} catch (err) {
			message("contador-message", err.message, "error");
		}
	});

	$("contador-remover").addEventListener("click", async function (ev) {
		if (!confirm("Remover a senha do Contador? O acesso atual pelo painel deixa de funcionar.")) return;
		try {
			await busy(ev.currentTarget, function () { return api("DELETE", "/admin/contador"); });
			$("contador-senha").value = "";
			message("contador-message", "Acesso do Contador removido.", "warn");
			await renderContador();
		} catch (err) {
			message("contador-message", err.message, "error");
		}
	});

	// ---------- Backup e Restauração ----------

	var backupPendente = null;

	$("backup-gerar-senha").addEventListener("click", function () {
		var alfa = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
		var bytes = new Uint8Array(20);
		crypto.getRandomValues(bytes);
		var s = "";
		for (var i = 0; i < bytes.length; i++) s += alfa[bytes[i] % alfa.length];
		$("backup-export-senha").value = s;
		$("backup-export-senha").focus();
	});

	$("backup-export-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var senha = $("backup-export-senha").value.trim();
		if (senha.length < 12) return message("backup-export-message", "Informe uma senha com no mínimo 12 caracteres.", "error");
		message("backup-export-message", "Gerando e criptografando backup…");
		try {
			await busy(ev.submitter, async function () {
				var res = await fetch("/admin/backup", {
					method: "POST",
					headers: { authorization: "Bearer " + secret, "content-type": "application/json" },
					body: JSON.stringify({ senha: senha, incluirDiario: $("backup-incluir-diario").checked })
				});
				if (!res.ok) {
					var errJson = await res.json().catch(function () { return null; });
					throw new Error((errJson && errJson.error && errJson.error.message) || ("Erro HTTP " + res.status));
				}
				var disp = res.headers.get("content-disposition") || "";
				var m = disp.match(/filename="([^"]+)"/);
				var nome = m ? m[1] : ("internf-backup-" + isoDia(new Date()) + ".internf");
				var blob = await res.blob();
				var url = URL.createObjectURL(blob);
				var a = el("a", { href: url, download: nome });
				document.body.appendChild(a);
				a.click();
				a.remove();
				setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
				message("backup-export-message", "Backup baixado (" + Math.max(1, Math.round(blob.size / 1024)) + " KB). Guarde a senha em local seguro.", "ok");
			});
		} catch (err) {
			message("backup-export-message", err.message, "error");
		}
	});

	$("backup-validate-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var arquivo = $("backup-file").files[0];
		var senha = $("backup-restore-senha").value;
		if (!arquivo) return message("backup-restore-message", "Selecione o arquivo de backup (.internf).", "error");
		if (!senha || senha.trim().length < 12) return message("backup-restore-message", "Informe a senha do arquivo de backup.", "error");
		backupPendente = null;
		$("backup-preview").hidden = true;
		message("backup-restore-message", "Validando integridade e criptografia do backup…");
		try {
			var fd = new FormData();
			fd.append("arquivo", arquivo);
			fd.append("senha", senha);
			var data = await busy(ev.submitter, function () { return api("POST", "/admin/backup/validar", fd); });
			var r = data.resumo;
			backupPendente = { arquivo: arquivo, senha: senha };
			var metaBox = $("backup-preview-meta");
			clear(metaBox);
			metaBox.appendChild(dados([
				["Gerado em", date(r.geradoEm)],
				["Versão de origem", "v" + r.versaoSistema],
				["Certificado", r.certificado ? (r.certificado.titular + " (" + documento(r.certificado.documento.id) + ")") : "Nenhum"],
				["Notas emitidas", String(r.contagens.emitidas)],
				["Notas recebidas", String(r.contagens.recebidas)],
				["Séries / Chaves API", r.contagens.series + " séries · " + r.contagens.chavesApi + " chaves"],
				["Arquivos (XML/logo)", String(r.contagens.arquivos)]
			]));
			$("backup-confirm").value = "";
			$("backup-preview").hidden = false;
			message("backup-restore-message", "Backup íntegro e pronto para restauração.", "ok");
		} catch (err) {
			message("backup-restore-message", err.message, "error");
		}
	});

	$("backup-apply").addEventListener("click", async function (ev) {
		if (!backupPendente) return message("backup-restore-message", "Valide o arquivo de backup antes de restaurar.", "error");
		if ($("backup-confirm").value.trim() !== "RESTAURAR") {
			$("backup-confirm").focus();
			return message("backup-restore-message", "Digite RESTAURAR em maiúsculas para confirmar.", "error");
		}
		if (!confirm("Substituir todos os dados atuais do cofre pelos deste backup? Essa ação não pode ser desfeita.")) return;
		message("backup-restore-message", "Restaurando banco de dados e arquivos…");
		try {
			var fd = new FormData();
			fd.append("arquivo", backupPendente.arquivo);
			fd.append("senha", backupPendente.senha);
			fd.append("confirmacao", "RESTAURAR");
			var data = await busy(ev.currentTarget, function () { return api("POST", "/admin/backup/restaurar", fd); });
			backupPendente = null;
			$("backup-preview").hidden = true;
			$("backup-validate-form").reset();
			$("backup-confirm").value = "";
			await refresh();
			message("backup-restore-message", "Sistema restaurado com sucesso (" + plural(data.resumo.contagens.arquivos, "arquivo", "arquivos") + ").", "ok");
		} catch (err) {
			message("backup-restore-message", err.message, "error");
		}
	});

	if ($("backup-auto-run")) {
		$("backup-auto-run").addEventListener("click", async function (ev) {
			message("backup-auto-message", "Gerando backup no servidor…");
			try {
				var r = await busy(ev.currentTarget, function () { return api("POST", "/admin/backup/automaticos/executar"); });
				message("backup-auto-message", "Backup criado: " + r.arquivo.nome + ".", "ok");
				await renderBackupsAutomaticos();
			} catch (err) {
				message("backup-auto-message", err.message, "error");
			}
		});
	}

	// ---------- Chaves e atualização ----------

	$("apikey-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		var data = await busy(ev.submitter, function () {
			return api("POST", "/admin/chaves", { nome: $("apikey-name").value || undefined, escopo: $("apikey-scope").value });
		});
		$("apikey-value").value = data.chave.valor;
		$("apikey-box").hidden = false;
		$("apikey-copy").textContent = "Copiar chave";
		$("apikey-name").value = "";
		await renderKeys();
	});

	$("apikey-copy").addEventListener("click", function () {
		copiar($("apikey-value"), $("apikey-copy"), "Copiada");
	});

	$("update-check").addEventListener("click", async function (ev) {
		message("update-message", "Buscando nova versão…");
		try {
			await busy(ev.currentTarget, function () { return renderUpdate(true); });
			if (atualizacao && atualizacao.haAtualizacao) {
				message("update-message", "Nova versão encontrada: v" + atualizacao.publicada + ".", "warn");
			} else if (atualizacao && atualizacao.publicada) {
				message("update-message", "Nenhuma versão mais nova encontrada (instalada: v" + atualizacao.instalada + ", publicada: v" + atualizacao.publicada + ").", "ok");
			} else {
				message("update-message", "Não foi possível consultar " + (atualizacao && atualizacao.canal ? atualizacao.canal : "o repositório") + " agora.", "error");
			}
		} catch (err) {
			message("update-message", err.message, "error");
		}
	});

	$("update-run").addEventListener("click", async function (ev) {
		if (!confirm("Atualizar o cofre agora? Ele continua funcionando enquanto o Cloudflare prepara a versão nova. Leva de um a três minutos e esta tela mostra o andamento.")) return;
		try {
			var data = await busy(ev.currentTarget, function () { return api("POST", "/admin/atualizacao"); });
			message("update-message", "");
			if (atualizacao) {
				atualizacao.andamento = data.andamento;
				pintarUpdate(atualizacao);
			}
		} catch (err) {
			message("update-message", err.message, "error");
		}
	});

	// A página recarregada volta para a entrada: o segredo do cofre não fica guardado no navegador.
	[$("update-reload"), $("update-banner-reload")].forEach(function (botao) {
		botao.addEventListener("click", function () { location.reload(); });
	});

	$("hook-form").addEventListener("submit", async function (ev) {
		ev.preventDefault();
		try {
			await busy(ev.submitter, function () { return api("PUT", "/admin/atualizacao/gatilho", { url: $("hook-url").value.trim() }); });
			$("hook-url").value = "";
			message("update-message", "Gatilho salvo.", "ok");
			await renderUpdate(false);
		} catch (err) {
			message("update-message", err.message, "error");
		}
	});
})();`;
