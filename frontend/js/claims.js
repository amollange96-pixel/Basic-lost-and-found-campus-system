// ============================================================
// MY CLAIMS PAGE (Tracking Claims & SQL Joins Display)
// ============================================================

const API_BASE = window.CAMPUS_API_BASE || '/api';

const SAMPLE_CLAIMS = [
    { claim_id: 1, claim_date: '2026-10-03', item_title: 'Blue Fastrack Water Bottle', item_category: 'Personal Accessories', claimant_name: 'Pooja Nair', claimant_email: 'pooja.nair@campus.edu', claim_description: 'This is my blue Fastrack steel bottle, had it in Lab 3 during Python practical.', location_name: 'Advanced Computing Lab 3', claim_status: 'PENDING', reviewer_name: null },
    { claim_id: 2, claim_date: '2026-10-04', item_title: 'Student Smart ID Card - Aarav Sharma', item_category: 'Cards & IDs', claimant_name: 'Aarav Sharma', claimant_email: 'aarav.sharma@campus.edu', claim_description: 'My lost ID card has my roll number 2024CS042 and my photo on it.', location_name: 'Campus Cafeteria & Food Court', claim_status: 'APPROVED', reviewer_name: 'Prof. Ramesh Kulkarni' },
    { claim_id: 3, claim_date: '2026-10-06', item_title: 'Casio FX-991CW Scientific Calculator', item_category: 'Electronics', claimant_name: 'Rohan Verma', claimant_email: 'rohan.verma@campus.edu', claim_description: 'My Casio calculator has my initials "RV" scratched on the inside battery flap.', location_name: 'Central Library Reading Hall', claim_status: 'APPROVED', reviewer_name: 'Prof. Ramesh Kulkarni' },
    { claim_id: 4, claim_date: '2026-10-07', item_title: 'Casio FX-991CW Scientific Calculator', item_category: 'Electronics', claimant_name: 'Manish Gupta', claimant_email: 'manish.g@campus.edu', claim_description: 'I also lost a Casio 991CW calculator in the library yesterday.', location_name: 'Central Library Reading Hall', claim_status: 'REJECTED', reviewer_name: 'Prof. Ramesh Kulkarni' },
    { claim_id: 5, claim_date: '2026-10-08', item_title: 'Set of 3 Bike & Hostel Keys', item_category: 'Keys', claimant_name: 'Sneha Kulkarni', claimant_email: 'sneha.k@campus.edu', claim_description: 'Keys belong to my room 204 in Hostel B plus my Honda Activa key.', location_name: 'Main Sports Complex & Gymnasium', claim_status: 'APPROVED', reviewer_name: 'Dr. Sunita Deshpande' },
    { claim_id: 6, claim_date: '2026-10-10', item_title: 'Wildcraft Black & Orange College Backpack', item_category: 'Bags & Wallets', claimant_name: 'Vikram Rao', claimant_email: 'vikram.rao@campus.edu', claim_description: 'Backpack contains my Electrical Machines handwritten notes on page 1-40.', location_name: 'Auditorium Hall A', claim_status: 'PENDING', reviewer_name: null },
    { claim_id: 7, claim_date: '2026-10-11', item_title: 'Apple AirPods Pro 2nd Gen Case', item_category: 'Electronics', claimant_name: 'Aditya Joshi', claimant_email: 'aditya.joshi@campus.edu', claim_description: 'AirPods case has laser engraving "AJ" which matches my initials Aditya Joshi.', location_name: 'Campus Cafeteria & Food Court', claim_status: 'APPROVED', reviewer_name: 'Prof. Ramesh Kulkarni' },
    { claim_id: 8, claim_date: '2026-10-12', item_title: 'Spectacles in Ray-Ban Hard Case', item_category: 'Personal Accessories', claimant_name: 'Ananya Iyer', claimant_email: 'ananya.iyer@campus.edu', claim_description: 'The Ray-Ban spectacles have power -1.5 on left and -1.75 on right eye.', location_name: 'Central Library Reading Hall', claim_status: 'PENDING', reviewer_name: null }
];

document.addEventListener('DOMContentLoaded', async () => {
    await populateStudentFilter();
    document.getElementById('btn-filter-claims').addEventListener('click', loadClaims);
    document.getElementById('claim-status-filter').addEventListener('change', loadClaims);
    document.getElementById('claim-student-filter').addEventListener('change', loadClaims);
    loadClaims();
});

async function populateStudentFilter() {
    const studentSelect = document.getElementById('claim-student-filter');
    try {
        const res = await fetch(`${API_BASE}/items/meta/students`);
        const json = await res.json();
        if (json.success) {
            json.data.forEach(s => {
                const opt = document.createElement('option');
                opt.value = s.student_id;
                opt.textContent = `${s.name} (${s.department})`;
                studentSelect.appendChild(opt);
            });
        }
    } catch {
        // Ignored in fallback mode
    }
}

async function loadClaims() {
    const status = document.getElementById('claim-status-filter').value;
    const studentId = document.getElementById('claim-student-filter').value;

    const params = new URLSearchParams();
    if (status !== 'ALL') params.append('status', status);
    if (studentId) params.append('student_id', studentId);

    try {
        const res = await fetch(`${API_BASE}/claims?${params.toString()}`);
        if (!res.ok) throw new Error('API offline');
        const data = await res.json();
        if (data.success) {
            renderClaims(data.data);
            return;
        }
    } catch {
        let filtered = SAMPLE_CLAIMS;
        if (status !== 'ALL') filtered = filtered.filter(c => c.claim_status === status);
        if (studentId) filtered = filtered.filter(c => String(c.student_id || '') === String(studentId));
        renderClaims(filtered);
    }
}

function renderClaims(claims) {
    const tbody = document.getElementById('claims-table-body');
    document.getElementById('claim-count').textContent = claims.length;

    if (!claims || claims.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state">No claims found matching the filter.</td></tr>`;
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
                ${c.claimant_email ? `<span style="font-size: 0.78rem; color: #64748b; display: block;">${escapeHtml(c.claimant_email)}</span>` : ''}
            </td>
            <td style="max-width: 250px;">
                <p style="font-size: 0.85rem; color: #334155; line-height: 1.4;">${escapeHtml(c.claim_description)}</p>
            </td>
            <td>${escapeHtml(c.location_name || 'Campus')}</td>
            <td>
                <span class="badge badge-${c.claim_status.toLowerCase()}">${c.claim_status}</span>
            </td>
            <td>
                <span style="font-size: 0.82rem; color: #475569;">
                    ${c.reviewer_name ? `Verified by ${escapeHtml(c.reviewer_name)}` : '⏳ Pending Review'}
                </span>
            </td>
        </tr>
    `).join('');
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

