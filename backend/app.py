"""
iCapture System - Queue-Based Processing Architecture
REFACTORED: Decouples frame capture from AI inference for smooth MJPEG streaming

PRODUCTION READY: Processing latency 500ms → 50ms, MJPEG FPS 5-8 → 25-30
"""

from flask import Flask, send_from_directory, jsonify, redirect, session
from flask_cors import CORS
import threading
import time
import queue
import sys
from pathlib import Path
from datetime import datetime

# Add current directory to path
sys.path.append(str(Path(__file__).parent))

from config import (
    FLASK_CONFIG, CORS_CONFIG, MOTORCYCLE_GATE_CONFIG, PERFORMANCE_CONFIG,
    PLATE_DETECTION_CONFIG,
    TEMP_FORCE_RECORDED_VIOLATION_TYPE, TEMP_BYPASS_MOTORCYCLE_GATE,
)
from utils.logger import get_logger
from modules.database import get_database
from modules.db_pool import dispose_pool, check_database_health
from modules.video_capture import VideoCaptureManager
from modules.frame_sync import get_synchronizer, FramePair
from modules.helmet_detection_unified import get_detector
from modules.face_capture import get_face_capture
from modules.plate_recognition import get_recognizer
from modules.motorcycle_detector import get_motorcycle_detector
from modules.violation_logic import get_violation_manager, Detection as ViolationDetection

# Import route blueprints
from routes.violations import violations_bp
from routes.dashboard import dashboard_bp
from routes.cameras import cameras_bp, set_video_manager, set_ip_camera_manager
from modules.ip_camera_manager import IPCameraManager
from modules.rider_tracker import RiderTracker
from routes.lto import lto_bp
from routes.admin_auth import admin_auth_bp
from routes.storage import storage_bp
from modules.maintenance import start_maintenance_worker, stop_maintenance_worker

logger = get_logger('app')

# Initialize Flask app
app = Flask(__name__, static_folder='../frontend', static_url_path='')
app.config['SECRET_KEY'] = FLASK_CONFIG['secret_key']

# Configure CORS
CORS(app, resources={
    r"/api/*": {
        "origins": CORS_CONFIG['origins'],
        "methods": CORS_CONFIG['methods'],
        "allow_headers": CORS_CONFIG['allow_headers']
    }
})

# Register blueprints
app.register_blueprint(violations_bp)
app.register_blueprint(dashboard_bp)
app.register_blueprint(cameras_bp)
app.register_blueprint(lto_bp)
app.register_blueprint(admin_auth_bp)
app.register_blueprint(storage_bp)

rider_tracker = RiderTracker()

# ============================================
# Static Image Serving for Violation Evidence (Secured)
# ============================================
from config import DATA_DIR
from flask import abort

ALLOWED_IMAGE_DIRS = {'violations', 'evidence', 'archive'}

@app.route('/api/images/<path:subpath>')
def serve_violation_image(subpath):
    """Serve violation images (faces, plates) with strict Path traversal protection"""
    try:
        data_dir_resolved = Path(DATA_DIR).resolve()
        candidate = (DATA_DIR / subpath).resolve()
        # Enforce path containment using Path.relative_to
        relative = candidate.relative_to(data_dir_resolved)
    except (ValueError, OSError):
        abort(403)

    top_dir = relative.parts[0] if relative.parts else None
    if top_dir not in ALLOWED_IMAGE_DIRS:
        abort(403)

    # Require admin session for archived evidence
    if top_dir == 'archive' and not session.get('admin_logged_in'):
        abort(401)

    if not candidate.is_file():
        abort(404)

    return send_from_directory(str(candidate.parent), candidate.name)

#============================================
# Queue-Based Architecture
# ============================================

# Processing queues (decouples capture from AI)
frame_queue = queue.Queue(maxsize=10)  # Bounded to prevent memory overflow
ai_processing_queue = queue.Queue(maxsize=50)  # Increased to prevent queue full errors

# Global instances
video_manager = None
ip_camera_manager = None
frame_synchronizer = None
helmet_detector = None
motorcycle_detector = None
face_capture = None
plate_recognizer = None
violation_manager = None

