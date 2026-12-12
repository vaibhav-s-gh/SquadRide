-- Sample verified students
INSERT INTO users (full_name, email, phone, password_hash, college_name, is_verified)
VALUES 
  ('Aarav Sharma', 'aarav@college.edu.in', '9876543210', 'hashed_pw_1', 'BIT Mesra', TRUE),
  ('Priya Verma', 'priya@college.edu.in', '9876543211', 'hashed_pw_2', 'BIT Mesra', TRUE),
  ('Rohan Das', 'rohan@college.edu.in', '9876543212', 'hashed_pw_3', 'BIT Mesra', TRUE)
ON CONFLICT (email) DO NOTHING;

-- Sample trusted contacts
INSERT INTO trusted_contacts (user_id, contact_name, contact_phone, contact_email, relationship)
VALUES
  (1, 'Rajesh Sharma', '9876500001', 'rajesh@example.com', 'Father'),
  (2, 'Sneha Verma', '9876500002', 'sneha@example.com', 'Sister');

-- Sample active squads
INSERT INTO squads (creator_id, origin, destination_sector, departure_time, max_capacity)
VALUES 
  (1, 'Main Bus Stand', 'Sector 1', NOW() + INTERVAL '5 minutes', 4),
  (2, 'Railway Station', 'Sector 3', NOW() + INTERVAL '8 minutes', 4);

-- Add students to squads
INSERT INTO squad_members (squad_id, user_id)
VALUES (1, 1), (1, 2), (2, 3)
ON CONFLICT DO NOTHING;