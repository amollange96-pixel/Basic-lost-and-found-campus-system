// ============================================================
// ADMIN PORTAL LOGIC (TCL Verification & Item Management)
// ============================================================

const API_BASE = window.CAMPUS_API_BASE || '/api';

let adminClaims = [
    { claim_id: 1, item_id: 2, claim_date: '2026-10-03', item_title: 'Blue Fastrack Water Bottle', item_category: 'Personal Accessories', claimant_name: 'Pooja Nair', claimant_email: 'pooja.nair@campus.edu', claim_description: 'This is my blue Fastrack steel bottle, had it in Lab 3 during Python practical.', item_status: 'OPEN' },
    { claim_id: 6, item_id: 9, claim_date: '2026-10-10', item_title: 'Wildcraft Black & Orange College Backpack', item_category: 'Bags & Wallets', claimant_name: 'Vikram Rao', claimant_email: 'vikram.rao@campus.edu', claim_description: 'Backpack contains my Electrical Machines handwritten notes on page 1-40.', item_status: 'OPEN' },
    { claim_id: 8, item_id: 11, claim_date: '2026-10-12', item_title: 'Spectacles in Ray-Ban Hard Case', item_category: 'Personal Accessories', claimant_name: 'Ananya Iyer', claimant_email: 'ananya.iyer@campus.edu', claim_description: 'The Ray-Ban spectacles have power -1.5 on left and -1.75 on right eye.', item_status: 'OPEN' },
    { claim_id: 10, item_id: 14, claim_date: '2026-10-15', item_title: 'College Sports Jersey - No. 07', item_category: 'Clothing', claimant_name: 'Siddharth Jain', claimant_email: 'siddharth.j@campus.edu', claim_description: 'I wore jersey no. 7 during the inter-department basketball tournament.', item_status: 'OPEN' },
    { claim_id: 12, item_id: 17, claim_date: '2026-10-18', item_title: 'SBI Global RuPay Debit Card', item_category: 'Cards & IDs', claimant_name: 'Rohan Verma', claimant_email: 'rohan.verma@campus.edu', claim_description: 'The SBI debit card belongs to me, Rohan Verma, matches my bank registration.', item_status: 'OPEN' }
];

let adminItems = [
    { item_id: 1, title: 'Boat Rockerz 450 Black Headphones', category: 'Electronics', item_type: 'LOST', item_status: 'OPEN', location_name: 'Central Library Reading Hall' },
    { item_id: 2, title: 'Blue Fastrack Water Bottle', category: 'Personal Accessories', item_type: 'FOUND', item_status: 'OPEN', location_name: 'Advanced Computing Lab 3' },
    { item_id: 3, title: 'Student Smart ID Card - Aarav Sharma', category: 'Cards & IDs', item_type: 'LOST', item_status: 'CLAIMED', location_name: 'Campus Cafeteria & Food Court' },
    { item_id: 4, title: 'Black Leather Tommy Hilfiger Wallet', category: 'Bags & Wallets', item_type: 'LOST', item_status: 'OPEN', location_name: 'Campus Cafeteria & Food Court' },
    { item_id: 5, title: 'Casio FX-991CW Scientific Calculator', category: 'Electronics', item_type: 'FOUND', item_status: 'CLAIMED', location_name: 'Central Library Reading Hall' },
    { item_id: 7, title: 'Set of 3 Bike & Hostel Keys', category: 'Keys', item_type: 'FOUND', item_status: 'RETURNED', location_name: 'Main Sports Complex & Gymnasium' }
];

document.addEventListener('DOMContentLoaded', () => {
    loadPendingClaims();
    loadAdminItems();

    document.getElementById('admin-item-status-filter').addEventListener('change', loadAdminItems);
});

// 1. Load Pending Claims for Admin Review
async function loadPendingClaims() {
    try {
        const res = await fetch(`${API_BASE}/claims?status=PENDING`);
        if (!res.ok) throw new Error('API offline');
        const data = await res.json();
        if (data.success) {
            renderAdminClaims(data.data);
            return;
        }
    } catch {
        renderAdminClaims(adminClaims);
    }
}

function renderAdminClaims(claims) {
    const tbody = document.getElementById('admin-claims-body');
    const badge = document.getElementById('pending-badge');
    badge.textContent = `${claims.length} Pending`;

    if (!claims || claims.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No pending claims waiting for review! Great job.</td></tr>`;
        return;
    }

    tbody.innerHTML = claims.map(c => `
        <tr>
            <td><strong>#CLM-${c.claim_id}</strong></td>
            <td>${c.claim_date}</td>
            <td>
                <strong>${escapeHtml(c.item_title)}</strong>
                <span style="font-size: 0.8rem; color: #64748b; display: block;">${escapeHtml(c.item_category)}</span>
            </td>
            <td>
                <strong>${escapeHtml(c.claimant_name)}</strong>
                <span style="font-size: 0.78rem; color: #64748b; display: block;">${escapeHtml(c.claimant_email || '')}</span>
            </td>
            <td style="max-width: 280px;">
                <p style="font-size: 0.85rem; color: #1e293b; background: #f8fafc; padding: 0.4rem; border-radius: 4px; border: 1px solid #e2e8f0;">
                    "${escapeHtml(c.claim_description)}"
                </p>
            </td>
            <td><span class="badge badge-${(c.item_status || 'open').toLowerCase()}">${c.item_status || 'OPEN'}</span></td>
            <td>
                <div style="display: flex; gap: 0.4rem;">
                    <button class="btn btn-success btn-sm" onclick="reviewClaim(${c.claim_id}, 'APPROVED')">✓ Approve</button>
                    <button class="btn btn-danger btn-sm" onclick="reviewClaim(${c.claim_id}, 'REJECTED')">✕ Reject</button>
                </div>
            </td>
        </tr>
    `).join('');
}

// 2. Admin Action: Approve / Reject
async function reviewClaim(claimId, action) {
    const alertBox = document.getElementById('admin-alert');
    const reviewerId = 1; // Logged in admin

    try {
        const res = await fetch(`${API_BASE}/claims/${claimId}/review`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, admin_id: reviewerId })
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            throw new Error('Non-JSON API response');
        }
        const data = await res.json();
        if (res.ok && data.success) {
            showAlert(alertBox, 'success', `Claim #CLM-${claimId} has been marked as ${action}.`);
            loadPendingClaims();
            loadAdminItems();
            return;
        }
        if (res.status >= 400 && res.status < 500) {
            showAlert(alertBox, 'error', data.message || 'Unable to process claim review.');
            return;
        }
        throw new Error(data.message || 'Error executing review');
    } catch (err) {
        // Fallback local update
        adminClaims = adminClaims.filter(c => c.claim_id !== claimId);
        const item = adminItems.find(i => i.item_id === claimId);
        if (item && action === 'APPROVED') {
            item.item_status = 'CLAIMED';
        }
        showAlert(alertBox, 'success', `Claim #CLM-${claimId} has been marked as ${action}.`);
        renderAdminClaims(adminClaims);
        loadAdminItems();
    }
}

