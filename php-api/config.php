<?php
// Database configuration for XAMPP/Apache deployment
$db_host = '127.0.0.1';
$db_user = 'root';
$db_pass = '';
$db_name = 'accirepp_db';

$mysqli = new mysqli($db_host, $db_user, $db_pass, $db_name);
if ($mysqli->connect_errno) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['error' => 'Database connection failed', 'details' => $mysqli->connect_error]);
    exit;
}

// Set charset
$mysqli->set_charset('utf8mb4');

?>
