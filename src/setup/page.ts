// Painel do emitente, servido em /setup: visão geral, notas emitidas e
// recebidas, e a configuração do cofre.
//
// HTML, CSS e JS são arquivos separados (rotas próprias) para permitir uma CSP
// sem 'unsafe-inline'. O JS não usa innerHTML: todo texto vindo do servidor
// entra por textContent. Por causa da CSP, não há atributo style no HTML.

import { VAULT_VERSION } from "../protocol";
import { CHANGELOG } from "./changelog";

export { DOCS_HTML, DOCS_JS } from "./docs";
export { SETUP_CSS } from "./estilo";
export { INTERNF_LOGO_PNG } from "./logo";
export { SETUP_JS } from "./script";

const esc = (s: string) =>
	s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CHANGELOG_HTML = CHANGELOG.map(
	(entry) =>
		`<article class="changelog-entry">
			<div class="changelog-head">
				<span class="badge" data-tone="${entry.versao === VAULT_VERSION ? "info" : "neutral"}">v${esc(entry.versao)}</span>
				<span class="muted small">${esc(entry.data)}</span>
			</div>
			<h3 class="changelog-summary">${esc(entry.titulo)}</h3>
			<ul class="changelog-list">${entry.itens.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
		</article>`,
).join("");

const icone = (caminhos: string) =>
	`<svg class="ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${caminhos}</svg>`;

