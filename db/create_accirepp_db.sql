-- SQL initialization script for accirepp
-- Creates database `accirepp_db`, a `users` table, and a `reports` table.
-- NOTE: Passwords are stored in plain text here to match the current server implementation.
-- For production, update the server to use hashed passwords and change this script accordingly.

CREATE DATABASE IF NOT EXISTS `accirepp_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `accirepp_db`;

-- Users table (simple schema matching server.js expectations)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(100) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `registered_at` DATE NOT NULL DEFAULT CURRENT_DATE,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Insert a default admin user (username: admin, password: admin)
INSERT INTO `users` (`username`, `password`) VALUES ('admin', 'admin')
  ON DUPLICATE KEY UPDATE `username` = `username`;

-- Reports table for future server-side persistence
CREATE TABLE IF NOT EXISTS `reports` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `reporter_name` VARCHAR(150),
  `location` VARCHAR(255),
  `description` TEXT,
  `photo` TEXT,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Accident reports table used by php-api /accident_reports endpoint
-- This matches the existing accident_reports schema commonly used in XAMPP setups.
CREATE TABLE IF NOT EXISTS `accident_reports` (
  `report_id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50),
  `report_date` DATE,
  `accident_location` VARCHAR(255),
  `accident_description` TEXT,
  `injury_details` TEXT,
  `vehicle_type` VARCHAR(100),
  `photo` LONGTEXT,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`report_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- End of script
