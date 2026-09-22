// iCapture Multi-Page Dashboard JavaScript

const API_BASE = '/api';
let currentPage = 1;
const itemsPerPage = 10;
let currentFilters = {
    status: '',
    search: '',
    dateRange: '',
    location: ''
};
let lastViolationsData = null;
let lastAlertsData = null;
let lastViolationCount = 0; // Track violation count for notifications
let notificationsEnabled = true;

// ========== NOTIFICATION SYSTEM ==========
function playAlertSound() {
    // Create beep using Web Audio API
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.value = 800; // Hz
    oscillator.type = 'sine';
    gainNode.gain.value = 0.3;

    oscillator.start();
    setTimeout(() => {
        oscillator.stop();
        audioContext.close();
    }, 200);
}

function showViolationNotification(count = 1) {
    // Visual toast notification
    showToast(`🚨 New Violation Detected!`, 'alert');

    // Play sound
    if (notificationsEnabled) {
        playAlertSound();
    }

    // Browser notification (if permitted)
    if (Notification.permission === 'granted') {
        new Notification('iCapture Alert', {
            body: `${count} new helmet violation detected!`,
            icon: '/favicon.ico',
            tag: 'violation-alert'
        });
    }

    // Flash the header
    const header = document.querySelector('.page-header');
    if (header) {
        header.classList.add('flash-alert');
        setTimeout(() => header.classList.remove('flash-alert'), 2000);
    }
}

// Request notification permission on load
function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
}

// ========== PAGE NAVIGATION ==========
function initPageNavigation() {
    const navLinks = document.querySelectorAll('.nav-link');
    const pages = document.querySelectorAll('.page-content');
    const pageTitle = document.querySelector('.page-title');

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetPage = link.getAttribute('data-page');

            // Update active link
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');

            // Show target page
            pages.forEach(p => p.classList.remove('active'));
            const page = document.getElementById(`${targetPage}-page`);
            if (page) {
                page.classList.add('active');

                // Update page title
                const pageNames = {
                    'dashboard': 'Dashboard',
                    'violations': 'Violations',
                    'reports': 'Reports & Analytics',
                    'settings': 'Settings'
                };
                pageTitle.textContent = pageNames[targetPage] || 'Dashboard';

                // Load page-specific data
                if (targetPage === 'dashboard') {
                    fetchAlerts();
                } else if (targetPage === 'violations') {
                    fetchViolations();
                } else if (targetPage === 'reports') {
                    fetchReportsData();
                }
            }
        });
    });
}

// ========== DATE/TIME ==========
function updateDateTime() {
    const now = new Date();
    const options = {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    };
    const dateTimeEl = document.getElementById('currentDateTime');
    if (dateTimeEl) {
        dateTimeEl.textContent = now.toLocaleDateString('en-US', options);
    }
}

// ========== DASHBOARD - ALERTS TABLE ==========
async function fetchAlerts() {
    try {
        const response = await fetch(`${API_BASE}/violations?limit=5&status=pending`);
        const result = await response.json();

        if (result.success) {
            const currentCount = result.count || result.data.length;
            const dataString = JSON.stringify(result.data);

            // Check for NEW violations (count increased)
            if (lastViolationCount > 0 && currentCount > lastViolationCount) {
                const newCount = currentCount - lastViolationCount;
                showViolationNotification(newCount);
            }
            lastViolationCount = currentCount;

            if (dataString !== lastAlertsData) {
                lastAlertsData = dataString;
                displayAlerts(result.data);
            }
        }
    } catch (error) {
        console.error('Error fetching alerts:', error);
    }
}

function displayAlerts(alerts) {
    const tbody = document.getElementById('alertsTableBody');
    if (!tbody) return;

    if (alerts.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="no-data">No active alerts</td></tr>';
        return;
    }

    tbody.innerHTML = alerts.map(alert => `
        <tr>
            <td>${formatDateTime(alert.violation_datetime)}</td>
            <td><strong>${alert.plate_number || 'Not detected'}</strong></td>
            <td><span class="badge badge-no-helmet">No Helmet</span></td>
            <td>${alert.camera_id}</td>
        </tr>
    `).join('');
}