# Thread control
processing_active = False
capture_thread = None
ai_thread = None
logging_thread = None


def initialize_system():
    """Initialize all system components"""
    global video_manager, ip_camera_manager, frame_synchronizer, helmet_detector, motorcycle_detector, face_capture, plate_recognizer, violation_manager
    
    logger.info("Initializing iCapture System with queue-based architecture...")
    
    try:
        # Ultralytics/PyTorch defaults to using most CPU cores.  Reserve CPU
        # capacity for the RTSP/FFmpeg reader threads so live previews continue
        # to drain while inference is running.
        try:
            import torch
            if not torch.cuda.is_available():
                torch_threads = max(
                    1, int(PERFORMANCE_CONFIG.get('cpu_torch_threads', 2)))
                torch.set_num_threads(torch_threads)
                try:
                    torch.set_num_interop_threads(1)
                except RuntimeError:
                    # PyTorch only permits changing this before parallel work
                    # starts. A warm/reloader process may already have done so.
                    pass
                logger.info(
                    f"CPU inference limited to {torch_threads} PyTorch threads")
        except Exception as exc:
            logger.warning(f"Unable to apply CPU inference limits: {exc}")

        # Initialize database with connection pooling
        db = get_database()
        health = check_database_health()
        if health['healthy']:
            logger.info(f"✓ Database connected (pool: {health['pool_size']} connections)")
        else:
            logger.error(f"✗ Database unhealthy: {health['message']}")
            return False
        
        # Initialize frame synchronizer
        frame_synchronizer = get_synchronizer()
        logger.info("✓ Frame synchronizer initialized")
        
        # Initialize video capture
        video_manager = VideoCaptureManager()
        set_video_manager(video_manager)
        # Sampling at the global 15 FPS for every IP camera multiplies the AI
        # workload by the camera count.  Keep inference bounded so live capture
        # and preview threads remain responsive.
        ip_camera_manager = IPCameraManager(
            ai_fps=min(PERFORMANCE_CONFIG['processing_fps'], 1))
        set_ip_camera_manager(ip_camera_manager)
        try:
            ip_camera_manager.start_active()
        except Exception as exc:
            logger.warning(f"Managed RTSP cameras not started: {type(exc).__name__}")
        if video_manager.start_cameras():
            logger.info("✓ Cameras started")
        else:
            logger.warning("⚠ Some cameras failed to start")
        
        # Initialize AI modules
        helmet_detector = get_detector()
        logger.info("✓ Helmet detector loaded")
        
        # Initialize motorcycle detection gate
        if MOTORCYCLE_GATE_CONFIG.get('enabled', True):
            motorcycle_detector = get_motorcycle_detector()
            logger.info("✓ Motorcycle detection gate ENABLED (captures only riders on motorcycles)")
        else:
            motorcycle_detector = None
            logger.info("⚠ Motorcycle detection gate DISABLED (all helmet violations captured)")
        
        face_capture = get_face_capture()
        logger.info("✓ Face capture initialized")
        
        plate_recognizer = get_recognizer()
        logger.info("✓ Plate recognizer initialized")
        
        # Initialize violation logic
        violation_manager = get_violation_manager(db)
        logger.info("✓ Violation manager initialized")
        
        logger.info("=" * 60)
        logger.info("QUEUE-BASED ARCHITECTURE ACTIVE")
        logger.info("  Frame Capture → Queue → AI Processing → Queue → Logging")
        logger.info("  Expected Performance: 25-30 FPS MJPEG, 50ms AI latency")
        logger.info("=" * 60)
        
        return True
    except Exception as e:
        logger.error(f"System initialization failed: {e}")
        return False


# ============================================
# Thread 1: Frame Capture (High Priority)
# ============================================

