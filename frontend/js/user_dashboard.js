/**
 * User Dashboard Logic
 * Fetches violations for the authenticated user
 * Supports sidebar navigation, payment pages, and profile management
 */

// Store current violation data for payment pages
let currentPaymentData = {};

document.addEventListener('DOMContentLoaded', () => {
    // Initialize sidebar navigation
    initDashboardNav();

    // Fetch violations
    fetchUserViolations();

    // Initialize profile section
    initProfileSection();

    // Initialize drag-and-drop for upload
    initUploadDropzone();
});

function initDashboardNav() {
    const navLinks = document.querySelectorAll('.dash-nav-link');

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const targetSection = link.getAttribute('data-section');
            showSection(targetSection);
        });
    });
}

// Show a specific section (used by nav links and payment buttons)
function showSection(sectionId) {
    const sections = document.querySelectorAll('.dash-section');
    const navLinks = document.querySelectorAll('.dash-nav-link');

    // Hide all sections
    sections.forEach(s => s.classList.remove('active'));

    // Show target section
    const section = document.getElementById(`section-${sectionId}`);
    if (section) {
        section.classList.add('active');
    }

    // Update active nav link
    navLinks.forEach(l => {
        l.classList.remove('active');
        if (l.getAttribute('data-section') === sectionId) {
            l.classList.add('active');
        }
    });
}

// ========== VIOLATIONS ==========
async function fetchUserViolations() {
    const violationsList = document.getElementById('violationsList');
    const loadingSpinner = document.getElementById('loadingSpinner');
    const noViolations = document.getElementById('noViolations');

    try {
        const res = await fetch('/api/user/violations');
        if (res.status === 401) {
            window.location.href = 'login.html';
            return;
        }

        const result = await res.json();
        loadingSpinner.classList.add('hidden');

        if (result.success) {
            if (result.count === 0) {
                noViolations.classList.remove('hidden');
                violationsList.innerHTML = '';
            } else {
                noViolations.classList.add('hidden');
                renderViolations(result.data);
            }
        } else {
            console.error(result.error);
        }
    } catch (err) {
        console.error('Error fetching violations', err);
        loadingSpinner.classList.add('hidden');
        noViolations.classList.remove('hidden');
    }
}

function renderViolations(violations) {
    const violationsList = document.getElementById('violationsList');
    violationsList.innerHTML = violations.map((v, index) => {
        const statusLower = v.status.toLowerCase();
        const violationType = v.violation || 'No Helmet';
        const fineAmount = v.amount || 'PHP 1,500.00';

        // Build evidence section HTML
        let evidenceHTML = '';
        if (v.evidence) {
            const conf = v.evidence.detection_confidence;
            const confPercent = conf ? (conf * 100).toFixed(1) : null;
            const confClass = conf ? (conf >= 0.8 ? 'high' : conf >= 0.6 ? 'medium' : 'low') : '';

            evidenceHTML = `
                <div class="evidence-section">
                    <div class="evidence-header">
                        <h4>📸 AI-Captured Evidence</h4>
                        ${confPercent ? `<span class="evidence-confidence ${confClass}">AI Confidence: ${confPercent}%</span>` : ''}
                    </div>
                    <div class="evidence-images">
                        ${v.evidence.rider_image ? `
                            <div class="evidence-img-card">
                                <span class="evidence-img-label">🎯 Detection Capture</span>
                                <img src="${v.evidence.rider_image}" alt="Violation Evidence" 
                                     class="evidence-img" 
                                     onclick="openEvidenceModal(this.src, '${v.reference_no}')"
                                     onerror="this.parentElement.innerHTML='<div class=\\'evidence-placeholder\\'>📷 Image unavailable</div>';">
                            </div>
                        ` : ''}
                        ${v.evidence.plate_image ? `
                            <div class="evidence-img-card">
                                <span class="evidence-img-label">🔍 Plate Capture</span>
                                <img src="${v.evidence.plate_image}" alt="Plate Evidence" 
                                     class="evidence-img"
                                     onclick="openEvidenceModal(this.src, '${v.reference_no}')"
                                     onerror="this.parentElement.innerHTML='<div class=\\'evidence-placeholder\\'>📷 Image unavailable</div>';">
                                ${v.evidence.ocr_confidence ? `<span class="evidence-ocr-badge">OCR: ${(v.evidence.ocr_confidence * 100).toFixed(0)}%</span>` : ''}
                            </div>
                        ` : ''}
                    </div>
                </div>
            `;
        } else {
            evidenceHTML = `
                <div class="evidence-section">
                    <div class="evidence-header">
                        <h4>📸 AI-Captured Evidence</h4>
                    </div>
                    <div class="evidence-no-data">
                        <span>📷</span>
                        <p>Evidence images are being processed or not yet available for this violation.</p>
                    </div>
                </div>
            `;
        }

        return `
        <div class="violation-accordion" id="accordion-${index}">
            <div class="violation-acc-header" onclick="toggleAccordion(${index})">
                <div class="violation-acc-left">
                    <span class="violation-acc-ref">Ref: <strong>${v.reference_no}</strong></span>
                    <span class="violation-acc-type">${violationType}</span>
                </div>
                <div class="violation-acc-right">
                    <span class="violation-acc-badge ${statusLower}">${v.status}</span>
                    <span class="violation-acc-chevron">▼</span>
                </div>
            </div>
            <div class="violation-acc-body">
                <div class="violation-acc-details">
                    <div class="violation-acc-row">
                        <span class="acc-label">Date:</span>
                        <span class="acc-value">${v.date}</span>
                    </div>
                    <div class="violation-acc-row">
                        <span class="acc-label">Location:</span>
                        <span class="acc-value">${v.location}</span>
                    </div>
                    <div class="violation-acc-row">
                        <span class="acc-label">Fine Amount:</span>
                        <span class="acc-value">${fineAmount}</span>
                    </div>
                </div>

                ${evidenceHTML}

                <div class="violation-settlement">
                    <h4>Settlement</h4>
                    <div class="settlement-buttons">
                        <button class="btn-gcash" onclick="openGcashPayment('${v.reference_no}', '${violationType}', '${fineAmount}')">
                            <span class="gcash-icon">G</span> Pay via GCash
                        </button>
                        <button class="btn-bank" onclick="openBankPayment('${v.reference_no}', '${violationType}', '${fineAmount}')">
                            <span class="bank-icon">🏛</span> Pay via Bank
                        </button>
                    </div>
                </div>
            </div>
        </div>
        `;
    }).join('');
}

