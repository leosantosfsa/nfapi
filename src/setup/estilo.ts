// Material Design 3 (Material You) nativo para o painel InterNF e /docs:
// superfícies tonais quentes, botões em pílula, campos outlined, Navigation Drawer,
// Side Sheet com transição suave, barra inferior responsiva e tema claro/escuro
// com fontes do sistema (100% local, sem CDN nem estilos inline).

export const SETUP_CSS = String.raw`:root {
	--md-surface: #fdf8f5;
	--md-surface-container-lowest: #ffffff;
	--md-surface-container-low: #f7f1ec;
	--md-surface-container: #f1eae4;
	--md-surface-container-high: #ebe3dc;
	--md-surface-container-highest: #e4dbd3;
	--md-primary: #d64a00;
	--md-primary-hover: #b83f00;
	--md-on-primary: #ffffff;
	--md-primary-container: #ffdbcc;
	--md-on-primary-container: #3a0d00;
	--md-secondary-container: #f5e3d8;
	--md-on-secondary-container: #2c160b;
	--md-outline: #85736b;
	--md-outline-variant: #dfd0c7;
	--md-on-surface: #201a17;
	--md-on-surface-variant: #53433c;
	--md-ease: cubic-bezier(0.2, 0, 0, 1);

	--bg: var(--md-surface);
	--surface: var(--md-surface-container-lowest);
	--surface-alt: var(--md-surface-container-low);
	--surface-hover: #fff1e8;
	--border: var(--md-outline-variant);
	--border-strong: #b9a89f;
	--input-bg: var(--md-surface-container-lowest);
	--text: var(--md-on-surface);
	--heading: #19120f;
	--muted: var(--md-on-surface-variant);
	--subtle: #6e5e56;
	--accent: var(--md-primary);
	--accent-hover: var(--md-primary-hover);
	--accent-text: var(--md-on-primary);
	--accent-soft: var(--md-primary-container);
	--accent-strong: #ad3900;
	--focus-ring: 0 0 0 3px rgb(214 74 0 / 24%);
	--success: #16653b; --success-bg: #dff4e7; --warning: #7c4d00; --warning-bg: #ffefd0;
	--danger: #b3261e; --danger-bg: #fceae8; --neutral: #46403d; --neutral-bg: var(--md-surface-container); --info: #18578a; --info-bg: #e3f0fb;
	--nav: var(--md-surface-container-low);
	--nav-hover: var(--md-surface-container-high);
	--nav-text: var(--md-on-surface);
	--nav-muted: var(--md-on-surface-variant);
	--nav-active: var(--md-primary-container);
	--nav-active-text: var(--md-on-primary-container);
	--series: var(--md-primary);
	--shadow: 0 1px 2px rgb(32 26 23 / 6%), 0 1px 3px rgb(32 26 23 / 5%);
	--shadow-raised: 0 2px 6px 2px rgb(32 26 23 / 8%), 0 1px 2px rgb(32 26 23 / 10%);
	--shadow-modal: 0 12px 36px rgb(20 14 11 / 18%), 0 4px 12px rgb(20 14 11 / 10%);
	--radius: 12px; --radius-card: 20px; --radius-sheet: 28px; --radius-pill: 999px;
	--control: 42px; --sidebar: 264px; --topbar: 64px; --gutter: 28px;
	--font: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
	--mono: ui-monospace, "Cascadia Mono", Consolas, monospace;
	color-scheme: light dark;
}
:root[data-theme="light"] { color-scheme: light; }
:root[data-theme="dark"] {
	color-scheme: dark;
	--md-surface: #171210;
	--md-surface-container-lowest: #120d0b;
	--md-surface-container-low: #201a17;
	--md-surface-container: #251e1b;
	--md-surface-container-high: #2f2824;
	--md-surface-container-highest: #3a322e;
	--md-primary: #ffb596;
	--md-primary-hover: #ffc8b0;
	--md-on-primary: #591b00;
	--md-primary-container: #802b00;
	--md-on-primary-container: #ffdbcc;
	--md-secondary-container: #433027;
	--md-on-secondary-container: #f5ded2;
	--md-outline: #a08d84;
	--md-outline-variant: #4e3f38;
	--md-on-surface: #ede0da;
	--md-on-surface-variant: #d4bfb5;

	--bg: var(--md-surface);
	--surface: var(--md-surface-container-low);
	--surface-alt: var(--md-surface-container);
	--surface-hover: #2d201a;
	--border: var(--md-outline-variant);
	--border-strong: #67564e;
	--input-bg: #171210;
	--text: var(--md-on-surface);
	--heading: #faf1ec;
	--muted: var(--md-on-surface-variant);
	--subtle: #a89389;
	--accent: var(--md-primary);
	--accent-hover: var(--md-primary-hover);
	--accent-text: var(--md-on-primary);
	--accent-soft: var(--md-primary-container);
	--accent-strong: #ffba9d;
	--focus-ring: 0 0 0 3px rgb(255 181 150 / 30%);
	--success: #b8eccb; --success-bg: #143b26; --warning: #ffe0a3; --warning-bg: #49320c;
	--danger: #ffd2cd; --danger-bg: #511c19; --neutral: #e7ddd8; --neutral-bg: var(--md-surface-container-high); --info: #cce4fc; --info-bg: #14314a;
	--nav: var(--md-surface-container);
	--nav-hover: var(--md-surface-container-high);
	--nav-text: var(--md-on-surface);
	--nav-muted: var(--md-on-surface-variant);
	--nav-active: var(--md-primary-container);
	--nav-active-text: var(--md-on-primary-container);
	--series: var(--md-primary);
	--shadow: 0 1px 3px rgb(0 0 0 / 34%);
	--shadow-raised: 0 4px 12px rgb(0 0 0 / 42%);
	--shadow-modal: 0 20px 56px rgb(0 0 0 / 60%);
}
:root[data-theme="dark"] .brand-logo-box { background: #ffffff; padding: 12px 16px; border-radius: 14px; }
:root[data-theme="dark"] .sidebar-logo-wrap { background: #ffffff; padding: 8px 12px; border-radius: 12px; }
:root[data-theme="dark"] .docs-topbar-logo { background: #ffffff; padding: 5px 10px; border-radius: 10px; }
@media (prefers-color-scheme: dark) {
	:root:not([data-theme="light"]) {
		--md-surface: #171210;
		--md-surface-container-lowest: #120d0b;
		--md-surface-container-low: #201a17;
		--md-surface-container: #251e1b;
		--md-surface-container-high: #2f2824;
		--md-surface-container-highest: #3a322e;
		--md-primary: #ffb596;
		--md-primary-hover: #ffc8b0;
		--md-on-primary: #591b00;
		--md-primary-container: #802b00;
		--md-on-primary-container: #ffdbcc;
		--md-secondary-container: #433027;
		--md-on-secondary-container: #f5ded2;
		--md-outline: #a08d84;
		--md-outline-variant: #4e3f38;
		--md-on-surface: #ede0da;
		--md-on-surface-variant: #d4bfb5;

		--bg: var(--md-surface);
		--surface: var(--md-surface-container-low);
		--surface-alt: var(--md-surface-container);
		--surface-hover: #2d201a;
		--border: var(--md-outline-variant);
		--border-strong: #67564e;
		--input-bg: #171210;
		--text: var(--md-on-surface);
		--heading: #faf1ec;
		--muted: var(--md-on-surface-variant);
		--subtle: #a89389;
		--accent: var(--md-primary);
		--accent-hover: var(--md-primary-hover);
		--accent-text: var(--md-on-primary);
		--accent-soft: var(--md-primary-container);
		--accent-strong: #ffba9d;
		--focus-ring: 0 0 0 3px rgb(255 181 150 / 30%);
		--success: #b8eccb; --success-bg: #143b26; --warning: #ffe0a3; --warning-bg: #49320c;
		--danger: #ffd2cd; --danger-bg: #511c19; --neutral: #e7ddd8; --neutral-bg: var(--md-surface-container-high); --info: #cce4fc; --info-bg: #14314a;
		--nav: var(--md-surface-container);
		--nav-hover: var(--md-surface-container-high);
		--nav-text: var(--md-on-surface);
		--nav-muted: var(--md-on-surface-variant);
		--nav-active: var(--md-primary-container);
		--nav-active-text: var(--md-on-primary-container);
		--series: var(--md-primary);
		--shadow: 0 1px 3px rgb(0 0 0 / 34%);
		--shadow-raised: 0 4px 12px rgb(0 0 0 / 42%);
		--shadow-modal: 0 20px 56px rgb(0 0 0 / 60%);
	}
	:root:not([data-theme="light"]) .brand-logo-box { background: #ffffff; padding: 12px 16px; border-radius: 14px; }
	:root:not([data-theme="light"]) .sidebar-logo-wrap { background: #ffffff; padding: 8px 12px; border-radius: 12px; }
	:root:not([data-theme="light"]) .docs-topbar-logo { background: #ffffff; padding: 5px 10px; border-radius: 10px; }
}

* { box-sizing: border-box; }
[hidden] { display: none !important; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); font: 14px/1.5 var(--font); -webkit-font-smoothing: antialiased; transition: background 200ms var(--md-ease), color 200ms var(--md-ease); }
h1, h2, h3 { color: var(--heading); margin: 0; }
h1 { font-size: 24px; font-weight: 700; letter-spacing: -.02em; line-height: 1.25; }
h2 { font-size: 16px; font-weight: 700; margin-bottom: 12px; }
h2.spaced { margin-top: 24px; }
h3 { font-size: 16px; font-weight: 700; }
p { margin: 0 0 12px; }
ol { margin: 0 0 12px; padding-left: 20px; }
a { color: var(--accent-strong); }
code { font-family: var(--mono); font-size: .92em; overflow-wrap: anywhere; }
.muted { color: var(--muted); }
.small { font-size: 13px; }
.hint { color: var(--muted); font-size: 12.5px; margin: 8px 0 0; }
.eyebrow { margin: 0 0 4px; color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.mono { font-family: var(--mono); font-size: 12.5px; overflow-wrap: anywhere; }

/* ---------- Controles M3 ---------- */
button { font: inherit; cursor: pointer; }
.primary, .secondary, .danger {
	display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: var(--control); padding: 8px 20px;
	border: 1px solid var(--border-strong); border-radius: var(--radius-pill); font-size: 14px; font-weight: 600; letter-spacing: .01em;
	background: var(--surface); color: var(--text); transition: background 160ms var(--md-ease), box-shadow 160ms var(--md-ease), border-color 160ms var(--md-ease), transform 100ms var(--md-ease);
}
.primary { color: var(--accent-text); background: var(--accent); border-color: var(--accent); box-shadow: var(--shadow); }
.primary:hover { background: var(--accent-hover); border-color: var(--accent-hover); box-shadow: var(--shadow-raised); }
.secondary { background: var(--md-surface-container-low); border-color: var(--border); }
.secondary:hover { background: var(--md-secondary-container); color: var(--md-on-secondary-container); border-color: transparent; }
.danger { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 45%, var(--border-strong)); }
.danger:hover { background: var(--danger-bg); border-color: transparent; }
.wide { width: 100%; }
.small-button { min-height: 34px; padding: 5px 14px; font-size: 13px; }
button:active { transform: scale(0.98); }
button:disabled { opacity: .55; cursor: progress; transform: none; }
.icon-button {
	display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 40px; padding: 8px;
	color: var(--muted); background: transparent; border: 1px solid var(--border); border-radius: var(--radius-pill);
	transition: background 160ms var(--md-ease), color 160ms var(--md-ease);
}
.icon-button:hover { background: var(--md-surface-container-high); color: var(--heading); }
.theme-toggle { flex: none; }
.theme-ico-sun { display: none; }
.theme-ico-moon { display: inline-flex; }
:root[data-theme="dark"] .theme-ico-sun { display: inline-flex; }
:root[data-theme="dark"] .theme-ico-moon { display: none; }
@media (prefers-color-scheme: dark) {
	:root:not([data-theme="light"]) .theme-ico-sun { display: inline-flex; }
	:root:not([data-theme="light"]) .theme-ico-moon { display: none; }
}
.link { padding: 0; border: 0; background: none; color: var(--accent-strong); font-weight: 600; text-decoration: underline; }
.field { display: grid; gap: 6px; margin-top: 12px; align-content: start; }
.field > label { font-size: 13px; font-weight: 600; color: var(--muted); }
.field.compact { margin-top: 0; }
input[type="text"], input[type="password"], input[type="search"], input[type="date"], input[type="file"], textarea, select {
	width: 100%; min-height: 44px; padding: 9px 14px; background: var(--input-bg); color: var(--text);
	border: 1px solid var(--border-strong); border-radius: var(--radius); font: inherit;
	transition: border-color 140ms var(--md-ease), box-shadow 140ms var(--md-ease);
}
textarea { font-family: var(--mono); font-size: 12.5px; word-break: break-all; resize: vertical; }
input:focus-visible, select:focus-visible, textarea:focus-visible { outline: none; border-color: var(--accent); box-shadow: var(--focus-ring); }
button:focus-visible, a:focus-visible, summary:focus-visible, tr:focus-visible { outline: none; box-shadow: var(--focus-ring); border-radius: var(--radius); }
label.check { display: flex; gap: 8px; align-items: flex-start; margin-top: 12px; }
label.check input { margin-top: 3px; }
.row { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0 14px; }
form > .primary, form > .secondary { margin-top: 14px; }

/* ---------- Mensagens e selos ---------- */
.alert, .notice, [role="status"].error, [role="status"].ok, [role="status"].warn {
	margin: 12px 0 0; padding: 10px 14px; border: 1px solid transparent; border-radius: var(--radius); font-size: 13px;
}
.alert, [role="status"].error { color: var(--danger); background: var(--danger-bg); border-color: color-mix(in srgb, var(--danger) 22%, transparent); }
[role="status"].ok { color: var(--success); background: var(--success-bg); border-color: color-mix(in srgb, var(--success) 22%, transparent); }
.notice.warning, [role="status"].warn { color: var(--warning); background: var(--warning-bg); border-color: color-mix(in srgb, var(--warning) 22%, transparent); }
[role="status"]:empty { display: none; }
.badge {
	display: inline-flex; align-items: center; gap: 5px; min-height: 22px; padding: 2px 9px; border-radius: 999px;
	font-size: 12px; font-weight: 600; white-space: nowrap; color: var(--neutral); background: var(--neutral-bg);
}
.badge[data-tone="success"] { color: var(--success); background: var(--success-bg); }
.badge[data-tone="warning"] { color: var(--warning); background: var(--warning-bg); }
.badge[data-tone="danger"] { color: var(--danger); background: var(--danger-bg); }
.badge[data-tone="info"] { color: var(--info); background: var(--info-bg); }
.badge:empty { display: none; }
.tone-ok { color: var(--success); font-weight: 600; }
.tone-bad { color: var(--danger); font-weight: 600; }
.tone-warn { color: var(--warning); font-weight: 600; }

/* ---------- Andamento da atualização ---------- */
.banner {
	display: flex; align-items: center; flex-wrap: wrap; gap: 8px 14px; margin: 0 0 16px; padding: 10px 14px;
	color: var(--info); background: var(--info-bg); border: 1px solid color-mix(in srgb, var(--info) 22%, transparent); border-radius: var(--radius); font-size: 13px;
}
.banner[hidden] { display: none; }
.banner[data-tone="success"] { color: var(--success); background: var(--success-bg); border-color: color-mix(in srgb, var(--success) 22%, transparent); }
.banner[data-tone="warning"] { color: var(--warning); background: var(--warning-bg); border-color: color-mix(in srgb, var(--warning) 22%, transparent); }
.banner span { flex: 1 1 240px; font-weight: 600; }
.banner a { color: inherit; font-weight: 600; }
.progress-box { margin-top: 16px; padding: 16px 18px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface-alt); }
.progress-box h3 { margin: 0; font-size: 15px; }
.progress-box button { margin-top: 14px; }
.progress-box p { margin: 14px 0 0; }
.progress { height: 4px; margin-top: 12px; overflow: hidden; border-radius: 2px; background: var(--border); }
.progress::after { content: ""; display: block; width: 35%; height: 100%; border-radius: 2px; background: var(--accent); animation: progresso 1.6s ease-in-out infinite; }
.progress[data-state="done"]::after { width: 100%; background: var(--success); animation: none; }
.progress[data-state="late"]::after { width: 100%; background: var(--warning); animation: none; }
@keyframes progresso { from { transform: translateX(-100%); } to { transform: translateX(300%); } }
.steps { display: grid; gap: 10px; margin: 14px 0 0; padding: 0; list-style: none; }
.steps li { display: grid; grid-template-columns: 18px 1fr; gap: 0 10px; align-items: start; }
.steps li::before { content: ""; width: 12px; height: 12px; margin-top: 4px; border: 2px solid var(--border-strong, var(--border)); border-radius: 50%; }
.steps li[data-state="done"]::before { border-color: var(--success); background: var(--success); }
.steps li[data-state="active"]::before { border-color: var(--accent); border-top-color: transparent; animation: girar 0.9s linear infinite; }
.steps li[data-state="late"]::before { border-color: var(--warning); }
.steps li[data-state="pending"] { color: var(--muted); }
.steps li strong { grid-column: 2; font-weight: 600; }
.steps li small { grid-column: 2; color: var(--muted); font-size: 12px; }
.update-meta { margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--border); }
.changelog { display: grid; gap: 16px; }
.changelog-entry { padding-top: 14px; border-top: 1px solid var(--border); }
.changelog-entry:first-child { padding-top: 0; border-top: 0; }
.changelog-head { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
.changelog-summary { margin: 0 0 8px; font-size: 14.5px; color: var(--heading); }
.changelog-list { margin: 0; padding-left: 18px; display: grid; gap: 6px; font-size: 13px; color: var(--text); }
@keyframes girar { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
	.progress::after { width: 100%; opacity: 0.5; animation: none; }
	.steps li[data-state="active"]::before { border-top-color: var(--accent); animation: none; }
}

/* ---------- Entrada ---------- */
.login {
	min-height: 100vh; display: grid; place-items: center; padding: 24px 16px;
	background: radial-gradient(circle at 15% 15%, var(--accent-soft), transparent 52%), var(--bg);
}
.login-shell {
	width: min(940px, 100%); display: grid; grid-template-columns: 1.08fr 1fr;
	background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-sheet);
	box-shadow: var(--shadow-modal); overflow: hidden;
}
.login-brand {
	padding: 36px 34px; background: linear-gradient(160deg, var(--surface-alt), var(--surface));
	border-right: 1px solid var(--border); display: flex; flex-direction: column; justify-content: space-between; gap: 24px;
}
.brand-logo-box { display: inline-flex; width: fit-content; max-width: 100%; }
.login-logo { width: 100%; max-width: 260px; height: auto; display: block; }
.login-lead { margin: 14px 0 0; color: var(--text); font-size: 14.5px; line-height: 1.55; }
.login-highlights { list-style: none; margin: 18px 0 0; padding: 0; display: grid; gap: 10px; font-size: 13px; color: var(--muted); }
.login-highlights li { position: relative; padding-left: 16px; }
.login-highlights li::before {
	content: ""; position: absolute; left: 0; top: 7px; width: 6px; height: 6px;
	border-radius: 50%; background: var(--accent);
}
.login-status { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 12.5px; }
.status-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--success); flex: none; }
.login-panel { padding: 36px 34px; display: flex; flex-direction: column; justify-content: center; }
.login-panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.login-panel h1 { margin-bottom: 6px; }
.login-panel .primary { margin-top: 18px; }
.secret-wrap { position: relative; display: flex; align-items: center; }
.secret-wrap input { padding-right: 44px; }
.secret-toggle {
	position: absolute; right: 6px; display: inline-flex; align-items: center; justify-content: center;
	width: 32px; height: 32px; padding: 0; border: 0; border-radius: 6px;
	background: transparent; color: var(--muted);
}
.secret-toggle:hover { background: var(--surface-alt); color: var(--text); }
.login-foot {
	margin: 22px 0 0; padding-top: 14px; border-top: 1px solid var(--border);
	color: var(--muted); font-size: 12px;
}

/* ---------- Casca ---------- */
.shell { min-height: 100vh; }
.sidebar {
	position: fixed; inset: 0 auto 0 0; z-index: 30; width: var(--sidebar); padding: 18px 12px 14px; overflow-y: auto;
	display: flex; flex-direction: column; gap: 2px; background: var(--nav); border-right: 1px solid var(--border);
}
.brand { display: grid; gap: 6px; padding: 4px 10px 16px; }
.sidebar-logo-wrap { display: inline-flex; width: fit-content; max-width: 100%; }
.sidebar-logo { width: 100%; max-width: 168px; height: auto; display: block; }
.brand-holder { color: var(--nav-muted); font-size: 12px; overflow-wrap: anywhere; }
.nav-group { margin: 18px 16px 6px; color: var(--nav-muted); font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.nav-item {
	display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 8px 16px; border-radius: var(--radius-pill);
	color: var(--nav-text); font-weight: 500; text-decoration: none;
	transition: background 140ms var(--md-ease), color 140ms var(--md-ease);
}
.nav-item:hover { background: var(--nav-hover); }
.nav-item[aria-current="page"] { background: var(--nav-active); color: var(--nav-active-text); font-weight: 600; }
.nav-item .ico { flex: none; }
.dot { width: 8px; height: 8px; margin-left: auto; border-radius: 50%; background: var(--accent); }
.sidebar-foot { margin-top: auto; padding: 14px 10px 0; display: flex; justify-content: space-between; align-items: center; gap: 8px; border-top: 1px solid var(--border); }
.workspace { margin-left: var(--sidebar); min-width: 0; }
.topbar {
	position: sticky; top: 0; z-index: 20; height: var(--topbar); padding: 0 var(--gutter); display: flex; align-items: center; gap: 10px;
	background: color-mix(in srgb, var(--surface) 92%, transparent); backdrop-filter: blur(8px); border-bottom: 1px solid var(--border);
}
.topbar #menu { display: none; }
.topbar-space { flex: 1; }
.crumb { color: var(--muted); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.content { max-width: 1520px; padding: 22px var(--gutter) 56px; }
.backdrop { position: fixed; inset: 0; z-index: 25; background: rgb(19 18 24 / 40%); }
/* Com o detalhe aberto, o fundo cobre também o menu lateral. */
.backdrop.over { z-index: 35; }
.heading { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
.heading p { margin: 4px 0 0; }
.heading-controls { display: flex; gap: 12px; flex-wrap: wrap; }
.heading-controls .field { min-width: 170px; }

/* ---------- Cartões ---------- */
.card { padding: 20px; margin-bottom: 16px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); box-shadow: var(--shadow); }
.card.flush { padding: 0; overflow: hidden; }
.card.narrow { max-width: 720px; }
.card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
.card-head h2 { margin: 0; }
.card-head.pad { padding: 18px 20px 0; }
.hint.pad { margin: 0; padding: 12px 20px 16px; }
.checks { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 0 18px; margin-bottom: 4px; }
.vazio { color: var(--muted); }
a.secondary, a.primary { text-decoration: none; }
.settings { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; align-items: start; }
.settings .card { margin: 0; }
.settings .card.wide { grid-column: 1 / -1; }
.logo { display: block; max-width: 220px; max-height: 120px; margin: 12px 0; padding: 8px; background: #fff; border: 1px solid var(--border); border-radius: 6px; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 0 0 12px; }
dt { color: var(--muted); }
dd { margin: 0; overflow-wrap: anywhere; }
details { margin-top: 16px; }
summary { cursor: pointer; color: var(--accent-strong); font-weight: 600; }
.results { list-style: none; margin: 4px 0 0; padding: 0; }
.results li { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 11px 0; border-top: 1px solid var(--border); }
.results li:first-child { border-top: 0; }
.results .detail { display: block; color: var(--muted); font-size: 13px; overflow-wrap: anywhere; }
.results .acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

/* ---------- Visão geral ---------- */
.overview { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 16px; align-items: start; }
.overview-side { position: sticky; top: calc(var(--topbar) + 16px); }
.metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 16px; }
.metrics.five { grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); }
.metric { display: flex; flex-direction: column; gap: 10px; padding: 18px 20px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); box-shadow: var(--shadow); }
.metric.featured { background: linear-gradient(180deg, var(--accent-soft), var(--surface)); }
.metric > span { color: var(--muted); font-size: 13px; }
.metric strong { color: var(--heading); font-size: 26px; font-weight: 700; letter-spacing: -.03em; line-height: 1.15; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.metric small { color: var(--muted); font-size: 12px; }
.chart { display: flex; align-items: flex-end; gap: 3px; height: 180px; padding-top: 8px; }
.bar { flex: 1 1 0; min-width: 2px; height: 100%; display: flex; align-items: flex-end; border-radius: 4px 4px 0 0; }
.bar:hover { background: var(--surface-alt); }
.bar > span { display: block; width: 100%; min-height: 0; background: var(--series); border-radius: 4px 4px 0 0; }
.bar.zero > span { min-height: 2px; background: var(--border); }
.chart-axis { display: flex; justify-content: space-between; margin-top: 6px; color: var(--muted); font-size: 12px; }
.empty-inline { margin: 0; padding: 28px 0; text-align: center; color: var(--muted); }
.attention { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.attention li { padding: 10px 12px; border-radius: var(--radius); background: var(--neutral-bg); font-size: 13px; }
.attention li[data-tone="danger"] { color: var(--danger); background: var(--danger-bg); }
.attention li[data-tone="warning"] { color: var(--warning); background: var(--warning-bg); }
.attention li[data-tone="info"] { color: var(--info); background: var(--info-bg); }
.attention li strong { display: block; }
.attention a { color: inherit; font-weight: 600; }

/* ---------- Listagens ---------- */
.list-card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); box-shadow: var(--shadow); overflow: hidden; margin-bottom: 16px; }
.filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 14px; padding: 16px 18px; background: var(--surface-alt); border-bottom: 1px solid var(--border); }
.filters .field { margin-top: 0; min-width: 150px; flex: 0 1 170px; }
.filters .field.grow { flex: 1 1 260px; }
.filter-actions { display: flex; gap: 8px; }
.list-summary { margin: 0; padding: 12px 18px; font-size: 13px; border-bottom: 1px solid var(--border); }
.list-card > .alert { margin: 12px 18px; }
.table-wrap { overflow-x: auto; }
table.data { width: 100%; border-collapse: separate; border-spacing: 0; font-variant-numeric: tabular-nums; }
table.data th { padding: 10px 12px; text-align: left; white-space: nowrap; color: var(--muted); background: var(--surface-alt); border-bottom: 1px solid var(--border); font-size: 12px; font-weight: 600; }
table.data td { height: 52px; padding: 10px 12px; border-bottom: 1px solid var(--border); vertical-align: middle; }
table.data th.num, table.data td.num { text-align: right; }
table.data th:first-child, table.data td:first-child { padding-left: 18px; }
table.data th:last-child, table.data td:last-child { padding-right: 18px; }
table.data tbody tr:last-child td { border-bottom: 0; }
table.data.clickable tbody tr { cursor: pointer; }
table.data.clickable tbody tr:hover td { background: var(--surface-hover); }
table.data tr[aria-selected="true"] td { background: var(--accent-soft); }
td .sub { display: block; color: var(--muted); font-size: 12.5px; }
td.nowrap { white-space: nowrap; }
.empty { padding: 44px 22px; text-align: center; color: var(--muted); }
.empty p { max-width: 460px; margin: 6px auto 0; }
.pager { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 12px 18px; border-top: 1px solid var(--border); color: var(--muted); font-size: 13px; }
.pager:empty { display: none; }
.pager .row { margin: 0; }

/* ---------- Detalhe (M3 Side Sheet) ---------- */
@keyframes mdSheetIn { from { transform: translateX(28px); opacity: .7; } to { transform: none; opacity: 1; } }
.drawer {
	position: fixed; inset: 0 0 0 auto; z-index: 40; width: min(560px, 100%); display: flex; flex-direction: column;
	background: var(--surface); border-left: 1px solid var(--border); border-radius: var(--radius-sheet) 0 0 var(--radius-sheet);
	box-shadow: var(--shadow-modal); animation: mdSheetIn 200ms var(--md-ease);
	transition: width 180ms var(--md-ease);
}
.drawer.wide { width: min(1060px, 100%); }
@media (prefers-reduced-motion: reduce) { .drawer { animation: none; transition: none; } }
.drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 18px 20px; border-bottom: 1px solid var(--border); }
.drawer-head h2 { margin: 0; font-size: 18px; }
.drawer-body { flex: 1; overflow-y: auto; padding: 18px 20px 28px; }
.drawer-body h3 { margin: 22px 0 8px; font-size: 14px; }
.drawer-body .row { margin-top: 10px; }
.drawer-body dl { grid-template-columns: 150px 1fr; }
.timeline { list-style: none; margin: 0; padding: 0; }
.timeline li { padding: 9px 0; border-top: 1px solid var(--border); }
.timeline li:first-child { border-top: 0; }
.timeline .sub { display: block; color: var(--muted); font-size: 12.5px; }
.inline-form { margin-top: 12px; padding: 14px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--surface-alt); }
.inline-form .field:first-child { margin-top: 0; }

/* ---------- Visualizador Analítico Estilo Portal NF-e ---------- */
.nfe-toolbar {
	display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap;
	padding: 12px 14px; margin-bottom: 14px;
	background: var(--md-surface-container-low); border: 1px solid var(--border); border-radius: var(--radius);
}
.nfe-toolbar-left { display: grid; gap: 6px; min-width: 0; flex: 1 1 280px; }
.nfe-badges { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.nfe-chave-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nfe-chave { font-family: var(--mono); font-size: 12px; color: var(--heading); word-break: break-all; }
.nfe-toolbar-acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nfe-tabs {
	display: flex; gap: 6px; overflow-x: auto; padding: 5px; margin: 12px 0 16px;
	background: var(--md-surface-container-low); border: 1px solid var(--border); border-radius: 14px;
	scrollbar-width: none;
}
.nfe-tabs::-webkit-scrollbar { display: none; }
.nfe-tab {
	flex: 0 0 auto; min-height: 36px; padding: 6px 13px; border: 0; border-radius: var(--radius-pill);
	background: transparent; color: var(--muted); font-size: 13px; font-weight: 600; white-space: nowrap;
	transition: background 140ms var(--md-ease), color 140ms var(--md-ease);
}
.nfe-tab:hover { background: var(--nav-hover); color: var(--heading); }
.nfe-tab[aria-selected="true"] { background: var(--md-primary-container); color: var(--md-on-primary-container); box-shadow: var(--shadow); }
.nfe-panel { display: grid; gap: 16px; }
.nfe-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; }
.nfe-kpi {
	display: grid; gap: 4px; padding: 12px 14px;
	background: var(--md-surface-container-low); border: 1px solid var(--border); border-radius: var(--radius);
}
.nfe-kpi.accent { background: linear-gradient(180deg, var(--accent-soft), var(--surface)); }
.nfe-kpi span { font-size: 12px; color: var(--muted); }
.nfe-kpi strong { font-size: 17px; color: var(--heading); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.nfe-kpi small { font-size: 11.5px; color: var(--muted); }
.nfe-sec {
	padding: 14px 16px; background: var(--md-surface-container-lowest); border: 1px solid var(--border); border-radius: var(--radius);
}
.nfe-sec h3 { margin: 0 0 10px; font-size: 13.5px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
.nfe-sec.flush { padding: 0; overflow: hidden; }
.nfe-sec.flush h3 { padding: 14px 16px 10px; margin: 0; border-bottom: 1px solid var(--border); }
.nfe-sec-head { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px 16px; border-bottom: 1px solid var(--border); }
.nfe-sec-head h3 { margin: 0; padding: 0; border: 0; }
.nfe-parties { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.nfe-party {
	padding: 14px 16px; background: var(--md-surface-container-lowest); border: 1px solid var(--border); border-radius: var(--radius);
}
.nfe-party h3 { margin: 0 0 10px; font-size: 14px; color: var(--heading); }
.nfe-regime-box {
	padding: 14px 16px; border-radius: var(--radius); border: 1px solid var(--border-strong);
	background: color-mix(in srgb, var(--info-bg) 55%, var(--surface)); display: grid; gap: 8px;
}
.nfe-regime-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
.nfe-regime-box p { margin: 0; font-size: 13px; }
.nfe-regime-credits { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 2px; }
.nfe-credit-pill {
	padding: 6px 10px; border-radius: 8px; background: var(--surface); border: 1px solid var(--border); font-size: 12.5px;
}
.nfe-credit-pill strong { color: var(--heading); font-variant-numeric: tabular-nums; }
.nfe-alerts { margin: 4px 0 0; padding-left: 18px; display: grid; gap: 4px; font-size: 12.5px; color: var(--heading); }
.nfe-items-table { min-width: 720px; }
.nfe-item-row { cursor: pointer; }
.nfe-item-row:hover td { background: var(--surface-hover); }
.nfe-item-detail td { padding: 12px 16px; background: var(--md-surface-container-low); border-bottom: 1px solid var(--border); height: auto; }
.nfe-tax-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 10px; }
.nfe-tax-card {
	padding: 10px 12px; background: var(--surface); border: 1px solid var(--border); border-radius: 8px; display: grid; gap: 3px; font-size: 12px;
}
.nfe-tax-card strong { color: var(--heading); font-size: 12.5px; }
.nfe-tax-card span { color: var(--muted); font-variant-numeric: tabular-nums; }
.nfe-pre {
	margin: 0; padding: 12px 14px; background: var(--surface-alt); border: 1px solid var(--border); border-radius: 8px;
	font: 12.5px/1.55 var(--font); white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text);
}
.nfe-split { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }

/* ---------- Documentação interativa da API (/docs e #documentacao) ---------- */
.docs-topbar {
	position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 12px;
	min-height: 60px; padding: 10px var(--gutter); background: var(--surface); border-bottom: 1px solid var(--border);
}
.docs-topbar-brand { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.docs-topbar-logo { height: 28px; width: auto; display: block; }
.docs-topbar-sep { width: 1px; height: 20px; background: var(--border-strong); }
.docs-topbar-title { font-weight: 700; color: var(--heading); }
.docs-topbar-actions { display: flex; align-items: center; gap: 8px; }
.docs-standalone { max-width: 1080px; margin: 0 auto; padding: 24px var(--gutter) 56px; }
.docs-root { display: grid; gap: 16px; }
.docs-hero-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
.docs-url-bar {
	display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap;
	padding: 6px 10px; background: var(--surface-alt); border: 1px solid var(--border); border-radius: var(--radius);
}
.docs-baseurl { font-weight: 600; color: var(--heading); }
.docs-quickgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 14px; }
.docs-quickitem { padding: 12px 14px; background: var(--surface-alt); border: 1px solid var(--border); border-radius: var(--radius); }
.docs-quickitem strong { display: block; margin-bottom: 4px; color: var(--heading); font-size: 13.5px; }
.docs-quickitem p { margin: 0; }
.docs-actions a { text-decoration: none; }
.docs-key-grid { display: flex; align-items: flex-end; gap: 16px; flex-wrap: wrap; }
.docs-key-grid .grow { flex: 1 1 320px; }
.docs-key-row { display: flex; gap: 8px; align-items: center; }
.docs-key-check { margin-top: 0; padding-bottom: 8px; }
.docs-toolbar { display: grid; gap: 12px; }
.docs-search-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.docs-search-row input[type="search"] { flex: 1 1 280px; }
.docs-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.docs-tag-btn {
	padding: 5px 11px; border: 1px solid var(--border); border-radius: 999px; background: var(--surface-alt);
	color: var(--muted); font-size: 12.5px; font-weight: 600;
}
.docs-tag-btn:hover { background: var(--surface-hover); color: var(--text); }
.docs-tag-btn[aria-pressed="true"] { background: var(--accent-soft); border-color: color-mix(in srgb, var(--accent) 45%, transparent); color: var(--accent-strong); }
.docs-groups { display: grid; gap: 18px; }
.docs-group { display: grid; gap: 8px; }
.docs-group-title { margin: 4px 0 2px; font-size: 15px; color: var(--heading); }
.docs-op { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-card); box-shadow: var(--shadow); overflow: hidden; }
.docs-op[open] { border-color: var(--border-strong); }
.docs-op-head {
	list-style: none; cursor: pointer; display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
	padding: 12px 16px; transition: background 120ms;
}
.docs-op-head::-webkit-details-marker { display: none; }
.docs-op-head:hover { background: var(--surface-hover); }
.docs-op[open] > .docs-op-head { border-bottom: 1px solid var(--border); background: var(--surface-alt); }
.docs-method {
	display: inline-flex; align-items: center; justify-content: center; min-width: 62px; padding: 3px 8px;
	border-radius: 6px; font: 700 11.5px/1.4 var(--mono); letter-spacing: .04em;
	color: var(--neutral); background: var(--neutral-bg);
}
.docs-method[data-method="GET"] { color: var(--info); background: var(--info-bg); }
.docs-method[data-method="POST"] { color: var(--success); background: var(--success-bg); }
.docs-method[data-method="PUT"], .docs-method[data-method="PATCH"] { color: var(--warning); background: var(--warning-bg); }
.docs-method[data-method="DELETE"] { color: var(--danger); background: var(--danger-bg); }
.docs-path { font-family: var(--mono); font-size: 13px; font-weight: 600; color: var(--heading); overflow-wrap: anywhere; }
.docs-param-token { color: var(--accent-strong); }
.docs-op-summary { color: var(--muted); font-size: 13.5px; flex: 1 1 200px; }
.docs-op-body { padding: 16px 18px 20px; display: grid; gap: 14px; }
.docs-desc { margin: 0; color: var(--text); }
.docs-sec-title { margin: 4px 0 0; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); }
.docs-table-wrap { border: 1px solid var(--border); border-radius: var(--radius); overflow-x: auto; }
.docs-schema-box { padding: 10px 14px; background: var(--surface-alt); border: 1px solid var(--border); border-radius: var(--radius); }
.docs-schema-box summary { cursor: pointer; font-weight: 600; font-size: 13px; color: var(--heading); }
.docs-schema-list { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; }
.docs-schema-list li { padding: 8px 10px; background: var(--surface); border: 1px solid var(--border); border-radius: 6px; }
.docs-schema-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.docs-field-name { font-weight: 700; color: var(--heading); }
.docs-field-type { font-family: var(--mono); font-size: 12px; color: var(--muted); }
.docs-field-desc { margin: 4px 0 0; font-size: 12.5px; color: var(--muted); }
.docs-subschema { margin-top: 8px; padding-left: 10px; border-left: 2px solid var(--border-strong); }
.docs-subschema summary { cursor: pointer; font-size: 12.5px; color: var(--accent-strong); font-weight: 600; }
.docs-code-wrap { display: grid; gap: 6px; }
.docs-code-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.docs-tabs { display: flex; gap: 4px; flex-wrap: wrap; }
.docs-tab {
	padding: 5px 10px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface-alt);
	color: var(--muted); font-size: 12.5px; font-weight: 600;
}
.docs-tab[aria-selected="true"] { background: var(--accent); border-color: var(--accent); color: var(--accent-text); }
.docs-code {
	margin: 0; padding: 12px 14px; background: var(--surface-alt); border: 1px solid var(--border); border-radius: var(--radius);
	font-family: var(--mono); font-size: 12.5px; line-height: 1.5; overflow-x: auto; max-height: 360px; white-space: pre;
}
.docs-resp-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.docs-resp-list li { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; }
.docs-try { padding: 14px; background: var(--surface-alt); border: 1px solid var(--border); border-radius: var(--radius); display: grid; gap: 10px; }
.docs-try-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.docs-try-json { font-family: var(--mono); font-size: 12.5px; word-break: normal; }
.docs-resp-box { display: grid; gap: 8px; padding-top: 6px; border-top: 1px solid var(--border); }
.docs-resp-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.docs-errors summary { cursor: pointer; font-weight: 700; font-size: 15px; color: var(--heading); }
.docs-errors-body { margin-top: 12px; display: grid; gap: 10px; }

/* ---------- Navegação inferior mobile (Material Design 3 Navigation Bar) ---------- */
.bottom-nav { display: none; }
.bottom-item {
	display: grid; justify-items: center; align-content: center; gap: 3px; padding: 6px 4px;
	border: 0; background: none; color: var(--nav-muted); text-decoration: none; font: 600 11px/1.2 var(--font);
}
.bottom-pill {
	display: inline-flex; align-items: center; justify-content: center; width: 56px; height: 30px;
	border-radius: var(--radius-pill); transition: background 160ms var(--md-ease), color 160ms var(--md-ease);
}
.bottom-item:hover .bottom-pill { background: var(--nav-hover); }
.bottom-item[aria-current="page"], .bottom-item[data-active="true"] { color: var(--heading); }
.bottom-item[aria-current="page"] .bottom-pill, .bottom-item[data-active="true"] .bottom-pill {
	background: var(--md-primary-container); color: var(--md-on-primary-container);
}

/* ---------- Abas de Configuração (Material Design 3) ---------- */
.cfg-tabs {
	display: flex; align-items: center; gap: 6px; overflow-x: auto; padding: 6px; margin-bottom: 18px;
	background: var(--md-surface-container-low); border: 1px solid var(--border); border-radius: 18px;
	scrollbar-width: none;
}
.cfg-tabs::-webkit-scrollbar { display: none; }
.cfg-tab {
	display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto; min-height: 40px; padding: 8px 16px;
	border: 0; border-radius: var(--radius-pill); background: transparent; color: var(--muted);
	font-size: 13.5px; font-weight: 600; white-space: nowrap;
	transition: background 150ms var(--md-ease), color 150ms var(--md-ease), box-shadow 150ms var(--md-ease);
}
.cfg-tab:hover { background: var(--nav-hover); color: var(--heading); }
.cfg-tab[aria-selected="true"] { background: var(--md-primary-container); color: var(--md-on-primary-container); box-shadow: var(--shadow); }
.cfg-tab .ico { flex: none; }
@keyframes cfgFade { from { opacity: .65; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.cfg-panel { animation: cfgFade 180ms var(--md-ease); }
@media (prefers-reduced-motion: reduce) { .cfg-panel { animation: none; } }

/* ---------- Telas menores ---------- */
@media (max-width: 1180px) {
	.overview { grid-template-columns: 1fr; }
	.overview-side { position: static; }
	.overview-side.has-alerts { order: -1; }
	.metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 1050px) {
	.sidebar { transform: translateX(-100%); transition: transform 160ms; box-shadow: var(--shadow-modal); }
	.sidebar.open { transform: none; }
	.workspace { margin-left: 0; }
	.topbar #menu { display: inline-flex; }
	.settings { grid-template-columns: 1fr; }
}
@media (max-width: 860px) {
	.login-shell { grid-template-columns: 1fr; }
	.login-brand { border-right: 0; border-bottom: 1px solid var(--border); padding: 26px 22px; }
	.login-panel { padding: 26px 22px; }
	.nfe-parties, .nfe-split { grid-template-columns: 1fr; }
}
@media (max-width: 700px) {
	:root { --gutter: 14px; --control: 42px; }
	h1 { font-size: 21px; }
	input, select, textarea { font-size: 16px !important; }
	.heading { flex-direction: column; align-items: stretch; gap: 12px; margin-bottom: 14px; }
	.heading-controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; width: 100%; }
	.heading-controls .field { min-width: 0; width: 100%; margin-top: 0; }
	.overview { gap: 12px; }
	.metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
	.metric { padding: 14px; gap: 6px; }
	.metric.featured { grid-column: 1 / -1; }
	.metric strong { font-size: clamp(1.15rem, 5vw, 1.5rem); }
	.card { padding: 16px; border-radius: 14px; margin-bottom: 12px; }
	.card-head { flex-wrap: wrap; gap: 6px; }
	.card-head.pad { padding: 16px 16px 10px; }
	.chart { height: 136px; gap: 2px; }
	.data th, .data td { padding: 10px; font-size: 0.84rem; }
	.table-wrap { -webkit-overflow-scrolling: touch; }
	.filters .field, .filters .field.grow { flex: 1 1 100%; }
	.filter-actions { width: 100%; }
	.filter-actions button { flex: 1; }
	.opt { display: none; }
	.topbar #top-cert { display: none; }
	/* As listagens rolam para o lado em vez de quebrar cada célula em várias linhas. */
	table.data.clickable { min-width: 620px; }
	.drawer-head { padding: 14px 16px; }
	.drawer-body { padding: 14px 16px 28px; }
	.drawer-body dl { grid-template-columns: 1fr; gap: 0; }
	.drawer-body dd { margin-bottom: 8px; }
	.nfe-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
	.docs-quickgrid { grid-template-columns: 1fr; }
	.drawer, .drawer.wide { width: 100%; border-radius: 0; }
	.content { padding: 14px 12px 92px; }
	.bottom-nav {
		position: fixed; inset: auto 0 0 0; z-index: 22; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));
		min-height: 68px; padding: 4px 6px max(8px, env(safe-area-inset-bottom));
		background: color-mix(in srgb, var(--md-surface-container) 96%, transparent); backdrop-filter: blur(10px);
		border-top: 1px solid var(--border); box-shadow: 0 -2px 12px rgb(0 0 0 / 8%);
	}
}
@media (max-width: 560px) {
	.topbar { padding: 0 12px; gap: 8px; }
	.topbar #top-env { font-size: 11px; padding: 3px 8px; }
}`;