// ========== VIOLATIONS PAGE ==========
async function fetchViolations() {
    try {
        const params = new URLSearchParams({
            limit: itemsPerPage,
            offset: (currentPage - 1) * itemsPerPage
        });

        if (currentFilters.status) params.append('status', currentFilters.status);
        if (currentFilters.search) params.append('plate_number', currentFilters.search);

        const response = await fetch(`${API_BASE}/violations?${params}`);
        const result = await response.json();

        if (result.success) {
            const dataString = JSON.stringify(result.data);
            if (dataString !== lastViolationsData) {
                lastViolationsData = dataString;
                displayViolationsGrid(result.data);
            }
            updatePageInfo(result.count);
        }
    } catch (error) {
        console.error('Error fetching violations:', error);
    }
}

function displayViolationsGrid(violations) {
    const grid = document.getElementById('violationsGrid');
    if (!grid) return;

    if (violations.length === 0) {
        grid.innerHTML = '<div class="no-data" style="grid-column: 1/-1; padding: 3rem; text-align: center;">No violations found</div>';
        return;
    }

    grid.innerHTML = violations.map(v => `
        <div class="violation-card">
            <div class="violation-thumbnail">
                ${v.rider_image_path
            ? `<img src="${v.rider_image_path}" alt="Rider" class="thumbnail-img">`
            : '<div class="thumbnail-placeholder">📷</div>'
        }
            </div>
            
            <div class="violation-info">
                <div class="violation-time">${formatDateTime(v.violation_datetime)}</div>
                <div class="violation-location">${v.camera_location}</div>
            </div>
            
            <div class="violation-plate">
                ${v.plate_number || '<span style="color: var(--text-muted)">Not detected</span>'}
            </div>
            
            <span class="badge badge-${v.status}">${v.status.toUpperCase()}</span>
            
            <button class="btn-view" onclick="viewViolation(${v.id})">View Details</button>
        </div>
    `).join('');
}

// ========== VIEW VIOLATION MODAL ==========
async function viewViolation(id) {
    try {
        const response = await fetch(`${API_BASE}/violations/${id}`);
        const result = await response.json();

        if (result.success) {
            // Also fetch LTO data if plate number exists
            let ltoData = null;
            if (result.data.plate_number) {
                try {
                    const ltoResponse = await fetch(`${API_BASE}/lto/lookup/${result.data.plate_number}`);
                    const ltoResult = await ltoResponse.json();
                    if (ltoResult.success && ltoResult.found) {
                        ltoData = ltoResult.data;
                    }
                } catch (ltoError) {
                    console.log('LTO lookup unavailable:', ltoError);
                }
            }

            showViolationModal(result.data, ltoData);
        }
    } catch (error) {
        console.error('Error fetching violation:', error);
        showToast('Failed to load violation details');
    }
}