const ICONES = {
	visao: icone('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
	emitidas: icone('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 17v-6"/><path d="M9.5 13.5 12 11l2.5 2.5"/>'),
	recebidas: icone('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 11v6"/><path d="M9.5 14.5 12 17l2.5-2.5"/>'),
	relatorios: icone('<path d="M4 20h16"/><rect x="6" y="11" width="3" height="6" rx="1"/><rect x="11" y="6" width="3" height="11" rx="1"/><rect x="16" y="9" width="3" height="8" rx="1"/>'),
	configuracao: icone('<path d="M4 6h10"/><path d="M18 6h2"/><circle cx="16" cy="6" r="2"/><path d="M4 12h2"/><path d="M10 12h10"/><circle cx="8" cy="12" r="2"/><path d="M4 18h10"/><path d="M18 18h2"/><circle cx="16" cy="18" r="2"/>'),
	chaves: icone('<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9"/><path d="M16 7l3 3"/>'),
	atualizacao: icone('<path d="M20 11a8 8 0 0 0-14.5-4.5L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5L20 16"/><path d="M20 20v-4h-4"/>'),
	atividade: icone('<path d="M8 6h12"/><path d="M8 12h12"/><path d="M8 18h12"/><path d="M4 6h.01"/><path d="M4 12h.01"/><path d="M4 18h.01"/>'),
	documentacao: icone('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5a2.5 2.5 0 0 0-2.5 2.5z"/><path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20"/><path d="m10 8-2 2 2 2"/><path d="m14 8 2 2-2 2"/>'),
	menu: icone('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>'),
	fechar: icone('<path d="M6 6l12 12"/><path d="M18 6 6 18"/>'),
	olho: icone('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>'),
	olhoFechado: icone('<path d="m3 3 18 18"/><path d="M10.6 10.6a3 3 0 0 0 4.2 4.2"/><path d="M9.9 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a13.2 13.2 0 0 1-4 4.8"/><path d="M6.6 6.6A13.5 13.5 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.9-1.2"/>'),
	sol: icone('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>'),
	lua: icone('<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>'),
	escudo: icone('<path d="M12 3 5 6v6c0 5 3.5 8.5 7 9.5 3.5-1 7-4.5 7-9.5V6l-7-3Z"/>'),
	etiqueta: icone('<path d="M12 2H6a2 2 0 0 0-2 2v6l9.5 9.5a2 2 0 0 0 2.8 0l4.2-4.2a2 2 0 0 0 0-2.8L12 2Z"/><circle cx="8.5" cy="8.5" r="1.5"/>'),
	nuvem: icone('<path d="M6.5 19h11a4 4 0 0 0 .5-8 5.5 5.5 0 0 0-10.6-1.5A3.5 3.5 0 0 0 6.5 19Z"/>'),
	usuario: icone('<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>'),
	backup: icone('<path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/><path d="M7 11l5 5 5-5"/><path d="M12 16V4"/>'),
};

const PERIODOS = `<option value="mes">Este mês</option>
						<option value="mes-passado">Mês passado</option>
						<option value="7">Últimos 7 dias</option>
						<option value="30">Últimos 30 dias</option>
						<option value="ano">Este ano</option>`;

const AMBIENTES = `<option value="producao">Produção</option>
						<option value="homologacao">Homologação</option>`;

export const SETUP_HTML = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>InterNF</title>
<link rel="icon" type="image/png" href="/setup/logo.png">
<link rel="stylesheet" href="/setup/app.css">
</head>
<body>

<main id="login" class="login">
	<div class="login-shell">
		<section class="login-brand" aria-label="Apresentação InterNF">
			<div>
				<div class="brand-logo-box">
					<img src="/setup/logo.png" alt="InterNF — Soluções e Tecnologia" class="login-logo">
				</div>
				<p class="login-lead">Emissor próprio de NF-e, NFC-e e NFS-e com certificado digital A1 cifrado e comunicação direta ao governo.</p>
				<ul class="login-highlights">
					<li>Emissão e gestão de NF-e, NFC-e, NFS-e Nacional e CC-e</li>
					<li>Certificado A1 cifrado com AES-GCM e transporte mTLS direto</li>
					<li>Geração de DANFE, DANFCE, DANFSe v2.0, DACCE e exportação fiscal</li>
				</ul>
			</div>
			<p class="login-status">
				<span class="status-dot" aria-hidden="true"></span>
				<span id="login-health">Serviço ativo · v${VAULT_VERSION}</span>
			</p>
		</section>
		<section class="login-panel" aria-label="Autenticação">
			<div class="login-panel-head">
				<div>
					<p class="eyebrow">Acesso restrito</p>
					<h1>Entrar no painel</h1>
				</div>
				<button type="button" id="theme-toggle-login" class="icon-button theme-toggle" aria-label="Alternar tema claro e escuro">
					<span class="theme-ico-moon">${ICONES.lua}</span>
					<span class="theme-ico-sun">${ICONES.sol}</span>
				</button>
			</div>
			<p class="muted">Informe o segredo mestre do cofre para gerenciar certificados, séries, chaves de API e documentos fiscais.</p>
			<form id="login-form">
				<div class="field">
					<label for="secret">Segredo do cofre</label>
					<div class="secret-wrap">
						<input id="secret" type="password" autocomplete="off" required>
						<button type="button" id="secret-toggle" class="secret-toggle" aria-label="Mostrar segredo" aria-pressed="false">
							<span id="eye-open">${ICONES.olho}</span>
							<span id="eye-closed" hidden>${ICONES.olhoFechado}</span>
						</button>
					</div>
					<p id="caps-warning" class="hint tone-warn" hidden>Caps Lock está ativado.</p>
					<p class="hint">Aceita o <code>VAULT_SECRET</code> (administrador) ou a senha do Contador (somente leitura).</p>
				</div>
				<button type="submit" class="primary wide">Entrar no painel</button>
			</form>
			<p id="login-error" class="alert" role="alert" hidden></p>
			<p class="login-foot">InterNF · Soluções e Tecnologia · Baseado em Cofre NFapi · <a href="/docs">Documentação da API</a></p>
		</section>
	</div>
</main>

<div id="panel" class="shell" data-versao="${VAULT_VERSION}" hidden>
	<div id="backdrop" class="backdrop" hidden></div>

	<nav id="sidebar" class="sidebar" aria-label="Seções do painel">
		<div class="brand">
			<div class="sidebar-logo-wrap">
				<img src="/setup/logo.png" alt="InterNF" class="sidebar-logo">
			</div>
			<span id="brand-holder" class="brand-holder"></span>
		</div>
		<a class="nav-item" href="#visao-geral" data-nav="visao-geral">${ICONES.visao}<span>Visão geral</span></a>
		<p class="nav-group">Notas</p>
		<a class="nav-item" href="#emitidas" data-nav="emitidas">${ICONES.emitidas}<span>Emitidas</span></a>
		<a class="nav-item" href="#recebidas" data-nav="recebidas">${ICONES.recebidas}<span>Recebidas</span></a>
		<a class="nav-item" href="#relatorios" data-nav="relatorios">${ICONES.relatorios}<span>Relatórios e exportação</span></a>
		<p class="nav-group" id="nav-group-cofre">Cofre</p>
		<a class="nav-item" href="#configuracao" data-nav="configuracao">${ICONES.configuracao}<span>Configuração</span></a>
		<a class="nav-item" href="#chaves" data-nav="chaves">${ICONES.chaves}<span>Chaves de API</span></a>
		<a class="nav-item" href="#atualizacao" data-nav="atualizacao">${ICONES.atualizacao}<span>Atualização</span><span id="nav-update" class="dot" hidden></span></a>
		<a class="nav-item" href="#atividade" data-nav="atividade">${ICONES.atividade}<span>Atividade</span></a>
		<p class="nav-group">Integração</p>
		<a class="nav-item" href="#documentacao" data-nav="documentacao">${ICONES.documentacao}<span>Documentação da API</span></a>
		<div class="sidebar-foot">
			<span id="version" class="muted small"></span>
			<button type="button" id="logout" class="link">Sair</button>
		</div>
	</nav>

	<div class="workspace">
		<header class="topbar">
			<button type="button" id="menu" class="icon-button" aria-label="Abrir o menu">${ICONES.menu}</button>
			<span id="crumb" class="crumb"></span>
			<span class="topbar-space"></span>
			<span id="top-role" class="badge" data-tone="info" hidden>Contador (somente leitura)</span>
			<span id="top-env" class="badge"></span>
			<span id="top-cert" class="badge"></span>
			<button type="button" id="theme-toggle" class="icon-button theme-toggle" aria-label="Alternar tema claro e escuro">
				<span class="theme-ico-moon">${ICONES.lua}</span>
				<span class="theme-ico-sun">${ICONES.sol}</span>
			</button>
		</header>

		<main class="content">
			<!-- Andamento da atualização e aviso de que a página ficou velha, em qualquer tela. -->
			<div id="update-banner" class="banner" role="status" hidden>
				<span id="update-banner-text"></span>
				<a id="update-banner-link" href="#atualizacao">Acompanhar</a>
				<button type="button" id="update-banner-reload" class="primary small-button" hidden>Recarregar a página</button>
			</div>

			<!-- ---------- Visão geral ---------- -->
			<section class="view" data-view="visao-geral" hidden>
				<div class="heading">
					<div>
						<p class="eyebrow">Painel do emitente</p>
						<h1>Visão geral</h1>
						<p class="muted">As notas do período e o que precisa da sua atenção.</p>
					</div>
					<div class="heading-controls">
						<div class="field compact">
							<label for="vg-ambiente">Ambiente</label>
							<select id="vg-ambiente">${AMBIENTES}</select>
						</div>
						<div class="field compact">
							<label for="vg-periodo">Período</label>
							<select id="vg-periodo">${PERIODOS}</select>
						</div>
					</div>
				</div>
				<p id="vg-erro" class="alert" role="alert" hidden></p>
				<div class="overview">
					<div class="overview-main">
						<div id="vg-kpis" class="metrics"></div>
						<section class="card">
							<div class="card-head">
								<h2>Notas autorizadas por dia</h2>
								<span id="vg-chart-total" class="muted small"></span>
							</div>
							<div id="vg-chart" class="chart" role="img" aria-label="Valor das notas autorizadas em cada dia do período"></div>
							<p id="vg-chart-empty" class="empty-inline" hidden>Nenhuma nota autorizada neste período.</p>
						</section>
						<section class="card flush">
							<div class="card-head pad">
								<h2>Por documento</h2>
								<span id="vg-periodo-texto" class="muted small"></span>
							</div>
							<div class="table-wrap">
								<table class="data">
									<thead><tr><th>Documento</th><th class="num">Autorizadas</th><th class="num">Valor autorizado</th><th class="num">Canceladas</th><th class="num">Não autorizadas</th></tr></thead>
									<tbody id="vg-modelos"></tbody>
								</table>
							</div>
						</section>
					</div>
					<aside class="overview-side">
						<section class="card">
							<h2>Precisa de atenção</h2>
							<ul id="vg-atencao" class="attention"></ul>
							<p id="vg-atencao-vazio" class="muted small" hidden>Nada pendente. O cofre está em ordem.</p>
						</section>
					</aside>
				</div>
			</section>

			<!-- ---------- Notas emitidas ---------- -->
			<section class="view" data-view="emitidas" hidden>
				<div class="heading">
					<div>
						<h1>Notas emitidas</h1>
						<p class="muted">NFS-e, NF-e e NFC-e emitidas por este cofre. Os arquivos ficam guardados aqui.</p>
					</div>
				</div>
				<div class="list-card">
					<form id="em-filtros" class="filters">
						<div class="field"><label for="em-periodo">Período</label>
							<select id="em-periodo">${PERIODOS}<option value="tudo">Todo o histórico</option><option value="datas">Escolher datas</option></select></div>
						<div class="field" data-datas hidden><label for="em-de">De</label><input id="em-de" type="date"></div>
						<div class="field" data-datas hidden><label for="em-ate">Até</label><input id="em-ate" type="date"></div>
						<div class="field"><label for="em-modelo">Documento</label>
							<select id="em-modelo"><option value="">Todos</option><option value="nfse">NFS-e</option><option value="nfe">NF-e</option><option value="nfce">NFC-e</option></select></div>
						<div class="field"><label for="em-situacao">Situação</label>
							<select id="em-situacao"><option value="">Todas</option><option value="autorizada">Autorizada</option><option value="cancelada">Cancelada</option><option value="rejeitada">Rejeitada</option><option value="denegada">Denegada</option><option value="contingencia">Em contingência</option><option value="indefinida">Sem resposta</option><option value="processando">Em andamento</option><option value="erro">Não enviada</option></select></div>
						<div class="field"><label for="em-ambiente">Ambiente</label>
							<select id="em-ambiente"><option value="">Todos</option>${AMBIENTES}</select></div>
						<div class="field grow"><label for="em-busca">Buscar</label>
							<input id="em-busca" type="search" placeholder="Número, chave de acesso, nome ou documento do destinatário"></div>
						<div class="filter-actions">
							<button type="submit" class="primary">Filtrar</button>
							<button type="button" id="em-limpar" class="secondary">Limpar</button>
						</div>
					</form>
					<p id="em-resumo" class="list-summary muted"></p>
					<p id="em-erro" class="alert" role="alert" hidden></p>
					<div class="table-wrap">
						<table class="data clickable">
							<thead><tr><th>Emissão</th><th>Documento</th><th>Destinatário</th><th class="num">Valor</th><th>Situação</th></tr></thead>
							<tbody id="em-linhas"></tbody>
						</table>
					</div>
					<div id="em-vazio" class="empty" hidden>
						<h3>Nenhuma nota encontrada</h3>
						<p>Mude o período ou os filtros. As notas aparecem aqui assim que os seus sistemas emitem pela API.</p>
					</div>
					<div id="em-paginas" class="pager"></div>
				</div>
			</section>

			<!-- ---------- Notas recebidas ---------- -->
			<section class="view" data-view="recebidas" hidden>
				<div class="heading">
					<div>
						<h1>Notas recebidas</h1>
						<p class="muted">Notas que outras empresas emitiram contra o CNPJ deste certificado, baixadas do Ambiente Nacional da NF-e ou importadas por XML.</p>
					</div>
				</div>
				<section class="card">
					<div class="card-head">
						<h2>Consulta ao Ambiente Nacional</h2>
						<a class="small" href="#configuracao">Configurar</a>
					</div>
					<ul id="dfe-status" class="results"></ul>
					<p id="dfe-vazio" class="muted small" hidden>A consulta ainda não foi configurada. Informe a UF do estabelecimento em Configuração.</p>
					<p id="dfe-message" role="status"></p>
				</section>
				<section class="card" id="rc-import-card">
					<div class="card-head">
						<h2>Importar XML de NF-e e CT-e</h2>
						<span class="badge" data-tone="neutral">Histórico completo em lotes</span>
					</div>
					<p class="muted small">Selecione vários arquivos ou uma pasta inteira com XMLs de NF-e (<code>nfeProc</code>, <code>resNFe</code>, <code>procEventoNFe</code>, <code>resEvento</code>), CT-e (<code>cteProc</code>, <code>procEventoCTe</code>) e NFS-e Nacional (<code>NFSe</code>). O envio é dividido em lotes automáticos e apenas documentos da empresa titular são importados.</p>
					<form id="rc-import-form">
						<div class="filters">
							<div class="field">
								<label for="rc-import-ambiente">Ambiente dos resumos</label>
								<select id="rc-import-ambiente">
									<option value="producao" selected>Produção</option>
									<option value="homologacao">Homologação</option>
								</select>
							</div>
							<div class="field grow">
								<label for="rc-import-files">Arquivos XML</label>
								<input id="rc-import-files" type="file" accept=".xml,application/xml,text/xml" multiple>
								<input id="rc-import-folder" type="file" webkitdirectory multiple hidden>
							</div>
							<div class="filter-actions">
								<button type="button" id="rc-import-folder-btn" class="secondary">Selecionar pasta inteira</button>
								<button type="submit" id="rc-import-btn" class="primary">Importar XMLs</button>
							</div>
						</div>
					</form>
					<p id="rc-import-selected" class="muted small" hidden></p>
					<p id="rc-import-message" role="status"></p>
					<ul id="rc-import-results" class="results" hidden></ul>
				</section>
				<div class="list-card">
					<form id="rc-filtros" class="filters">
						<div class="field"><label for="rc-periodo">Período</label>
							<select id="rc-periodo"><option value="tudo">Todo o histórico</option>${PERIODOS}<option value="datas">Escolher datas</option></select></div>
						<div class="field" data-datas hidden><label for="rc-de">De</label><input id="rc-de" type="date"></div>
						<div class="field" data-datas hidden><label for="rc-ate">Até</label><input id="rc-ate" type="date"></div>
						<div class="field"><label for="rc-situacao">Situação</label>
							<select id="rc-situacao"><option value="">Todas</option><option value="autorizada">Autorizada</option><option value="cancelada">Cancelada</option><option value="denegada">Denegada</option></select></div>
						<div class="field"><label for="rc-modelo">Documento</label>
							<select id="rc-modelo"><option value="">Todos</option><option value="nfe">NF-e (55)</option><option value="cte">CT-e (57/67)</option><option value="nfse">NFS-e (Nacional)</option></select></div>
						<div class="field"><label for="rc-xml">Arquivo</label>
							<select id="rc-xml"><option value="">Todos</option><option value="completo">Com o XML completo</option><option value="resumo">Só o resumo</option></select></div>
						<div class="field"><label for="rc-ambiente">Ambiente</label>
							<select id="rc-ambiente"><option value="">Todos</option>${AMBIENTES}</select></div>
						<div class="field grow"><label for="rc-busca">Buscar</label>
							<input id="rc-busca" type="search" placeholder="Número, chave de acesso, nome ou CNPJ do emitente"></div>
						<div class="filter-actions">
							<button type="submit" class="primary">Filtrar</button>
							<button type="button" id="rc-limpar" class="secondary">Limpar</button>
						</div>
					</form>
					<p id="rc-resumo" class="list-summary muted"></p>
					<p id="rc-erro" class="alert" role="alert" hidden></p>
					<div class="table-wrap">
						<table class="data clickable">
							<thead><tr><th>Emissão</th><th>Nota</th><th>Emitente</th><th class="num">Valor</th><th>Situação</th><th>Manifestação</th></tr></thead>
							<tbody id="rc-linhas"></tbody>
						</table>
					</div>
					<div id="rc-vazio" class="empty" hidden>
						<h3>Nenhuma nota recebida</h3>
						<p>Mude os filtros ou consulte o Ambiente Nacional. As notas dos últimos 90 dias chegam na primeira consulta.</p>
					</div>
					<div id="rc-paginas" class="pager"></div>
				</div>
			</section>

			<!-- ---------- Relatórios e exportação ---------- -->
			<section class="view" data-view="relatorios" hidden>
				<div class="heading">
					<div>
						<h1>Relatórios e exportação</h1>
						<p class="muted">Os totais do período, com os impostos lidos dos XML, e os arquivos para mandar ao contador.</p>
					</div>
					<form id="rl-filtros" class="heading-controls">
						<div class="field compact"><label for="rl-ambiente">Ambiente</label>
							<select id="rl-ambiente">${AMBIENTES}</select></div>
						<div class="field compact"><label for="rl-periodo">Período</label>
							<select id="rl-periodo">${PERIODOS}<option value="datas">Escolher datas</option></select></div>
						<div class="field compact" data-datas hidden><label for="rl-de">De</label><input id="rl-de" type="date"></div>
						<div class="field compact" data-datas hidden><label for="rl-ate">Até</label><input id="rl-ate" type="date"></div>
						<div class="field compact" data-datas hidden><label>&nbsp;</label><button type="submit" class="secondary">Aplicar</button></div>
					</form>
				</div>
				<p id="rl-erro" class="alert" role="alert" hidden></p>
				<p id="rl-lendo" class="notice warning" hidden></p>

				<section class="card">
					<div class="card-head">
						<h2>Exportar os XML do período</h2>
						<span id="rl-periodo-texto" class="muted small"></span>
					</div>
					<p>Um arquivo ZIP com os XML organizados em pastas e uma planilha de resumo (número, chave, destinatário, situação, valor e impostos de cada nota).</p>
					<form id="ex-form">
						<div class="checks">
							<label class="check"><input type="checkbox" id="ex-emitidas" checked> Notas emitidas (NFS-e, NF-e e NFC-e)</label>
							<label class="check"><input type="checkbox" id="ex-eventos" checked> Eventos: cancelamento e carta de correção</label>
							<label class="check"><input type="checkbox" id="ex-inutilizacoes" checked> Inutilizações de numeração</label>
							<label class="check"><input type="checkbox" id="ex-recebidas" checked> Notas recebidas, com as manifestações</label>
						</div>
						<button type="submit" class="primary">Gerar arquivos</button>
					</form>
					<p id="ex-message" role="status"></p>
					<div id="ex-resultado" hidden>
						<p id="ex-resumo" class="small"></p>
						<div id="ex-links" class="row"></div>
						<p id="ex-validade" class="hint"></p>
					</div>
				</section>

				<div id="rl-kpis" class="metrics five"></div>
				<div class="settings">
					<section class="card flush">
						<div class="card-head pad"><h2>Impostos e totais</h2><span class="muted small">Notas autorizadas</span></div>
						<div class="table-wrap">
							<table class="data">
								<thead><tr><th>Total</th><th class="num">Emitidas</th><th class="num">Recebidas</th></tr></thead>
								<tbody id="rl-impostos"></tbody>
							</table>
						</div>
						<p class="hint pad">Das notas recebidas, entram só as que já têm o XML completo. Na NFS-e, os valores de ISS retido, IRRF, CSLL, INSS/CP, PIS/COFINS e IBS/CBS vêm da DPS/XML.</p>
					</section>
					<section class="card flush">
						<div class="card-head pad"><h2>Por situação</h2><span class="muted small">Notas emitidas</span></div>
						<div class="table-wrap">
							<table class="data">
								<thead><tr><th>Documento</th><th>Situação</th><th class="num">Notas</th><th class="num">Valor</th></tr></thead>
								<tbody id="rl-situacoes"></tbody>
							</table>
						</div>
					</section>
					<section class="card flush">
						<div class="card-head pad"><h2>Por CFOP</h2><span class="muted small">Notas emitidas</span></div>
						<div class="table-wrap">
							<table class="data">
								<thead><tr><th>CFOP</th><th class="num">Notas</th><th class="num">Valor dos itens</th></tr></thead>
								<tbody id="rl-cfops"></tbody>
							</table>
						</div>
					</section>
					<section class="card flush">
						<div class="card-head pad"><h2>Por natureza da operação</h2><span class="muted small">Notas emitidas</span></div>
						<div class="table-wrap">
							<table class="data">
								<thead><tr><th>Natureza</th><th class="num">Notas</th><th class="num">Valor</th></tr></thead>
								<tbody id="rl-naturezas"></tbody>
							</table>
						</div>
					</section>
					<section class="card flush">
						<div class="card-head pad"><h2>Maiores destinatários</h2><span class="muted small">Notas emitidas</span></div>
						<div class="table-wrap">
							<table class="data">
								<thead><tr><th>Destinatário</th><th class="num">Notas</th><th class="num">Valor</th></tr></thead>
								<tbody id="rl-destinatarios"></tbody>
							</table>
						</div>
					</section>
					<section class="card flush">
						<div class="card-head pad"><h2>Maiores fornecedores</h2><span class="muted small">Notas recebidas</span></div>
						<div class="table-wrap">
							<table class="data">
								<thead><tr><th>Emitente</th><th class="num">Notas</th><th class="num">Valor</th></tr></thead>
								<tbody id="rl-emitentes"></tbody>
							</table>
						</div>
					</section>
					<section class="card flush wide">
						<div class="card-head pad"><h2>Auditoria de numeração (Quebra de sequência)</h2><span class="muted small">NF-e e NFC-e no período</span></div>
						<div class="table-wrap">
							<table class="data">
								<thead><tr><th>Documento / Série</th><th>Faixa faltante</th><th class="num">Quantidade</th><th>Situação</th></tr></thead>
								<tbody id="rl-numeracao"></tbody>
							</table>
						</div>
					</section>
				</div>
			</section>

			<!-- ---------- Configuração ---------- -->
			<section class="view" data-view="configuracao" hidden>
				<div class="heading">
					<div>
						<h1>Configuração</h1>
						<p class="muted">Gerencie certificado digital, emissão, DF-e, acessos e backup em categorias organizadas.</p>
					</div>
				</div>

				<div class="cfg-tabs" role="tablist" aria-label="Categorias de configuração">
					<button type="button" class="cfg-tab" role="tab" id="cfg-tab-geral" data-cfg-tab="geral" aria-selected="true" aria-controls="cfg-panel-geral">${ICONES.escudo}<span>Certificado e Ambiente</span></button>
					<button type="button" class="cfg-tab" role="tab" id="cfg-tab-emissao" data-cfg-tab="emissao" aria-selected="false" aria-controls="cfg-panel-emissao" tabindex="-1">${ICONES.etiqueta}<span>Emissão e Logotipo</span></button>
					<button type="button" class="cfg-tab" role="tab" id="cfg-tab-dfe" data-cfg-tab="dfe" aria-selected="false" aria-controls="cfg-panel-dfe" tabindex="-1">${ICONES.nuvem}<span>Notas Recebidas (DF-e)</span></button>
					<button type="button" class="cfg-tab" role="tab" id="cfg-tab-acessos" data-cfg-tab="acessos" aria-selected="false" aria-controls="cfg-panel-acessos" tabindex="-1">${ICONES.usuario}<span>Acessos</span></button>
					<button type="button" class="cfg-tab" role="tab" id="cfg-tab-backup" data-cfg-tab="backup" aria-selected="false" aria-controls="cfg-panel-backup" tabindex="-1">${ICONES.backup}<span>Backup e Restauração</span></button>
				</div>

				<div class="cfg-panel" role="tabpanel" id="cfg-panel-geral" data-cfg-panel="geral" aria-labelledby="cfg-tab-geral">
					<div class="settings">
						<section class="card">
							<h2>Certificado digital A1</h2>
							<div id="cert-status"></div>
							<form id="cert-form">
								<div class="field"><label for="pfx">Arquivo do certificado (.pfx ou .p12)</label>
									<input id="pfx" type="file" accept=".pfx,.p12" required></div>
								<div class="field"><label for="pfx-password">Senha do certificado</label>
									<input id="pfx-password" type="password" autocomplete="off" required></div>
								<div class="row">
									<button type="submit" class="primary">Instalar certificado</button>
									<button type="button" id="cert-remove" class="danger" hidden>Remover</button>
								</div>
							</form>
							<p class="hint">O arquivo é lido por este cofre, cifrado e gravado no banco. A senha não é guardada.</p>
							<p id="cert-message" role="status"></p>
						</section>

						<section class="card">
							<h2>Ambiente</h2>
							<p id="env-status"></p>
							<button type="button" id="env-toggle" class="secondary"></button>
							<p class="hint">Enquanto a produção estiver bloqueada, o cofre recusa assinar qualquer documento com valor fiscal.</p>
							<h2 class="spaced">Teste de conexão</h2>
							<p>Consulta o status dos serviços de <strong>homologação</strong> com o certificado instalado. Nenhuma nota é emitida.</p>
							<button type="button" id="selftest" class="secondary">Testar conexão com o governo</button>
							<ul id="selftest-results" class="results"></ul>
						</section>

						<section class="card wide" id="regime-card">
							<div class="card-head">
								<h2>Regime tributário da empresa</h2>
								<span id="regime-crt-badge" class="badge" data-tone="neutral">Não configurado</span>
							</div>
							<p class="muted small">Define o enquadramento fiscal (CRT de referência) para conferência das emissões e contextualiza a análise contábil de impostos e créditos nas notas recebidas.</p>
							<form id="regime-form">
								<div class="grid">
									<div class="field">
										<label for="regime-tipo">Tipo de tributação</label>
										<select id="regime-tipo" required>
											<option value="">Selecione o regime…</option>
											<option value="mei">MEI — Microempreendedor Individual (CRT 4)</option>
											<option value="simples_nacional">Simples Nacional (CRT 1)</option>
											<option value="lucro_presumido">Lucro Presumido (CRT 3)</option>
											<option value="lucro_real">Lucro Real (CRT 3)</option>
										</select>
									</div>
									<div class="field" id="regime-anexo-wrap" hidden>
										<label for="regime-anexo">Anexo do Simples Nacional (opcional)</label>
										<select id="regime-anexo">
											<option value="">Não informado</option>
											<option value="I">Anexo I — Comércio</option>
											<option value="II">Anexo II — Indústria</option>
											<option value="III">Anexo III — Serviços (locação, manutenção, etc.)</option>
											<option value="IV">Anexo IV — Serviços (construção, vigilância, advocacia)</option>
											<option value="V">Anexo V — Serviços intelectuais/técnicos</option>
										</select>
									</div>
									<div class="field" id="regime-aliquota-wrap" hidden>
										<label for="regime-aliquota">Alíquota efetiva atual % (opcional)</label>
										<input id="regime-aliquota" type="number" step="0.01" min="0" max="100" placeholder="Ex.: 7.50">
									</div>
								</div>
								<p id="regime-hint" class="hint"></p>
								<button type="submit" class="primary">Salvar regime tributário</button>
							</form>
							<p id="regime-message" role="status"></p>
						</section>
					</div>
				</div>

				<div class="cfg-panel" role="tabpanel" id="cfg-panel-emissao" data-cfg-panel="emissao" aria-labelledby="cfg-tab-emissao" hidden>
					<div class="settings">
						<section class="card">
							<h2>Séries de NF-e e NFC-e</h2>
							<p>A NF-e e a NFC-e só são emitidas em séries cadastradas aqui. O cofre numera cada série em sequência; se a empresa já emitiu por outro sistema, informe o número da próxima nota.</p>
							<ul id="series" class="results"></ul>
							<p id="series-empty" class="muted small" hidden>Nenhuma série cadastrada. A NFS-e não precisa de cadastro.</p>
							<form id="serie-form">
								<div class="grid">
									<div class="field"><label for="serie-modelo">Documento</label>
										<select id="serie-modelo"><option value="nfe">NF-e (modelo 55)</option><option value="nfce">NFC-e (modelo 65)</option></select></div>
									<div class="field"><label for="serie-ambiente">Ambiente</label>
										<select id="serie-ambiente"><option value="homologacao">Homologação</option><option value="producao">Produção</option></select></div>
									<div class="field"><label for="serie-numero">Série (0 a 889)</label>
										<input id="serie-numero" type="text" inputmode="numeric" maxlength="3" value="1" required></div>
									<div class="field"><label for="serie-proximo">Próxima nota</label>
										<input id="serie-proximo" type="text" inputmode="numeric" maxlength="9" placeholder="1"></div>
								</div>
								<div class="field"><label for="serie-descricao">Descrição (ex.: Caixa 1)</label>
									<input id="serie-descricao" type="text" maxlength="60"></div>
								<button type="submit" class="primary">Salvar série</button>
							</form>
							<p id="series-message" role="status"></p>
						</section>

						<section class="card">
							<h2>Logotipo</h2>
							<p>Sai no DANFE da NF-e, no DANFE NFC-e e no DANFSe que o cofre gera em PDF. Envie uma imagem PNG ou JPEG de até 300 KB.</p>
							<p id="logo-empty" class="muted small" hidden>Nenhum logotipo cadastrado: os documentos saem sem imagem.</p>
							<img id="logo-preview" class="logo" alt="Logotipo cadastrado" hidden>
							<form id="logo-form">
								<div class="field"><label for="logo-file">Imagem</label>
									<input id="logo-file" type="file" accept="image/png,image/jpeg" required></div>
								<div class="row">
									<button type="submit" class="primary">Enviar logotipo</button>
									<button type="button" id="logo-remove" class="danger" hidden>Remover logotipo</button>
								</div>
							</form>
							<p id="logo-message" role="status"></p>
						</section>
					</div>
				</div>

				<div class="cfg-panel" role="tabpanel" id="cfg-panel-dfe" data-cfg-panel="dfe" aria-labelledby="cfg-tab-dfe" hidden>
					<div class="settings">
						<section class="card wide">
							<h2>Consulta das notas recebidas (NF-e — Distribuição DF-e)</h2>
							<p>O cofre baixa do Ambiente Nacional as notas emitidas contra o CNPJ do certificado e as entrega aos seus sistemas pela API.</p>
							<form id="dfe-form">
								<div class="grid">
									<div class="field"><label for="dfe-ambiente">Ambiente</label>
										<select id="dfe-ambiente"><option value="homologacao">Homologação</option><option value="producao">Produção</option></select></div>
									<div class="field"><label for="dfe-uf">UF do estabelecimento</label>
										<select id="dfe-uf"></select></div>
								</div>
								<label class="check"><input type="checkbox" id="dfe-auto"> Consultar sozinho, no ritmo que o Ambiente Nacional permite (uma vez por hora)</label>
								<label class="check"><input type="checkbox" id="dfe-ciencia"> Registrar sozinho a ciência da operação das notas novas</label>
								<p class="hint">A ciência libera o XML completo da nota. É um evento fiscal em nome da empresa: declara que ela sabe da nota, sem confirmar a operação. Desligada, a ciência é registrada nota a nota, aqui ou pela API.</p>
								<div class="row">
									<button type="submit" class="primary">Salvar</button>
									<button type="button" id="dfe-sync" class="secondary">Consultar agora</button>
								</div>
							</form>
							<p id="dfe-config-message" role="status"></p>
							<p class="hint">Se outro sistema também consultar as notas recebidas deste CNPJ (o do contador, um ERP antigo), o Ambiente Nacional pode bloquear as consultas por uma hora a cada desencontro. O cofre não perde documentos por isso: busca um a um os que ficarem para trás. Se o outro sistema já registra a ciência das notas, deixe a ciência automática desligada.</p>
						</section>

						<section class="card">
							<h2>CT-e recebidos (<code>CTeDistribuicaoDFe</code>)</h2>
							<p class="muted small">Busca automaticamente na SEFAZ Nacional os Conhecimentos de Transporte (modelo 57/67) onde a empresa é destinatária, tomadora, remetente, expedidora ou recebedora. O XML já chega completo sem precisar de ciência.</p>
							<form id="dfe-cte-form">
								<div class="grid">
									<div class="field"><label for="dfe-cte-ambiente">Ambiente</label>
										<select id="dfe-cte-ambiente"><option value="homologacao">Homologação</option><option value="producao">Produção</option></select></div>
									<div class="field"><label for="dfe-cte-uf">UF do estabelecimento</label>
										<select id="dfe-cte-uf"></select></div>
								</div>
								<label class="check"><input type="checkbox" id="dfe-cte-auto"> Consultar CT-es automaticamente (uma vez por hora)</label>
								<div class="row">
									<button type="submit" class="primary">Salvar CT-e</button>
									<button type="button" id="dfe-cte-sync" class="secondary">Consultar CT-e agora</button>
								</div>
							</form>
							<p id="dfe-cte-config-message" role="status"></p>
						</section>

						<section class="card">
							<h2>NFS-e Nacional recebidas (ADN)</h2>
							<p class="muted small">Consulta no Ambiente de Dados Nacional (<code>adn.nfse.gov.br</code>) as NFS-e Padrão Nacional tomadas ou intermediadas pelo CNPJ do certificado, com geração automática de DANFSe em PDF.</p>
							<form id="dfe-nfse-form">
								<div class="field"><label for="dfe-nfse-ambiente">Ambiente</label>
									<select id="dfe-nfse-ambiente"><option value="homologacao">Homologação (Produção Restrita)</option><option value="producao">Produção</option></select></div>
								<label class="check"><input type="checkbox" id="dfe-nfse-auto"> Consultar NFS-e Nacional automaticamente</label>
								<div class="row">
									<button type="submit" class="primary">Salvar NFS-e</button>
									<button type="button" id="dfe-nfse-sync" class="secondary">Consultar NFS-e agora</button>
								</div>
							</form>
							<p id="dfe-nfse-config-message" role="status"></p>
						</section>
					</div>
				</div>

				<div class="cfg-panel" role="tabpanel" id="cfg-panel-acessos" data-cfg-panel="acessos" aria-labelledby="cfg-tab-acessos" hidden>
					<div class="settings">
						<section class="card wide">
							<h2>Acesso do Contador (somente leitura)</h2>
							<p>Permite que o escritório contábil entre neste painel para consultar notas, acompanhar relatórios e exportar os XMLs e a planilha, sem alterar configurações nem emitir ou cancelar notas.</p>
							<p id="contador-status"></p>
							<form id="contador-form">
								<div class="field">
									<label for="contador-senha">Senha do Contador (mínimo 16 caracteres)</label>
									<input id="contador-senha" type="text" autocomplete="off" minlength="16" placeholder="Defina ou gere uma senha forte para o contador" required>
								</div>
								<div class="row">
									<button type="submit" class="primary">Salvar senha do Contador</button>
									<button type="button" id="contador-gerar" class="secondary">Gerar senha aleatória</button>
									<button type="button" id="contador-remover" class="danger" hidden>Remover acesso</button>
								</div>
							</form>
							<p id="contador-message" role="status"></p>
						</section>
					</div>
				</div>

				<div class="cfg-panel" role="tabpanel" id="cfg-panel-backup" data-cfg-panel="backup" aria-labelledby="cfg-tab-backup" hidden>
					<div class="settings" id="backup-card">
						<section class="card">
							<h2>Exportar backup criptografado</h2>
							<p class="small muted">Gera um arquivo <code>.internf</code> (AES-256-GCM) com certificado A1, séries, chaves de API, notas emitidas e recebidas, XMLs, logotipo e auditoria, portátil mesmo para outro <code>VAULT_SECRET</code>.</p>
							<form id="backup-export-form">
								<div class="field">
									<label for="backup-export-senha">Senha do arquivo de backup (mínimo 12 caracteres)</label>
									<input id="backup-export-senha" type="text" autocomplete="off" minlength="12" placeholder="Defina ou gere uma senha forte" required>
								</div>
								<label class="check"><input type="checkbox" id="backup-incluir-diario"> Incluir diário técnico das transmissões (<code>journal/</code>)</label>
								<div class="row">
									<button type="submit" class="primary">Baixar backup (.internf)</button>
									<button type="button" id="backup-gerar-senha" class="secondary">Gerar senha</button>
								</div>
							</form>
							<p id="backup-export-message" role="status"></p>
						</section>

						<section class="card">
							<h2>Restaurar de um backup</h2>
							<p class="small muted">Valide primeiro o arquivo e a senha para conferir os dados antes de substituir o estado atual do cofre.</p>
							<form id="backup-validate-form">
								<div class="field">
									<label for="backup-file">Arquivo de backup (.internf)</label>
									<input id="backup-file" type="file" accept=".internf" required>
								</div>
								<div class="field">
									<label for="backup-restore-senha">Senha do arquivo de backup</label>
									<input id="backup-restore-senha" type="password" autocomplete="off" minlength="12" required>
								</div>
								<button type="submit" class="secondary">Validar e pré-visualizar</button>
							</form>
							<p id="backup-restore-message" role="status"></p>
							<div id="backup-preview" class="inline-form" hidden>
								<dl id="backup-preview-meta"></dl>
								<p class="notice warning">A restauração substitui os dados e documentos atuais do cofre pelos do arquivo selecionado.</p>
								<div class="field">
									<label for="backup-confirm">Digite <code>RESTAURAR</code> para confirmar</label>
									<input id="backup-confirm" type="text" autocomplete="off" placeholder="RESTAURAR">
								</div>
								<div class="row">
									<button type="button" id="backup-apply" class="danger">Restaurar sistema agora</button>
								</div>
							</div>
						</section>

						<section class="card wide" id="backup-auto-box" hidden>
							<div class="card-head">
								<h2>Backups automáticos no servidor</h2>
								<button type="button" id="backup-auto-run" class="secondary small-button">Executar backup agora</button>
							</div>
							<p id="backup-auto-status" class="small"></p>
							<p id="backup-auto-message" role="status"></p>
							<ul id="backup-auto-list" class="results"></ul>
						</section>
					</div>
				</div>
			</section>

			<!-- ---------- Chaves de API ---------- -->
			<section class="view" data-view="chaves" hidden>
				<div class="heading">
					<div>
						<h1>Chaves de API</h1>
						<p class="muted">Os seus sistemas emitem notas chamando este cofre direto, com uma chave de API. <a href="#documentacao">Ver documentação e exemplos da API</a></p>
					</div>
				</div>
				<div class="settings">
					<section class="card">
						<h2>Criar chave</h2>
						<p class="small">Endereço da API: <code id="api-base"></code></p>
						<form id="apikey-form">
							<div class="field"><label for="apikey-name">Nome da chave (ex.: o sistema que vai usá-la)</label>
								<input id="apikey-name" type="text" maxlength="80" placeholder="Meu sistema"></div>
							<div class="field"><label for="apikey-scope">O que a chave pode fazer</label>
								<select id="apikey-scope"><option value="completo">Homologação e produção</option><option value="homologacao">Somente homologação (testes)</option></select></div>
							<button type="submit" class="primary">Criar chave de API</button>
						</form>
						<div id="apikey-box" hidden>
							<p class="notice warning">Copie agora: a chave aparece uma única vez.</p>
							<textarea id="apikey-value" readonly rows="2"></textarea>
							<button type="button" id="apikey-copy" class="secondary">Copiar chave</button>
						</div>
					</section>
					<section class="card">
						<h2>Chaves criadas</h2>
						<ul id="apikeys" class="results"></ul>
					</section>
				</div>
			</section>

			<!-- ---------- Atualização ---------- -->
			<section class="view" data-view="atualizacao" hidden>
				<div class="heading">
					<div>
						<h1>Atualização</h1>
						<p class="muted">Consulte se há uma nova versão publicada e acompanhe o histórico de alterações do cofre.</p>
					</div>
				</div>
				<section class="card narrow" id="update-section">
					<dl class="update-meta">
						<dt>Versão instalada</dt>
						<dd id="update-installed" class="mono">v${VAULT_VERSION}</dd>
						<dt>Versão publicada</dt>
						<dd id="update-published" class="mono">—</dd>
						<dt>Canal</dt>
						<dd id="update-channel" class="mono">—</dd>
					</dl>
					<p id="update-status"></p>
					<div class="row">
						<button type="button" id="update-run" class="primary" hidden>Atualizar agora</button>
						<button type="button" id="update-check" class="secondary">Buscar nova versão</button>
					</div>
					<p id="update-message" role="status"></p>
					<p id="update-docker-hint" class="hint" hidden>Em instalação Docker/Portainer, após a publicação da nova imagem no GitHub Actions, faça o redeploy da stack com <strong>Re-pull image</strong>.</p>
					<div id="update-progress" class="progress-box" hidden>
						<h3 id="update-progress-title"></h3>
						<div id="update-progress-bar" class="progress" aria-hidden="true"></div>
						<ol id="update-steps" class="steps"></ol>
						<p id="update-progress-note" class="small muted"></p>
						<button type="button" id="update-reload" class="primary" hidden>Recarregar a página</button>
					</div>
					<details id="update-setup">
						<summary>Configurar o gatilho de atualização</summary>
						<p class="small">A atualização dispara um novo build deste cofre no Cloudflare. Crie o gatilho uma única vez:</p>
						<ol class="small">
							<li>No painel do Cloudflare, abra <strong>Workers &amp; Pages</strong> e selecione este Worker.</li>
							<li>Em <strong>Configurações &gt; Compilações &gt; Ganchos de implantação</strong> (em inglês, Settings &gt; Builds &gt; Deploy Hooks), clique em <strong>Adicionar</strong>, dê um nome ao gancho, escolha a branch <code>main</code> e salve.</li>
							<li>Copie a URL que aparece abaixo do gancho e cole aqui.</li>
						</ol>
						<form id="hook-form">
							<div class="field"><label for="hook-url">URL do gancho de implantação (Deploy Hook)</label>
								<input id="hook-url" type="password" autocomplete="off" placeholder="https://api.cloudflare.com/client/v4/workers/builds/deploy_hooks/..." required></div>
							<button type="submit" class="secondary">Salvar gatilho</button>
						</form>
						<p class="hint">Quem tem essa URL consegue disparar builds, então ela fica guardada cifrada neste cofre.</p>
					</details>
				</section>
				<section class="card narrow" id="changelog-section">
					<div class="card-head">
						<h2>Changelog</h2>
						<span class="badge" data-tone="info">v${VAULT_VERSION}</span>
					</div>
					<div class="changelog">${CHANGELOG_HTML}</div>
				</section>
			</section>

			<!-- ---------- Atividade ---------- -->
			<section class="view" data-view="atividade" hidden>
				<div class="heading">
					<div>
						<h1>Atividade</h1>
						<p class="muted">O que foi feito neste cofre, por quem e com que resultado.</p>
					</div>
				</div>
				<div class="list-card">
					<div class="table-wrap">
						<table class="data">
							<thead><tr><th>Quando</th><th>Ação</th><th>Quem</th><th>Resultado</th></tr></thead>
							<tbody id="audit"></tbody>
						</table>
					</div>
				</div>
			</section>

			<!-- ---------- Documentação da API ---------- -->
			<section class="view" data-view="documentacao" hidden>
				<div class="heading">
					<div>
						<h1>Documentação da API</h1>
						<p class="muted">Guia de integração, endpoints OpenAPI, snippets prontos e testes interativos.</p>
					</div>
				</div>
				<div id="docs-panel-root"></div>
			</section>
		</main>
	</div>

	<!-- ---------- Navegação mobile M3 ---------- -->
	<nav id="bottom-nav" class="bottom-nav" aria-label="Navegação rápida">
		<a class="bottom-item" href="#visao-geral" data-bnav="visao-geral"><span class="bottom-pill">${ICONES.visao}</span><span>Início</span></a>
		<a class="bottom-item" href="#emitidas" data-bnav="emitidas"><span class="bottom-pill">${ICONES.emitidas}</span><span>Emitidas</span></a>
		<a class="bottom-item" href="#recebidas" data-bnav="recebidas"><span class="bottom-pill">${ICONES.recebidas}</span><span>Recebidas</span></a>
		<a class="bottom-item" href="#relatorios" data-bnav="relatorios"><span class="bottom-pill">${ICONES.relatorios}</span><span>Relatórios</span></a>
		<button type="button" id="bottom-more" class="bottom-item"><span class="bottom-pill">${ICONES.menu}</span><span>Mais</span></button>
	</nav>

	<!-- ---------- Detalhe da nota ---------- -->
	<aside id="drawer" class="drawer" aria-labelledby="drawer-title" hidden>
		<header class="drawer-head">
			<div>
				<p id="drawer-kicker" class="eyebrow"></p>
				<h2 id="drawer-title"></h2>
			</div>
			<button type="button" id="drawer-close" class="icon-button" aria-label="Fechar">${ICONES.fechar}</button>
		</header>
		<div id="drawer-body" class="drawer-body"></div>
	</aside>
</div>

<script src="/setup/docs.js"></script>
<script src="/setup/app.js"></script>
</body>
</html>`;
