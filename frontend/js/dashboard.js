// ============================================================
// DASHBOARD LOGIC (Live API with Demo Fallback)
// ============================================================

const API_BASE = window.CAMPUS_API_BASE || '/api';

// Fallback initial data in case the backend server is not currently running
const FALLBACK_DASHBOARD = {
    stats: {
        totalLost: 9,
        totalFound: 13,
        pendingClaims: 5,
        returnedItems: 2
    },
    categoryStats: [
        { category: 'Electronics', count: 7 },
        { category: 'Personal Accessories', count: 4 },
        { category: 'Bags & Wallets', count: 3 },
        { category: 'Cards & IDs', count: 2 },
        { category: 'Books & Stationery', count: 2 },
        { category: 'Keys', count: 2 },
        { category: 'Clothing', count: 2 }
    ],
    recentItems: [
        { item_id: 22, title: 'Lab Coat with BioTech Logo', category: 'Clothing', item_type: 'FOUND', item_status: 'OPEN', report_date: '2026-10-22', reporter_name: 'Ishita Sen', location_name: 'Mechanical Workshop Bay 2' },
        { item_id: 21, title: 'Black Umbrella with Automatic Button', category: 'Personal Accessories', item_type: 'LOST', item_status: 'OPEN', report_date: '2026-10-21', reporter_name: 'Ananya Iyer', location_name: 'Campus Cafeteria & Food Court' },
        { item_id: 20, title: 'Brown Leather Ladies Handbag', category: 'Bags & Wallets', item_type: 'FOUND', item_status: 'OPEN', report_date: '2026-10-20', reporter_name: 'Sneha Kulkarni', location_name: 'Auditorium Hall A' },
        { item_id: 19, title: 'Dell 65W Barrel Pin Laptop Charger', category: 'Electronics', item_type: 'LOST', item_status: 'OPEN', report_date: '2026-10-19', reporter_name: 'Kabir Mehta', location_name: 'Advanced Computing Lab 3' },
        { item_id: 18, title: 'Steel Car Key - Hyundai', category: 'Keys', item_type: 'LOST', item_status: 'OPEN', report_date: '2026-10-18', reporter_name: 'Siddharth Jain', location_name: 'Auditorium Hall A' },
        { item_id: 17, title: 'SBI Global RuPay Debit Card', category: 'Cards & IDs', item_type: 'FOUND', item_status: 'OPEN', report_date: '2026-10-17', reporter_name: 'Rhea Chawla', location_name: 'Campus Cafeteria & Food Court' }
    ]
};

document.addEventListener('DOMContentLoaded', async () => {
    loadDashboard();
});

async function loadDashboard() {
    try {
        const response = await fetch(`${API_BASE}/dashboard`);
        if (!response.ok) throw new Error('Network response error');
        const data = await response.json();
        if (data.success) {
            renderDashboard(data);
            return;
        }
    } catch (err) {
        console.warn('Backend API unavailable, displaying pre-loaded sample data:', err.message);
        renderDashboard(FALLBACK_DASHBOARD);
    }
}

function renderDashboard(data) {
    const stats = data.stats || {};
    document.getElementById('stat-lost').textContent = stats.totalLost ?? 0;
    document.getElementById('stat-found').textContent = stats.totalFound ?? 0;
    document.getElementById('stat-pending').textContent = stats.pendingClaims ?? 0;
    document.getElementById('stat-returned').textContent = stats.returnedItems ?? 0;

    // Render Recent Items Table
    const tbody = document.getElementById('recent-items-body');
    if (data.recentItems && data.recentItems.length > 0) {
        tbody.innerHTML = data.recentItems.map(item => `
            <tr>
                <td><span class="badge ${item.item_type === 'LOST' ? 'badge-lost' : 'badge-found'}">${item.item_type}</span></td>
                <td><strong>${escapeHtml(item.title)}</strong></td>
                <td>${escapeHtml(item.category)}</td>
                <td>${escapeHtml(item.location_name)}</td>
                <td>${item.report_date}</td>
                <td>${escapeHtml(item.reporter_name || 'Student')}</td>
                <td><span class="badge badge-${item.item_status.toLowerCase()}">${item.item_status}</span></td>
                <td>
                    <a href="browse.html?id=${item.item_id}" class="btn btn-secondary btn-sm">Inspect</a>
                </td>
            </tr>
        `).join('');
    } else {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state">No recent belongings reported yet.</td></tr>`;
    }

    // Render Category Distribution Pills
    const catContainer = document.getElementById('category-distribution');
    if (data.categoryStats && data.categoryStats.length > 0) {
        catContainer.innerHTML = data.categoryStats.map(c => `
            <div style="background: #f1f5f9; border: 1px solid #cbd5e1; padding: 0.5rem 1rem; border-radius: 20px; font-size: 0.88rem; display: flex; align-items: center; gap: 0.5rem;">
                <span style="font-weight: 600;">${escapeHtml(c.category)}</span>
                <span style="background: #1e3a8a; color: white; border-radius: 9999px; padding: 2px 8px; font-size: 0.75rem; font-weight: 700;">${c.count}</span>
            </div>
        `).join('');
    }
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