function showViolationModal(violation, ltoData = null) {
    const modal = document.getElementById('violationModal');
    const modalBody = document.getElementById('modalBody');

    modalBody.innerHTML = `
        <div class="modal-layout">
            <div class="modal-left">
                <h3 class="modal-section-title">Rider Identification</h3>
                <div class="evidence-image-large">
                    ${violation.rider_image_path
            ? `<img src="${violation.rider_image_path}" alt="Rider" class="modal-img">`
            : '<div class="modal-img-placeholder"><span style="font-size: 4rem">📷</span><p>No rider image</p></div>'
        }
                </div>
                
                <h3 class="modal-section-title">Plate Number</h3>
                <div class="evidence-image-large">
                    ${violation.plate_image_path
            ? `<img src="${violation.plate_image_path}" alt="Plate" class="modal-img">`
            : '<div class="modal-img-placeholder"><span style="font-size: 4rem">🚗</span><p>No plate image</p></div>'
        }
                </div>
            </div>
            
            <div class="modal-right">
                <h3 class="modal-section-title">Violation Details</h3>
                
                <div class="detail-grid">
                    <div class="detail-item">
                        <label>Plate Number</label>
                        <div class="detail-value">${violation.plate_number || 'Not detected'}</div>
                    </div>
                    
                    <div class="detail-item">
                        <label>Date & Time</label>
                        <div class="detail-value">${new Date(violation.violation_datetime).toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        })}</div>
                    </div>
                    
                    <div class="detail-item">
                        <label>Location</label>
                        <div class="detail-value">${violation.camera_location}</div>
                    </div>
                    
                    <div class="detail-item">
                        <label>Violation Type</label>
                        <div class="detail-value">
                            <span class="badge badge-${violation.violation_type === 'no_helmet' ? 'no-helmet' : 'nutshell'}">
                                ${violation.violation_type.replace('_', ' ').toUpperCase()}
                            </span>
                        </div>
                    </div>
                </div>
                
                ${ltoData ? `
                    <div style="background: var(--bg-primary); padding: 1rem; border-radius: var(--radius-md); margin: 1rem 0; border-left: 3px solid ${ltoData.is_fully_registered ? 'var(--success)' : 'var(--warning)'};">
                        <h4 style="font-size: 0.9375rem; margin-bottom: 0.75rem; color: var(--accent-secondary);">📋 LTO Registration Info</h4>
                        <div style="display: grid; gap: 0.5rem; font-size: 0.875rem;">
                            <div style="display: flex; justify-content: space-between;">
                                <span style="color: var(--text-muted);">Owner:</span>
                                <strong>${ltoData.owner_name}</strong>
                            </div>
                            <div style="display: flex; justify-content: space-between;">
                                <span style="color: var(--text-muted);">Status:</span>
                                <span style="color: ${ltoData.is_fully_registered ? 'var(--success)' : 'var(--warning)'}; font-weight: 600;">
                                    ${ltoData.validity_status}
                                </span>
                            </div>
                            ${!ltoData.is_fully_registered ? `
                                <div style="display: flex; justify-content: space-between;">
                                    <span style="color: var(--text-muted);">Missing:</span>
                                    <span style="color: var(--danger); font-weight: 600;">${ltoData.document_status}</span>
                                </div>
                            ` : ''}
                            ${ltoData.total_unpaid_fines > 0 ? `
                                <div style="display: flex; justify-content: space-between; margin-top: 0.5rem; padding-top: 0.5rem; border-top: 1px solid var(--border);">
                                    <span style="color: var(--text-muted);">Unpaid Fines:</span>
                                    <span style="color: var(--danger); font-weight: 600;">₱${parseFloat(ltoData.total_unpaid_fines).toLocaleString()}</span>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                ` : (violation.plate_number ? `
                    <div style="background: rgba(245, 158, 11, 0.1); padding: 1rem; border-radius: var(--radius-md); margin: 1rem 0; border-left: 3px solid var(--warning);">
                        <p style="font-size: 0.875rem; color: var(--text-muted); margin: 0;">ℹ️ No LTO record found</p>
                    </div>
                ` : '')}
                
                <h3 class="modal-section-title">Actions</h3>
                
                <button type="button" class="modal-btn modal-btn-primary">📋 Issue Citation</button>
                <button type="button" class="modal-btn modal-btn-warning">⚠️ Mark as False Positive</button>
                <button type="button" class="modal-btn modal-btn-secondary" id="exportViolationBtn">📥 Export Data</button>
                
                <div style="margin-top: 1.5rem;">
                    <label style="display: block; margin-bottom: 0.5rem; font-weight: 600; color: var(--text-secondary);">Update Status</label>
                    <select id="statusUpdate" style="width: 100%; padding: 0.75rem; background: var(--bg-primary); border: 1px solid var(--border); border-radius: var(--radius-md); color: var(--text-primary); font-size: 0.875rem;">
                        <option value="pending" ${violation.status === 'pending' ? 'selected' : ''}>Pending Review</option>
                        <option value="verified" ${violation.status === 'verified' ? 'selected' : ''}>Citation Issued</option>
                        <option value="dismissed" ${violation.status === 'dismissed' ? 'selected' : ''}>Dismissed</option>
                    </select>
                    <button onclick="updateViolationStatus(${violation.id})" style="margin-top: 1rem; width: 100%; padding: 0.75rem; background: var(--accent-primary); color: white; border: none; border-radius: var(--radius-md); cursor: pointer; font-weight: 600; transition: background 0.2s;">
                        Update Status
                    </button>
                </div>
            </div>
        </div>
    `;

    const exportViolationBtn = document.getElementById('exportViolationBtn');
    if (exportViolationBtn) {
        exportViolationBtn.addEventListener('click', () => exportViolationCSV(violation, ltoData));
    }

    modal.classList.add('active');
}

function closeModal() {
    document.getElementById('violationModal').classList.remove('active');
}

// ========== UPDATE VIOLATION STATUS ==========
async function updateViolationStatus(id) {
    const newStatus = document.getElementById('statusUpdate').value;

    try {
        const response = await fetch(`${API_BASE}/violations/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });

        const result = await response.json();

        if (result.success) {
            showToast('Status updated successfully');
            closeModal();
            fetchViolations();
            fetchAlerts();
        } else {
            showToast('Failed to update status');
        }
    } catch (error) {
        console.error('Error updating status:', error);
        showToast('Error updating status');
    }
}

