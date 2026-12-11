-- Drop redundant non-unique indexes covered by @unique constraints ("User_email_key" and "Project_key_key")
-- DropIndex
DROP INDEX IF EXISTS "User_email_idx";

-- DropIndex
DROP INDEX IF EXISTS "Project_key_idx";
