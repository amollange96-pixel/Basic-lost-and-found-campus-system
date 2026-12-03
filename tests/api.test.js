const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-api-test-'));
process.env.NODE_ENV = 'test';
process.env.DB_CLIENT = 'sqlite';
process.env.SQLITE_DB_PATH = path.join(tempDir, 'test_campus.sqlite3');

const app = require('../backend/app');
const db = require('../backend/db');
const { runMigrations } = require('../backend/dataops/migrator');

describe('Smart Campus Lost & Found REST API', () => {
    beforeAll(async () => {
        await runMigrations(db);
    });

    afterAll(async () => {
        await db.closePool();
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    test('GET /api/health returns Online status and DB health', async () => {
        const res = await request(app).get('/api/health');
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.status).toBe('Online');
        expect(res.body.database.ok).toBe(true);
        expect(res.body.migrationsApplied).toBeGreaterThanOrEqual(3);
    });

    test('GET /metrics returns Prometheus metrics text', async () => {
        await request(app).get('/api/dashboard');
        const res = await request(app).get('/metrics');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toContain('text/plain');
        expect(res.text).toContain('http_requests_total');
        expect(res.text).toContain('db_health_status{app="campus-lost-found"} 1');
        expect(res.text).toContain('campus_items_total');
    });

    test('GET /api/unknown returns JSON 404 instead of HTML', async () => {
        const res = await request(app).get('/api/does-not-exist');
        expect(res.status).toBe(404);
        expect(res.body.success).toBe(false);
    });

    test('OPTIONS /api/dashboard allows CORS and Private Network Access from GitHub Pages', async () => {
        const res = await request(app)
            .options('/api/dashboard')
            .set('Origin', 'https://amollange96-pixel.github.io')
            .set('Access-Control-Request-Method', 'GET')
            .set('Access-Control-Request-Private-Network', 'true');
        expect([200, 204]).toContain(res.status);
        expect(res.headers['access-control-allow-origin']).toBe('https://amollange96-pixel.github.io');
        expect(res.headers['access-control-allow-private-network']).toBe('true');
    });

    test('GET /api/dashboard returns aggregate stats and recent items', async () => {
        const res = await request(app).get('/api/dashboard');
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.stats.totalLost).toBeGreaterThan(0);
        expect(res.body.stats.totalFound).toBeGreaterThan(0);
        expect(Array.isArray(res.body.categoryStats)).toBe(true);
        expect(res.body.recentItems.length).toBeLessThanOrEqual(6);
    });

    test('GET /api/items supports search, category, type, and status filters', async () => {
        const res = await request(app).get('/api/items?category=Electronics&item_status=OPEN');
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.data.length).toBeGreaterThan(0);
        res.body.data.forEach((item) => {
            expect(item.category).toBe('Electronics');
            expect(item.item_status).toBe('OPEN');
        });
    });

    test('GET /api/items/smart-match returns opposite type OPEN matches', async () => {
        const res = await request(app).get(
            '/api/items/smart-match?item_type=LOST&category=Electronics&title=Calculator'
        );
        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        res.body.matches.forEach((m) => {
            expect(m.item_type).toBe('FOUND');
            expect(m.item_status).toBe('OPEN');
        });
    });

    test('POST /api/items validates input and rejects invalid payloads', async () => {
        const badRes = await request(app).post('/api/items').send({
            title: 'A',
            category: 'UnknownCategory',
            item_type: 'INVALID',
            student_id: 1,
            location_id: 1,
        });
        expect(badRes.status).toBe(400);
        expect(badRes.body.success).toBe(false);
        expect(Array.isArray(badRes.body.errors)).toBe(true);
    });

    test('Full Item & Claim lifecycle with atomic TCL transaction', async () => {
        // 1. Create an OPEN found item
        const createRes = await request(app).post('/api/items').send({
            title: 'Silver MacBook Air M2 Charger',
            description: '67W USB-C white brick found on table 4',
            category: 'Electronics',
            item_type: 'FOUND',
            report_date: '2026-11-28',
            student_id: 2,
            location_id: 1,
        });
        expect(createRes.status).toBe(201);
        const itemId = createRes.body.itemId;

        // 2. Fetch created item by ID
        const detailRes = await request(app).get(`/api/items/${itemId}`);
        expect(detailRes.status).toBe(200);
        expect(detailRes.body.data.title).toBe('Silver MacBook Air M2 Charger');

        // 3. Submit two competing claims
        const claim1Res = await request(app).post('/api/claims').send({
            item_id: itemId,
            student_id: 1,
            claim_description: 'Has my initials AS engraved near the folding prongs.',
            claim_date: '2026-11-29',
        });
        expect(claim1Res.status).toBe(201);
        const claim1Id = claim1Res.body.claimId;

        const claim2Res = await request(app).post('/api/claims').send({
            item_id: itemId,
            student_id: 3,
            claim_description: 'I misplaced a USB-C laptop charger near library table 4.',
            claim_date: '2026-11-29',
        });
        expect(claim2Res.status).toBe(201);
        const claim2Id = claim2Res.body.claimId;

        // 4. Approve claim 1 -> item becomes CLAIMED, claim 2 auto-rejected
        const reviewRes = await request(app).put(`/api/claims/${claim1Id}/review`).send({
            action: 'APPROVED',
            admin_id: 1,
        });
        expect(reviewRes.status).toBe(200);
        expect(reviewRes.body.success).toBe(true);

        const updatedItemRes = await request(app).get(`/api/items/${itemId}`);
        expect(updatedItemRes.body.data.item_status).toBe('CLAIMED');

        const claimsRes = await request(app).get('/api/claims');
        const c2 = claimsRes.body.data.find((c) => c.claim_id === claim2Id);
        expect(c2.claim_status).toBe('REJECTED');

        // 5. Reject claiming an already CLAIMED item
        const lateClaimRes = await request(app).post('/api/claims').send({
            item_id: itemId,
            student_id: 4,
            claim_description: 'Trying to claim an already claimed item.',
        });
        expect(lateClaimRes.status).toBe(400);

        // 6. Reject re-reviewing an already processed claim
        const reReviewRes = await request(app).put(`/api/claims/${claim1Id}/review`).send({
            action: 'REJECTED',
            admin_id: 1,
        });
        expect(reReviewRes.status).toBe(409);

        // 7. Partial update item status to RETURNED without undefined bind error
        const putRes = await request(app).put(`/api/items/${itemId}`).send({
            item_status: 'RETURNED',
        });
        expect(putRes.status).toBe(200);

        // 8. Delete item
        const delRes = await request(app).delete(`/api/items/${itemId}`);
        expect(delRes.status).toBe(200);
    });
});
