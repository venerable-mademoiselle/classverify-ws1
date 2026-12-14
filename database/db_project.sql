-- --------------------------------------------------------
-- Host:                         127.0.0.1
-- Server version:               8.4.3 - MySQL Community Server - GPL
-- Server OS:                    Win64
-- HeidiSQL Version:             12.8.0.6908
-- --------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8 */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;


-- Dumping database structure for classverify-db
CREATE DATABASE IF NOT EXISTS `classverify-db` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci */ /*!80016 DEFAULT ENCRYPTION='N' */;
USE `classverify-db`;

-- Dumping structure for table classverify-db.attendance_log
CREATE TABLE IF NOT EXISTS `attendance_log` (
  `Log_ID` int NOT NULL AUTO_INCREMENT,
  `Student_ID` varchar(20) NOT NULL,
  `Schedule_ID` varchar(20) NOT NULL,
  `Scan_Time` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `Photo_URL` varchar(255) NOT NULL,
  `Attendance_Status` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`Log_ID`),
  KEY `Student_ID` (`Student_ID`),
  KEY `Schedule_ID` (`Schedule_ID`),
  KEY `idx_attendance_status` (`Attendance_Status`,`Schedule_ID`),
  CONSTRAINT `attendance_log_ibfk_1` FOREIGN KEY (`Student_ID`) REFERENCES `student` (`Student_ID`) ON DELETE CASCADE,
  CONSTRAINT `attendance_log_ibfk_2` FOREIGN KEY (`Schedule_ID`) REFERENCES `schedule` (`Schedule_ID`) ON DELETE CASCADE,
  CONSTRAINT `attendance_log_chk_1` CHECK ((`Attendance_Status` in (_utf8mb4'Present',_utf8mb4'Late')))
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Data exporting was unselected.

-- Dumping structure for table classverify-db.instructor
CREATE TABLE IF NOT EXISTS `instructor` (
  `Instructor_ID` varchar(20) NOT NULL,
  `Instructor_Name` varchar(100) NOT NULL,
  PRIMARY KEY (`Instructor_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Data exporting was unselected.

-- Dumping structure for table classverify-db.room
CREATE TABLE IF NOT EXISTS `room` (
  `Room_No` varchar(20) NOT NULL,
  `Building_Name` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`Room_No`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Data exporting was unselected.

-- Dumping structure for table classverify-db.schedule
CREATE TABLE IF NOT EXISTS `schedule` (
  `Schedule_ID` varchar(20) NOT NULL,
  `Subject_Code` varchar(50) NOT NULL,
  `Time_Start` time NOT NULL,
  `Room_No` varchar(20) DEFAULT NULL,
  `Instructor_ID` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`Schedule_ID`),
  KEY `Room_No` (`Room_No`),
  KEY `Instructor_ID` (`Instructor_ID`),
  CONSTRAINT `schedule_ibfk_1` FOREIGN KEY (`Room_No`) REFERENCES `room` (`Room_No`) ON DELETE RESTRICT,
  CONSTRAINT `schedule_ibfk_2` FOREIGN KEY (`Instructor_ID`) REFERENCES `instructor` (`Instructor_ID`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Data exporting was unselected.

-- Dumping structure for table classverify-db.student
CREATE TABLE IF NOT EXISTS `student` (
  `Student_ID` varchar(20) NOT NULL,
  `Barcode` varchar(50) NOT NULL,
  `Student_Name` varchar(100) NOT NULL,
  `Section` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`Student_ID`),
  UNIQUE KEY `Barcode` (`Barcode`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Data exporting was unselected.

/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
