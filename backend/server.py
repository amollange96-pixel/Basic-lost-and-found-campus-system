"""
============================================================
Smart Campus Lost & Found Management System - Python Backend Server
Requires ZERO extra pip packages! Uses built-in sqlite3 + http.server.
Fully mirrors all Express API endpoints (/api/items, /api/claims, /api/dashboard)
and serves the complete frontend at http://localhost:5000
============================================================
"""

import http.server
import socketserver
import json
import sqlite3
import os
import urllib.parse
from datetime import date

PORT = 5000
BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FRONTEND_DIR = os.path.join(BASE_DIR, 'frontend')
DB_FILE = os.path.join(BASE_DIR, 'database', 'campus_lost_found.sqlite3')

def init_db():
    os.makedirs(os.path.dirname(DB_FILE), exist_ok=True)
    conn = sqlite3.connect(DB_FILE)
    c = conn.cursor()

    # Create Tables (DDL)
    c.executescript('''
    CREATE TABLE IF NOT EXISTS Student (
        student_id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        department TEXT NOT NULL,
        year_of_study INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Location (
        location_id INTEGER PRIMARY KEY AUTOINCREMENT,
        location_name TEXT UNIQUE NOT NULL,
        building TEXT NOT NULL,
        floor INTEGER
    );

    CREATE TABLE IF NOT EXISTS Admin (
        admin_id INTEGER PRIMARY KEY AUTOINCREMENT,
        admin_name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS Item (
        item_id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT,
        category TEXT NOT NULL,
        item_type TEXT CHECK(item_type IN ('LOST','FOUND')) NOT NULL,
        item_status TEXT CHECK(item_status IN ('OPEN','CLAIMED','RETURNED','CLOSED')) DEFAULT 'OPEN',
        report_date TEXT NOT NULL,
        student_id INTEGER NOT NULL,
        location_id INTEGER NOT NULL,
        FOREIGN KEY (student_id) REFERENCES Student(student_id) ON DELETE CASCADE,
        FOREIGN KEY (location_id) REFERENCES Location(location_id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS Claim (
        claim_id INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id INTEGER NOT NULL,
        student_id INTEGER NOT NULL,
        claim_date TEXT NOT NULL,
        claim_description TEXT NOT NULL,
        claim_status TEXT CHECK(claim_status IN ('PENDING','APPROVED','REJECTED')) DEFAULT 'PENDING',
        reviewed_by INTEGER NULL,
        FOREIGN KEY (item_id) REFERENCES Item(item_id) ON DELETE CASCADE,
        FOREIGN KEY (student_id) REFERENCES Student(student_id) ON DELETE CASCADE,
        FOREIGN KEY (reviewed_by) REFERENCES Admin(admin_id) ON DELETE SET NULL
    );
    ''')

    # Insert Sample Data if empty (DML)
    c.execute("SELECT COUNT(*) FROM Student")
    if c.fetchone()[0] == 0:
        c.executemany('''
            INSERT INTO Student (student_id, name, email, department, year_of_study) VALUES (?, ?, ?, ?, ?)
        ''', [
            (1, 'Aarav Sharma', 'aarav.sharma@campus.edu', 'Computer Science', 2),
            (2, 'Diya Patel', 'diya.patel@campus.edu', 'Information Technology', 3),
            (3, 'Rohan Verma', 'rohan.verma@campus.edu', 'Mechanical Engineering', 1),
            (4, 'Ananya Iyer', 'ananya.iyer@campus.edu', 'Electronics & Comm.', 4),
            (5, 'Kabir Mehta', 'kabir.mehta@campus.edu', 'Computer Science', 3),
            (6, 'Sneha Kulkarni', 'sneha.k@campus.edu', 'Civil Engineering', 2),
            (7, 'Vikram Rao', 'vikram.rao@campus.edu', 'Electrical Engineering', 4),
            (8, 'Pooja Nair', 'pooja.nair@campus.edu', 'Information Technology', 1),
            (9, 'Aditya Joshi', 'aditya.joshi@campus.edu', 'Computer Science', 2),
            (10, 'Ishita Sen', 'ishita.sen@campus.edu', 'Biotechnology', 3)
        ])

        c.executemany('''
            INSERT INTO Location (location_id, location_name, building, floor) VALUES (?, ?, ?, ?)
        ''', [
            (1, 'Central Library Reading Hall', 'Dr. APJ Abdul Kalam Block', 2),
            (2, 'Advanced Computing Lab 3', 'Computer Center', 1),
            (3, 'Campus Cafeteria & Food Court', 'Student Amenities Block', 0),
            (4, 'Main Sports Complex & Gymnasium', 'Sports Pavilion', 0),
            (5, 'Auditorium Hall A', 'Administrative Block', 1),
            (6, 'Mechanical Workshop Bay 2', 'Engineering Block B', 0)
        ])

        c.executemany('''
            INSERT INTO Admin (admin_id, admin_name, email, password_hash) VALUES (?, ?, ?, ?)
        ''', [
            (1, 'Prof. Ramesh Kulkarni', 'admin.lostfound@campus.edu', 'admin_hash_secure_991'),
            (2, 'Dr. Sunita Deshpande', 'security.head@campus.edu', 'admin_hash_secure_992')
        ])

        c.executemany('''
            INSERT INTO Item (item_id, title, description, category, item_type, item_status, report_date, student_id, location_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ''', [
            (1, 'Boat Rockerz 450 Black Headphones', 'Matte black over-ear bluetooth headphones left on desk 14', 'Electronics', 'LOST', 'OPEN', '2026-10-01', 1, 1),
            (2, 'Blue Fastrack Water Bottle', 'Steel insulated blue 750ml bottle with sticker of NASA', 'Personal Accessories', 'FOUND', 'OPEN', '2026-10-02', 2, 2),
            (3, 'Student Smart ID Card - Aarav Sharma', 'College RFID campus card with CS roll no. 2024CS042', 'Cards & IDs', 'LOST', 'CLAIMED', '2026-10-03', 1, 3),
            (4, 'Black Leather Tommy Hilfiger Wallet', 'Contains college bus pass, driver license, and 300 cash', 'Bags & Wallets', 'LOST', 'OPEN', '2026-10-04', 3, 3),
            (5, 'Casio FX-991CW Scientific Calculator', 'ClassWiz black scientific calculator with name tag inside lid', 'Electronics', 'FOUND', 'CLAIMED', '2026-10-05', 4, 1),
            (6, 'Engineering Mathematics III Textbook', 'Author B.S. Grewal 44th Edition, green cover with sticky notes', 'Books & Stationery', 'LOST', 'OPEN', '2026-10-06', 5, 1),
            (7, 'Set of 3 Bike & Hostel Keys', 'Brass keys with a metallic Marvel Iron Man keychain', 'Keys', 'FOUND', 'RETURNED', '2026-10-07', 6, 4),
            (8, 'Logitech M331 Wireless Mouse', 'Silent black wireless mouse with USB dongle inside battery slot', 'Electronics', 'LOST', 'OPEN', '2026-10-08', 7, 2),
            (9, 'Wildcraft Black & Orange College Backpack', 'Rain cover in bottom zip, contains spiral notebooks', 'Bags & Wallets', 'FOUND', 'OPEN', '2026-10-09', 8, 5),
            (10, 'Apple AirPods Pro 2nd Gen Case', 'White charging case with engraving AJ and silicon clip', 'Electronics', 'LOST', 'CLAIMED', '2026-10-10', 9, 3),
            (11, 'Spectacles in Ray-Ban Hard Case', 'Rectangular black frame eyeglasses in dark brown leather case', 'Personal Accessories', 'FOUND', 'OPEN', '2026-10-11', 10, 1),
            (12, 'SanDisk Ultra Dual 64GB USB Drive', 'Silver metallic OTG flash drive with red string lanyard', 'Electronics', 'FOUND', 'CLAIMED', '2026-10-12', 2, 2)
        ])

        c.executemany('''
            INSERT INTO Claim (claim_id, item_id, student_id, claim_date, claim_description, claim_status, reviewed_by) VALUES (?, ?, ?, ?, ?, ?, ?)
        ''', [
            (1, 2, 8, '2026-10-03', 'This is my blue Fastrack steel bottle, had it in Lab 3 during Python practical.', 'PENDING', None),
            (2, 3, 1, '2026-10-04', 'My lost ID card has my roll number 2024CS042 and my photo on it.', 'APPROVED', 1),
            (3, 5, 3, '2026-10-06', 'My Casio calculator has my initials RV scratched on the inside battery flap.', 'APPROVED', 1),
            (4, 5, 10, '2026-10-07', 'I also lost a Casio 991CW calculator in the library yesterday.', 'REJECTED', 1),
            (5, 7, 6, '2026-10-08', 'Keys belong to my room 204 in Hostel B plus my Honda Activa key.', 'APPROVED', 2),
            (6, 9, 7, '2026-10-10', 'Backpack contains my Electrical Machines handwritten notes on page 1-40.', 'PENDING', None),
            (7, 10, 9, '2026-10-11', 'AirPods case has laser engraving AJ which matches my initials Aditya Joshi.', 'APPROVED', 1)
        ])

    conn.commit()
    conn.close()