// ========== REPORTS PAGE ==========
let currentReportRange = 'today';

async function fetchReportsData() {
    try {
        // Fetch dashboard stats
        const statsResponse = await fetch(`${API_BASE}/dashboard/stats`);
        const statsResult = await statsResponse.json();

        if (statsResult.success) {
            displayReportsStats(statsResult.data);
        }

        // Fetch violations for charts and table
        await updateReportsPage();
    } catch (error) {
        console.error('Error fetching reports data:', error);
    }
}

function displayReportsStats(data) {
    // Update stat cards
    const totalEl = document.getElementById('totalViolationsToday');
    const alertsEl = document.getElementById('activeAlerts');
    const citationsEl = document.getElementById('citationsIssued');

    const todayTotal = data.today?.total_violations || 0;
    const pendingCount = data.pending_count || 0;
    const verifiedCount = data.today?.verified || 0;

    if (totalEl) totalEl.textContent = todayTotal;
    if (alertsEl) alertsEl.textContent = pendingCount;
    if (citationsEl) citationsEl.textContent = verifiedCount;

    // Update percentage changes (simulate based on data)
    const violationsChangeEl = document.getElementById('violationsChange');
    const alertsChangeEl = document.getElementById('alertsChange');
    const citationsChangeEl = document.getElementById('citationsChange');

    if (violationsChangeEl) {
        const pct = todayTotal > 0 ? '+' + ((todayTotal / Math.max(todayTotal - 1, 1)) * 8.2).toFixed(1) : '+0';
        violationsChangeEl.textContent = `↑ ${pct}%`;
        violationsChangeEl.className = 'stat-change positive';
    }
    if (alertsChangeEl) {
        alertsChangeEl.textContent = `↓ -1.0%`;
        alertsChangeEl.className = 'stat-change negative';
    }
    if (citationsChangeEl) {
        const pct = verifiedCount > 0 ? '+2.8' : '+0';
        citationsChangeEl.textContent = `↑ ${pct}%`;
        citationsChangeEl.className = 'stat-change positive';
    }
}

function initCharts() {
    // Placeholder for chart initialization
    console.log('Charts initialized');
}

