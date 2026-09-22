/**
 * Authentication Logic
 * Handles Login, Register, Logout, and Session Management
 */

const API_AUTH = '/api/auth';

document.addEventListener('DOMContentLoaded', () => {
    // Handle Register Form
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', handleRegister);
    }

    // Handle Login Form
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }

    // Handle Logout
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }

    // Check Session (for protected pages)
    if (window.location.pathname.includes('user_dashboard.html')) {
        checkSession();
    }
});

async function handleRegister(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    const errorMsg = document.getElementById('registerError');

    setLoading(btn, true);
    errorMsg.textContent = '';

    const data = {
        full_name: document.getElementById('fullName').value,
        email: document.getElementById('email').value,
        plate_number: document.getElementById('plateNumber').value,
        password: document.getElementById('password').value
    };

    try {
        const res = await fetch(`${API_AUTH}/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const result = await res.json();

        if (result.success) {
            alert('Registration successful! Please login.');
            window.location.href = 'login.html';
        } else {
            errorMsg.textContent = result.error;
        }
    } catch (err) {
        errorMsg.textContent = 'Network error. Please try again.';
    } finally {
        setLoading(btn, false);
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    const errorMsg = document.getElementById('loginError');

    setLoading(btn, true);
    errorMsg.textContent = '';

    const data = {
        email: document.getElementById('email').value,
        password: document.getElementById('password').value
    };

    try {
        const res = await fetch(`${API_AUTH}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        const result = await res.json();

        if (result.success) {
            window.location.href = 'user_dashboard.html';
        } else {
            errorMsg.textContent = result.error;
        }
    } catch (err) {
        errorMsg.textContent = 'Network error. Please try again.';
    } finally {
        setLoading(btn, false);
    }
}

async function handleLogout(e) {
    e.preventDefault();
    try {
        await fetch(`${API_AUTH}/logout`, { method: 'POST' });
        window.location.href = 'login.html';
    } catch (err) {
        console.error('Logout failed', err);
    }
}

async function checkSession() {
    try {
        const res = await fetch(`${API_AUTH}/check-session`);
        if (res.status === 401) {
            window.location.href = 'login.html';
            return;
        }

        const data = await res.json();
        if (data.authenticated) {
            // Update UI with user info
            if (document.getElementById('userWelcome')) {
                document.getElementById('userWelcome').textContent = `Hello, ${data.user.full_name}`;
            }
            if (document.getElementById('dashboardPlate')) {
                document.getElementById('dashboardPlate').textContent = data.user.plate_number;
            }
        }
    } catch (err) {
        window.location.href = 'login.html';
    }
}

function setLoading(btn, isLoading) {
    if (isLoading) {
        btn.dataset.originalText = btn.textContent;
        btn.textContent = 'Processing...';
        btn.disabled = true;
    } else {
        btn.textContent = btn.dataset.originalText;
        btn.disabled = false;
    }
}