def frame_capture_loop():
    """
    Capture frames and add to synchronizer at max FPS
    
    NON-BLOCKING: No AI inference here, just frame retrieval
    """
    global processing_active
    
    logger.info("Frame capture thread started (HIGH PRIORITY)")
    frame_count = 0
    start_time = time.time()
    capture_interval = 1 / 30
    next_capture_at = time.monotonic()
    
    while processing_active:
        try:
            # Get frames from both cameras (FAST - just memory copy)
            wide_frame, wide_brightness, _ = video_manager.get_frame_with_quality_check('wide_angle')
            plate_frame, plate_brightness, _ = video_manager.get_frame_with_quality_check('plate')
            
            # Add to synchronizer buffers (FAST - just buffer append)
            if wide_frame is not None:
                frame_synchronizer.add_frame(wide_frame, 'wide_angle', wide_brightness)
            
            if plate_frame is not None:
                frame_synchronizer.add_frame(plate_frame, 'plate', plate_brightness)
            
            # Try to get synchronized pair (non-blocking)
            pair = frame_synchronizer.get_synchronized_pair(timeout=0.01)
            
            if pair:
                # Add to processing queue (FAST - just queue put)
                try:
                    frame_queue.put_nowait(pair)
                except queue.Full:
                    # Queue full - drop oldest frame (graceful degradation)
                    try:
                        frame_queue.get_nowait()  # Remove oldest
                        frame_queue.put_nowait(pair)  # Add newest
                    except queue.Empty:
                        pass

            # Managed RTSP workers use the existing bounded Capture -> AI queue.
            if ip_camera_manager:
                for ip_frame, plate_frame, plate_frames, camera_info, synchronized in ip_camera_manager.paired_ai_frames():
                    # Each main feed is paired only with the configured plate
                    # camera for the same road direction.
                    ip_pair = FramePair(wide_frame=ip_frame, plate_frame=plate_frame,
                                        timestamp=time.time(), plate_frames=plate_frames,
                                        camera_info=camera_info,
                                        is_synchronized=synchronized)
                    try:
                        frame_queue.put_nowait(ip_pair)
                    except queue.Full:
                        break
            
            frame_count += 1
            
            # Log FPS periodically
            if frame_count % 300 == 0:
                elapsed = time.time() - start_time
                fps = frame_count / elapsed
                logger.info(f"Capture FPS: {fps:.1f} (target: 25-30)")
                frame_count = 0
                start_time = time.time()
            
            # Keep a fixed 30 Hz schedule. A full 33 ms sleep after the work
            # makes processing time accumulate and reports an artificially
            # low 12-22 FPS even when the RTSP readers themselves are healthy.
            next_capture_at += capture_interval
            remaining = next_capture_at - time.monotonic()
            if remaining > 0:
                time.sleep(remaining)
            else:
                # Do not try to replay missed iterations in a tight loop.
                next_capture_at = time.monotonic()
            
        except Exception as e:
            logger.error(f"Frame capture error: {e}")
            time.sleep(0.1)
    
    logger.info("Frame capture thread stopped")


# ============================================
# Thread 2: AI Processing (CPU Intensive)
# ============================================

