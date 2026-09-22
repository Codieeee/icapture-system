"""
Public Portal Routes
Allows public users to check for violations using their plate number.
Restricted data return for privacy.
"""

from flask import Blueprint, jsonify, request
from utils.logger import get_logger
from modules.database import get_database
from datetime import datetime

logger = get_logger('public_portal')
public_bp = Blueprint('public', __name__, url_prefix='/api/public')

@public_bp.route('/search', methods=['GET'])
def search_violations():
    """
    Public search for violations by plate number.
    Rate limiting should be applied at web server level (Nginx) in production.
    """
    try:
        plate = request.args.get('plate', '').strip().upper()
        
        if not plate:
            return jsonify({'success': False, 'error': 'Please enter a license plate number'}), 400
            
        if len(plate) < 3:
            return jsonify({'success': False, 'error': 'Invalid plate number format'}), 400
            
        db = get_database()
        
        # Search specifically for verified/issued/pending violations
        # We might NOT want to show 'dismissed' violations to the public to avoid confusion, 
        # or we might show them as 'Cleared'. Let's show active ones for now.
        query = """
            SELECT 
                violation_code,
                violation_type,
                violation_datetime,
                status,
                camera_location
            FROM violations 
            WHERE plate_number = %s 
            AND status IN ('pending', 'verified', 'issued')
            ORDER BY violation_datetime DESC
        """
        
        results = db.execute_query(query, (plate,), fetch_mode='all')
        
        # Sanitize data for public view
        public_data = []
        for row in results:
            # Format date friendly
            dt = row['violation_datetime']
            formatted_date = dt.strftime("%B %d, %Y %I:%M %p") if isinstance(dt, datetime) else str(dt)
            
            # Format violation type friendly
            v_type = row['violation_type'].replace('_', ' ').title()
            
            public_data.append({
                'reference_no': row['violation_code'],
                'violation': v_type,
                'date': formatted_date,
                'status': row['status'].upper(),
                'location': row['camera_location']
            })
            
        return jsonify({
            'success': True,
            'plate': plate,
            'count': len(public_data),
            'data': public_data
        })
        
    except Exception as e:
        logger.error(f"Public search error for {plate}: {e}")
        return jsonify({'success': False, 'error': 'System error. Please try again later.'}), 500
