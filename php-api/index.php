<?php
require_once __DIR__ . '/config.php';

// CORS for Angular dev server and local tools.
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigins = ['http://localhost:4200', 'http://127.0.0.1:4200'];
if ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
    header("Access-Control-Allow-Origin: $origin");
} else {
    header('Access-Control-Allow-Origin: *');
}
header('Vary: Origin');
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

header('Content-Type: application/json');

function json_response(array $payload, int $statusCode = 200): void
{
    http_response_code($statusCode);
    echo json_encode($payload);
    exit;
}

function resolve_path(): string
{
    $queryRoute = trim((string)($_GET['route'] ?? ''), '/');
    if ($queryRoute !== '') {
        return $queryRoute;
    }

    if (!empty($_SERVER['PATH_INFO'])) {
        return trim($_SERVER['PATH_INFO'], '/');
    }

    $uriPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
    $scriptName = $_SERVER['SCRIPT_NAME'] ?? '';
    $path = '';

    if ($scriptName !== '' && strpos($uriPath, $scriptName) === 0) {
        $path = substr($uriPath, strlen($scriptName));
    } else {
        $dir = dirname($scriptName);
        if ($dir !== '/' && $dir !== '.' && strpos($uriPath, $dir) === 0) {
            $path = substr($uriPath, strlen($dir));
        } else {
            $path = $uriPath;
        }
    }

    return trim($path, '/');
}

function ensure_accident_reports_table(mysqli $mysqli): bool
{
    $sql = "CREATE TABLE IF NOT EXISTS accident_reports (
        report_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        username VARCHAR(50) NULL,
        report_date DATE NULL,
        accident_location VARCHAR(255) NULL,
        accident_description TEXT NULL,
        injury_details TEXT NULL,
        vehicle_type VARCHAR(100) NULL,
        photo LONGTEXT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (report_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";

    return $mysqli->query($sql) === true;
}

function detect_accident_reports_schema(mysqli $mysqli): string
{
    $result = $mysqli->query('SHOW COLUMNS FROM accident_reports');
    if (!$result) {
        return 'unknown';
    }

    $columns = [];
    while ($row = $result->fetch_assoc()) {
        $columns[] = $row['Field'];
    }

    if (in_array('username', $columns, true) && in_array('accident_location', $columns, true)) {
        return 'legacy';
    }

    if (in_array('reporter_name', $columns, true) && in_array('location', $columns, true)) {
        return 'modern';
    }

    return 'unknown';
}

function submit_accident_report(mysqli $mysqli, array $input): void
{
    $reporter = trim((string)($input['reporterName'] ?? ''));
    $reportDate = trim((string)($input['date'] ?? date('Y-m-d')));
    $location = trim((string)($input['location'] ?? ''));
    $description = trim((string)($input['description'] ?? ''));
    $injury = trim((string)($input['injury'] ?? ''));
    $vehicleType = trim((string)($input['vehicleType'] ?? ''));
    $photo = $input['photo'] ?? null;

    if ($location === '' || $description === '') {
        json_response(['success' => false, 'message' => 'Location and description are required'], 400);
    }

    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $reportDate)) {
        $reportDate = date('Y-m-d');
    }

    if (!is_string($photo)) {
        $photo = null;
    }

    $schema = detect_accident_reports_schema($mysqli);
    $sql = '';
    if ($schema === 'legacy') {
        $sql = 'INSERT INTO accident_reports (username, report_date, accident_location, accident_description, injury_details, vehicle_type, photo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())';
    } elseif ($schema === 'modern') {
        $sql = 'INSERT INTO accident_reports (reporter_name, report_date, location, description, injury, vehicle_type, photo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())';
    } else {
        json_response(['success' => false, 'message' => 'Unknown accident_reports schema'], 500);
    }

    $stmt = $mysqli->prepare($sql);
    if (!$stmt) {
        json_response(['success' => false, 'message' => 'Failed to prepare statement'], 500);
    }

    $stmt->bind_param('sssssss', $reporter, $reportDate, $location, $description, $injury, $vehicleType, $photo);
    if ($stmt->execute()) {
        json_response(['success' => true, 'id' => $stmt->insert_id]);
    }

    json_response(['success' => false, 'message' => 'DB error', 'details' => $stmt->error], 500);
}