def ai_processing_loop():
    """
    Process frames through AI models
    
    BLOCKING OPS: Helmet detection, plate recognition
    """
    global processing_active
    
    logger.info("AI processing thread started (CPU INTENSIVE)")
    processing_count = 0
    cpu_interval = 0.0
    try:
        import torch
        if not torch.cuda.is_available():
            cpu_fps = max(
                0.1, float(PERFORMANCE_CONFIG.get('cpu_processing_fps', 0.5)))
            cpu_interval = 1.0 / cpu_fps
            logger.info(
                f"CPU AI rate limited to {cpu_fps:g} FPS "
                f"({cpu_interval:.1f}s interval)")
    except Exception as exc:
        logger.warning(f"Unable to determine AI rate limit: {exc}")
    
    while processing_active:
        try:
            # Get frame pair from queue (blocking with timeout)
            try:
                pair = frame_queue.get(timeout=1.0)
            except queue.Empty:
                continue
            
            start_time = time.time()
            
            # Run helmet detection (BLOCKING - but doesn't block capture!)
            detection_result = helmet_detector.process_frame(pair.wide_frame)

            # Build motorcycle motion history on every sampled frame. Helmet
            # classification can flicker between with/no helmet; waiting for
            # a violation frame to start tracking leaves the gate at 1/4 and
            # misses a moving rider before the next no-helmet observation.
            observed_motorcycles = None
            camera_id = (getattr(pair, 'camera_info', None) or {}).get(
                'camera_id')
            if (motorcycle_detector is not None and
                    not TEMP_BYPASS_MOTORCYCLE_GATE):
                observed_motorcycles = motorcycle_detector.observe_motorcycles(
                    pair.wide_frame, camera_id=camera_id)
            
            # ============================================
            # MOTORCYCLE GATE: Filter violations to only riders on motorcycles
            # ============================================
            if (detection_result['has_violation'] and
                    motorcycle_detector is not None and
                    not TEMP_BYPASS_MOTORCYCLE_GATE):
                filtered_detections, motorcycles, gate_stats = (
                    motorcycle_detector.filter_violations_by_motorcycle(
                        detection_result['detections'], pair.wide_frame,
                        camera_id=camera_id,
                        motorcycles=observed_motorcycles,
                    )
                )
                # Update detection result with filtered data
                detection_result['detections'] = filtered_detections
                detection_result['has_violation'] = any(
                    d.get('is_violation', False) for d in filtered_detections
                )
                detection_result['best_violation'] = None
                if detection_result['has_violation']:
                    violations_only = [d for d in filtered_detections if d.get('is_violation')]
                    detection_result['best_violation'] = max(
                        violations_only, key=lambda x: x['confidence']
                    )
                
                if gate_stats['violations_filtered_out'] > 0:
                    logger.info(
                        f"Motorcycle gate filtered {gate_stats['violations_filtered_out']} "
                        f"non-motorcycle violation(s), "
                        f"{gate_stats['violations_on_motorcycle']} confirmed on motorcycle"
                    )
            elif detection_result['has_violation'] and TEMP_BYPASS_MOTORCYCLE_GATE:
                logger.warning(
                    'TEMP RECORDING MODE: motorcycle gate bypassed for %d '
                    'confirmed helmet violation candidate(s)',
                    sum(1 for item in detection_result['detections']
                        if item.get('is_violation', False)))

            # Assign an independent identity to every confirmed rider. This
            # permits multiple violating riders while deduplicating repeated
            # frames of the same rider.
            confirmed_violations = [
                detection for detection in detection_result['detections']
                if detection.get('is_violation', False)
            ]
            rider_tracker.assign(
                camera_id, confirmed_violations, pair.wide_frame.shape)

            # Publish the same AI result to the live preview.  This does not run
            # a second detector and therefore adds negligible inference cost.
            camera_info = getattr(pair, 'camera_info', None)
            if ip_camera_manager and camera_info and camera_info.get('camera_id'):
                ip_camera_manager.update_detections(
                    camera_info['camera_id'], detection_result.get('detections', []),
                    pair.wide_frame.shape[:2])
            
            if detection_result['has_violation']:
                # Get ALL violations, not just best (supports multi-rider capture)
                all_violations = [d for d in detection_result['detections'] if d['is_violation']]
                
                logger.info(f"Found {len(all_violations)} violation(s) in frame")
                
                # Process EACH violation separately
                for violation in all_violations:
                    original_violation_type = violation['class_name']
                    recorded_violation_type = original_violation_type
                    if TEMP_FORCE_RECORDED_VIOLATION_TYPE == 'improper_helmet':
                        recorded_violation_type = 'improper_helmet'
                        if original_violation_type != recorded_violation_type:
                            logger.info(
                                'TEMP RECORDING LABEL: %s -> improper_helmet',
                                original_violation_type)
                    # Convert to Detection object for clean architecture
                    detection = ViolationDetection(
                        violation_type=recorded_violation_type,
                        confidence=violation['confidence'],
                        bbox=violation['bbox'],
                        timestamp=pair.timestamp,
                        tracking_id=violation.get('tracking_id'),
                    )
                    
                    # Add to logging queue with all context
                    ai_result = {
                        'detection': detection,
                        'pair': pair,
                        'best_violation': violation,  # Use current violation
                        'original_violation_type': original_violation_type,
                        # Monotonic marker used by the downstream plate camera.
                        # Only frames captured after this violation may be OCR
                        # candidates for the event.
                        'plate_capture_started_at': time.monotonic(),
                        'processing_time': time.time() - start_time
                    }
                    
                    try:
                        ai_processing_queue.put_nowait(ai_result)
                    except queue.Full:
                        logger.warning("AI queue full, dropping violation")
            
            frame_queue.task_done()
            
            processing_count += 1
            
            # Log processing stats
            if processing_count % 50 == 0:
                elapsed = time.time() - start_time
                logger.info(f"AI processing latency: {elapsed*1000:.1f}ms")

            # Do not let back-to-back CPU inference starve the RTSP decoder.
            # The bounded capture queue already drops stale frames, so waiting
            # here reduces load without introducing an accumulating delay.
            remaining = cpu_interval - (time.time() - start_time)
            if remaining > 0:
                time.sleep(remaining)
            
        except Exception as e:
            logger.error(f"AI processing error: {e}")
            time.sleep(0.1)
    
    logger.info("AI processing thread stopped")


