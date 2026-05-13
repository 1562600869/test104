#!/usr/bin/env python3
import json
import hmac
import hashlib
import secrets
import sqlite3
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
from datetime import datetime, timedelta

DB_PATH = 'pastes.db'

def init_db():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS pastes (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            language TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL,
            expiry TEXT,
            encrypted INTEGER NOT NULL DEFAULT 0,
            password_hash TEXT
        )
    ''')
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS visits (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            paste_id TEXT NOT NULL,
            visit_time TEXT NOT NULL,
            ip TEXT NOT NULL,
            FOREIGN KEY (paste_id) REFERENCES pastes(id) ON DELETE CASCADE
        )
    ''')
    conn.commit()
    conn.close()

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def generate_id():
    return secrets.token_urlsafe(6)[:6]

def hash_password(password):
    return hashlib.sha256(password.encode('utf-8')).hexdigest()

def verify_password(password, stored_hash):
    computed_hash = hash_password(password)
    return hmac.compare_digest(str(stored_hash), str(computed_hash))

def get_expiry_time(expiry):
    now = datetime.now()
    if expiry == '1h':
        return now + timedelta(hours=1)
    elif expiry == '1d':
        return now + timedelta(days=1)
    elif expiry == '7d':
        return now + timedelta(days=7)
    else:
        return None

def is_expired(expiry_str):
    if not expiry_str:
        return False
    expiry = datetime.fromisoformat(expiry_str)
    return datetime.now() > expiry

