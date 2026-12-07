$ErrorActionPreference = 'Stop'

$inputDocx = (Resolve-Path '.artifacts\program_listing\input\icapture_paper.docx').Path
$outputDir = Join-Path (Resolve-Path '.artifacts\program_listing').Path 'output'
New-Item -ItemType Directory -Force $outputDir | Out-Null
$outputDocx = Join-Path $outputDir 'iCapture_FinalPapers_with_Program_Listing_Final.docx'
Copy-Item -LiteralPath $inputDocx -Destination $outputDocx -Force

$groups = @(
    @{
        Title = '1 Core Application and Configuration Programs (Python)'
        Rows = @(
            @('Application Entry Point', 'backend/app.py', 'Initializes Flask, registers API blueprints, starts the queue-based capture and AI-processing workers, and serves the web client.'),
            @('System Configuration', 'backend/config.py', 'Defines environment-aware paths, camera, AI, performance, security, database, and retention settings used throughout the system.'),
            @('Database Migration Runner', 'backend/apply_migration.py', 'Applies the selected SQL migration to the configured database and reports migration results.'),
            @('Dependency Specification', 'backend/requirements.txt', 'Lists the Python packages required for the web server, computer vision pipeline, OCR, database access, and supporting services.')
        )
    },
    @{
        Title = '2 Computer Vision and Evidence Programs (Python)'
        Rows = @(
            @('Video Capture Manager', 'backend/modules/video_capture.py', 'Opens the configured camera streams, reads frames, maintains camera state, and supplies frames to the processing pipeline.'),
            @('IP Camera Manager', 'backend/modules/ip_camera_manager.py', 'Validates and manages registered RTSP cameras, protects stored credentials, reconnects streams, and provides preview frames.'),
            @('Frame Synchronizer', 'backend/modules/frame_sync.py', 'Pairs timestamped overview and plate-camera frames so evidence from related camera views can be processed together.'),
            @('Motorcycle Detector', 'backend/modules/motorcycle_detector.py', 'Detects motorcycles and associates rider and helmet regions using spatial overlap and containment rules.'),
            @('Unified Helmet Detector', 'backend/modules/helmet_detection_unified.py', 'Provides the common helmet-detection interface and normalizes inference results for the main processing pipeline.'),
            @('Local Helmet Detector', 'backend/modules/helmet_detection.py', 'Loads the trained model and performs local helmet-use classification on captured frames.'),
            @('Roboflow Helmet Detector', 'backend/modules/helmet_detection_roboflow.py', 'Provides an alternate Roboflow-backed detector for remote model inference and result conversion.'),
            @('Face Capture', 'backend/modules/face_capture.py', 'Locates and extracts rider-face evidence from qualifying violation frames.'),
            @('Plate Recognition', 'backend/modules/plate_recognition.py', 'Detects plate regions, preprocesses plate images, performs OCR, and returns normalized plate candidates.'),
            @('Violation Rules and Manager', 'backend/modules/violation_logic.py', 'Applies no-helmet, improper-helmet, and double-rider rules; verifies consecutive frames; suppresses duplicates; and records confirmed violations.'),
            @('Evidence Manager', 'backend/modules/evidence_manager.py', 'Optimizes, saves, resolves, archives, expires, measures, and reconciles violation evidence files using safe path controls.'),
            @('Image Processing Utilities', 'backend/utils/image_processing.py', 'Provides reusable enhancement, blur detection, quality assessment, OCR preprocessing, cropping, resizing, saving, and annotation functions.')
        )
    },
    @{
        Title = '3 Data Storage and Maintenance Programs (Python and SQL)'
        Rows = @(
            @('Database Manager', 'backend/modules/database.py', 'Implements database initialization and data operations for violations, cameras, logs, and related system records.'),
            @('Database Connection Pool', 'backend/modules/db_pool.py', 'Builds the database connection URL, manages pooled sessions, retries transient failures, executes parameterized queries, and reports health.'),
            @('Storage Settings Service', 'backend/modules/storage_settings.py', 'Loads, validates, caches, and updates evidence-retention and storage-management settings.'),
            @('Maintenance Worker', 'backend/modules/maintenance.py', 'Runs scheduled archive and cleanup cycles, prevents overlapping jobs, and calculates storage forecasts and history.'),
            @('Primary Database Schema', 'database/schema.sql', 'Creates the core violations, cameras, system logs, and administrator account tables and supporting indexes.'),
            @('Storage Migration', 'database/storage_migration.sql', 'Adds storage settings, archive and review fields, audit logs, and retention-related database structures.'),
            @('IP Camera Migration', 'database/ip_camera_migration.sql', 'Adds database fields and constraints needed to register and operate managed IP cameras.'),
            @('Camera Pairing Migration', 'database/camera_pairing_migration.sql', 'Adds the camera-pairing structures used to relate overview and plate camera streams.'),
            @('Improper Helmet Migration', 'database/improper_helmet_migration.sql', 'Extends violation records and related constraints for improper-helmet classifications.'),
            @('LTO Simulation Schema', 'database/lto_simulation.sql', 'Creates simulated LTO vehicle and transaction records used by the lookup and reporting workflow.'),
            @('LTO Installation Scripts', 'database/install_lto.sql; database/clean_lto_install.sql', 'Install or rebuild the local LTO simulation structures and their sample or supporting data.')
        )
    },
    @{
        Title = '4 Web API and Access Control Programs (Python)'
        Rows = @(
            @('Administrator Authentication Routes', 'backend/routes/admin_auth.py', 'Handles administrator login, logout, session checks, and password changes.'),
            @('Dashboard Routes', 'backend/routes/dashboard.py', 'Returns dashboard totals, recent violations, and hourly distribution data.'),
            @('Camera Routes', 'backend/routes/cameras.py', 'Lists, creates, updates, deactivates, deletes, reconnects, tests, and previews registered cameras.'),
            @('Violation Routes', 'backend/routes/violations.py', 'Retrieves, searches, updates, and summarizes recorded helmet violations.'),
            @('LTO Routes', 'backend/routes/lto.py', 'Looks up simulated vehicle and transaction information and returns LTO-focused exception lists and statistics.'),
            @('Storage Routes', 'backend/routes/storage.py', 'Exposes protected storage status, settings, maintenance, audit, evidence retrieval, preservation, and review endpoints.'),
            @('Authorization Utilities', 'backend/utils/auth.py', 'Provides login, role, and CSRF protection decorators for administrative API operations.'),
            @('Application Logger', 'backend/utils/logger.py', 'Creates consistent console and rotating-file loggers used by the application and processing modules.')
        )
    },
    @{
        Title = '5 Web Interface Programs (HTML CSS and JavaScript)'
        Rows = @(
            @('Main Administration Interface', 'frontend/index.html', 'Defines the dashboard, camera, violation, report, settings, and storage views used by authorized personnel.'),
            @('Administrator Login Interface', 'frontend/admin_login.html', 'Provides the administrator sign-in form and session entry screen.'),
            @('Dashboard Controller', 'frontend/js/dashboard.js', 'Controls navigation, live alerts, camera management, violation review, reports, LTO details, CSV exports, and user feedback.'),
            @('Charts and Analytics', 'frontend/js/charts.js', 'Builds violation trend and location charts and refreshes dashboard statistic cards from API data.'),
            @('Storage Controller', 'frontend/js/storage.js', 'Displays storage use and forecasts, edits retention settings, triggers maintenance actions, and renders the audit trail.'),
            @('Administrator Session Client', 'frontend/js/admin_auth.js', 'Submits login and logout requests, checks the active session, and supports password-change actions.'),
            @('Main Interface Styles', 'frontend/css/style.css', 'Defines the responsive layout and visual styling for the dashboard, tables, cards, forms, modals, and monitoring views.'),
            @('Login Page Styles', 'frontend/css/admin_login.css', 'Defines the layout and visual treatment of the administrator login page.')
        )
    },
    @{
        Title = '6 Verification Program'
        Rows = @(
            @('Phase 1 Authorization Tests', 'backend/tests/test_phase1_authz.py', 'Verifies authorization boundaries for protected routes and administrator-only actions.')
        )
    }
)

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$wordNs = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
$zip = [System.IO.Compression.ZipFile]::Open($outputDocx, [System.IO.Compression.ZipArchiveMode]::Update)
try {
    $entry = $zip.GetEntry('word/document.xml')
    $reader = New-Object System.IO.StreamReader($entry.Open())
    try { $xmlText = $reader.ReadToEnd() } finally { $reader.Dispose() }

    $xml = New-Object System.Xml.XmlDocument
    $xml.PreserveWhitespace = $true
    $xml.LoadXml($xmlText)
    $ns = New-Object System.Xml.XmlNamespaceManager($xml.NameTable)
    $ns.AddNamespace('w', $wordNs)
    $body = $xml.SelectSingleNode('//w:body', $ns)

    function New-WElement([string]$name) {
        return $xml.CreateElement('w', $name, $wordNs)
    }
    function Set-WAttribute($element, [string]$name, [string]$value) {
        $attribute = $xml.CreateAttribute('w', $name, $wordNs)
        $attribute.Value = $value
        [void]$element.Attributes.Append($attribute)
    }
    function New-Run([string]$text, [bool]$bold = $false, [int]$halfPoints = 20, [string]$font = 'Arial') {
        $run = New-WElement 'r'
        $rPr = New-WElement 'rPr'
        $fonts = New-WElement 'rFonts'
        foreach ($fontAttr in @('ascii', 'hAnsi', 'cs')) { Set-WAttribute $fonts $fontAttr $font }
        [void]$rPr.AppendChild($fonts)
        if ($bold) { [void]$rPr.AppendChild((New-WElement 'b')); [void]$rPr.AppendChild((New-WElement 'bCs')) }
        $sz = New-WElement 'sz'; Set-WAttribute $sz 'val' ([string]$halfPoints); [void]$rPr.AppendChild($sz)
        $szCs = New-WElement 'szCs'; Set-WAttribute $szCs 'val' ([string]$halfPoints); [void]$rPr.AppendChild($szCs)
        [void]$run.AppendChild($rPr)
        $t = New-WElement 't'
        if ($text.StartsWith(' ') -or $text.EndsWith(' ')) { $space = $xml.CreateAttribute('xml', 'space', 'http://www.w3.org/XML/1998/namespace'); $space.Value = 'preserve'; [void]$t.Attributes.Append($space) }
        $t.InnerText = $text
        [void]$run.AppendChild($t)
        return $run
    }
    function New-Paragraph([string]$text, [bool]$bold = $false, [int]$halfPoints = 20, [int]$before = 0, [int]$after = 80, [bool]$keepNext = $false, [bool]$pageBreakBefore = $false, [string]$font = 'Arial') {
        $p = New-WElement 'p'
        $pPr = New-WElement 'pPr'
        $spacing = New-WElement 'spacing'
        Set-WAttribute $spacing 'before' ([string]$before)
        Set-WAttribute $spacing 'after' ([string]$after)
        Set-WAttribute $spacing 'line' '240'
        Set-WAttribute $spacing 'lineRule' 'auto'
        [void]$pPr.AppendChild($spacing)
        if ($keepNext) { [void]$pPr.AppendChild((New-WElement 'keepNext')) }
        if ($pageBreakBefore) { [void]$pPr.AppendChild((New-WElement 'pageBreakBefore')) }
        [void]$p.AppendChild($pPr)
        [void]$p.AppendChild((New-Run $text $bold $halfPoints $font))
        return $p
    }
    function New-Cell([string]$text, [int]$width, [bool]$header = $false) {
        $tc = New-WElement 'tc'
        $tcPr = New-WElement 'tcPr'
        $tcW = New-WElement 'tcW'; Set-WAttribute $tcW 'w' ([string]$width); Set-WAttribute $tcW 'type' 'dxa'; [void]$tcPr.AppendChild($tcW)
        $vAlign = New-WElement 'vAlign'; Set-WAttribute $vAlign 'val' 'center'; [void]$tcPr.AppendChild($vAlign)
        $margins = New-WElement 'tcMar'
        foreach ($side in @('top','left','bottom','right')) { $m = New-WElement $side; Set-WAttribute $m 'w' '90'; Set-WAttribute $m 'type' 'dxa'; [void]$margins.AppendChild($m) }
        [void]$tcPr.AppendChild($margins)
        if ($header) { $shd = New-WElement 'shd'; Set-WAttribute $shd 'fill' '1F4E78'; Set-WAttribute $shd 'val' 'clear'; [void]$tcPr.AppendChild($shd) }
        [void]$tc.AppendChild($tcPr)
        $p = New-WElement 'p'
        $pPr = New-WElement 'pPr'
        $spacing = New-WElement 'spacing'; Set-WAttribute $spacing 'after' '0'; Set-WAttribute $spacing 'line' '220'; Set-WAttribute $spacing 'lineRule' 'auto'; [void]$pPr.AppendChild($spacing)
        [void]$p.AppendChild($pPr)
        $run = New-Run $text $header 18 'Arial'
        if ($header) {
            $color = New-WElement 'color'; Set-WAttribute $color 'val' 'FFFFFF'
            [void]$run.FirstChild.AppendChild($color)
        }
        [void]$p.AppendChild($run)
        [void]$tc.AppendChild($p)
        return $tc
    }
    function New-Table($rows) {
        $table = New-WElement 'tbl'
        $tblPr = New-WElement 'tblPr'
        $tblW = New-WElement 'tblW'; Set-WAttribute $tblW 'w' '0'; Set-WAttribute $tblW 'type' 'auto'; [void]$tblPr.AppendChild($tblW)
        $layout = New-WElement 'tblLayout'; Set-WAttribute $layout 'type' 'fixed'; [void]$tblPr.AppendChild($layout)
        $borders = New-WElement 'tblBorders'
        foreach ($edge in @('top','left','bottom','right','insideH','insideV')) { $b = New-WElement $edge; Set-WAttribute $b 'val' 'single'; Set-WAttribute $b 'sz' '4'; Set-WAttribute $b 'space' '0'; Set-WAttribute $b 'color' 'D9D9D9'; [void]$borders.AppendChild($b) }
        [void]$tblPr.AppendChild($borders)
        [void]$table.AppendChild($tblPr)
        $grid = New-WElement 'tblGrid'
        foreach ($width in @(1900, 2800, 4100)) { $col = New-WElement 'gridCol'; Set-WAttribute $col 'w' ([string]$width); [void]$grid.AppendChild($col) }
        [void]$table.AppendChild($grid)

        if ($rows.Count -gt 0 -and $rows[0] -is [string]) { $rows = @(,([object[]]$rows)) }
        $allRows = [System.Collections.ArrayList]::new()
        [void]$allRows.Add([object[]]@('Program or Module','File Location','Description'))
        foreach ($sourceRow in $rows) { [void]$allRows.Add([object[]]$sourceRow) }
        for ($i = 0; $i -lt $allRows.Count; $i++) {
            $tr = New-WElement 'tr'
            $trPr = New-WElement 'trPr'
            if ($i -eq 0) { [void]$trPr.AppendChild((New-WElement 'tblHeader')) }
            [void]$trPr.AppendChild((New-WElement 'cantSplit'))
            [void]$tr.AppendChild($trPr)
            [void]$tr.AppendChild((New-Cell $allRows[$i][0] 1900 ($i -eq 0)))
            [void]$tr.AppendChild((New-Cell $allRows[$i][1] 2800 ($i -eq 0)))
            [void]$tr.AppendChild((New-Cell $allRows[$i][2] 4100 ($i -eq 0)))
            [void]$table.AppendChild($tr)
        }
        return $table
    }

    $placeholder = $null
    foreach ($p in $xml.SelectNodes('//w:body/w:p', $ns)) {
        $text = (($p.SelectNodes('.//w:t', $ns) | ForEach-Object { $_.InnerText }) -join '')
        if ($text -like 'Appendix E -*Program Listing*') { $placeholder = $p; break }
    }
    if ($null -eq $placeholder) { throw 'Appendix E program listing placeholder was not found.' }

    while ($placeholder.HasChildNodes) { [void]$placeholder.RemoveChild($placeholder.FirstChild) }
    $titlePr = New-WElement 'pPr'
    $titleSpacing = New-WElement 'spacing'; Set-WAttribute $titleSpacing 'after' '120'; Set-WAttribute $titleSpacing 'line' '240'; Set-WAttribute $titleSpacing 'lineRule' 'auto'; [void]$titlePr.AppendChild($titleSpacing)
    [void]$titlePr.AppendChild((New-WElement 'keepNext'))
    [void]$titlePr.AppendChild((New-WElement 'pageBreakBefore'))
    [void]$placeholder.AppendChild($titlePr)
    [void]$placeholder.AppendChild((New-Run 'E. PROGRAM LISTING' $true 24 'Arial'))

    $referenceNode = $placeholder.NextSibling
    $intro = 'This appendix presents the program listing of the iCapture system. The listing identifies the principal source modules developed for camera acquisition, artificial intelligence inference, violation verification, evidence storage, web administration, reporting, and simulated Land Transportation Office lookup. Only the major program units are included to show the organization of the implemented source code. The complete source files are stored in the backend/, frontend/, and database/ project directories.'
    [void]$body.InsertBefore((New-Paragraph $intro $false 20 0 120 $false $false 'Arial'), $referenceNode)

    foreach ($group in $groups) {
        [void]$body.InsertBefore((New-Paragraph $group.Title $true 21 120 80 $true $false 'Arial'), $referenceNode)
        [void]$body.InsertBefore((New-Table $group.Rows), $referenceNode)
        [void]$body.InsertBefore((New-Paragraph '' $false 18 0 40 $false $false 'Arial'), $referenceNode)
    }

    [void]$body.InsertBefore((New-Paragraph '7 Sample Source Code Excerpt' $true 21 120 80 $true $false 'Arial'), $referenceNode)
    [void]$body.InsertBefore((New-Paragraph 'The following Python excerpt illustrates the protected image-serving logic used to ensure that evidence requests remain inside approved iCapture data directories:' $false 20 0 80 $false $false 'Arial'), $referenceNode)
    $code = @(
        "data_dir_resolved = Path(DATA_DIR).resolve()",
        "candidate = (DATA_DIR / subpath).resolve()",
        "relative = candidate.relative_to(data_dir_resolved)",
        "",
        "top_dir = relative.parts[0] if relative.parts else None",
        "if top_dir not in ALLOWED_IMAGE_DIRS:",
        "    abort(403)",
        "",
        "if not candidate.is_file():",
        "    abort(404)"
    ) -join "`n"
    $codeP = New-Paragraph $code $false 18 0 120 $false $false 'Courier New'
    [void]$body.InsertBefore($codeP, $referenceNode)
    $closing = 'The complete program source code of iCapture is retained in the project repository and may be presented in full upon request of the panel or academic office. The modules listed above correspond to the major functional components of the system: Camera and Stream Management, Helmet Violation Detection, Evidence and Storage Management, LTO Data Lookup, Administration and Access Control, Dashboard and Reports, and Database Support.'
    [void]$body.InsertBefore((New-Paragraph $closing $false 20 0 120 $false $false 'Arial'), $referenceNode)

    $entry.Delete()
    $newEntry = $zip.CreateEntry('word/document.xml', [System.IO.Compression.CompressionLevel]::Optimal)
    $writerSettings = New-Object System.Xml.XmlWriterSettings
    $writerSettings.Encoding = New-Object System.Text.UTF8Encoding($false)
    $writerSettings.Indent = $false
    $stream = $newEntry.Open()
    $writer = [System.Xml.XmlWriter]::Create($stream, $writerSettings)
    try { $xml.Save($writer) } finally { $writer.Dispose(); $stream.Dispose() }
}
finally {
    $zip.Dispose()
}

Get-Item $outputDocx | Select-Object FullName, Length, LastWriteTime
