"""
Public Authentication Routes
Handles user registration, login, and session management for the public portal.
"""

from flask import Blueprint, jsonify, request, session
from werkzeug.security import generate_password_hash, check_password_hash
from utils.logger import get_logger
from modules.database import get_database

logger = get_logger('auth_routes')
auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

@auth_bp.route('/register', methods=['POST'])
def register():
    """
    Register a new public user
    Body: { full_name, email, password, plate_number }
    """
    try:
        data = request.get_json()
        
        # Validation
        required = ['full_name', 'email', 'password', 'plate_number']
        if not all(k in data for k in required):
            return jsonify({'success': False, 'error': 'Missing required fields'}), 400
            
        full_name = data['full_name'].strip()
        email = data['email'].strip().lower()
        password = data['password']
        plate_number = data['plate_number'].strip().upper()
        
        if len(password) < 6:
            return jsonify({'success': False, 'error': 'Password must be at least 6 characters'}), 400
            
        db = get_database()
        
        # Check if email exists
        existing_user = db.execute_query("SELECT id FROM public_users WHERE email = %s", (email,), fetch_mode='one')
        if existing_user:
            return jsonify({'success': False, 'error': 'Email already registered'}), 400
            
        # Create user
        password_hash = generate_password_hash(password)
        
        query = """
            INSERT INTO public_users (full_name, email, password_hash, plate_number)
            VALUES (%s, %s, %s, %s)
        """
        
        db.execute_query(query, (full_name, email, password_hash, plate_number), fetch_mode='none')
        
        return jsonify({'success': True, 'message': 'Registration successful. Please log in.'}), 201
        
    except Exception as e:
        logger.error(f"Registration error: {e}")
        return jsonify({'success': False, 'error': f'System error: {str(e)}'}), 500

@auth_bp.route('/login', methods=['POST'])
def login():
    """
    Authenticate user
    Body: { email, password }
    """
    try:
        data = request.get_json()
        
        email = data.get('email', '').strip().lower()
        password = data.get('password', '')
        
        if not email or not password:
            return jsonify({'success': False, 'error': 'Email and password required'}), 400
            
        db = get_database()
        
        query = "SELECT id, full_name, password_hash, plate_number FROM public_users WHERE email = %s AND is_active = TRUE"
        user = db.execute_query(query, (email,), fetch_mode='one')
        
        if user and check_password_hash(user['password_hash'], password):
            # Create session
            session['user_id'] = user['id']
            session['user_role'] = 'public'
            session['full_name'] = user['full_name']
            session['plate_number'] = user['plate_number']
            session['email'] = email
            
            logger.info(f"User logged in: {email}")
            
            return jsonify({
                'success': True,
                'user': {
                    'full_name': user['full_name'],
                    'plate_number': user['plate_number']
                }
            })
        else:
            return jsonify({'success': False, 'error': 'Invalid email or password'}), 401
            
    except Exception as e:
        logger.error(f"Login error: {e}")
        return jsonify({'success': False, 'error': 'System error during login'}), 500

@auth_bp.route('/logout', methods=['POST'])
def logout():
    """End user session"""
    session.clear()
    return jsonify({'success': True, 'message': 'Logged out successfully'})

@auth_bp.route('/check-session', methods=['GET'])
def check_session():
    """Verify if user is logged in"""
    if 'user_id' in session and session.get('user_role') == 'public':
        return jsonify({
            'authenticated': True,
            'user': {
                'full_name': session.get('full_name'),
                'plate_number': session.get('plate_number'),
                'email': session.get('email', '')
            }
        })
    return jsonify({'authenticated': False}), 401
