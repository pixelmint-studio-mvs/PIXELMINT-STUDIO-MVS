-- Migration 0010: Unique PixelMint Handles for Society Students (stu-*@pms) and Arena Entrants (arena-*@pms)

ALTER TABLE enrollments ADD COLUMN student_handle TEXT;
ALTER TABLE arena_registrations ADD COLUMN arena_handle TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_enrollments_student_handle ON enrollments(student_handle);
CREATE UNIQUE INDEX IF NOT EXISTS idx_arena_registrations_handle ON arena_registrations(arena_handle);
