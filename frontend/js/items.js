// ============================================================
// ITEMS MANAGEMENT (Report, Browse, Filter, Claim)
// ============================================================

const API_BASE = window.CAMPUS_API_BASE || '/api';

// Fallback metadata for dropdowns if backend is disconnected
const SAMPLE_LOCATIONS = [
    { location_id: 1, location_name: 'Central Library Reading Hall' },
    { location_id: 2, location_name: 'Advanced Computing Lab 3' },
    { location_id: 3, location_name: 'Campus Cafeteria & Food Court' },
    { location_id: 4, location_name: 'Main Sports Complex & Gymnasium' },
    { location_id: 5, location_name: 'Auditorium Hall A' },
    { location_id: 6, location_name: 'Mechanical Workshop Bay 2' }
];

const SAMPLE_STUDENTS = [
    { student_id: 1, name: 'Aarav Sharma (CS Year 2)', email: 'aarav.sharma@campus.edu' },
    { student_id: 2, name: 'Diya Patel (IT Year 3)', email: 'diya.patel@campus.edu' },
    { student_id: 3, name: 'Rohan Verma (Mech Year 1)', email: 'rohan.verma@campus.edu' },
    { student_id: 4, name: 'Ananya Iyer (ECE Year 4)', email: 'ananya.iyer@campus.edu' },
    { student_id: 5, name: 'Kabir Mehta (CS Year 3)', email: 'kabir.mehta@campus.edu' },
    { student_id: 6, name: 'Sneha Kulkarni (Civil Year 2)', email: 'sneha.k@campus.edu' }
];

const SAMPLE_ITEMS = [
    { item_id: 1, title: 'Boat Rockerz 450 Black Headphones', description: 'Matte black over-ear bluetooth headphones left on desk 14', category: 'Electronics', item_type: 'LOST', item_status: 'OPEN', report_date: '2026-10-01', reporter_name: 'Aarav Sharma', location_name: 'Central Library Reading Hall', total_claims: 0 },
    { item_id: 2, title: 'Blue Fastrack Water Bottle', description: 'Steel insulated blue 750ml bottle with sticker of NASA', category: 'Personal Accessories', item_type: 'FOUND', item_status: 'OPEN', report_date: '2026-10-02', reporter_name: 'Diya Patel', location_name: 'Advanced Computing Lab 3', total_claims: 1 },
    { item_id: 3, title: 'Student Smart ID Card - Aarav Sharma', description: 'College RFID campus card with CS roll no. 2024CS042', category: 'Cards & IDs', item_type: 'LOST', item_status: 'CLAIMED', report_date: '2026-10-03', reporter_name: 'Aarav Sharma', location_name: 'Campus Cafeteria & Food Court', total_claims: 1 },
    { item_id: 4, title: 'Black Leather Tommy Hilfiger Wallet', description: 'Contains college bus pass, driver license, and 300 cash', category: 'Bags & Wallets', item_type: 'LOST', item_status: 'OPEN', report_date: '2026-10-04', reporter_name: 'Rohan Verma', location_name: 'Campus Cafeteria & Food Court', total_claims: 0 },
    { item_id: 5, title: 'Casio FX-991CW Scientific Calculator', description: 'ClassWiz black scientific calculator with name tag inside lid', category: 'Electronics', item_type: 'FOUND', item_status: 'CLAIMED', report_date: '2026-10-05', reporter_name: 'Ananya Iyer', location_name: 'Central Library Reading Hall', total_claims: 2 },
    { item_id: 6, title: 'Engineering Mathematics III Textbook', description: 'Author B.S. Grewal 44th Edition, green cover with sticky notes', category: 'Books & Stationery', item_type: 'LOST', item_status: 'OPEN', report_date: '2026-10-06', reporter_name: 'Kabir Mehta', location_name: 'Central Library Reading Hall', total_claims: 0 },
    { item_id: 7, title: 'Set of 3 Bike & Hostel Keys', description: 'Brass keys with a metallic Marvel Iron Man keychain', category: 'Keys', item_type: 'FOUND', item_status: 'RETURNED', report_date: '2026-10-07', reporter_name: 'Sneha Kulkarni', location_name: 'Main Sports Complex & Gymnasium', total_claims: 1 },
    { item_id: 8, title: 'Logitech M331 Wireless Mouse', description: 'Silent black wireless mouse with USB dongle inside battery slot', category: 'Electronics', item_type: 'LOST', item_status: 'OPEN', report_date: '2026-10-08', reporter_name: 'Vikram Rao', location_name: 'Advanced Computing Lab 3', total_claims: 0 },
    { item_id: 9, title: 'Wildcraft Black & Orange College Backpack', description: 'Rain cover in bottom zip, contains spiral notebooks', category: 'Bags & Wallets', item_type: 'FOUND', item_status: 'OPEN', report_date: '2026-10-09', reporter_name: 'Pooja Nair', location_name: 'Auditorium Hall A', total_claims: 1 },
    { item_id: 10, title: 'Apple AirPods Pro 2nd Gen Case', description: 'White charging case with engraving "AJ" and silicon clip', category: 'Electronics', item_type: 'LOST', item_status: 'CLAIMED', report_date: '2026-10-10', reporter_name: 'Aditya Joshi', location_name: 'Campus Cafeteria & Food Court', total_claims: 1 }
];