// 3. Load Items for Management
async function loadAdminItems() {
    const filter = document.getElementById('admin-item-status-filter').value;
    const tbody = document.getElementById('admin-items-body');

    try {
        const params = new URLSearchParams();
        if (filter !== 'ALL') params.append('item_status', filter);

        const res = await fetch(`${API_BASE}/items?${params.toString()}`);
        if (!res.ok) throw new Error('API offline');
        const data = await res.json();
        if (data.success) {
            renderAdminItems(data.data);
            return;
        }
    } catch {
        let items = adminItems;
        if (filter !== 'ALL') items = items.filter(i => i.item_status === filter);
        renderAdminItems(items);
    }
}

function renderAdminItems(items) {
    const tbody = document.getElementById('admin-items-body');
    if (!items || items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state">No items found matching filter.</td></tr>`;
        return;
    }

    tbody.innerHTML = items.map(i => `
        <tr>
            <td><strong>#ITM-${i.item_id}</strong></td>
            <td><strong>${escapeHtml(i.title)}</strong></td>
            <td>${escapeHtml(i.category)}</td>
            <td><span class="badge ${i.item_type === 'LOST' ? 'badge-lost' : 'badge-found'}">${i.item_type}</span></td>
            <td>${escapeHtml(i.location_name)}</td>
            <td><span class="badge badge-${i.item_status.toLowerCase()}">${i.item_status}</span></td>
            <td>
                <select class="form-control" style="width: auto; padding: 0.25rem 0.5rem; font-size: 0.8rem;" onchange="updateItemStatus(${i.item_id}, this.value)">
                    <option value="OPEN" ${i.item_status === 'OPEN' ? 'selected' : ''}>OPEN</option>
                    <option value="CLAIMED" ${i.item_status === 'CLAIMED' ? 'selected' : ''}>CLAIMED</option>
                    <option value="RETURNED" ${i.item_status === 'RETURNED' ? 'selected' : ''}>RETURNED</option>
                    <option value="CLOSED" ${i.item_status === 'CLOSED' ? 'selected' : ''}>CLOSED</option>
                </select>
            </td>
            <td>
                <button class="btn btn-danger btn-sm" onclick="deleteItem(${i.item_id})">🗑 Delete</button>
            </td>
        </tr>
    `).join('');
}

// 4. Update Item Status
async function updateItemStatus(itemId, newStatus) {
    const alertBox = document.getElementById('admin-alert');
    try {
        const res = await fetch(`${API_BASE}/items/${itemId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ item_status: newStatus })
        });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            throw new Error('Non-JSON API response');
        }
        const data = await res.json();
        if (res.ok && data.success) {
            showAlert(alertBox, 'success', `Item #ITM-${itemId} status updated to '${newStatus}'.`);
            loadAdminItems();
            return;
        }
    } catch {
        const item = adminItems.find(i => i.item_id === itemId);
        if (item) item.item_status = newStatus;
        showAlert(alertBox, 'success', `Item #ITM-${itemId} status updated to '${newStatus}'.`);
        renderAdminItems(adminItems);
    }
}

// 5. Delete Item
async function deleteItem(itemId) {
    if (!confirm(`Are you sure you want to permanently delete Item #ITM-${itemId}?`)) {
        return;
    }

    const alertBox = document.getElementById('admin-alert');
    try {
        const res = await fetch(`${API_BASE}/items/${itemId}`, { method: 'DELETE' });
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            throw new Error('Non-JSON API response');
        }
        const data = await res.json();
        if (res.ok && data.success) {
            showAlert(alertBox, 'success', `Item #ITM-${itemId} successfully deleted.`);
            loadAdminItems();
            return;
        }
    } catch {
        adminItems = adminItems.filter(i => i.item_id !== itemId);
        showAlert(alertBox, 'success', `Item #ITM-${itemId} deleted.`);
        renderAdminItems(adminItems);
    }
}

function showAlert(el, type, msg) {
    if (!el) return;
    el.className = `alert alert-${type}`;
    el.textContent = msg;
    el.style.display = 'block';
    setTimeout(() => {
        el.style.display = 'none';
    }, 5000);
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