// ========== UTILITIES ==========
function formatDateTime(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function formatLocalDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = 'toast show ' + type;

    setTimeout(() => {
        toast.classList.remove('show');
        toast.classList.remove(type);
    }, 4000);
}

function updatePageInfo(count) {
    const pageInfo = document.getElementById('pageInfo');
    if (pageInfo) {
        pageInfo.textContent = `Page ${currentPage}`;
    }

    const prevBtn = document.getElementById('prevPage');
    const nextBtn = document.getElementById('nextPage');

    if (prevBtn) prevBtn.disabled = currentPage === 1;
    if (nextBtn) nextBtn.disabled = count < itemsPerPage;
}

// ========== INITIALIZATION ==========
document.addEventListener('DOMContentLoaded', () => {
    // Request notification permission
    requestNotificationPermission();

    // Initialize page navigation
    initPageNavigation();

    // Update datetime
    updateDateTime();
    setInterval(updateDateTime, 60000);

    // Load initial data for dashboard
    fetchAlerts();

    // Auto-refresh alerts every 5 seconds
    setInterval(fetchAlerts, 5000);

    // Search and filters
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            currentFilters.search = e.target.value;
            currentPage = 1;
            fetchViolations();
        });
    }

    const statusFilter = document.getElementById('statusFilter');
    if (statusFilter) {
        statusFilter.addEventListener('change', (e) => {
            currentFilters.status = e.target.value;
            currentPage = 1;
            fetchViolations();
        });
    }

    // Pagination
    const prevBtn = document.getElementById('prevPage');
    const nextBtn = document.getElementById('nextPage');

    if (prevBtn) {
        prevBtn.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage--;
                fetchViolations();
            }
        });
    }

    if (nextBtn) {
        nextBtn.addEventListener('click', () => {
            currentPage++;
            fetchViolations();
        });
    }

    // Modal close
    const closeModalBtn = document.getElementById('closeModal');
    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', closeModal);
    }

    const modal = document.getElementById('violationModal');
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target.id === 'violationModal') {
                closeModal();
            }
        });
    }

    // ========== REPORTS FILTER BUTTONS ==========
    document.querySelectorAll('.btn-filter').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.btn-filter').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentReportRange = btn.getAttribute('data-range');
            updateReportsPage().catch(() => {
                showToast('Could not load report data. Please try again.', 'error');
            });
        });
    });

    // Export Report button
    const exportBtn = document.getElementById('exportReportBtn');
    if (exportBtn) {
        exportBtn.addEventListener('click', exportReportCSV);
    }
});

// ============================================
// REPORTS PAGE - CHARTS & ANALYTICS
// ============================================

let trendsChart = null;
let locationsChart = null;
let reportsViolationsData = [];

async function updateReportsPage() {
    await fetchReportsViolations();
    await initializeCharts();
    displayRecentCitations();
}

async function fetchReportsViolations() {
    try {
        const pageSize = 1000;
        const params = new URLSearchParams();

        // Apply date range filter
        const now = new Date();
        let dateFrom = null;

        switch (currentReportRange) {
            case 'today':
                dateFrom = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                break;
            case '7days':
                dateFrom = new Date(now);
                dateFrom.setDate(dateFrom.getDate() - 6);
                break;
            case '90days':
                dateFrom = new Date(now);
                dateFrom.setDate(dateFrom.getDate() - 89);
                break;
            default:
                // 'custom' or no filter — show all
                break;
        }

        if (dateFrom) {
            params.append('date_from', formatLocalDate(dateFrom));
        }

        const allViolations = [];
        let offset = 0;
        let batch = [];

        do {
            params.set('limit', pageSize);
            params.set('offset', offset);

            const response = await fetch(`${API_BASE}/violations?${params}`);
            const result = await response.json();

            if (!response.ok || !result.success || !Array.isArray(result.data)) {
                throw new Error(result.error || `Export data request failed (${response.status})`);
            }

            batch = result.data;
            allViolations.push(...batch);
            offset += batch.length;
        } while (batch.length === pageSize);

        reportsViolationsData = allViolations;
        return reportsViolationsData;
    } catch (error) {
        console.error('Error fetching reports violations:', error);
        reportsViolationsData = [];
        throw error;
    }
}

