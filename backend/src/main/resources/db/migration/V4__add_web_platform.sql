-- ============================================================
-- V4: Allow guests registering from the web client
-- ============================================================

ALTER TABLE devices
    MODIFY COLUMN platform ENUM('IOS', 'ANDROID', 'WEB') NOT NULL;