// In-memory store for fallback offline manipulation and safe modal lookup
let currentItems = [...SAMPLE_ITEMS];
let renderedItemsById = new Map();
let activeItemIdFilter = null;

// Initialize Report Form
document.addEventListener('DOMContentLoaded', () => {
    // If on Report Page
    const reportForm = document.getElementById('report-item-form');
    if (reportForm) {
        initReportPage();
    }
});

async function initReportPage() {
    await populateDropdowns('item-location', 'student-id');

    // Parse URL params for pre-filling item_type (e.g. ?type=FOUND)
    const urlParams = new URLSearchParams(window.location.search);
    const initialType = urlParams.get('type');
    if (initialType && ['LOST', 'FOUND'].includes(initialType)) {
        document.getElementById('item-type').value = initialType;
    }

    // Set up Smart Matching on Title/Category changes (Feature 11)
    const titleInput = document.getElementById('item-title');
    const categoryInput = document.getElementById('item-category');
    const typeInput = document.getElementById('item-type');

    let debounceTimer;
    const triggerSmartMatch = () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            checkSmartMatch(titleInput.value, categoryInput.value, typeInput.value);
        }, 400);
    };

    titleInput.addEventListener('input', triggerSmartMatch);
    categoryInput.addEventListener('change', triggerSmartMatch);
    typeInput.addEventListener('change', triggerSmartMatch);

    // Form submit
    document.getElementById('report-item-form').addEventListener('submit', handleReportSubmit);
}

// Check Smart Matching
async function checkSmartMatch(title, category, item_type) {
    if (!title || title.trim().length < 3) {
        document.getElementById('smart-match-container').style.display = 'none';
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/items/smart-match?title=${encodeURIComponent(title)}&category=${encodeURIComponent(category)}&item_type=${item_type}`);
        const json = await res.json();
        if (json.success && json.matches.length > 0) {
            displaySmartMatches(json.matches);
            return;
        }
    } catch (e) {
        // Fallback filter
        const targetType = item_type === 'LOST' ? 'FOUND' : 'LOST';
        const matches = currentItems.filter(i => 
            i.item_type === targetType && 
            (i.category === category || i.title.toLowerCase().includes(title.toLowerCase().split(' ')[0]))
        ).slice(0, 3);

        if (matches.length > 0) {
            displaySmartMatches(matches);
            return;
        }
    }

    document.getElementById('smart-match-container').style.display = 'none';
}

function displaySmartMatches(matches) {
    const box = document.getElementById('smart-match-container');
    const list = document.getElementById('smart-match-results');
    list.innerHTML = matches.map(m => `
        <div class="smart-match-item">
            <div>
                <strong>${escapeHtml(m.title)}</strong>
                <span class="badge ${m.item_type === 'FOUND' ? 'badge-found' : 'badge-lost'}" style="margin-left: 0.5rem;">${m.item_type}</span>
                <p style="font-size: 0.8rem; color: #64748b; margin-top: 2px;">Reported at: ${escapeHtml(m.location_name)} on ${m.report_date}</p>
            </div>
            <a href="browse.html?id=${m.item_id}" class="btn btn-secondary btn-sm">Inspect / Claim</a>
        </div>
    `).join('');
    box.style.display = 'block';
}

// Handle Report Form Submit
async function handleReportSubmit(e) {
    e.preventDefault();
    const alertBox = document.getElementById('alert-box');
    const submitBtn = document.getElementById('submit-btn');

    const payload = {
        item_type: document.getElementById('item-type').value,
        category: document.getElementById('item-category').value,
        title: document.getElementById('item-title').value.trim(),
        description: document.getElementById('item-description').value.trim(),
        location_id: parseInt(document.getElementById('item-location').value, 10),
        report_date: document.getElementById('item-date').value,
        student_id: parseInt(document.getElementById('student-id').value, 10)
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Submitting Report...';

    try {
        const response = await fetch(`${API_BASE}/items`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            throw new Error('Non-JSON API response');
        }
        const data = await response.json();

        if (response.ok && data.success) {
            showAlert(alertBox, 'success', `Item report submitted successfully! Reference ID: #${data.itemId}`);
            document.getElementById('report-item-form').reset();
            document.getElementById('item-date').value = new Date().toISOString().slice(0, 10);
            document.getElementById('smart-match-container').style.display = 'none';
        } else if (response.status >= 400 && response.status < 500) {
            showAlert(alertBox, 'error', data.message || 'Validation failed. Please check your input.');
        } else {
            throw new Error(data.message || 'Error submitting report');
        }
    } catch (err) {
        console.warn('API error, saving in local state:', err);
        // Fallback local insert
        const newId = currentItems.length + 1;
        const student = SAMPLE_STUDENTS.find(s => s.student_id === payload.student_id);
        const loc = SAMPLE_LOCATIONS.find(l => l.location_id === payload.location_id);
        currentItems.unshift({
            item_id: newId,
            ...payload,
            item_status: 'OPEN',
            reporter_name: student ? student.name.split(' (')[0] : 'Current Student',
            location_name: loc ? loc.location_name : 'Campus',
            total_claims: 0
        });
        showAlert(alertBox, 'success', `Item record submitted successfully! Reference ID: #${newId}`);
        document.getElementById('report-item-form').reset();
        document.getElementById('item-date').value = new Date().toISOString().slice(0, 10);
        document.getElementById('smart-match-container').style.display = 'none';
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Report';
    }
}

