-- 1. Verified Students
CREATE TABLE IF NOT EXISTS users (
    user_id SERIAL PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(15),
    password_hash TEXT NOT NULL,
    profile_image TEXT,
    college_name VARCHAR(150),
    is_verified BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Emergency / Trusted Contacts for Safe-Walk Relay
CREATE TABLE IF NOT EXISTS trusted_contacts (
    contact_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    contact_name VARCHAR(100) NOT NULL,
    contact_phone VARCHAR(15) NOT NULL,
    contact_email VARCHAR(150),
    relationship VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Auto-Pool Squads
CREATE TABLE IF NOT EXISTS squads (
    squad_id SERIAL PRIMARY KEY,
    creator_id INT REFERENCES users(user_id) ON DELETE SET NULL,
    origin VARCHAR(150) NOT NULL,
    destination_sector VARCHAR(150) NOT NULL,
    departure_time TIMESTAMP NOT NULL,
    max_capacity INT NOT NULL DEFAULT 4,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN', -- OPEN, FULL, DEPARTED, COMPLETED
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Squad Membership & Individual Arrival Status
CREATE TABLE IF NOT EXISTS squad_members (
    id SERIAL PRIMARY KEY,
    squad_id INT NOT NULL REFERENCES squads(squad_id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    arrived_safely BOOLEAN DEFAULT FALSE,
    UNIQUE (squad_id, user_id)
);

-- 5. Live Squad Coordination Chat
CREATE TABLE IF NOT EXISTS squad_messages (
    message_id SERIAL PRIMARY KEY,
    squad_id INT NOT NULL REFERENCES squads(squad_id) ON DELETE CASCADE,
    sender_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    message TEXT NOT NULL,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. Safe-Walk Relay Timed Check-ins
CREATE TABLE IF NOT EXISTS safe_walk_checkins (
    checkin_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    squad_id INT REFERENCES squads(squad_id) ON DELETE SET NULL,
    start_location VARCHAR(150),
    destination VARCHAR(150),
    expected_arrival TIMESTAMP NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, SAFE, OVERDUE
    completed_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for fast 10-minute matching & overdue safety checks
CREATE INDEX IF NOT EXISTS idx_squads_match 
    ON squads (status, destination_sector, departure_time);

CREATE INDEX IF NOT EXISTS idx_safewalk_active 
    ON safe_walk_checkins (status, expected_arrival);