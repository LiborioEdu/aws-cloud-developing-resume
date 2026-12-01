/**
 * Jihad - Hub de Resumos (AWS Academy Cloud Developing & React Frontend)
 * Gerencia a Página Inicial do Hub (retângulos de trilhas), a Barra Superior,
 * o carregamento dinâmico por módulo, suporte a múltiplas trilhas e navegação lateral retrátil.
 */
(function () {
    if (window.__AWS_APP_LOADED__) return;
    window.__AWS_APP_LOADED__ = true;

    function initApp() {
        var hubView = document.getElementById('hub-view');
        var courseView = document.getElementById('course-view');
        var btnBackHub = document.getElementById('btn-back-hub');
        var brandHomeLink = document.getElementById('brand-home-link');
        var topbarCmdPath = document.getElementById('topbar-cmd-path');
        var cardAwsCloud = document.getElementById('card-aws-cloud');
        var cardReact = document.getElementById('card-react');
        var cardEcommerce = document.getElementById('card-ecommerce');

        var sidebarAws = document.getElementById('sidebar-aws');
        var sidebarReact = document.getElementById('sidebar-react');
        var sidebarEcommerce = document.getElementById('sidebar-ecommerce');
        var termPrompt = document.getElementById('term-prompt');

        var contentContainer = document.getElementById('MainContentScroll');
        var moduleContainer = document.getElementById('module-container');
        var moduleBadge = document.getElementById('active-module-badge');
        var currentModuleId = null;

        var TRACKS = {
            aws: {
                name: 'AWS Cloud Developing',
                cmdPrefix: '~/jihad/aws-cloud-dev/',
                termPrompt: 'aws@student:~$ <span>iniciando ambiente modular de resumos... pronto.</span>',
                badgeClass: 'active-module-badge',
                defaultModule: 'modulo-1',
                modules: [
                    'modulo-1', 'modulo-2', 'modulo-3', 'modulo-4', 'modulo-5',
                    'modulo-6', 'modulo-7', 'modulo-8', 'modulo-9', 'modulo-10',
                    'modulo-11', 'modulo-12', 'modulo-13'
                ]
            },
            react: {
                name: 'React Frontend',
                cmdPrefix: '~/jihad/react-dev/',
                termPrompt: 'react@dev:~$ <span>iniciando ambiente Vite/React... pronto.</span>',
                badgeClass: 'active-module-badge badge-react',
                defaultModule: 'react-modulo-1',
                modules: [
                    'react-modulo-1',
                    'react-modulo-2',
                    'react-modulo-3',
                    'react-modulo-4',
                    'react-modulo-5',
                    'react-modulo-6',
                    'react-modulo-7',
                    'react-modulo-8',
                    'react-modulo-9',
                    'react-modulo-10',
                    'react-modulo-11',
                    'react-modulo-12',
                    'react-modulo-13'
                ]
            },
            ecommerce: {
                name: 'E-commerce LAB',
                cmdPrefix: '~/jihad/ecommerce-lab/',
                termPrompt: 'ecommerce@lab:~$ <span>iniciando monorepo Full-Stack (Storefront OSF + Integração API)... pronto.</span>',
                badgeClass: 'active-module-badge badge-ecommerce',
                defaultModule: 'ecommerce-modulo-1',
                modules: [
                    'ecommerce-modulo-1', 'ecommerce-modulo-2', 'ecommerce-modulo-3', 'ecommerce-modulo-4',
                    'ecommerce-modulo-5', 'ecommerce-modulo-6', 'ecommerce-modulo-7', 'ecommerce-modulo-8'
                ]
            }
        };

        function getTrackForModule(moduleId) {
            if (!moduleId) return 'aws';
            if (moduleId.indexOf('ecommerce') === 0) return 'ecommerce';
            if (moduleId.indexOf('react') === 0) return 'react';
            return 'aws';
        }

        /**
         * Garante que TODOS os arrows na lateral esquerda iniciem minimizados.
         */
        function collapseAllSidebarArrows() {
            document.querySelectorAll('.sidebar > ul > li.has-submenu').forEach(function (li) {
                li.classList.remove('expanded');
            });
        }

        collapseAllSidebarArrows();

        /**
         * Alterna para a Página Inicial do Hub Jihad (Retângulos no centro)
         */
        function showHubView(updateUrl) {
            if (hubView) hubView.classList.remove('hidden');
            if (courseView) courseView.classList.add('hidden');
            if (btnBackHub) btnBackHub.classList.remove('visible');
            if (topbarCmdPath) {
                topbarCmdPath.textContent = '~/jihad/hub --select-track';
            }
            document.title = 'Jihad — Hub de Resumos';

            if (updateUrl && window.history && window.history.replaceState) {
                window.history.replaceState(null, '', window.location.pathname);
            }
        }

        /**
         * Alterna para a visualização do curso selecionado (AWS ou React)
         */
        function showCourseView(moduleId, targetAnchor, updateUrl) {
            var trackKey = getTrackForModule(moduleId);
            var trackConfig = TRACKS[trackKey];

            if (hubView) hubView.classList.add('hidden');
            if (courseView) courseView.classList.remove('hidden');
            if (btnBackHub) btnBackHub.classList.add('visible');

            if (sidebarAws) {
                sidebarAws.style.display = (trackKey === 'aws') ? 'flex' : 'none';
            }
            if (sidebarReact) {
                sidebarReact.style.display = (trackKey === 'react') ? 'flex' : 'none';
            }
            if (sidebarEcommerce) {
                sidebarEcommerce.style.display = (trackKey === 'ecommerce') ? 'flex' : 'none';
            }

            if (termPrompt) {
                termPrompt.innerHTML = trackConfig.termPrompt;
            }

            document.title = 'Jihad — ' + trackConfig.name;

            var targetMod = moduleId || trackConfig.defaultModule;
            var targetAnc = targetAnchor || ('#' + targetMod);
            return loadModule(targetMod, targetAnc, updateUrl);
        }

        /**
         * Descobre a qual módulo pertence um determinado hash
         */
        function resolveModuleFromHash(hash) {
            if (!hash) return null;
            var cleanHash = hash.replace(/^#/, '');
            if (!cleanHash || cleanHash === 'hub') return null;
            if (cleanHash === 'aws') return 'modulo-1';
            if (cleanHash === 'react') return 'react-modulo-1';
            if (cleanHash === 'ecommerce') return 'ecommerce-modulo-1';

            if (/^ecommerce-modulo-\d+$/.test(cleanHash)) {
                return cleanHash;
            }
            var matchEcomPrefix = cleanHash.match(/^ecom(\d+)-/);
            if (matchEcomPrefix) {
                return 'ecommerce-modulo-' + matchEcomPrefix[1];
            }
            if (cleanHash.indexOf('ecommerce') === 0) {
                return 'ecommerce-modulo-1';
            }

            if (/^react-modulo-\d+$/.test(cleanHash)) {
                return cleanHash;
            }
            var matchReactPrefix = cleanHash.match(/^react(\d+)-/);
            if (matchReactPrefix) {
                return 'react-modulo-' + matchReactPrefix[1];
            }
            if (cleanHash.indexOf('react') === 0) {
                return 'react-modulo-1';
            }

            if (/^modulo-\d+$/.test(cleanHash)) {
                return cleanHash;
            }

            var matchPrefix = cleanHash.match(/^mod(\d+)-/);
            if (matchPrefix) {
                return 'modulo-' + matchPrefix[1];
            }

            var subLink = document.querySelector('.sidebar .sub-menu a[href="#' + cleanHash + '"]');
            if (subLink) {
                var parentLi = subLink.closest('li[data-module]');
                if (parentLi) {
                    return parentLi.getAttribute('data-module');
                }
            }

            return null;
        }

        /**
         * Extrai o HTML e título do módulo a partir de window.MODULES_DATA
         */
        function getModuleEntry(moduleId) {
            if (!window.MODULES_DATA || !window.MODULES_DATA[moduleId]) return null;
            var entry = window.MODULES_DATA[moduleId];
            if (typeof entry === 'string') {
                return { title: moduleId, file: 'modules/' + moduleId + '.html', html: entry };
            }
            return entry;
        }

        /**
         * Busca o HTML do módulo (via fetch quando em servidor HTTP, ou via MODULES_DATA em file://)
         */
        function fetchModuleHtml(moduleId) {
            var modInfo = getModuleEntry(moduleId);
            var filePath;
            if (modInfo && modInfo.file) {
                filePath = modInfo.file;
            } else if (moduleId.indexOf('ecommerce-modulo-') === 0) {
                var eNum = moduleId.replace('ecommerce-modulo-', '');
                if (eNum.length === 1) eNum = '0' + eNum;
                filePath = 'modules/ecommerce-modulo-' + eNum + '.html';
            } else if (moduleId.indexOf('react-modulo-') === 0) {
                var rNum = moduleId.replace('react-modulo-', '');
                if (rNum.length === 1) rNum = '0' + rNum;
                filePath = 'modules/react-modulo-' + rNum + '.html';
            } else {
                var numStr = moduleId.replace('modulo-', '');
                if (numStr.length === 1) numStr = '0' + numStr;
                filePath = 'modules/modulo-' + numStr + '.html';
            }

            if (window.location.protocol === 'file:' && modInfo && modInfo.html) {
                return Promise.resolve(modInfo.html);
            }

            return fetch(filePath)
                .then(function (response) {
                    if (!response.ok) throw new Error('HTTP ' + response.status);
                    return response.text();
                })
                .catch(function () {
                    if (modInfo && modInfo.html) {
                        return modInfo.html;
                    }
                    return '<section><h1>Erro ao carregar módulo</h1><p>Não foi possível carregar o arquivo ' + filePath + '.</p></section>';
                });
        }

        /**
         * Constrói os botões de navegação (Módulo Anterior / Próximo Módulo) no rodapé
         */
        function buildFooterNavigation(moduleId) {
            var trackKey = getTrackForModule(moduleId);
            var moduleList = TRACKS[trackKey].modules;
            var idx = moduleList.indexOf(moduleId);
            if (idx === -1) return '';

            var prevId = idx > 0 ? moduleList[idx - 1] : null;
            var nextId = idx < moduleList.length - 1 ? moduleList[idx + 1] : null;

            var prevEntry = prevId ? getModuleEntry(prevId) : null;
            var nextEntry = nextId ? getModuleEntry(nextId) : null;

            var html = '<div class="module-nav-footer">';

            if (prevId && prevEntry) {
                html += '<a href="#' + prevId + '" class="module-nav-btn prev" data-nav-module="' + prevId + '">' +
                    '<span class="nav-label">&larr; Módulo Anterior</span>' +
                    '<span class="nav-title">' + prevEntry.title + '</span>' +
                    '</a>';
            } else {
                html += '<div></div>';
            }

            if (nextId && nextEntry) {
                html += '<a href="#' + nextId + '" class="module-nav-btn next" data-nav-module="' + nextId + '">' +
                    '<span class="nav-label">Próximo Módulo &rarr;</span>' +
                    '<span class="nav-title">' + nextEntry.title + '</span>' +
                    '</a>';
            }

            html += '</div>';
            return html;
        }

        /**
         * Atualiza o estado visual de destaque na barra lateral e no breadcrumb da Top Bar
         */
        function updateSidebarHighlight(moduleId, activeAnchor) {
            var trackKey = getTrackForModule(moduleId);
            var trackConfig = TRACKS[trackKey];

            if (sidebarAws) {
                sidebarAws.style.display = (trackKey === 'aws') ? 'flex' : 'none';
            }
            if (sidebarReact) {
                sidebarReact.style.display = (trackKey === 'react') ? 'flex' : 'none';
            }
            if (sidebarEcommerce) {
                sidebarEcommerce.style.display = (trackKey === 'ecommerce') ? 'flex' : 'none';
            }

            document.querySelectorAll('.sidebar > ul > li').forEach(function (li) {
                if (li.getAttribute('data-module') === moduleId) {
                    li.classList.add('active-module');
                } else {
                    li.classList.remove('active-module');
                }
            });

            document.querySelectorAll('.sidebar .sub-menu a').forEach(function (a) {
                if (activeAnchor && a.getAttribute('href') === activeAnchor) {
                    a.classList.add('active');
                } else {
                    a.classList.remove('active');
                }
            });

            var entry = getModuleEntry(moduleId);
            if (moduleBadge && entry && entry.title) {
                moduleBadge.textContent = entry.title;
                moduleBadge.className = trackConfig.badgeClass;
            }
            if (topbarCmdPath && entry && entry.title) {
                topbarCmdPath.textContent = trackConfig.cmdPrefix + moduleId;
            }
            if (termPrompt) {
                termPrompt.innerHTML = trackConfig.termPrompt;
            }
        }

        /**
         * Rola até uma sub-seção específica ou para o topo do módulo
         */
        function scrollToTarget(targetAnchor) {
            if (!targetAnchor || targetAnchor === '#' + currentModuleId) {
                if (contentContainer) {
                    contentContainer.scrollTo({ top: 0, behavior: 'smooth' });
                }
                return;
            }

            var targetEl = document.querySelector(targetAnchor);
            if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }

        /**
         * Resolve imagens caso o navegador esteja rodando em sandbox XDG Portal (/run/user/1000/doc/...)
         */
        function resolvePortalImages(container) {
            if (!window.PORTAL_IMG_FALLBACK) return;
            var isPortal = window.location.pathname.indexOf('/run/user/') !== -1 || window.location.protocol === 'file:';
            if (!isPortal) return;

            container.querySelectorAll('img').forEach(function (img) {
                var rawSrc = img.getAttribute('src');
                if (rawSrc && window.PORTAL_IMG_FALLBACK[rawSrc]) {
                    if (window.location.pathname.indexOf('/run/user/') !== -1) {
                        img.src = window.PORTAL_IMG_FALLBACK[rawSrc];
                    } else {
                        img.addEventListener('error', function onImgErr() {
                            img.removeEventListener('error', onImgErr);
                            img.src = window.PORTAL_IMG_FALLBACK[rawSrc];
                        });
                    }
                }
            });
        }

        /**
         * ====================================================================
         * VS Code Dark+ Syntax Highlighter & Code Block Enhancer (Offline)
         * Transforma todos os <pre><code> em blocos estilo VS Code com:
         * - Barra de aba superior (arquivo/linguagem + botão Copiar)
         * - Números de linha não-selecionáveis (gutter)
         * - Syntax highlighting fiel à paleta VS Code Dark+ (single-pass)
         * ====================================================================
         */
        var LANG_LABELS = {
            js: 'JavaScript',
            jsx: 'JSX',
            ts: 'TypeScript',
            tsx: 'TSX',
            python: 'Python',
            css: 'CSS',
            html: 'HTML',
            json: 'JSON',
            yaml: 'YAML',
            bash: 'Bash',
            sql: 'SQL',
            text: 'Text'
        };

        function escapeHtml(str) {
            return str
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }

        function normalizeLang(raw) {
            if (!raw) return null;
            var l = raw.toLowerCase();
            if (l === 'javascript' || l === 'js') return 'js';
            if (l === 'jsx') return 'jsx';
            if (l === 'typescript' || l === 'ts') return 'ts';
            if (l === 'tsx') return 'tsx';
            if (l === 'python' || l === 'py') return 'python';
            if (l === 'css' || l === 'scss' || l === 'less') return 'css';
            if (l === 'html' || l === 'xml' || l === 'svg') return 'html';
            if (l === 'json' || l === 'jsonc') return 'json';
            if (l === 'yaml' || l === 'yml') return 'yaml';
            if (l === 'bash' || l === 'sh' || l === 'shell' || l === 'zsh' || l === 'env' || l === 'cli') return 'bash';
            if (l === 'sql' || l === 'psql' || l === 'postgresql') return 'sql';
            if (l === 'text' || l === 'plaintext' || l === 'txt') return 'text';
            return null;
        }

        function extractFileName(rawCode) {
            var firstLine = (rawCode.split('\n')[0] || '').trim();
            if (!/^(\/\/|\/\*|#|<!--|--)/.test(firstLine)) return null;
            var match = firstLine.match(/([a-zA-Z0-9_./@-]+\.(?:jsx|tsx|js|ts|py|css|html|json|ya?ml|sql|sh|rules|env(?:\.[a-z]+)?|toml|ini|cfg|md)|\.env(?:\.[a-z]+)?|Dockerfile|Makefile)/);
            if (!match) return null;
            return match[1].replace(/^[\d.]+\s*/, '');
        }

        function langFromFileName(fileName) {
            if (!fileName) return null;
            if (/\.tsx$/i.test(fileName)) return 'tsx';
            if (/\.jsx$/i.test(fileName)) return 'jsx';
            if (/\.ts$/i.test(fileName)) return 'ts';
            if (/\.(?:js|mjs|cjs|rules)$/i.test(fileName)) return 'js';
            if (/\.py$/i.test(fileName)) return 'python';
            if (/\.css$/i.test(fileName)) return 'css';
            if (/\.html?$/i.test(fileName)) return 'html';
            if (/\.json$/i.test(fileName)) return 'json';
            if (/\.ya?ml$/i.test(fileName)) return 'yaml';
            if (/\.sql$/i.test(fileName)) return 'sql';
            if (/\.(?:sh|bash|zsh)$|^\.env|Dockerfile|Makefile/i.test(fileName)) return 'bash';
            return null;
        }

        function detectLanguage(codeEl, rawCode, fileName) {
            var classMatch = (codeEl.className || '').match(/language-([a-z0-9_-]+)/i);
            if (classMatch) {
                var explicit = normalizeLang(classMatch[1]);
                if (explicit) return explicit;
            }

            var byFile = langFromFileName(fileName);
            if (byFile) return byFile;

            var trimmed = rawCode.trim();
            if (!trimmed) return 'text';

            // Diagramas ASCII e árvores de diretório
            if (/[┌┐└┘├┤│─═╔╗╚╝]/.test(trimmed) || /(?:├──|└──)/.test(trimmed)) {
                return 'text';
            }

            // JSON puro
            if ((trimmed[0] === '{' || trimmed[0] === '[' || /^"[a-zA-Z0-9_-]+"\s*:\s*[\[{"]/.test(trimmed)) &&
                /"[^"]+"\s*:/.test(trimmed) &&
                !/\b(const|let|var|function|import|def|class)\b/.test(trimmed)) {
                return 'json';
            }

            // SQL
            if (/^\s*(?:--\s.*\n)*\s*(?:SELECT|CREATE\s+(?:TABLE|INDEX|VIEW|OR)|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|ALTER\s+TABLE|EXPLAIN\s+ANALYZE|BEGIN\b)/i.test(trimmed)) {
                return 'sql';
            }

            // HTML puro
            if (/^\s*(?:<!DOCTYPE|<html|<head|<body|<nav|<header|<section|<div|<form|<ul|<table|<span)/i.test(trimmed) &&
                !/\b(const|let|var|function|import|export|useState|useEffect)\b/.test(trimmed) &&
                !/=>/.test(trimmed)) {
                return 'html';
            }

            // Python
            if (/(?:^\s*def\s+\w+\s*\(|^\s*async\s+def\s+\w+|^\s*from\s+[\w.]+\s+import\s+|^\s*class\s+\w+(?:\([^)]*\))?:\s*$|@[a-z_][\w.]*(?:\(|$)|\bNone\b|\bTrue\b|\bFalse\b|\bself\.)/m.test(trimmed) &&
                !/\b(const|let|function)\b/.test(trimmed)) {
                return 'python';
            }

            // CSS
            if (/^\s*(?:\/\*[\s\S]*?\*\/\s*)*(?:[.#@a-zA-Z*][^{};()=]*)\{\s*[\r\n]+\s*[a-z-]+\s*:/m.test(trimmed) &&
                !/\b(const|let|function|import|return|def|class)\b/.test(trimmed)) {
                return 'css';
            }

            // YAML
            if (/^(?:[a-zA-Z_][\w-]*:\s*(?:[^\n]*)\n){2,}/m.test(trimmed) &&
                !/[;{}]/.test(trimmed) &&
                !/\b(const|let|function|def|import)\b/.test(trimmed)) {
                return 'yaml';
            }

            // Bash / Env / CLI
            if (/^(?:\s*#.*\n)*\s*(?:[$#]\s+)?(?:npm|npx|yarn|pnpm|cd|mkdir|git|python3?|pip|uv|poetry|pytest|docker|docker-compose|celery|uvicorn|gunicorn|aws|curl|sudo|export|chmod|cp|mv|rm|cat|echo|VITE_[A-Z0-9_]+=)/m.test(trimmed)) {
                return 'bash';
            }

            // TypeScript / TSX
            if (/\b(?:interface|type)\s+[A-Z]\w*|\buseState<|:\s*(?:string|number|boolean|React\.|ChangeEvent|FormEvent|MouseEvent|ReactNode)\b/.test(trimmed)) {
                return /<[A-Za-z][A-Za-z0-9._-]*[\s/>]/.test(trimmed) ? 'tsx' : 'ts';
            }

            // JavaScript / JSX
            if (/\b(import|export|const|let|var|function|return|useState|useEffect|useRef|useContext|useReducer|console\.log|fetch\()\b|=>/.test(trimmed)) {
                return /<[A-Za-z][A-Za-z0-9._-]*[\s/>]/.test(trimmed) ? 'jsx' : 'js';
            }

            return 'text';
        }

        function highlightJsTs(code, isJsx) {
            var JS_CONTROL = /^(?:import|export|from|default|return|if|else|switch|case|break|continue|for|while|do|try|catch|finally|throw|await|yield|as|in|of)$/;
            var JS_KEYWORD = /^(?:const|let|var|function|class|extends|implements|interface|type|enum|new|async|typeof|instanceof|void|delete|readonly|public|private|protected|static|true|false|null|undefined|this|super|NaN|Infinity|require|module)$/;
            var JS_BUILTINS = /^(?:Promise|URL|Error|FormData|Set|Map|WeakMap|Date|Number|String|Boolean|Array|Object|JSON|Math|Intl|RegExp|URLSearchParams|AbortController|Symbol|BigInt|Response|Request|Headers|React|ReactNode|ChangeEvent|FormEvent|MouseEvent|KeyboardEvent|HTMLInputElement|HTMLFormElement|HTMLDivElement|HTMLButtonElement)$/;

            var pattern = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|(`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(<\/)([A-Za-z][A-Za-z0-9._-]*)(\s*>)|(<)([A-Za-z][A-Za-z0-9._-]*)(?=[\s/>])|(\/>|<>|<\/>)|(\.[a-zA-Z_$][\w$]*)(\s*\()?|(\b[a-zA-Z_$][\w$-]*)(?=\s*=[^=]|\s*:(?!:))|(\b[a-zA-Z_$][\w$]*)(\s*\()|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_$][\w$]*\b)/g;

            var out = '';
            var lastIdx = 0;
            var m;

            while ((m = pattern.exec(code)) !== null) {
                if (m.index > lastIdx) {
                    out += escapeHtml(code.slice(lastIdx, m.index));
                }

                if (m[1]) {
                    out += '<span class="tok-comment">' + escapeHtml(m[1]) + '</span>';
                } else if (m[2]) {
                    out += '<span class="tok-string">' + escapeHtml(m[2]) + '</span>';
                } else if (m[3] && m[4]) {
                    var closeCls = /^[A-Z]/.test(m[4]) ? 'tok-component' : 'tok-tag';
                    out += '<span class="tok-punct">&lt;/</span><span class="' + closeCls + '">' + escapeHtml(m[4]) + '</span><span class="tok-punct">' + escapeHtml(m[5]) + '</span>';
                } else if (m[6] && m[7] && (isJsx || /^[A-Z]/.test(m[7]))) {
                    var openCls = /^[A-Z]/.test(m[7]) ? 'tok-component' : 'tok-tag';
                    out += '<span class="tok-punct">&lt;</span><span class="' + openCls + '">' + escapeHtml(m[7]) + '</span>';
                } else if (m[6] && m[7]) {
                    out += escapeHtml(m[6] + m[7]);
                } else if (m[8]) {
                    out += '<span class="tok-punct">' + escapeHtml(m[8]) + '</span>';
                } else if (m[9]) {
                    var propName = m[9].slice(1);
                    if (m[10]) {
                        out += '.<span class="tok-function">' + escapeHtml(propName) + '</span>' + escapeHtml(m[10]);
                    } else {
                        out += '.<span class="tok-attr">' + escapeHtml(propName) + '</span>';
                    }
                } else if (m[11]) {
                    if (JS_CONTROL.test(m[11])) {
                        out += '<span class="tok-control">' + escapeHtml(m[11]) + '</span>';
                    } else if (JS_KEYWORD.test(m[11])) {
                        out += '<span class="tok-keyword">' + escapeHtml(m[11]) + '</span>';
                    } else {
                        out += '<span class="tok-attr">' + escapeHtml(m[11]) + '</span>';
                    }
                } else if (m[12]) {
                    var fnName = m[12];
                    var fnCls = JS_CONTROL.test(fnName) ? 'tok-control'
                        : JS_KEYWORD.test(fnName) ? 'tok-keyword'
                        : JS_BUILTINS.test(fnName) ? 'tok-type'
                        : 'tok-function';
                    out += '<span class="' + fnCls + '">' + escapeHtml(fnName) + '</span>' + escapeHtml(m[13]);
                } else if (m[14]) {
                    out += '<span class="tok-number">' + escapeHtml(m[14]) + '</span>';
                } else if (m[15]) {
                    var word = m[15];
                    if (JS_CONTROL.test(word)) {
                        out += '<span class="tok-control">' + escapeHtml(word) + '</span>';
                    } else if (JS_KEYWORD.test(word)) {
                        out += '<span class="tok-keyword">' + escapeHtml(word) + '</span>';
                    } else if (/^[A-Z][A-Z0-9_]{2,}$/.test(word)) {
                        out += '<span class="tok-var">' + escapeHtml(word) + '</span>';
                    } else if (JS_BUILTINS.test(word) || /^[A-Z][a-zA-Z0-9_]*$/.test(word)) {
                        out += '<span class="tok-type">' + escapeHtml(word) + '</span>';
                    } else {
                        out += escapeHtml(word);
                    }
                }

                lastIdx = pattern.lastIndex;
            }

            if (lastIdx < code.length) {
                out += escapeHtml(code.slice(lastIdx));
            }
            return out;
        }

        function highlightPython(code) {
            var PY_CONTROL = /^(?:import|from|as|return|if|elif|else|for|while|break|continue|try|except|finally|raise|with|yield|pass|await|assert|del|match|case)$/;
            var PY_KEYWORD = /^(?:def|class|lambda|async|True|False|None|and|or|not|in|is|global|nonlocal|self|cls)$/;
            var PY_TYPES = /^(?:str|int|float|bool|dict|list|tuple|set|frozenset|bytes|object|type|Optional|List|Dict|Tuple|Set|Any|Union|Callable|Sequence|Iterable|Decimal|UUID|datetime|date|timedelta)$/;

            var pattern = /("""[\s\S]*?"""|'''[\s\S]*?''')|(#[^\n]*)|([fFrRbBuU]{0,2}"(?:\\.|[^"\\])*"|[fFrRbBuU]{0,2}'(?:\\.|[^'\\])*')|(@[A-Za-z_][\w.]*)|(\b[a-zA-Z_]\w*)(\s*\()|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_]\w*\b)/g;

            var out = '';
            var lastIdx = 0;
            var m;

            while ((m = pattern.exec(code)) !== null) {
                if (m.index > lastIdx) {
                    out += escapeHtml(code.slice(lastIdx, m.index));
                }

                if (m[1]) {
                    out += '<span class="tok-string">' + escapeHtml(m[1]) + '</span>';
                } else if (m[2]) {
                    out += '<span class="tok-comment">' + escapeHtml(m[2]) + '</span>';
                } else if (m[3]) {
                    out += '<span class="tok-string">' + escapeHtml(m[3]) + '</span>';
                } else if (m[4]) {
                    out += '<span class="tok-function">' + escapeHtml(m[4]) + '</span>';
                } else if (m[5]) {
                    var fn = m[5];
                    var cls = PY_CONTROL.test(fn) ? 'tok-control'
                        : PY_KEYWORD.test(fn) ? 'tok-keyword'
                        : (PY_TYPES.test(fn) || /^[A-Z]/.test(fn)) ? 'tok-type'
                        : 'tok-function';
                    out += '<span class="' + cls + '">' + escapeHtml(fn) + '</span>' + escapeHtml(m[6]);
                } else if (m[7]) {
                    out += '<span class="tok-number">' + escapeHtml(m[7]) + '</span>';
                } else if (m[8]) {
                    var w = m[8];
                    if (PY_CONTROL.test(w)) {
                        out += '<span class="tok-control">' + escapeHtml(w) + '</span>';
                    } else if (PY_KEYWORD.test(w)) {
                        out += '<span class="tok-keyword">' + escapeHtml(w) + '</span>';
                    } else if (/^[A-Z][A-Z0-9_]{2,}$/.test(w)) {
                        out += '<span class="tok-var">' + escapeHtml(w) + '</span>';
                    } else if (PY_TYPES.test(w) || /^[A-Z][a-zA-Z0-9_]*$/.test(w)) {
                        out += '<span class="tok-type">' + escapeHtml(w) + '</span>';
                    } else {
                        out += escapeHtml(w);
                    }
                }

                lastIdx = pattern.lastIndex;
            }

            if (lastIdx < code.length) {
                out += escapeHtml(code.slice(lastIdx));
            }
            return out;
        }

        function highlightCss(code) {
            var pattern = /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(@[a-z-]+)|([{}])|([a-zA-Z-]+)(\s*:)|(#[0-9a-fA-F]{3,8}\b)|(\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%|s|ms|deg|fr)?\b)|([a-zA-Z-]+)(?=\s*\()/g;
            var out = '';
            var lastIdx = 0;
            var depth = 0;
            var m;

            while ((m = pattern.exec(code)) !== null) {
                if (m.index > lastIdx) {
                    var between = code.slice(lastIdx, m.index);
                    if (depth === 0 && between.trim() !== '') {
                        out += '<span class="tok-selector">' + escapeHtml(between) + '</span>';
                    } else {
                        out += escapeHtml(between);
                    }
                }

                if (m[1]) {
                    out += '<span class="tok-comment">' + escapeHtml(m[1]) + '</span>';
                } else if (m[2]) {
                    out += '<span class="tok-string">' + escapeHtml(m[2]) + '</span>';
                } else if (m[3]) {
                    out += '<span class="tok-control">' + escapeHtml(m[3]) + '</span>';
                } else if (m[4]) {
                    if (m[4] === '{') depth += 1;
                    else depth = Math.max(0, depth - 1);
                    out += '<span class="tok-punct">' + escapeHtml(m[4]) + '</span>';
                } else if (m[5] && depth > 0) {
                    out += '<span class="tok-attr">' + escapeHtml(m[5]) + '</span>' + escapeHtml(m[6]);
                } else if (m[5]) {
                    out += '<span class="tok-selector">' + escapeHtml(m[5] + m[6]) + '</span>';
                } else if (m[7]) {
                    out += '<span class="tok-string">' + escapeHtml(m[7]) + '</span>';
                } else if (m[8]) {
                    out += '<span class="tok-number">' + escapeHtml(m[8]) + '</span>';
                } else if (m[9]) {
                    out += '<span class="tok-function">' + escapeHtml(m[9]) + '</span>';
                }

                lastIdx = pattern.lastIndex;
            }

            if (lastIdx < code.length) {
                out += escapeHtml(code.slice(lastIdx));
            }
            return out;
        }

        function highlightHtml(code) {
            var pattern = /(<!--[\s\S]*?-->)|(<\/?)([a-zA-Z0-9-]+)([\s\S]*?)(\/?>)/g;
            var attrPattern = /(\s+)([a-zA-Z0-9_:@-]+)(=)("[^"]*"|'[^']*')|(\s+)([a-zA-Z0-9_:@-]+)/g;
            var out = '';
            var lastIdx = 0;
            var m;

            while ((m = pattern.exec(code)) !== null) {
                if (m.index > lastIdx) {
                    out += escapeHtml(code.slice(lastIdx, m.index));
                }

                if (m[1]) {
                    out += '<span class="tok-comment">' + escapeHtml(m[1]) + '</span>';
                } else {
                    var attrsHtml = '';
                    var attrsRaw = m[4] || '';
                    var aLast = 0;
                    var am;
                    attrPattern.lastIndex = 0;
                    while ((am = attrPattern.exec(attrsRaw)) !== null) {
                        if (am.index > aLast) {
                            attrsHtml += escapeHtml(attrsRaw.slice(aLast, am.index));
                        }
                        if (am[2]) {
                            attrsHtml += escapeHtml(am[1]) +
                                '<span class="tok-attr">' + escapeHtml(am[2]) + '</span>' +
                                '<span class="tok-punct">=</span>' +
                                '<span class="tok-string">' + escapeHtml(am[4]) + '</span>';
                        } else if (am[6]) {
                            attrsHtml += escapeHtml(am[5]) + '<span class="tok-attr">' + escapeHtml(am[6]) + '</span>';
                        }
                        aLast = attrPattern.lastIndex;
                    }
                    if (aLast < attrsRaw.length) {
                        attrsHtml += escapeHtml(attrsRaw.slice(aLast));
                    }

                    out += '<span class="tok-punct">' + escapeHtml(m[2]) + '</span>' +
                        '<span class="tok-tag">' + escapeHtml(m[3]) + '</span>' +
                        attrsHtml +
                        '<span class="tok-punct">' + escapeHtml(m[5]) + '</span>';
                }

                lastIdx = pattern.lastIndex;
            }

            if (lastIdx < code.length) {
                out += escapeHtml(code.slice(lastIdx));
            }
            return out;
        }

        function highlightJson(code) {
            var pattern = /(\/\/[^\n]*)|("(?:\\.|[^"\\])*")(\s*:)|("(?:\\.|[^"\\])*")|(\b(?:true|false|null)\b)|(-?\b\d+(?:\.\d+)?\b)/g;
            var out = '';
            var lastIdx = 0;
            var m;

            while ((m = pattern.exec(code)) !== null) {
                if (m.index > lastIdx) out += escapeHtml(code.slice(lastIdx, m.index));
                if (m[1]) {
                    out += '<span class="tok-comment">' + escapeHtml(m[1]) + '</span>';
                } else if (m[2]) {
                    out += '<span class="tok-attr">' + escapeHtml(m[2]) + '</span>' + escapeHtml(m[3]);
                } else if (m[4]) {
                    out += '<span class="tok-string">' + escapeHtml(m[4]) + '</span>';
                } else if (m[5]) {
                    out += '<span class="tok-keyword">' + escapeHtml(m[5]) + '</span>';
                } else if (m[6]) {
                    out += '<span class="tok-number">' + escapeHtml(m[6]) + '</span>';
                }
                lastIdx = pattern.lastIndex;
            }

            if (lastIdx < code.length) out += escapeHtml(code.slice(lastIdx));
            return out;
        }

        function highlightYaml(code) {
            return code.split('\n').map(function (line) {
                if (/^\s*#/.test(line)) {
                    return '<span class="tok-comment">' + escapeHtml(line) + '</span>';
                }
                var kv = line.match(/^(\s*(?:-\s+)?)([a-zA-Z0-9_.-]+)(:)(.*)$/);
                if (kv) {
                    var val = kv[4];
                    var valPat = /(#[^\n]*)|(\$\{\{[^}]*\}\})|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b(?:true|false|null)\b)|(\b\d+(?:\.\d+)?\b)/g;
                    var vOut = '';
                    var vLast = 0;
                    var vm;
                    while ((vm = valPat.exec(val)) !== null) {
                        if (vm.index > vLast) vOut += escapeHtml(val.slice(vLast, vm.index));
                        if (vm[1]) vOut += '<span class="tok-comment">' + escapeHtml(vm[1]) + '</span>';
                        else if (vm[2]) vOut += '<span class="tok-var">' + escapeHtml(vm[2]) + '</span>';
                        else if (vm[3]) vOut += '<span class="tok-string">' + escapeHtml(vm[3]) + '</span>';
                        else if (vm[4]) vOut += '<span class="tok-keyword">' + escapeHtml(vm[4]) + '</span>';
                        else if (vm[5]) vOut += '<span class="tok-number">' + escapeHtml(vm[5]) + '</span>';
                        vLast = valPat.lastIndex;
                    }
                    if (vLast < val.length) vOut += escapeHtml(val.slice(vLast));
                    return escapeHtml(kv[1]) +
                        '<span class="tok-attr">' + escapeHtml(kv[2]) + '</span>' +
                        '<span class="tok-punct">:</span>' +
                        vOut;
                }
                return escapeHtml(line);
            }).join('\n');
        }

        function highlightBash(code) {
            return code.split('\n').map(function (line) {
                if (/^\s*#/.test(line)) {
                    return '<span class="tok-comment">' + escapeHtml(line) + '</span>';
                }
                var envMatch = line.match(/^(\s*)([A-Z][A-Z0-9_]*)(=)(.*)$/);
                if (envMatch) {
                    return escapeHtml(envMatch[1]) +
                        '<span class="tok-var">' + escapeHtml(envMatch[2]) + '</span>' +
                        '<span class="tok-punct">=</span>' +
                        '<span class="tok-string">' + escapeHtml(envMatch[4]) + '</span>';
                }
                var pattern = /(\s#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\$\{?[A-Za-z_]\w*\}?)|(\s--?[a-zA-Z0-9-]+)|(^[\s]*(?:\$\s+)?[a-zA-Z0-9_./-]+)/g;
                var out = '';
                var lastIdx = 0;
                var m;
                while ((m = pattern.exec(line)) !== null) {
                    if (m.index > lastIdx) out += escapeHtml(line.slice(lastIdx, m.index));
                    if (m[1]) {
                        out += '<span class="tok-comment">' + escapeHtml(m[1]) + '</span>';
                    } else if (m[2]) {
                        out += '<span class="tok-string">' + escapeHtml(m[2]) + '</span>';
                    } else if (m[3]) {
                        out += '<span class="tok-var">' + escapeHtml(m[3]) + '</span>';
                    } else if (m[4]) {
                        out += '<span class="tok-attr">' + escapeHtml(m[4]) + '</span>';
                    } else if (m[5]) {
                        out += '<span class="tok-cmd">' + escapeHtml(m[5]) + '</span>';
                    }
                    lastIdx = pattern.lastIndex;
                }
                if (lastIdx < line.length) out += escapeHtml(line.slice(lastIdx));
                return out;
            }).join('\n');
        }

        function highlightSql(code) {
            var SQL_KW = /^(?:SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|FULL|CROSS|ON|AS|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|ALTER|DROP|TABLE|INDEX|VIEW|PRIMARY|KEY|FOREIGN|REFERENCES|NOT|NULL|DEFAULT|UNIQUE|CHECK|CONSTRAINT|ORDER|BY|GROUP|HAVING|LIMIT|OFFSET|AND|OR|IN|IS|EXISTS|EXPLAIN|ANALYZE|BEGIN|COMMIT|ROLLBACK|FOR|SKIP|LOCKED|CONCURRENTLY|USING|GIN|BTREE|DESC|ASC|DISTINCT|CASE|WHEN|THEN|ELSE|END|RETURNING|WITH|UNION|ALL|TRUE|FALSE)$/i;
            var pattern = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:''|[^'])*')|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_]\w*\b)/g;
            var out = '';
            var lastIdx = 0;
            var m;

            while ((m = pattern.exec(code)) !== null) {
                if (m.index > lastIdx) out += escapeHtml(code.slice(lastIdx, m.index));
                if (m[1]) {
                    out += '<span class="tok-comment">' + escapeHtml(m[1]) + '</span>';
                } else if (m[2]) {
                    out += '<span class="tok-string">' + escapeHtml(m[2]) + '</span>';
                } else if (m[3]) {
                    out += '<span class="tok-number">' + escapeHtml(m[3]) + '</span>';
                } else if (m[4]) {
                    if (SQL_KW.test(m[4])) {
                        out += '<span class="tok-keyword">' + escapeHtml(m[4]) + '</span>';
                    } else {
                        out += escapeHtml(m[4]);
                    }
                }
                lastIdx = pattern.lastIndex;
            }

            if (lastIdx < code.length) out += escapeHtml(code.slice(lastIdx));
            return out;
        }

        function highlightText(code) {
            var pattern = /(\s+#[^\n]*|\s+\/\/[^\n]*)|([┌┐└┘├┤┬┴┼│─═║╔╗╚╝◄►▼▲→←↔]+)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g;
            var out = '';
            var lastIdx = 0;
            var m;

            while ((m = pattern.exec(code)) !== null) {
                if (m.index > lastIdx) out += escapeHtml(code.slice(lastIdx, m.index));
                if (m[1]) {
                    out += '<span class="tok-comment">' + escapeHtml(m[1]) + '</span>';
                } else if (m[2]) {
                    out += '<span class="tok-box">' + escapeHtml(m[2]) + '</span>';
                } else if (m[3]) {
                    out += '<span class="tok-string">' + escapeHtml(m[3]) + '</span>';
                }
                lastIdx = pattern.lastIndex;
            }

            if (lastIdx < code.length) out += escapeHtml(code.slice(lastIdx));
            return out;
        }

        function highlightCode(rawCode, lang) {
            if (lang === 'jsx' || lang === 'tsx') return highlightJsTs(rawCode, true);
            if (lang === 'js' || lang === 'ts') return highlightJsTs(rawCode, false);
            if (lang === 'python') return highlightPython(rawCode);
            if (lang === 'css') return highlightCss(rawCode);
            if (lang === 'html') return highlightHtml(rawCode);
            if (lang === 'json') return highlightJson(rawCode);
            if (lang === 'yaml') return highlightYaml(rawCode);
            if (lang === 'bash') return highlightBash(rawCode);
            if (lang === 'sql') return highlightSql(rawCode);
            return highlightText(rawCode);
        }

        function copyTextToClipboard(text) {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                return navigator.clipboard.writeText(text).catch(function () {
                    return fallbackCopyText(text);
                });
            }
            return fallbackCopyText(text);
        }

        function fallbackCopyText(text) {
            return new Promise(function (resolve) {
                var ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                try { document.execCommand('copy'); } catch (e) {}
                document.body.removeChild(ta);
                resolve();
            });
        }

        function enhanceCodeBlocks(container) {
            if (!container) return;
            var pres = container.querySelectorAll('pre');
            pres.forEach(function (pre) {
                if (pre.closest('.vscode-block')) return;
                var codeEl = pre.querySelector('code');
                if (!codeEl) return;

                var rawCode = codeEl.textContent.replace(/\r\n/g, '\n').replace(/\n$/, '');
                var fileName = extractFileName(rawCode);
                var lang = detectLanguage(codeEl, rawCode, fileName);
                var langLabel = LANG_LABELS[lang] || lang.toUpperCase();
                var tabTitle = fileName || langLabel;

                codeEl.innerHTML = highlightCode(rawCode, lang);

                var lines = rawCode.split('\n');
                var isAsciiDiagram = /[┌┐└┘├┤│─═╔╗╚╝]/.test(rawCode) || pre.classList.contains('code-diagram');
                var showGutter = lines.length >= 2 && !isAsciiDiagram;

                var wrapper = document.createElement('div');
                wrapper.className = 'vscode-block';
                wrapper.setAttribute('data-lang', lang);

                var header = document.createElement('div');
                header.className = 'vscode-header';

                var headerLeft = document.createElement('div');
                headerLeft.className = 'vscode-header-left';
                headerLeft.innerHTML =
                    '<span class="vscode-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
                    '<span class="vscode-tab" title="' + escapeHtml(tabTitle) + '">' +
                        '<span class="vscode-tab-dot"></span>' +
                        '<span>' + escapeHtml(tabTitle) + '</span>' +
                    '</span>';

                var headerRight = document.createElement('div');
                headerRight.className = 'vscode-header-right';

                if (fileName) {
                    var badge = document.createElement('span');
                    badge.className = 'vscode-lang-badge';
                    badge.textContent = langLabel;
                    headerRight.appendChild(badge);
                }

                var copyBtn = document.createElement('button');
                copyBtn.type = 'button';
                copyBtn.className = 'vscode-copy-btn';
                copyBtn.setAttribute('aria-label', 'Copiar código');
                var copyIconSvg = '<svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>';
                var checkIconSvg = '<svg viewBox="0 0 24 24" width="13" height="13" stroke="currentColor" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
                copyBtn.innerHTML = copyIconSvg + '<span>Copiar</span>';

                copyBtn.addEventListener('click', function () {
                    copyTextToClipboard(rawCode).then(function () {
                        copyBtn.classList.add('copied');
                        copyBtn.innerHTML = checkIconSvg + '<span>Copiado!</span>';
                        setTimeout(function () {
                            copyBtn.classList.remove('copied');
                            copyBtn.innerHTML = copyIconSvg + '<span>Copiar</span>';
                        }, 1800);
                    });
                });

                headerRight.appendChild(copyBtn);
                header.appendChild(headerLeft);
                header.appendChild(headerRight);

                var body = document.createElement('div');
                body.className = 'vscode-body';

                if (showGutter) {
                    var gutter = document.createElement('div');
                    gutter.className = 'vscode-gutter';
                    gutter.setAttribute('aria-hidden', 'true');
                    var gutterHtml = '';
                    for (var i = 1; i <= lines.length; i++) {
                        gutterHtml += '<span>' + i + '</span>';
                    }
                    gutter.innerHTML = gutterHtml;
                    body.appendChild(gutter);
                }

                pre.parentNode.insertBefore(wrapper, pre);
                body.appendChild(pre);
                wrapper.appendChild(header);
                wrapper.appendChild(body);
            });
        }

        /**
         * Carrega e exibe um módulo específico na área principal
         */
        function loadModule(moduleId, targetAnchor, updateUrl) {
            if (currentModuleId === moduleId && moduleContainer.innerHTML.trim() !== '') {
                updateSidebarHighlight(moduleId, targetAnchor);
                scrollToTarget(targetAnchor);
                if (updateUrl && window.history && window.history.replaceState) {
                    window.history.replaceState(null, '', targetAnchor || ('#' + moduleId));
                }
                return Promise.resolve();
            }

            return fetchModuleHtml(moduleId).then(function (html) {
                currentModuleId = moduleId;
                moduleContainer.innerHTML = html + buildFooterNavigation(moduleId);
                resolvePortalImages(moduleContainer);
                enhanceCodeBlocks(moduleContainer);
                updateSidebarHighlight(moduleId, targetAnchor);

                // Eventos dos botões de rodapé (Anterior / Próximo)
                moduleContainer.querySelectorAll('[data-nav-module]').forEach(function (btn) {
                    btn.addEventListener('click', function (e) {
                        e.preventDefault();
                        var targetMod = btn.getAttribute('data-nav-module');
                        loadModule(targetMod, '#' + targetMod, true);
                    });
                });

                if (targetAnchor && targetAnchor !== '#' + moduleId) {
                    setTimeout(function () {
                        scrollToTarget(targetAnchor);
                    }, 40);
                } else if (contentContainer) {
                    contentContainer.scrollTo({ top: 0, behavior: 'instant' });
                }

                if (updateUrl && window.history && window.history.replaceState) {
                    window.history.replaceState(null, '', targetAnchor || ('#' + moduleId));
                }
            });
        }

        /**
         * Eventos do Hub Jihad (Barra Superior + Cards das Trilhas)
         */
        if (cardAwsCloud) {
            cardAwsCloud.addEventListener('click', function (e) {
                e.preventDefault();
                collapseAllSidebarArrows();
                showCourseView('modulo-1', '#modulo-1', true);
            });
        }

        if (cardReact) {
            cardReact.addEventListener('click', function (e) {
                e.preventDefault();
                collapseAllSidebarArrows();
                showCourseView('react-modulo-1', '#react-modulo-1', true);
            });
        }

        if (cardEcommerce) {
            cardEcommerce.addEventListener('click', function (e) {
                e.preventDefault();
                collapseAllSidebarArrows();
                showCourseView('ecommerce-modulo-1', '#ecommerce-modulo-1', true);
            });
        }

        if (btnBackHub) {
            btnBackHub.addEventListener('click', function (e) {
                e.preventDefault();
                showHubView(true);
            });
        }

        if (brandHomeLink) {
            brandHomeLink.addEventListener('click', function (e) {
                e.preventDefault();
                showHubView(true);
            });
        }

        /**
         * Cliques nos módulos com sub-menu (Lateral Esquerda)
         * Os arrows iniciam minimizados e só expandem quando o usuário clica.
         */
        document.querySelectorAll('.sidebar > ul > li.has-submenu').forEach(function (li) {
            var moduleLink = li.querySelector(':scope > a');
            var arrowEl = li.querySelector(':scope > a .module-arrow');
            var moduleId = li.getAttribute('data-module');

            if (!moduleLink || !moduleId) return;

            // Se o usuário clicar especificamente na setinha (arrow), alterna apenas minimizar/maximizar
            if (arrowEl) {
                arrowEl.addEventListener('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    li.classList.toggle('expanded');
                });
            }

            // Clique no título do módulo: maximiza/minimiza as sessões e exibe o módulo na tela
            moduleLink.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();

                var isExpanded = li.classList.contains('expanded');
                var isCurrent = (currentModuleId === moduleId);

                if (!isCurrent) {
                    li.classList.add('expanded');
                    loadModule(moduleId, '#' + moduleId, true);
                } else {
                    if (isExpanded) {
                        li.classList.remove('expanded');
                    } else {
                        li.classList.add('expanded');
                        scrollToTarget('#' + moduleId);
                    }
                }
            });
        });

        /**
         * Cliques nas sub-sessões dentro de um módulo
         */
        document.querySelectorAll('.sidebar .sub-menu a').forEach(function (subLink) {
            subLink.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();

                var href = subLink.getAttribute('href');
                var parentLi = subLink.closest('li[data-module]');
                if (!parentLi || !href) return;

                var moduleId = parentLi.getAttribute('data-module');
                parentLi.classList.add('expanded');

                loadModule(moduleId, href, true);
            });
        });

        /**
         * Cliques nos módulos sem sub-menu
         */
        document.querySelectorAll('.sidebar > ul > li:not(.has-submenu)').forEach(function (li) {
            var link = li.querySelector(':scope > a');
            var moduleId = li.getAttribute('data-module');
            if (!link || !moduleId) return;

            link.addEventListener('click', function (e) {
                e.preventDefault();
                loadModule(moduleId, '#' + moduleId, true);
            });
        });

        /**
         * Inicialização:
         * - Se houver hash de módulo na URL, abre direto a trilha e o módulo correspondente.
         * - Caso contrário, inicia na Página Inicial do Hub Jihad.
         */
        var initialHash = window.location.hash;
        var initialModule = resolveModuleFromHash(initialHash);
        if (initialModule) {
            showCourseView(initialModule, initialHash || ('#' + initialModule), false);
        } else {
            showHubView(false);
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initApp);
    } else {
        initApp();
    }
})();