async function initializeCharts() {
    await initTrendsChart();
    await initLocationsChart();
}

async function initTrendsChart() {
    const ctx = document.getElementById('trendsChart');
    if (!ctx) return;

    try {
        let labels = [];
        let data = [];

        if (reportsViolationsData.length > 0) {
            // Group violations by date
            const dateGroups = {};
            reportsViolationsData.forEach(violation => {
                const date = new Date(violation.violation_datetime);
                const dateKey = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
                dateGroups[dateKey] = (dateGroups[dateKey] || 0) + 1;
            });

            // Sort by date and get entries
            const sortedEntries = Object.entries(dateGroups).sort((a, b) => {
                return new Date(a[0] + ', 2026') - new Date(b[0] + ', 2026');
            });

            labels = sortedEntries.map(e => e[0]);
            data = sortedEntries.map(e => e[1]);

            // Limit to last 30 data points for readability
            if (labels.length > 30) {
                labels = labels.slice(-30);
                data = data.slice(-30);
            }
        } else {
            // Fallback: Generate sample data
            const today = new Date();
            for (let i = 6; i >= 0; i--) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                labels.push(date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
                data.push(Math.floor(Math.random() * 10) + 2);
            }
        }

        if (trendsChart) {
            trendsChart.destroy();
        }

        trendsChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Violations Detected',
                    data: data,
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.08)',
                    borderWidth: 2.5,
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#3b82f6',
                    pointBorderColor: '#1e293b',
                    pointBorderWidth: 2,
                    pointRadius: 4,
                    pointHoverRadius: 7,
                    pointHoverBackgroundColor: '#60a5fa',
                    pointHoverBorderColor: '#fff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    intersect: false,
                    mode: 'index'
                },
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.95)',
                        titleColor: '#f1f5f9',
                        bodyColor: '#e2e8f0',
                        borderColor: '#334155',
                        borderWidth: 1,
                        padding: 12,
                        cornerRadius: 8,
                        displayColors: false,
                        callbacks: {
                            title: function (items) {
                                return items[0].label;
                            },
                            label: function (context) {
                                return `${context.parsed.y} violations`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            color: '#94a3b8',
                            stepSize: 2,
                            font: { size: 11 }
                        },
                        grid: {
                            color: 'rgba(148, 163, 184, 0.08)',
                            drawBorder: false
                        }
                    },
                    x: {
                        ticks: {
                            color: '#94a3b8',
                            font: { size: 10 },
                            maxRotation: 45,
                            minRotation: 0
                        },
                        grid: { display: false }
                    }
                }
            }
        });
    } catch (error) {
        console.error('Error initializing trends chart:', error);
    }
}