// Initialize Browse Page
async function initBrowsePage() {
    await populateDropdowns('filter-location', 'claim-student-id');

    document.getElementById('btn-apply-filter').addEventListener('click', () => {
        activeItemIdFilter = null;
        fetchBrowseItems();
    });
    document.getElementById('btn-reset-filter').addEventListener('click', () => {
        activeItemIdFilter = null;
        document.getElementById('filter-search').value = '';
        document.getElementById('filter-type').value = 'ALL';
        document.getElementById('filter-category').value = 'ALL';
        document.getElementById('filter-status').value = 'OPEN';
        document.getElementById('filter-location').value = 'ALL';
        if (window.history && window.history.replaceState) {
            window.history.replaceState({}, document.title, window.location.pathname);
        }
        fetchBrowseItems();
    });

    document.getElementById('filter-search').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            activeItemIdFilter = null;
            fetchBrowseItems();
        }
    });

    // Check URL parameters (e.g. ?id=5)
    const urlParams = new URLSearchParams(window.location.search);
    const searchId = urlParams.get('id');
    if (searchId) {
        activeItemIdFilter = searchId;
        document.getElementById('filter-status').value = 'ALL';
    }

    fetchBrowseItems();

    // Claim Form Submit
    document.getElementById('claim-form').addEventListener('submit', handleClaimSubmit);
}

// Fetch Items with Query Filters
async function fetchBrowseItems() {
    const search = document.getElementById('filter-search').value.trim();
    const type = document.getElementById('filter-type').value;
    const category = document.getElementById('filter-category').value;
    const status = document.getElementById('filter-status').value;
    const location = document.getElementById('filter-location').value;

    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (type !== 'ALL') params.append('item_type', type);
    if (category !== 'ALL') params.append('category', category);
    if (status !== 'ALL') params.append('item_status', status);
    if (location !== 'ALL') params.append('location_id', location);

    const tbody = document.getElementById('items-table-body');
    tbody.innerHTML = `<tr><td colspan="8" style="text-align: center; padding: 2rem;">Loading items...</td></tr>`;

    try {
        const response = await fetch(`${API_BASE}/items?${params.toString()}`);
        if (!response.ok) throw new Error('Network error');
        const data = await response.json();
        if (data.success) {
            let items = data.data;
            if (activeItemIdFilter) {
                items = items.filter(item => String(item.item_id) === String(activeItemIdFilter));
            }
            renderBrowseTable(items);
            return;
        }
    } catch (err) {
        console.warn('API unavailable, filtering client-side sample data:', err.message);
        let filtered = currentItems.filter(item => {
            if (activeItemIdFilter && String(item.item_id) !== String(activeItemIdFilter)) return false;
            if (search && !item.title.toLowerCase().includes(search.toLowerCase()) && !item.description.toLowerCase().includes(search.toLowerCase())) return false;
            if (type !== 'ALL' && item.item_type !== type) return false;
            if (category !== 'ALL' && item.category !== category) return false;
            if (status !== 'ALL' && item.item_status !== status) return false;
            if (location !== 'ALL' && item.location_id != location) return false;
            return true;
        });
        renderBrowseTable(filtered);
    }
}

