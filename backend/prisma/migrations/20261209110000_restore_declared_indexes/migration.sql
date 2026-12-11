CREATE INDEX IF NOT EXISTS "Project_leadId_idx" ON "Project"("leadId");
CREATE INDEX IF NOT EXISTS "Issue_sprintId_idx" ON "Issue"("sprintId");
CREATE INDEX IF NOT EXISTS "Issue_epicId_idx" ON "Issue"("epicId");
CREATE INDEX IF NOT EXISTS "Issue_reporterId_idx" ON "Issue"("reporterId");
CREATE INDEX IF NOT EXISTS "Comment_authorId_idx" ON "Comment"("authorId");
CREATE INDEX IF NOT EXISTS "ActivityEvent_userId_idx" ON "ActivityEvent"("userId");