function list_accident_reports(mysqli $mysqli): void
{
    $schema = detect_accident_reports_schema($mysqli);
    if ($schema === 'legacy') {
        $sql = 'SELECT report_id AS id, username AS reporter_name, report_date, accident_location AS location, accident_description AS description, injury_details AS injury, vehicle_type, photo, created_at FROM accident_reports ORDER BY report_id DESC LIMIT 100';
    } elseif ($schema === 'modern') {
        $sql = 'SELECT id, reporter_name, report_date, location, description, injury, vehicle_type, photo, created_at FROM accident_reports ORDER BY id DESC LIMIT 100';
    } else {
        json_response(['success' => false, 'message' => 'Unknown accident_reports schema'], 500);
    }

    $result = $mysqli->query($sql);
    if (!$result) {
        json_response(['success' => false, 'message' => 'DB error', 'details' => $mysqli->error], 500);
    }

    $rows = [];
    while ($row = $result->fetch_assoc()) {
        $rows[] = $row;
    }

    json_response(['success' => true, 'data' => $rows]);
}

function delete_all_accident_reports(mysqli $mysqli): void
{
    $queries = [
        'DELETE FROM accident_reports',
        'DELETE FROM reports'
    ];

    foreach ($queries as $query) {
        $result = $mysqli->query($query);
        if ($result === true) {
            json_response([
                'success' => true,
                'deletedCount' => $mysqli->affected_rows,
                'message' => 'All reports deleted successfully'
            ]);
        }

        if (!in_array((int)$mysqli->errno, [1146, 1054], true)) {
            json_response(['success' => false, 'message' => 'DB error', 'details' => $mysqli->error], 500);
        }
    }

    json_response(['success' => true, 'deletedCount' => 0, 'message' => 'No reports found to delete']);
}

$method = $_SERVER['REQUEST_METHOD'];

$path = resolve_path();

$input = json_decode(file_get_contents('php://input'), true) ?: [];

switch ($path) {
    case '':
    case 'health':
        json_response(['status' => 'ok']);

    case 'register':
        if ($method !== 'POST') { json_response(['success' => false, 'message' => 'Method Not Allowed'], 405); }
        $username = trim($input['username'] ?? '');
        $password = trim($input['password'] ?? '');
        if (!$username || !$password) { json_response(['success' => false, 'message' => 'Missing username or password'], 400); }

        // check exists
        $stmt = $mysqli->prepare('SELECT id FROM users WHERE username = ?');
        if (!$stmt) { json_response(['success' => false, 'message' => 'DB prepare failed'], 500); }
        $stmt->bind_param('s', $username);
        $stmt->execute();
        $stmt->store_result();
        if ($stmt->num_rows > 0) { json_response(['success' => false, 'message' => 'Username exists'], 409); }
        $stmt->close();

        $hash = password_hash($password, PASSWORD_BCRYPT);
        $stmt = $mysqli->prepare('INSERT INTO users (username, password, registered_at) VALUES (?, ?, CURDATE())');
        if (!$stmt) { json_response(['success' => false, 'message' => 'DB prepare failed'], 500); }
        $stmt->bind_param('ss', $username, $hash);
        if ($stmt->execute()) {
            json_response(['success' => true, 'message' => 'Registered Successfully']);
        } else {
            json_response(['success' => false, 'message' => 'DB error'], 500);
        }

    case 'login':
        if ($method !== 'POST') { json_response(['message' => 'Method Not Allowed'], 405); }
        $username = trim($input['username'] ?? '');
        $password = trim($input['password'] ?? '');
        if (!$username || !$password) { json_response(['success' => false], 400); }

        $stmt = $mysqli->prepare('SELECT id, username, password, registered_at FROM users WHERE username = ? LIMIT 1');
        if (!$stmt) { json_response(['success' => false, 'message' => 'DB prepare failed'], 500); }
        $stmt->bind_param('s', $username);
        $stmt->execute();
        $res = $stmt->get_result();
        if ($user = $res->fetch_assoc()) {
            if (password_verify($password, $user['password'])) {
                unset($user['password']);
                json_response(['success' => true, 'user' => $user]);
            } else {
                json_response(['success' => false]);
            }
        } else {
            json_response(['success' => false]);
        }

    case 'reports':
    case 'accident_reports':
        if (!ensure_accident_reports_table($mysqli)) {
            json_response(['success' => false, 'message' => 'Could not ensure accident_reports table'], 500);
        }
        if ($method === 'POST') {
            submit_accident_report($mysqli, $input);
        }
        if ($method === 'GET') {
            list_accident_reports($mysqli);
        }
        if ($method === 'DELETE') {
            delete_all_accident_reports($mysqli);
        }
        json_response(['message' => 'Method Not Allowed'], 405);

    default:
        json_response(['message' => 'Not found'], 404);
}

?>
