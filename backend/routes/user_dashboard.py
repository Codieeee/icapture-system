"""
User Dashboard Routes
Protected routes for authenticated public users to view their data.
"""

from flask import Blueprint, jsonify, session, send_from_directory
from utils.logger import get_logger
from modules.database import get_database
from datetime import datetime
from config import DATA_DIR
import os

logger = get_logger('user_dashboard')
user_dashboard_bp = Blueprint('user_dashboard', __name__, url_prefix='/api/user')

def login_required(f):
    """Simple decorator to check public login status"""
    from functools import wraps
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session or session.get('user_role') != 'public':
            return jsonify({'success': False, 'error': 'Unauthorized'}), 401
        return f(*args, **kwargs)
    return decorated_function

@user_dashboard_bp.route('/violations', methods=['GET'])
@login_required
def get_my_violations():
    """
    Get violations for the logged-in user's plate number.
    Uses the session plate number for security (user can't request other plates).
    """
    try:
        plate = session.get('plate_number')
        user_id = session.get('user_id')
        
        logger.info(f"Fetching violations for user {user_id} (Plate: {plate})")
        
        db = get_database()
        
        query = """
            SELECT 
                violation_code,
                violation_type,
                violation_datetime,
                status,
                camera_location,
                notes,
                rider_image_path,
                plate_image_path,
                detection_confidence,
                ocr_confidence
            FROM violations 
            WHERE plate_number = %s 
            ORDER BY violation_datetime DESC
        """
        
        results = db.execute_query(query, (plate,), fetch_mode='all')
        
        # Sanitize data for user view
        user_data = []
        for row in results:
            dt = row['violation_datetime']
            formatted_date = dt.strftime("%B %d, %Y %I:%M %p") if isinstance(dt, datetime) else str(dt)
            v_type = row['violation_type'].replace('_', ' ').title()
            
            # Build evidence data
            evidence = None
            rider_img = row.get('rider_image_path')
            plate_img = row.get('plate_image_path')
            det_conf = row.get('detection_confidence')
            ocr_conf = row.get('ocr_confidence')
            
            if rider_img or plate_img or det_conf:
                evidence = {
                    'rider_image': f'/api/user/evidence/{rider_img}' if rider_img else None,
                    'plate_image': f'/api/user/evidence/{plate_img}' if plate_img else None,
                    'detection_confidence': float(det_conf) if det_conf else None,
                    'ocr_confidence': float(ocr_conf) if ocr_conf else None
                }
            
            user_data.append({
                'reference_no': row['violation_code'],
                'violation': v_type,
                'date': formatted_date,
                'status': row['status'].upper(),
                'location': row['camera_location'],
                'amount': '₱1,500.00' if row['status'] == 'issued' else 'Pending',
                'evidence': evidence
            })
            
        return jsonify({
            'success': True,
            'plate': plate,
            'count': len(user_data),
            'data': user_data
        })
        
    except Exception as e:
        logger.error(f"Error fetching user violations: {e}")
        return jsonify({'success': False, 'error': 'System error'}), 500


@user_dashboard_bp.route('/evidence/<path:filename>', methods=['GET'])
@login_required
def serve_evidence(filename):
    """
    Serve violation evidence images securely.
    Only authenticated users can view evidence images.
    """
    try:
        # Determine the base directory for evidence files
        evidence_dir = str(DATA_DIR / 'violations')
        
        # Security: prevent directory traversal
        safe_path = os.path.normpath(filename)
        if '..' in safe_path or safe_path.startswith('/') or safe_path.startswith('\\'):
            return jsonify({'error': 'Invalid path'}), 403
        
        full_path = os.path.join(evidence_dir, safe_path)
        if not os.path.exists(full_path):
            return jsonify({'error': 'Evidence not found'}), 404
            
        directory = os.path.dirname(full_path)
        basename = os.path.basename(full_path)
        
        return send_from_directory(directory, basename, mimetype='image/jpeg')
        
    except Exception as e:
        logger.error(f"Error serving evidence: {e}")
        return jsonify({'error': 'System error'}), 500