async function initLocationsChart() {
    const ctx = document.getElementById('locationsChart');
    if (!ctx) return;

    try {
        let gateLabels = [];
        let gateData = {};

        if (reportsViolationsData.length > 0) {
            // Group by location (RSU Gate)
            const locationGroups = {};
            reportsViolationsData.forEach(violation => {
                const location = violation.camera_location || 'Unknown';
                locationGroups[location] = (locationGroups[location] || 0) + 1;
            });

            gateLabels = Object.keys(locationGroups);

            // Create datasets for stacked bar (split into categories for visual effect)
            const colors = ['#3b82f6', '#f97316', '#ef4444'];
            const categoryLabels = ['Gate A', 'Gate B', 'Gate C'];

            // If we have actual gate labels, use them
            if (gateLabels.length > 0) {
                gateData = {
                    labels: gateLabels,
                    datasets: [{
                        label: 'Incidents',
                        data: gateLabels.map(l => locationGroups[l]),
                        backgroundColor: gateLabels.map((_, i) => colors[i % colors.length]),
                        borderColor: '#1e293b',
                        borderWidth: 1,
                        borderRadius: 4,
                        barThickness: 28
                    }]
                };
            }
        }

        // Fallback to sample data
        if (!gateData.labels || gateData.labels.length === 0) {
            gateData = {
                labels: ['Gate A', 'Gate B', 'Gate C', 'Gate D'],
                datasets: [
                    {
                        label: 'RSU Gate A',
                        data: [12, 8, 6, 3],
                        backgroundColor: '#3b82f6',
                        borderColor: '#1e293b',
                        borderWidth: 1,
                        borderRadius: 4,
                        barThickness: 28
                    },
                    {
                        label: 'RSU Gate B',
                        data: [8, 10, 4, 5],
                        backgroundColor: '#f97316',
                        borderColor: '#1e293b',
                        borderWidth: 1,
                        borderRadius: 4,
                        barThickness: 28
                    },
                    {
                        label: 'RSU Gate C',
                        data: [5, 3, 9, 2],
                        backgroundColor: '#ef4444',
                        borderColor: '#1e293b',
                        borderWidth: 1,
                        borderRadius: 4,
                        barThickness: 28
                    }
                ]
            };
        }

        if (locationsChart) {
            locationsChart.destroy();
        }

        locationsChart = new Chart(ctx, {
            type: 'bar',
            data: gateData,
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: 'y',
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        align: 'end',
                        labels: {
                            color: '#e2e8f0',
                            font: { size: 10 },
                            padding: 12,
                            usePointStyle: true,
                            pointStyle: 'rectRounded'
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.95)',
                        titleColor: '#f1f5f9',
                        bodyColor: '#e2e8f0',
                        borderColor: '#334155',
                        borderWidth: 1,
                        padding: 12,
                        cornerRadius: 8
                    }
                },
                scales: {
                    x: {
                        stacked: true,
                        ticks: {
                            color: '#94a3b8',
                            font: { size: 11 }
                        },
                        grid: {
                            color: 'rgba(148, 163, 184, 0.08)',
                            drawBorder: false
                        },
                        title: {
                            display: true,
                            text: 'RSU Gate Incidents',
                            color: '#94a3b8',
                            font: { size: 11 }
                        }
                    },
                    y: {
                        stacked: true,
                        ticks: {
                            color: '#e2e8f0',
                            font: { size: 11 }
                        },
                        grid: { display: false }
                    }
                }
            }
        });
    } catch (error) {
        console.error('Error initializing locations chart:', error);
    }
}

// ========== RECENT CITATIONS TABLE ==========
function displayRecentCitations() {
    const tbody = document.getElementById('citationsTableBody');
    if (!tbody) return;

    const violations = reportsViolationsData.slice(0, 20); // Show latest 20

    if (violations.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="no-data">No citations found for the selected period</td></tr>';
        return;
    }

    tbody.innerHTML = violations.map((v, index) => {
        const citationId = `C-${String(v.id).padStart(3, '0')}`;
        const gate = v.camera_location || 'Unknown';
        const violationType = (v.violation_type || 'no_helmet').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        const date = new Date(v.violation_datetime).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });

        // Map status to badge class
        let badgeClass = 'badge-pending';
        let statusText = 'Pending';
        switch (v.status) {
            case 'verified':
                badgeClass = 'badge-issued';
                statusText = 'Issued';
                break;
            case 'dismissed':
                badgeClass = 'badge-rejected';
                statusText = 'Rejected';
                break;
            case 'issued':
                badgeClass = 'badge-issued';
                statusText = 'Issued';
                break;
            case 'pending':
            default:
                badgeClass = 'badge-pending';
                statusText = 'Pending';
                break;
        }

        return `
            <tr>
                <td><span class="citation-id" onclick="viewViolation(${v.id})">${citationId}</span></td>
                <td>${gate}</td>
                <td>${violationType}</td>
                <td>${date}</td>
                <td><span class="${badgeClass}">${statusText}</span></td>
            </tr>
        `;
    }).join('');
}

