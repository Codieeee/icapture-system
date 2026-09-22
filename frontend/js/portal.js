document.addEventListener('DOMContentLoaded', () => {
    const plateInput = document.getElementById('plateInput');
    const searchBtn = document.getElementById('searchBtn');
    const searchError = document.getElementById('searchError');
    const resultsSection = document.getElementById('resultsSection');
    const resultPlate = document.getElementById('resultPlate');
    const loadingSpinner = document.getElementById('loadingSpinner');
    const noViolations = document.getElementById('noViolations');
    const violationsList = document.getElementById('violationsList');

    // API Endpoint
    const API_URL = '/api/public/search';

    searchBtn.addEventListener('click', performSearch);
    plateInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') performSearch();
    });

    // Auto-uppercase
    plateInput.addEventListener('input', (e) => {
        e.target.value = e.target.value.toUpperCase();
    });

    async function performSearch() {
        const plate = plateInput.value.trim();

        // Basic validation
        if (!plate) {
            showError('Please enter a license plate number.');
            return;
        }

        if (plate.length < 3) {
            showError('Invalid plate number format.');
            return;
        }

        // Reset UI
        showError('');
        resultsSection.classList.remove('hidden');
        loadingSpinner.classList.remove('hidden');
        noViolations.classList.add('hidden');
        violationsList.innerHTML = '';
        resultPlate.textContent = plate;
        violationsList.classList.add('hidden');

        try {
            const response = await fetch(`${API_URL}?plate=${encodeURIComponent(plate)}`);
            const data = await response.json();

            loadingSpinner.classList.add('hidden');

            if (data.success) {
                if (data.count === 0) {
                    noViolations.classList.remove('hidden');
                } else {
                    renderViolations(data.data);
                    violationsList.classList.remove('hidden');
                }
            } else {
                showError(data.error || 'An error occurred while searching.');
                resultsSection.classList.add('hidden');
            }
        } catch (err) {
            console.error(err);
            loadingSpinner.classList.add('hidden');
            showError('Network error. Please try again later.');
            resultsSection.classList.add('hidden');
        }
    }

    function renderViolations(violations) {
        violationsList.innerHTML = violations.map(v => `
            <div class="violation-card">
                <div class="v-header">
                    <span class="v-id">Ref: ${v.reference_no}</span>
                    <span class="v-status status-${v.status.toLowerCase()}">${v.status}</span>
                </div>
                <div class="v-body">
                    <h4>${v.violation}</h4>
                    <div class="v-detail">
                        <span class="label">Date:</span>
                        <span class="value">${v.date}</span>
                    </div>
                    <div class="v-detail">
                        <span class="label">Location:</span>
                        <span class="value">${v.location}</span>
                    </div>
                </div>
            </div>
        `).join('');
    }

    function showError(msg) {
        searchError.textContent = msg;
    }
});