// Toggle accordion expand/collapse
function toggleAccordion(index) {
    const accordion = document.getElementById(`accordion-${index}`);
    if (accordion) {
        accordion.classList.toggle('expanded');
    }
}

// Open evidence image in fullscreen modal
function openEvidenceModal(imgSrc, refNo) {
    // Remove existing modal if any
    const existing = document.getElementById('evidenceModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'evidenceModal';
    modal.className = 'evidence-modal';
    modal.innerHTML = `
        <div class="evidence-modal-overlay" onclick="closeEvidenceModal()"></div>
        <div class="evidence-modal-content">
            <div class="evidence-modal-header">
                <span>📸 Evidence — ${refNo}</span>
                <button onclick="closeEvidenceModal()" class="evidence-modal-close">✕</button>
            </div>
            <img src="${imgSrc}" alt="Violation Evidence ${refNo}" class="evidence-modal-img">
        </div>
    `;
    document.body.appendChild(modal);

    // Close on Escape
    document.addEventListener('keydown', function handler(e) {
        if (e.key === 'Escape') {
            closeEvidenceModal();
            document.removeEventListener('keydown', handler);
        }
    });
}

function closeEvidenceModal() {
    const modal = document.getElementById('evidenceModal');
    if (modal) modal.remove();
}

// ========== GCash PAYMENT ==========
function openGcashPayment(refNo, offense, amount) {
    currentPaymentData = { refNo, offense, amount };

    // Populate GCash page
    document.getElementById('gcashRefNo').textContent = refNo;
    document.getElementById('gcashOffense').textContent = offense;
    document.getElementById('gcashAmount').textContent = amount;

    // Clear the mobile number input
    const mobileInput = document.getElementById('gcashMobileNumber');
    if (mobileInput) mobileInput.value = '';

    showSection('gcash');
}

function handleGcashNext() {
    const mobile = document.getElementById('gcashMobileNumber').value.trim();
    if (!mobile || mobile.length < 11) {
        alert('Please enter a valid GCash mobile number (11 digits).');
        return;
    }
    alert(`GCash payment initiated for ${currentPaymentData.refNo}\nMobile: ${mobile}\nAmount: ${currentPaymentData.amount}\n\nThis feature will be available soon.`);
}

// ========== BANK TRANSFER PAYMENT ==========
function openBankPayment(refNo, offense, amount) {
    currentPaymentData = { refNo, offense, amount };

    // Populate Bank page
    document.getElementById('bankRefNo').textContent = refNo;
    document.getElementById('bankFineAmount').textContent = amount;

    // Reset bank selection
    document.querySelectorAll('.bank-option').forEach(b => b.classList.remove('selected'));

    // Reset upload
    const uploadedFileName = document.getElementById('uploadedFileName');
    if (uploadedFileName) {
        uploadedFileName.style.display = 'none';
        uploadedFileName.textContent = '';
    }
    const proofFile = document.getElementById('proofFile');
    if (proofFile) proofFile.value = '';

    showSection('bank');
}

function selectBank(el) {
    document.querySelectorAll('.bank-option').forEach(b => b.classList.remove('selected'));
    el.classList.add('selected');
    currentPaymentData.selectedBank = el.getAttribute('data-bank');
}

function copyToClipboard(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
        const original = btn.textContent;
        btn.textContent = '✓ Copied!';
        setTimeout(() => {
            btn.textContent = original;
        }, 2000);
    }).catch(() => {
        // Fallback
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        const original = btn.textContent;
        btn.textContent = '✓ Copied!';
        setTimeout(() => {
            btn.textContent = original;
        }, 2000);
    });
}

