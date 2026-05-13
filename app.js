const SyntaxHighlighter = {
    languages: {
        python: {
            keywords: /\b(def|class|return|if|elif|else|for|while|try|except|finally|with|as|import|from|lambda|yield|raise|assert|pass|break|continue|global|nonlocal|del|True|False|None|and|or|not|in|is)\b/g,
            builtins: /\b(print|len|range|str|int|float|list|dict|set|tuple|bool|type|isinstance|abs|max|min|sum|sorted|map|filter|zip|enumerate|any|all|open|input|dir|help|id|hash|repr|str)\b/g,
            strings: /".*?"|'.*?'|('''|""")[\s\S]*?\1/gs,
            comments: /#.*$/gm,
            numbers: /\b\d+\.?\d*([eE][+-]?\d+)?\b/g,
            functions: /\b\w+(?=\s*\()/g
        },
        javascript: {
            keywords: /\b(function|var|let|const|if|else|for|while|do|switch|case|break|continue|return|try|catch|finally|throw|new|delete|typeof|instanceof|class|extends|super|this|import|export|from|default|async|await|yield|true|false|null|undefined)\b/g,
            builtins: /\b(console|Math|Array|Object|String|Number|Boolean|Date|JSON|Promise|Map|Set|RegExp|Error|window|document|setTimeout|setInterval|parseInt|parseFloat|isNaN|isFinite)\b/g,
            strings: /".*?"|'.*?'|`.*?`/gs,
            comments: /\/\/.*$|\/\*[\s\S]*?\*\//gm,
            numbers: /\b\d+\.?\d*([eE][+-]?\d+)?\b/g,
            functions: /\b\w+(?=\s*\()/g
        },
        go: {
            keywords: /\b(func|package|import|var|const|type|struct|interface|map|chan|return|if|else|for|range|switch|case|select|default|break|continue|goto|fallthrough|defer|go|true|false|nil|iota)\b/g,
            builtins: /\b(append|cap|close|complex|copy|delete|imag|len|make|new|panic|print|println|real|recover|string|int|float64|bool|byte|rune|error)\b/g,
            strings: /".*?"|'.*?'|`[^`]*`/g,
            comments: /\/\/.*$|\/\*[\s\S]*?\*\//gm,
            numbers: /\b\d+\.?\d*([eE][+-]?\d+)?\b/g,
            functions: /\b\w+(?=\s*\()/g
        },
        rust: {
            keywords: /\b(fn|let|mut|const|if|else|for|while|loop|match|return|break|continue|struct|enum|impl|trait|type|mod|use|pub|crate|self|Self|where|as|in|dyn|move|unsafe|async|await|true|false|Some|None|Ok|Err)\b/g,
            builtins: /\b(Vec|String|Option|Result|Box|HashMap|HashSet|Rc|Arc|i32|i64|u32|u64|f32|f64|bool|char|str|println|print|format|vec|todo|unimplemented|panic)\b/g,
            strings: /".*?"|'.*?'/gs,
            comments: /\/\/.*$|\/\*[\s\S]*?\*\//gm,
            numbers: /\b\d+\.?\d*([uif](32|64)?)?\b/g,
            functions: /\b\w+(?=\s*\()/g
        },
        sql: {
            keywords: /\b(SELECT|FROM|WHERE|AND|OR|NOT|IN|LIKE|IS|NULL|ORDER|BY|GROUP|HAVING|JOIN|INNER|LEFT|RIGHT|FULL|OUTER|ON|AS|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|ALTER|DROP|PRIMARY|KEY|FOREIGN|REFERENCES|UNIQUE|INDEX|VIEW|LIMIT|OFFSET|DISTINCT|COUNT|SUM|AVG|MIN|MAX|CASE|WHEN|THEN|ELSE|END|UNION|ALL|EXISTS|BETWEEN)\b/gi,
            strings: /".*?"|'.*?'/gs,
            comments: /--.*$|\/\*[\s\S]*?\*\//gm,
            numbers: /\b\d+\.?\d*\b/g,
            functions: /\b\w+(?=\s*\()/g
        },
        shell: {
            keywords: /\b(if|then|else|elif|fi|for|in|do|done|while|until|case|esac|function|return|exit|break|continue|echo|printf|read|export|local|readonly|source|.|set|unset|shift|test|[[|]])\b/g,
            strings: /".*?"|'.*?'/gs,
            comments: /#.*$/gm,
            numbers: /\b\d+\.?\d*\b/g,
            functions: /\b\w+(?=\s*\()/g
        }
    },

    highlight(code, language) {
        let result = this.escapeHtml(code);
        const lang = this.languages[language];
        
        if (!lang) return result;

        const tokens = [];
        
        this.addTokens(tokens, result, lang.comments, 'comment');
        this.addTokens(tokens, result, lang.strings, 'string');
        this.addTokens(tokens, result, lang.keywords, 'keyword');
        this.addTokens(tokens, result, lang.builtins, 'builtin');
        this.addTokens(tokens, result, lang.numbers, 'number');
        this.addTokens(tokens, result, lang.functions, 'function');

        tokens.sort((a, b) => a.start - b.start);

        const merged = [];
        for (const token of tokens) {
            if (merged.length === 0) {
                merged.push(token);
            } else {
                const last = merged[merged.length - 1];
                if (token.start >= last.end) {
                    merged.push(token);
                }
            }
        }

        let output = '';
        let lastIndex = 0;
        
        for (const token of merged) {
            output += result.slice(lastIndex, token.start);
            output += `<span class="${token.type}">${result.slice(token.start, token.end)}</span>`;
            lastIndex = token.end;
        }
        
        output += result.slice(lastIndex);
        
        return output;
    },

    addTokens(tokens, code, regex, type) {
        if (!regex) return;
        let match;
        const re = new RegExp(regex.source, regex.flags);
        while ((match = re.exec(code)) !== null) {
            tokens.push({
                start: match.index,
                end: match.index + match[0].length,
                type: type
            });
        }
    },

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
};

const API = {
    baseUrl: '/api',

    async createPaste(data) {
        const res = await fetch(`${this.baseUrl}/paste`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        return res.json();
    },

    async getPaste(id) {
        const res = await fetch(`${this.baseUrl}/paste/${id}`);
        return res.json();
    },

    async verifyPaste(id, password) {
        const res = await fetch(`${this.baseUrl}/verify/${id}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
        });
        return res.json();
    },

    async getStats(id) {
        const res = await fetch(`${this.baseUrl}/stats/${id}`);
        return res.json();
    },

    async getSimilar(id) {
        const res = await fetch(`${this.baseUrl}/similar/${id}`);
        return res.json();
    }
};

const Utils = {
    formatDate(isoString) {
        const date = new Date(isoString);
        return date.toLocaleString('zh-CN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    },

    getPasteId() {
        const params = new URLSearchParams(window.location.search);
        return params.get('id');
    }
};

const App = {
    init() {
        const path = window.location.pathname;
        if (path === '/' || path === '/index.html' || path === '') {
            this.initIndex();
        } else if (path === '/view.html') {
            this.initView();
        }
    },

    initIndex() {
        const form = document.getElementById('pasteForm');
        if (!form) return;

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const data = {
                title: document.getElementById('title').value || 'Untitled',
                language: document.getElementById('language').value,
                content: document.getElementById('content').value,
                expiry: document.getElementById('expiry').value,
                password: document.getElementById('password').value || null
            };

            try {
                const result = await API.createPaste(data);
                if (result.id) {
                    const link = document.getElementById('pasteLink');
                    const resultDiv = document.getElementById('result');
                    const url = `${window.location.origin}/view.html?id=${result.id}`;
                    link.href = url;
                    link.textContent = url;
                    resultDiv.classList.remove('hidden');
                }
            } catch (err) {
                console.error('Error:', err);
            }
        });
    },

    async initView() {
        const pasteId = Utils.getPasteId();
        if (!pasteId) {
            this.showError('无效的链接', '未找到代码片段 ID');
            return;
        }

        try {
            const paste = await API.getPaste(pasteId);
            
            if (paste.error) {
                if (paste.error === 'Expired') {
                    this.showError('代码片段已过期', '此代码片段已超过有效期');
                } else {
                    this.showError('未找到', '请求的代码片段不存在');
                }
                return;
            }

            if (paste.encrypted) {
                this.showPasswordForm(pasteId);
            } else {
                this.showPaste(paste);
                this.loadStats(pasteId);
                this.loadSimilar(pasteId);
            }
        } catch (err) {
            console.error('Error:', err);
            this.showError('加载失败', '无法加载代码片段');
        }
    },

    showPasswordForm(pasteId) {
        document.getElementById('passwordForm').classList.remove('hidden');
        const btn = document.getElementById('verifyBtn');
        const input = document.getElementById('passwordInput');
        const errorMsg = document.getElementById('errorMsg');

        btn.addEventListener('click', async () => {
            const password = input.value;
            if (!password) return;

            try {
                const result = await API.verifyPaste(pasteId, password);
                if (result.success) {
                    document.getElementById('passwordForm').classList.add('hidden');
                    const paste = await API.getPaste(pasteId);
                    paste.content = result.content;
                    paste.encrypted = false;
                    this.showPaste(paste);
                    this.loadStats(pasteId);
                    this.loadSimilar(pasteId);
                } else {
                    errorMsg.classList.remove('hidden');
                }
            } catch (err) {
                errorMsg.classList.remove('hidden');
            }
        });

        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                btn.click();
            }
        });
    },

    showPaste(paste) {
        document.getElementById('pasteContent').classList.remove('hidden');
        document.getElementById('pasteTitle').textContent = paste.title;
        document.getElementById('pasteLanguage').textContent = paste.language;
        document.getElementById('pasteCreated').textContent = Utils.formatDate(paste.created_at);

        const codeDisplay = document.getElementById('codeDisplay');
        codeDisplay.innerHTML = SyntaxHighlighter.highlight(paste.content, paste.language);
    },

    async loadStats(pasteId) {
        try {
            const stats = await API.getStats(pasteId);
            document.getElementById('visitCount').textContent = `${stats.visit_count} 次访问`;
            
            const visitList = document.getElementById('visitList');
            visitList.innerHTML = stats.recent_visits.map(visit => 
                `<li>${Utils.formatDate(visit.time)} - IP: ${visit.ip}</li>`
            ).join('');
        } catch (err) {
            console.error('Error loading stats:', err);
        }
    },

    async loadSimilar(pasteId) {
        try {
            const result = await API.getSimilar(pasteId);
            const similarList = document.getElementById('similarList');
            
            if (result.similar.length === 0) {
                similarList.innerHTML = '<p style="color: #999;">暂无相似代码片段</p>';
                return;
            }

            similarList.innerHTML = result.similar.map(paste => 
                `<div class="similar-item">
                    <a href="/view.html?id=${paste.id}">${this.escapeHtml(paste.title)}</a>
                    <span>${Utils.formatDate(paste.created_at)}</span>
                </div>`
            ).join('');
        } catch (err) {
            console.error('Error loading similar:', err);
        }
    },

    showError(title, desc) {
        document.getElementById('errorPage').classList.remove('hidden');
        document.getElementById('errorTitle').textContent = title;
        document.getElementById('errorDesc').textContent = desc;
    },

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
};

document.addEventListener('DOMContentLoaded', () => App.init());