class RequestHandler(BaseHTTPRequestHandler):
    def send_json(self, data, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode('utf-8'))

    def send_file(self, filepath, content_type):
        import os
        if os.path.exists(filepath):
            with open(filepath, 'rb') as f:
                content = f.read()
            self.send_response(200)
            self.send_header('Content-Type', content_type)
            self.end_headers()
            self.wfile.write(content)
        else:
            self.send_response(404)
            self.end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == '/' or path == '/index.html':
            self.send_file('index.html', 'text/html; charset=utf-8')
        elif path == '/view.html':
            self.send_file('view.html', 'text/html; charset=utf-8')
        elif path == '/styles.css':
            self.send_file('styles.css', 'text/css; charset=utf-8')
        elif path == '/app.js':
            self.send_file('app.js', 'application/javascript; charset=utf-8')
        elif path.startswith('/api/paste/'):
            paste_id = path.split('/')[-1]
            self.get_paste(paste_id)
        elif path.startswith('/api/stats/'):
            paste_id = path.split('/')[-1]
            self.get_stats(paste_id)
        elif path.startswith('/api/similar/'):
            paste_id = path.split('/')[-1]
            self.get_similar(paste_id)
        else:
            self.send_response(404)
            self.end_headers()

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == '/api/paste':
            self.create_paste()
        elif path.startswith('/api/verify/'):
            paste_id = path.split('/')[-1]
            self.verify_paste(paste_id)
        else:
            self.send_response(404)
            self.end_headers()

    def create_paste(self):
        content_length = int(self.headers['Content-Length'])
        body = self.rfile.read(content_length)
        data = json.loads(body)

        paste_id = generate_id()
        expiry = get_expiry_time(data.get('expiry', '1d'))
        password = data.get('password')
        encrypted = 1 if password else 0
        password_hash = hash_password(password) if password else None

        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO pastes (id, title, language, content, created_at, expiry, encrypted, password_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ''', (
            paste_id,
            data.get('title', 'Untitled'),
            data.get('language', 'text'),
            data.get('content', ''),
            datetime.now().isoformat(),
            expiry.isoformat() if expiry else None,
            encrypted,
            password_hash
        ))
        conn.commit()
        conn.close()

        self.send_json({'id': paste_id})

    def get_paste(self, paste_id):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM pastes WHERE id = ?', (paste_id,))
        paste = cursor.fetchone()

        if not paste:
            conn.close()
            self.send_json({'error': 'Not found'}, 404)
            return

        if paste['expiry'] and is_expired(paste['expiry']):
            cursor.execute('DELETE FROM visits WHERE paste_id = ?', (paste_id,))
            cursor.execute('DELETE FROM pastes WHERE id = ?', (paste_id,))
            conn.commit()
            conn.close()
            self.send_json({'error': 'Expired'}, 410)
            return

        if paste['encrypted']:
            conn.close()
            self.send_json({
                'id': paste['id'],
                'title': paste['title'],
                'language': paste['language'],
                'created_at': paste['created_at'],
                'encrypted': True,
                'content': None
            })
        else:
            client_ip = self.client_address[0]
            cursor.execute('''
                INSERT INTO visits (paste_id, visit_time, ip)
                VALUES (?, ?, ?)
            ''', (paste_id, datetime.now().isoformat(), client_ip))
            conn.commit()
            conn.close()

            self.send_json({
                'id': paste['id'],
                'title': paste['title'],
                'language': paste['language'],
                'content': paste['content'],
                'created_at': paste['created_at'],
                'expiry': paste['expiry'],
                'encrypted': False
            })

    def verify_paste(self, paste_id):
        content_length = int(self.headers['Content-Length'])
        body = self.rfile.read(content_length)
        data = json.loads(body)
        password = data.get('password', '')

        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM pastes WHERE id = ?', (paste_id,))
        paste = cursor.fetchone()

        if not paste:
            conn.close()
            self.send_json({'error': 'Not found'}, 404)
            return

        if paste['expiry'] and is_expired(paste['expiry']):
            cursor.execute('DELETE FROM visits WHERE paste_id = ?', (paste_id,))
            cursor.execute('DELETE FROM pastes WHERE id = ?', (paste_id,))
            conn.commit()
            conn.close()
            self.send_json({'error': 'Expired'}, 410)
            return

        if verify_password(password, paste['password_hash']):
            client_ip = self.client_address[0]
            cursor.execute('''
                INSERT INTO visits (paste_id, visit_time, ip)
                VALUES (?, ?, ?)
            ''', (paste_id, datetime.now().isoformat(), client_ip))
            conn.commit()
            conn.close()

            self.send_json({
                'success': True,
                'content': paste['content']
            })
        else:
            conn.close()
            self.send_json({'success': False, 'error': 'Wrong password'}, 401)

    def get_stats(self, paste_id):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM pastes WHERE id = ?', (paste_id,))
        paste = cursor.fetchone()

        if not paste:
            conn.close()
            self.send_json({'error': 'Not found'}, 404)
            return

        cursor.execute('SELECT COUNT(*) as count FROM visits WHERE paste_id = ?', (paste_id,))
        visit_count = cursor.fetchone()['count']

        cursor.execute('''
            SELECT visit_time, ip FROM visits
            WHERE paste_id = ?
            ORDER BY visit_time DESC
            LIMIT 10
        ''', (paste_id,))
        visits = cursor.fetchall()
        conn.close()

        recent_visits = [{'time': v['visit_time'], 'ip': v['ip']} for v in visits]

        self.send_json({
            'visit_count': visit_count,
            'recent_visits': recent_visits
        })

    def get_similar(self, paste_id):
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute('SELECT * FROM pastes WHERE id = ?', (paste_id,))
        current_paste = cursor.fetchone()

        if not current_paste:
            conn.close()
            self.send_json({'error': 'Not found'}, 404)
            return

        language = current_paste['language']
        cursor.execute('''
            SELECT id, title, created_at, expiry FROM pastes
            WHERE id != ? AND language = ? AND encrypted = 0
            ORDER BY created_at DESC
            LIMIT 5
        ''', (paste_id, language))
        similar = cursor.fetchall()
        conn.close()

        valid_similar = []
        for p in similar:
            if p['expiry'] and is_expired(p['expiry']):
                continue
            valid_similar.append({
                'id': p['id'],
                'title': p['title'],
                'created_at': p['created_at']
            })

        self.send_json({'similar': valid_similar})

    def log_message(self, format, *args):
        pass

if __name__ == '__main__':
    init_db()
    server = HTTPServer(('127.0.0.1', 8080), RequestHandler)
    print('Server running at http://127.0.0.1:8080/')
    server.serve_forever()