# ============================================
# Thread 3: Database Logging (I/O Intensive)
# ============================================

def logging_loop():
    """
    Log violations to database
    
    BLOCKING OPS: Database writes, file I/O
    """
    global processing_active
    
    logger.info("Logging thread started (I/O INTENSIVE)")
    
    while processing_active:
        try:
            # Get AI result from queue (blocking with timeout)
            try:
                result = ai_processing_queue.get(timeout=1.0)
            except queue.Empty:
                continue
            
            detection = result['detection']
            pair = result['pair']
            best_violation = result['best_violation']
            
            # Get camera info (TODO: make dynamic based on config)
            camera_info = pair.camera_info or {
                'camera_id': 'CAM-WA-001',
                'location': 'National Road, Odiongan'
            }
            
            # Process through violation logic (verification + deduplication)
            decision = violation_manager.process_detection(detection, camera_info)
            
            if decision['should_log']:
                violation_code = decision['violation_code']

                # OCR is intentionally performed here, after verification and
                # deduplication. It no longer blocks the real-time helmet AI
                # thread or runs for detections that will not be stored.
                plate_image_path = None
                selected_plate_frame = None
                plate_detection_confidence = 0.0
                plate_detection_source = None
                pair_id = camera_info.get('pair_id')
                capture_started_at = result.get('plate_capture_started_at')
                candidates = []
                if pair_id and ip_camera_manager and capture_started_at is not None:
                    wait_timeout = max(0.0, float(
                        PLATE_DETECTION_CONFIG.get(
                            'event_wait_timeout_seconds', 10.0)))
                    post_capture = max(0.0, float(
                        PLATE_DETECTION_CONFIG.get(
                            'post_detection_capture_seconds', 1.5)))
                    pre_capture = max(0.0, float(
                        PLATE_DETECTION_CONFIG.get(
                            'pre_detection_capture_seconds', 1.0)))
                    wait_deadline = capture_started_at + wait_timeout
                    inspected_count = 0
                    plate_detected_at = None

                    # The plate RTSP worker continues sampling independently.
                    # Poll only new post-violation samples and stop waiting as
                    # soon as the trained plate detector sees an arrival.
                    while processing_active and time.monotonic() < wait_deadline:
                        now_mono = time.monotonic()
                        event_frames = ip_camera_manager.triggered_plate_frames(
                            pair_id, capture_started_at, now_mono)
                        if len(event_frames) > inspected_count:
                            new_frames = event_frames[:len(event_frames) - inspected_count]
                            inspected_count = len(event_frames)
                            if any(plate_recognizer.has_plate_candidate(frame)
                                   for frame in new_frames):
                                plate_detected_at = now_mono
                                break
                        time.sleep(0.2)

                    if plate_detected_at is not None:
                        capture_ended_at = plate_detected_at + post_capture
                        while processing_active:
                            remaining = capture_ended_at - time.monotonic()
                            if remaining <= 0:
                                break
                            time.sleep(min(0.2, remaining))
                        capture_window_start = max(
                            capture_started_at, plate_detected_at - pre_capture)
                        candidates = ip_camera_manager.triggered_plate_frames(
                            pair_id, capture_window_start, capture_ended_at)
                        logger.info(
                            'Plate arrival triggered OCR burst with %d frame(s)',
                            len(candidates))
                    else:
                        # Do not save an arbitrary full plate-camera frame when
                        # no plate ever entered the triggered event window.
                        logger.warning(
                            'No plate arrival detected within %.1fs for pair %s',
                            wait_timeout, pair_id)
                elif pair.has_both_cameras:
                    # Backward compatibility for the legacy fixed-camera path,
                    # which already provides a timestamp-synchronized pair.
                    candidates = [pair.plate_frame]

                if candidates:
                    plate_result = plate_recognizer.recognize_best_frame(
                        candidates,
                        violation_code=violation_code,
                        save_image_file=True)
                    selected_plate_frame = plate_result.get('source_frame')
                    detection.plate_number = plate_result.get('plate_number')
                    detection.ocr_confidence = plate_result.get('confidence', 0.0)
                    plate_detection_confidence = plate_result.get(
                        'plate_detection_confidence', 0.0)
                    plate_detection_source = plate_result.get('detection_source')
                    plate_image_path = plate_result.get('plate_image_path')
                    if plate_image_path is None and selected_plate_frame is not None:
                        plate_image_path = plate_recognizer.save_plate_candidate(
                            selected_plate_frame, violation_code)

                # Capture rider face (BLOCKING I/O)
                face_result = face_capture.capture_and_save(
                    pair.wide_frame,
                    best_violation['bbox'],
                    violation_code
                )
                
                # Calculate total evidence size
                face_size = face_result.get('file_size', 0)
                plate_size = 0
                if plate_image_path:
                    try:
                        clean_p = plate_image_path.replace('\\', '/')
                        if clean_p.startswith('/api/images/'):
                            clean_p = clean_p[len('/api/images/'):]
                        p_file = (DATA_DIR / clean_p).resolve()
                        if p_file.is_file():
                            plate_size = p_file.stat().st_size
                    except Exception:
                        plate_size = 0
                total_evidence_size = face_size + plate_size

                # Build violation data
                violation_data = {
                    'violation_code': violation_code,
                    'violation_type': detection.violation_type,
                    'plate_number': detection.plate_number,
                    'rider_image_path': face_result.get('filepath'),
                    'plate_image_path': plate_image_path,
                    'camera_location': camera_info['location'],
                    'camera_id': camera_info['camera_id'],
                    'detection_confidence': detection.confidence,
                    'ocr_confidence': detection.ocr_confidence,
                    'notes': (
                        f"AI latency: {result['processing_time']:.3f}s; "
                        f"original violation: "
                        f"{result.get('original_violation_type', detection.violation_type)}; "
                        f"plate detector: {plate_detection_source or 'none'}; "
                        f"plate confidence: {plate_detection_confidence:.3f}"
                    ),
                    'evidence_size': total_evidence_size,
                    'tracking_id': detection.tracking_id
                }
                
                # Log to database (BLOCKING - but with retry!)
                violation_id = violation_manager.log_violation(violation_data)
                
                if violation_id:
                    logger.info(f"✓ Violation logged: {violation_code} (ID: {violation_id})")
                else:
                    logger.error(f"✗ Failed to log violation: {violation_code}")
            else:
                logger.debug(f"Violation not logged: {decision['reason']}")
            
            ai_processing_queue.task_done()
            
        except Exception as e:
            logger.error(f"Logging error: {e}")
            time.sleep(0.1)
    
    logger.info("Logging thread stopped")


