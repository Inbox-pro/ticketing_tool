-- Prisma cannot express partial unique indexes in the schema.
-- If duplicate active sprints already exist, index creation fails without changing records.
CREATE UNIQUE INDEX "Sprint_one_active_per_project_idx"
ON "Sprint"("projectId")
WHERE "status" = 'active';