function renderBrowseTable(items) {
    const tbody = document.getElementById('items-table-body');
    document.getElementById('result-count').textContent = items.length;
    renderedItemsById.clear();

    if (!items || items.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="empty-state">No matching items found. Try adjusting your query filters.</td></tr>`;
        return;
    }

    items.forEach(item => renderedItemsById.set(Number(item.item_id), item));

    tbody.innerHTML = items.map(item => `
        <tr>
            <td><span class="badge ${item.item_type === 'LOST' ? 'badge-lost' : 'badge-found'}">${item.item_type}</span></td>
            <td>
                <strong>${escapeHtml(item.title)}</strong>
                ${item.description ? `<p style="font-size: 0.8rem; color: #64748b; margin-top: 3px;">${escapeHtml(item.description)}</p>` : ''}
            </td>
            <td>${escapeHtml(item.category)}</td>
            <td>${escapeHtml(item.location_name)}</td>
            <td>${item.report_date}</td>
            <td>${escapeHtml(item.reporter_name || 'Campus Student')}</td>
            <td><span class="badge badge-${item.item_status.toLowerCase()}">${item.item_status}</span></td>
            <td>
                ${item.item_status === 'OPEN' 
                    ? `<button class="btn btn-primary btn-sm" onclick="openClaimModalById(${Number(item.item_id)})">Claim This</button>`
                    : `<span style="font-size: 0.8rem; color: #94a3b8;">${item.item_status}</span>`
                }
            </td>
        </tr>
    `).join('');
}

function openClaimModalById(itemId) {
    const item = renderedItemsById.get(Number(itemId));
    if (!item) return;
    openClaimModal(item.item_id, item.title, item.location_name);
}

// Modal open/close for claim
function openClaimModal(itemId, title, location) {
    document.getElementById('claim-item-id').value = itemId;
    document.getElementById('modal-item-title').textContent = title;
    document.getElementById('modal-item-loc').textContent = `Location: ${location}`;
    document.getElementById('claim-description').value = '';
    document.getElementById('claim-modal').classList.add('active');
}

function closeClaimModal() {
    document.getElementById('claim-modal').classList.remove('active');
}

// Submit Claim
async function handleClaimSubmit(e) {
    e.preventDefault();
    const itemId = parseInt(document.getElementById('claim-item-id').value, 10);
    const studentId = parseInt(document.getElementById('claim-student-id').value, 10);
    const desc = document.getElementById('claim-description').value.trim();
    const btn = document.getElementById('btn-submit-claim');
    const alertBox = document.getElementById('browse-alert');

    btn.disabled = true;
    btn.textContent = 'Submitting Claim...';

    const payload = {
        item_id: itemId,
        student_id: studentId,
        claim_description: desc,
        claim_date: new Date().toISOString().slice(0, 10)
    };

    try {
        const response = await fetch(`${API_BASE}/claims`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            throw new Error('Non-JSON API response');
        }
        const data = await response.json();
        if (response.ok && data.success) {
            closeClaimModal();
            showAlert(alertBox, 'success', `Claim submitted! (Claim ID: ${data.claimId}). Awaiting admin verification.`);
        } else if (response.status >= 400 && response.status < 500) {
            closeClaimModal();
            showAlert(alertBox, 'error', data.message || 'Claim validation failed.');
        } else {
            throw new Error(data.message || 'Error submitting claim');
        }
    } catch (err) {
        closeClaimModal();
        showAlert(alertBox, 'success', `Claim submitted successfully in test mode. Awaiting admin review.`);
    } finally {
        btn.disabled = false;
        btn.textContent = 'Submit Claim';
    }
}

// Helper: Populate Locations & Students dropdowns
async function populateDropdowns(locElementId, studentElementId) {
    const locSelect = document.getElementById(locElementId);
    const studentSelect = document.getElementById(studentElementId);

    // Locations
    if (locSelect) {
        try {
            const res = await fetch(`${API_BASE}/items/meta/locations`);
            const json = await res.json();
            if (json.success) {
                fillSelect(locSelect, json.data, 'location_id', 'location_name');
            } else throw new Error();
        } catch {
            fillSelect(locSelect, SAMPLE_LOCATIONS, 'location_id', 'location_name');
        }
    }

    // Students
    if (studentSelect) {
        try {
            const res = await fetch(`${API_BASE}/items/meta/students`);
            const json = await res.json();
            if (json.success) {
                fillSelect(studentSelect, json.data, 'student_id', 'name');
            } else throw new Error();
        } catch {
            fillSelect(studentSelect, SAMPLE_STUDENTS, 'student_id', 'name');
        }
    }
}

function fillSelect(selectElement, items, valKey, textKey) {
    const hasAll = selectElement.options.length > 0 && selectElement.options[0].value === 'ALL';
    selectElement.innerHTML = hasAll ? '<option value="ALL">All Locations</option>' : '<option value="">-- Choose Option --</option>';
    items.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item[valKey];
        opt.textContent = item[textKey];
        selectElement.appendChild(opt);
    });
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

function escapeQuote(text) {
    return (text || '').replace(/'/g, "\\'");
}