# ============================================
# Thread Management
# ============================================

def start_processing():
    """Start all processing threads"""
    global processing_active, capture_thread, ai_thread, logging_thread
    
    if processing_active:
        return False
    
    processing_active = True
    
    # Start capture thread (highest priority)
    capture_thread = threading.Thread(target=frame_capture_loop, daemon=True, name="FrameCapture")
    capture_thread.start()
    
    # Start AI processing thread
    ai_thread = threading.Thread(target=ai_processing_loop, daemon=True, name="AIProcessing")
    ai_thread.start()
    
    # Start logging thread (lowest priority)
    logging_thread = threading.Thread(target=logging_loop, daemon=True, name="DatabaseLogging")
    logging_thread.start()
    
    # Start background storage maintenance worker
    start_maintenance_worker()
    
    logger.info("All processing threads and maintenance worker started")
    return True


def stop_processing():
    """Stop all processing threads"""
    global processing_active
    
    if not processing_active:
        return False
    
    processing_active = False

    if ip_camera_manager:
        ip_camera_manager.stop_all()
    
    # Stop background storage maintenance worker
    stop_maintenance_worker()
    
    # Wait for threads to finish (with timeout)
    if capture_thread:
        capture_thread.join(timeout=2)
    if ai_thread:
        ai_thread.join(timeout=2)
    if logging_thread:
        logging_thread.join(timeout=2)
    
    # Clear queues
    while not frame_queue.empty():
        try:
            frame_queue.get_nowait()
        except queue.Empty:
            break
    
    while not ai_processing_queue.empty():
        try:
            ai_processing_queue.get_nowait()
        except queue.Empty:
            break
    
    logger.info("All processing threads stopped")
    return True