def get_db_connection():
    conn = sqlite3.connect(DB_FILE)
    conn.execute('PRAGMA foreign_keys = ON')
    return conn


class ReusableTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


class CampusRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Enable CORS
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

    def do_GET(self):
        url = urllib.parse.urlparse(self.path)
        path = url.path
        query = urllib.parse.parse_qs(url.query)

        if path.startswith('/api/'):
            self.handle_api_get(path, query)
        else:
            # Serve frontend files safely
            target_path = urllib.parse.unquote(path.lstrip('/'))
            if not target_path or target_path == '':
                target_path = 'index.html'

            frontend_root = os.path.abspath(FRONTEND_DIR)
            file_path = os.path.abspath(os.path.join(frontend_root, target_path))
            if (
                os.path.commonpath([frontend_root, file_path]) == frontend_root
                and os.path.exists(file_path)
                and os.path.isfile(file_path)
            ):
                self.serve_static_file(file_path)
            else:
                # Default to index.html for SPA routes
                self.serve_static_file(os.path.join(frontend_root, 'index.html'))

    def do_POST(self):
        url = urllib.parse.urlparse(self.path)
        path = url.path
        try:
            body = self.read_json_body()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload'}, 400)
            return

        if path == '/api/items':
            self.create_item(body)
        elif path == '/api/claims':
            self.create_claim(body)
        else:
            self.send_json({'success': False, 'message': 'Endpoint not found'}, 404)

    def do_PUT(self):
        url = urllib.parse.urlparse(self.path)
        path = url.path
        try:
            body = self.read_json_body()
        except ValueError:
            self.send_json({'success': False, 'message': 'Invalid JSON payload'}, 400)
            return

        if path.startswith('/api/claims/') and path.endswith('/review'):
            parts = path.split('/')
            if len(parts) < 4 or not parts[3].isdigit():
                self.send_json({'success': False, 'message': 'Invalid claim ID'}, 400)
                return
            self.review_claim(int(parts[3]), body)
        elif path.startswith('/api/items/'):
            raw_id = path.split('/')[-1]
            if not raw_id.isdigit():
                self.send_json({'success': False, 'message': 'Invalid item ID'}, 400)
                return
            self.update_item(int(raw_id), body)
        else:
            self.send_json({'success': False, 'message': 'Endpoint not found'}, 404)

    def do_DELETE(self):
        url = urllib.parse.urlparse(self.path)
        path = url.path

        if path.startswith('/api/items/'):
            raw_id = path.split('/')[-1]
            if not raw_id.isdigit():
                self.send_json({'success': False, 'message': 'Invalid item ID'}, 400)
                return
            self.delete_item(int(raw_id))
        else:
            self.send_json({'success': False, 'message': 'Endpoint not found'}, 404)

    def read_json_body(self):
        content_length = int(self.headers.get('Content-Length', 0))
        if content_length > 0:
            raw = self.rfile.read(content_length).decode('utf-8')
            return json.loads(raw)
        return {}

    def send_json(self, data, status=200):
        out = json.dumps(data).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def serve_static_file(self, filepath):
        ext = os.path.splitext(filepath)[1].lower()
        content_types = {
            '.html': 'text/html; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.js': 'application/javascript; charset=utf-8',
            '.json': 'application/json',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.svg': 'image/svg+xml'
        }
        ctype = content_types.get(ext, 'application/octet-stream')
        try:
            with open(filepath, 'rb') as f:
                content = f.read()
            self.send_response(200)
            self.send_header('Content-Type', ctype)
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            self.wfile.write(content)
        except Exception as e:
            self.send_json({'error': str(e)}, 500)

    # ------------------ API HANDLERS ------------------
    def handle_api_get(self, path, query):
        conn = get_db_connection()
        conn.row_factory = sqlite3.Row
        c = conn.cursor()

        if path == '/api/health':
            c.execute('SELECT 1')
            conn.close()
            self.send_json({
                'success': True,
                'status': 'Online',
                'database': 'sqlite',
                'timestamp': str(date.today()),
            })
            return

        if path == '/api/dashboard':
            # Dashboard aggregate stats
            c.execute('''
                SELECT 
                    COUNT(CASE WHEN item_type = 'LOST' THEN 1 END) AS total_lost,
                    COUNT(CASE WHEN item_type = 'FOUND' THEN 1 END) AS total_found,
                    COUNT(CASE WHEN item_status = 'RETURNED' THEN 1 END) AS returned_items,
                    COUNT(CASE WHEN item_status = 'OPEN' THEN 1 END) AS open_items
                FROM Item
            ''')
            counts = dict(c.fetchone())

            c.execute('''
                SELECT 
                    COUNT(*) AS total_claims,
                    COUNT(CASE WHEN claim_status = 'PENDING' THEN 1 END) AS pending_claims
                FROM Claim
            ''')
            claim_counts = dict(c.fetchone())

            c.execute('''
                SELECT category, COUNT(*) AS count
                FROM Item
                GROUP BY category
                ORDER BY count DESC
            ''')
            category_stats = [dict(r) for r in c.fetchall()]

            c.execute('''
                SELECT 
                    I.item_id, I.title, I.category, I.item_type, I.item_status, I.report_date,
                    S.name AS reporter_name, L.location_name
                FROM Item I
                JOIN Student S ON I.student_id = S.student_id
                JOIN Location L ON I.location_id = L.location_id
                ORDER BY I.report_date DESC, I.item_id DESC
                LIMIT 6
            ''')
            recent_items = [dict(r) for r in c.fetchall()]

            conn.close()
            self.send_json({
                'success': True,
                'stats': {
                    'totalLost': counts['total_lost'],
                    'totalFound': counts['total_found'],
                    'returnedItems': counts['returned_items'],
                    'pendingClaims': claim_counts['pending_claims'],
                    'totalClaims': claim_counts['total_claims']
                },
                'categoryStats': category_stats,
                'recentItems': recent_items
            })

        elif path == '/api/items':
            sql = '''
                SELECT 
                    I.item_id, I.title, I.description, I.category, I.item_type, I.item_status, I.report_date,
                    I.student_id, S.name AS reporter_name, S.email AS reporter_email,
                    I.location_id, L.location_name, L.building, L.floor,
                    (SELECT COUNT(*) FROM Claim C WHERE C.item_id = I.item_id) AS total_claims
                FROM Item I
                INNER JOIN Student S ON I.student_id = S.student_id
                INNER JOIN Location L ON I.location_id = L.location_id
                WHERE 1=1
            '''
            params = []
            if 'search' in query and query['search'][0]:
                kw = f"%{query['search'][0]}%"
                sql += ' AND (I.title LIKE ? OR I.description LIKE ?)'
                params.extend([kw, kw])
            if 'category' in query and query['category'][0] != 'ALL':
                sql += ' AND I.category = ?'
                params.append(query['category'][0])
            if 'item_type' in query and query['item_type'][0] != 'ALL':
                sql += ' AND I.item_type = ?'
                params.append(query['item_type'][0])
            if 'item_status' in query and query['item_status'][0] != 'ALL':
                sql += ' AND I.item_status = ?'
                params.append(query['item_status'][0])
            if 'location_id' in query and query['location_id'][0] != 'ALL':
                sql += ' AND I.location_id = ?'
                params.append(int(query['location_id'][0]))

            sql += ' ORDER BY I.report_date DESC, I.item_id DESC'
            c.execute(sql, params)
            items = [dict(r) for r in c.fetchall()]
            conn.close()
            self.send_json({'success': True, 'count': len(items), 'data': items})

        elif path == '/api/claims':
            sql = '''
                SELECT 
                    C.claim_id, C.item_id, C.student_id, C.claim_date, C.claim_description, C.claim_status, C.reviewed_by,
                    I.title AS item_title, I.category AS item_category, I.item_type, I.item_status,
                    S.name AS claimant_name, S.email AS claimant_email, S.department AS claimant_department,
                    L.location_name, A.admin_name AS reviewer_name
                FROM Claim C
                INNER JOIN Item I ON C.item_id = I.item_id
                INNER JOIN Student S ON C.student_id = S.student_id
                INNER JOIN Location L ON I.location_id = L.location_id
                LEFT JOIN Admin A ON C.reviewed_by = A.admin_id
                WHERE 1=1
            '''
            params = []
            if 'status' in query and query['status'][0] != 'ALL':
                sql += ' AND C.claim_status = ?'
                params.append(query['status'][0])
            if 'student_id' in query and query['student_id'][0]:
                sql += ' AND C.student_id = ?'
                params.append(int(query['student_id'][0]))

            sql += ' ORDER BY C.claim_date DESC, C.claim_id DESC'
            c.execute(sql, params)
            claims = [dict(r) for r in c.fetchall()]
            conn.close()
            self.send_json({'success': True, 'count': len(claims), 'data': claims})

        elif path == '/api/items/meta/locations':
            c.execute('SELECT * FROM Location ORDER BY location_name ASC')
            locs = [dict(r) for r in c.fetchall()]
            conn.close()
            self.send_json({'success': True, 'data': locs})

        elif path == '/api/items/meta/students':
            c.execute('SELECT student_id, name, email, department FROM Student ORDER BY name ASC')
            stus = [dict(r) for r in c.fetchall()]
            conn.close()
            self.send_json({'success': True, 'data': stus})

        elif path == '/api/items/smart-match':
            cat = query.get('category', [''])[0]
            title = query.get('title', [''])[0]
            itype = query.get('item_type', ['LOST'])[0]
            opp_type = 'FOUND' if itype == 'LOST' else 'LOST'

            sql = '''
                SELECT I.item_id, I.title, I.description, I.category, I.item_type, I.item_status, I.report_date, L.location_name
                FROM Item I
                JOIN Location L ON I.location_id = L.location_id
                WHERE I.item_type = ? AND I.item_status = 'OPEN'
            '''
            params = [opp_type]
            if cat:
                sql += ' AND I.category = ?'
                params.append(cat)
            if title and title.strip():
                words = [w for w in title.strip().split() if w][:3]
                if words:
                    clauses = ' OR '.join(['(I.title LIKE ? OR I.description LIKE ?)' for _ in words])
                    sql += f' AND ({clauses})'
                    for w in words:
                        params.extend([f'%{w}%', f'%{w}%'])
            sql += ' ORDER BY I.report_date DESC LIMIT 5'

            c.execute(sql, params)
            matches = [dict(r) for r in c.fetchall()]
            conn.close()
            self.send_json({'success': True, 'count': len(matches), 'matches': matches})

        elif path.startswith('/api/items/'):
            raw_id = path.split('/')[-1]
            if not raw_id.isdigit():
                conn.close()
                self.send_json({'success': False, 'message': 'Invalid item ID'}, 400)
                return
            item_id = int(raw_id)
            c.execute('''
                SELECT
                    I.item_id, I.title, I.description, I.category, I.item_type, I.item_status, I.report_date,
                    S.student_id, S.name AS reporter_name, S.email AS reporter_email, S.department AS reporter_department,
                    L.location_id, L.location_name, L.building, L.floor
                FROM Item I
                INNER JOIN Student S ON I.student_id = S.student_id
                INNER JOIN Location L ON I.location_id = L.location_id
                WHERE I.item_id = ?
            ''', (item_id,))
            row = c.fetchone()
            if not row:
                conn.close()
                self.send_json({'success': False, 'message': 'Item not found'}, 404)
                return
            c.execute('''
                SELECT C.claim_id, C.claim_date, C.claim_description, C.claim_status, S.name AS claimant_name
                FROM Claim C
                INNER JOIN Student S ON C.student_id = S.student_id
                WHERE C.item_id = ?
                ORDER BY C.claim_date DESC
            ''', (item_id,))
            claims = [dict(r) for r in c.fetchall()]
            item_data = dict(row)
            item_data['claims'] = claims
            conn.close()
            self.send_json({'success': True, 'data': item_data})
        else:
            conn.close()
            self.send_json({'success': False, 'message': 'Unknown API endpoint'}, 404)

    def create_item(self, body):
        conn = get_db_connection()
        c = conn.cursor()
        t = (body.get('title') or '').strip()
        cat = (body.get('category') or '').strip()
        itype = body.get('item_type')
        sid = body.get('student_id')
        lid = body.get('location_id')
        desc = (body.get('description') or '').strip()
        rdate = body.get('report_date') or str(date.today())

        if not t or not cat or itype not in ('LOST', 'FOUND') or not sid or not lid:
            conn.close()
            self.send_json({'success': False, 'message': 'Missing or invalid required item fields'}, 400)
            return

        try:
            c.execute('''
                INSERT INTO Item (title, description, category, item_type, item_status, report_date, student_id, location_id)
                VALUES (?, ?, ?, ?, 'OPEN', ?, ?, ?)
            ''', (t, desc, cat, itype, rdate, int(sid), int(lid)))
            conn.commit()
            item_id = c.lastrowid
            conn.close()
            self.send_json({'success': True, 'message': 'Item created successfully', 'itemId': item_id}, 201)
        except sqlite3.IntegrityError as e:
            conn.rollback()
            conn.close()
            self.send_json({'success': False, 'message': f'Invalid reference or constraint error: {e}'}, 400)

    def create_claim(self, body):
        conn = get_db_connection()
        c = conn.cursor()
        item_id = body.get('item_id')
        student_id = body.get('student_id')
        desc = (body.get('claim_description') or '').strip()
        cdate = body.get('claim_date') or str(date.today())

        if not item_id or not student_id or not desc:
            conn.close()
            self.send_json({'success': False, 'message': 'Missing required claim details'}, 400)
            return

        c.execute('SELECT item_id, item_status FROM Item WHERE item_id = ?', (int(item_id),))
        item = c.fetchone()
        if not item:
            conn.close()
            self.send_json({'success': False, 'message': 'Selected item does not exist'}, 404)
            return
        if item[1] != 'OPEN':
            conn.close()
            self.send_json({'success': False, 'message': f'Cannot submit claim for item with status {item[1]}'}, 400)
            return

        try:
            c.execute('''
                INSERT INTO Claim (item_id, student_id, claim_date, claim_description, claim_status)
                VALUES (?, ?, ?, ?, 'PENDING')
            ''', (int(item_id), int(student_id), cdate, desc))
            conn.commit()
            cid = c.lastrowid
            conn.close()
            self.send_json({'success': True, 'message': 'Claim submitted successfully', 'claimId': cid}, 201)
        except sqlite3.IntegrityError as e:
            conn.rollback()
            conn.close()
            self.send_json({'success': False, 'message': f'Invalid reference or constraint error: {e}'}, 400)

    def review_claim(self, claim_id, body):
        action = body.get('action')
        if action not in ('APPROVED', 'REJECTED'):
            self.send_json({'success': False, 'message': 'Action must be APPROVED or REJECTED'}, 400)
            return

        conn = get_db_connection()
        c = conn.cursor()
        admin_id = body.get('admin_id', 1)

        try:
            c.execute('BEGIN IMMEDIATE')
            c.execute('SELECT item_id, claim_status FROM Claim WHERE claim_id = ?', (claim_id,))
            row = c.fetchone()
            if not row:
                conn.rollback()
                conn.close()
                self.send_json({'success': False, 'message': 'Claim not found'}, 404)
                return
            if row[1] != 'PENDING':
                conn.rollback()
                conn.close()
                self.send_json({'success': False, 'message': f'Claim already {row[1]}'}, 409)
                return

            item_id = row[0]
            c.execute('UPDATE Claim SET claim_status = ?, reviewed_by = ? WHERE claim_id = ?', (action, admin_id, claim_id))
            if action == 'APPROVED':
                c.execute('UPDATE Item SET item_status = "CLAIMED" WHERE item_id = ?', (item_id,))
                c.execute('UPDATE Claim SET claim_status = "REJECTED", reviewed_by = ? WHERE item_id = ? AND claim_id != ? AND claim_status = "PENDING"', (admin_id, item_id, claim_id))

            conn.commit()
            conn.close()
            self.send_json({'success': True, 'message': f'Claim marked as {action}'})
        except Exception as e:
            conn.rollback()
            conn.close()
            self.send_json({'success': False, 'message': str(e)}, 500)

    def update_item(self, item_id, body):
        conn = get_db_connection()
        c = conn.cursor()
        new_status = body.get('item_status')
        if new_status and new_status not in ('OPEN', 'CLAIMED', 'RETURNED', 'CLOSED'):
            conn.close()
            self.send_json({'success': False, 'message': 'Invalid item_status'}, 400)
            return

        c.execute('''
            UPDATE Item
            SET
                title = COALESCE(?, title),
                description = COALESCE(?, description),
                category = COALESCE(?, category),
                item_status = COALESCE(?, item_status),
                location_id = COALESCE(?, location_id)
            WHERE item_id = ?
        ''', (
            body.get('title'),
            body.get('description'),
            body.get('category'),
            new_status,
            body.get('location_id'),
            item_id,
        ))
        conn.commit()
        updated = c.rowcount
        conn.close()
        if updated == 0:
            self.send_json({'success': False, 'message': 'Item not found'}, 404)
            return
        self.send_json({'success': True, 'message': 'Item updated'})

    def delete_item(self, item_id):
        conn = get_db_connection()
        c = conn.cursor()
        c.execute('DELETE FROM Item WHERE item_id = ?', (item_id,))
        conn.commit()
        deleted = c.rowcount
        conn.close()
        if deleted == 0:
            self.send_json({'success': False, 'message': 'Item not found'}, 404)
            return
        self.send_json({'success': True, 'message': 'Item deleted'})

def run_server():
    init_db()
    server_address = ('', PORT)
    httpd = ReusableTCPServer(server_address, CampusRequestHandler)
    print("================================================================")
    print(f"🚀 CAMPUS LOST & FOUND BACKEND SERVER IS ONLINE!")
    print(f"📡 Serving at: http://localhost:{PORT}")
    print(f"🌐 Open your browser and go to: http://localhost:{PORT}")
    print("================================================================")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    httpd.server_close()

if __name__ == '__main__':
    run_server()