function handleFileSelect(event) {
    const file = event.target.files[0];
    if (file) {
        const uploadedFileName = document.getElementById('uploadedFileName');
        uploadedFileName.textContent = `📎 ${file.name}`;
        uploadedFileName.style.display = 'block';
        currentPaymentData.proofFile = file;
    }
}

function initUploadDropzone() {
    const dropzone = document.getElementById('uploadDropzone');
    if (!dropzone) return;

    dropzone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
    });

    dropzone.addEventListener('dragleave', () => {
        dropzone.classList.remove('dragover');
    });

    dropzone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropzone.classList.remove('dragover');
        const file = e.dataTransfer.files[0];
        if (file) {
            const uploadedFileName = document.getElementById('uploadedFileName');
            uploadedFileName.textContent = `📎 ${file.name}`;
            uploadedFileName.style.display = 'block';
            currentPaymentData.proofFile = file;

            // Also update the file input
            const dt = new DataTransfer();
            dt.items.add(file);
            document.getElementById('proofFile').files = dt.files;
        }
    });
}

function handleBankSubmit() {
    if (!currentPaymentData.selectedBank) {
        alert('Please select a bank first.');
        return;
    }
    if (!currentPaymentData.proofFile) {
        alert('Please upload proof of payment.');
        return;
    }
    alert(`Bank payment submitted!\nBank: ${currentPaymentData.selectedBank}\nRef: ${currentPaymentData.refNo}\nAmount: ${currentPaymentData.amount}\nProof: ${currentPaymentData.proofFile.name}\n\nYour payment is being processed.`);
}

// ========== PROFILE SECTION ==========
function initProfileSection() {
    populateProfile();

    const changePassForm = document.getElementById('changePasswordForm');
    if (changePassForm) {
        changePassForm.addEventListener('submit', handleChangePassword);
    }
}

async function populateProfile() {
    try {
        const res = await fetch('/api/auth/check-session');
        if (res.status === 401) return;

        const data = await res.json();
        if (data.authenticated && data.user) {
            const user = data.user;

            const nameEl = document.getElementById('profileName');
            const initialEl = document.getElementById('profileInitial');
            if (nameEl) nameEl.textContent = user.full_name || 'User';
            if (initialEl) initialEl.textContent = (user.full_name || 'U').charAt(0).toUpperCase();

            const fullNameEl = document.getElementById('profileFullName');
            const emailEl = document.getElementById('profileEmail');
            const plateEl = document.getElementById('profilePlate');
            const memberSinceEl = document.getElementById('profileMemberSince');

            if (fullNameEl) fullNameEl.textContent = user.full_name || '—';
            if (emailEl) emailEl.textContent = user.email || '—';
            if (plateEl) plateEl.textContent = user.plate_number || '—';
            if (memberSinceEl) memberSinceEl.textContent = new Date().getFullYear();
        }
    } catch (err) {
        console.error('Error populating profile:', err);
    }
}

async function handleChangePassword(e) {
    e.preventDefault();
    const resultEl = document.getElementById('profilePassResult');
    const currentPass = document.getElementById('profileCurrentPass').value;
    const newPass = document.getElementById('profileNewPass').value;
    const confirmPass = document.getElementById('profileConfirmPass').value;

    if (newPass.length < 6) {
        showProfileResult(resultEl, 'Password must be at least 6 characters.', 'error');
        return;
    }

    if (newPass !== confirmPass) {
        showProfileResult(resultEl, 'New passwords do not match.', 'error');
        return;
    }

    try {
        const res = await fetch('/api/auth/change-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                current_password: currentPass,
                new_password: newPass
            })
        });
        const result = await res.json();

        if (result.success) {
            showProfileResult(resultEl, 'Password updated successfully!', 'success');
            e.target.reset();
        } else {
            showProfileResult(resultEl, result.error || 'Failed to update password.', 'error');
        }
    } catch (err) {
        showProfileResult(resultEl, 'Network error. Please try again.', 'error');
    }
}

function showProfileResult(el, message, type) {
    if (!el) return;
    el.textContent = message;
    el.className = `profile-result ${type}`;
    el.style.display = 'block';

    setTimeout(() => {
        el.style.display = 'none';
    }, 5000);
}