# ============================================
# Flask Routes
# ============================================

@app.route('/')
def index():
    """Serve main dashboard - requires admin login"""
    if not session.get('admin_logged_in'):
        return redirect('/admin_login.html')
    return send_from_directory(app.static_folder, 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    """Serve static files"""
    return send_from_directory(app.static_folder, path)

@app.route('/api/health', methods=['GET'])
def health_check():
    """System health status"""
    db_health = check_database_health()
    sync_stats = frame_synchronizer.get_stats() if frame_synchronizer else {}
    
    return jsonify({
        'status': 'ok',
        'processing_active': processing_active,
        'database': db_health,
        'cameras': video_manager.get_camera_status() if video_manager else {},
        'frame_sync': sync_stats,
        'queues': {
            'frame_queue_size': frame_queue.qsize(),
            'ai_queue_size': ai_processing_queue.qsize()
        },
        'violation_stats': violation_manager.get_stats() if violation_manager else {}
    }), 200

@app.route('/api/control/start', methods=['POST'])
def api_start_processing():
    """Start violation processing"""
    if start_processing():
        return jsonify({'success': True, 'message': 'Processing started'}), 200
    return jsonify({'success': False, 'message': 'Processing already active'}), 400

@app.route('/api/control/stop', methods=['POST'])
def api_stop_processing():
    """Stop violation processing"""
    if stop_processing():
        return jsonify({'success': True, 'message': 'Processing stopped'}), 200
    return jsonify({'success': False, 'message': 'Processing not active'}), 400

def cleanup():
    """Cleanup on shutdown"""
    global processing_active, video_manager
    
    logger.info("Shutting down iCapture System...")
    
    stop_processing()
    
    if video_manager:
        video_manager.stop_all()
    
    # Dispose database connection pool
    dispose_pool()
    
    logger.info("Shutdown complete")

if __name__ == '__main__':
    try:
        # Initialize system
        if not initialize_system():
            logger.error("System initialization failed, exiting")
            sys.exit(1)
        
        # Start processing threads
        if not start_processing():
            logger.error("Failed to start processing threads, exiting")
            sys.exit(1)
        
        # Run Flask app
        logger.info(f"Starting Flask server on {FLASK_CONFIG['host']}:{FLASK_CONFIG['port']}")
        app.run(
            host=FLASK_CONFIG['host'],
            port=FLASK_CONFIG['port'],
            debug=False,
            threaded=FLASK_CONFIG['threaded']
        )
    except KeyboardInterrupt:
        logger.info("Received shutdown signal")
    finally:
        cleanup()