// ========== CSV EXPORT ==========
function escapeCSVCell(value) {
    let text = value === null || value === undefined ? '' : String(value);

    // Prevent spreadsheet applications from treating exported data as a formula.
    if (/^[\t\r\n ]*[=+\-@]/.test(text)) {
        text = `'${text}`;
    }

    return `"${text.replace(/"/g, '""')}"`;
}

function formatCSVDateTime(value) {
    if (!value) return '';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleString('en-PH', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
}

function createCSV(headers, rows) {
    return [headers, ...rows]
        .map(row => row.map(escapeCSVCell).join(','))
        .join('\r\n');
}

function downloadCSV(filename, headers, rows) {
    const csvContent = `\uFEFF${createCSV(headers, rows)}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();

    // Give the browser time to begin the download before releasing the object URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function violationToCSVRow(violation) {
    return [
        `C-${String(violation.id).padStart(3, '0')}`,
        violation.violation_code || '',
        violation.plate_number || 'Not detected',
        (violation.violation_type || '').replace(/_/g, ' '),
        formatCSVDateTime(violation.violation_datetime),
        violation.status || 'pending',
        violation.camera_id || '',
        violation.camera_location || 'Unknown',
        violation.detection_confidence ?? '',
        violation.ocr_confidence ?? '',
        violation.notes || ''
    ];
}

const violationCSVHeaders = [
    'Citation ID',
    'Violation Code',
    'Plate Number',
    'Violation Type',
    'Date and Time',
    'Status',
    'Camera ID',
    'Location',
    'Detection Confidence',
    'OCR Confidence',
    'Notes'
];

function exportViolationCSV(violation, ltoData = null) {
    if (!violation) {
        showToast('No violation data to export', 'error');
        return;
    }

    const citationId = `C-${String(violation.id).padStart(3, '0')}`;
    const headers = [...violationCSVHeaders];
    const row = violationToCSVRow(violation);

    if (ltoData) {
        headers.push(
            'Registered Owner',
            'Vehicle',
            'Registration Status',
            'Registration Expiry',
            'Document Status',
            'Unpaid Fines'
        );
        row.push(
            ltoData.owner_name || '',
            [ltoData.vehicle_make, ltoData.vehicle_model, ltoData.vehicle_color].filter(Boolean).join(' '),
            ltoData.validity_status || ltoData.registration_status || '',
            formatCSVDateTime(ltoData.registration_expiry),
            ltoData.document_status || '',
            ltoData.total_unpaid_fines ?? ''
        );
    }

    downloadCSV(`icapture_${citationId}.csv`, headers, [row]);
    showToast(`${citationId} exported successfully!`, 'success');
}

async function exportReportCSV() {
    const exportBtn = document.getElementById('exportReportBtn');
    const originalLabel = exportBtn?.textContent;

    if (exportBtn) {
        exportBtn.disabled = true;
        exportBtn.textContent = 'Exporting...';
    }

    try {
        // Refresh first so the file always matches the currently selected period.
        await fetchReportsViolations();

        if (reportsViolationsData.length === 0) {
            showToast('No data to export for the selected period', 'info');
            return;
        }

        const rows = reportsViolationsData.map(violationToCSVRow);
        const today = formatLocalDate(new Date());
        const range = currentReportRange || 'all';

        downloadCSV(`icapture_report_${range}_${today}.csv`, violationCSVHeaders, rows);
        showToast(`${rows.length} record${rows.length === 1 ? '' : 's'} exported successfully!`, 'success');
    } catch (error) {
        console.error('Error exporting report:', error);
        showToast('Could not export the report. Please try again.', 'error');
    } finally {
        if (exportBtn) {
            exportBtn.disabled = false;
            exportBtn.textContent = originalLabel || 'Export Report';
        }
    }
}

