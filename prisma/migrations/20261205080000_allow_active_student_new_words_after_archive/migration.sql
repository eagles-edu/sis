DROP INDEX "public"."StudentNewWord_studentRefId_englishKey_key";

CREATE UNIQUE INDEX "StudentNewWord_active_studentRefId_englishKey_key"
ON "public"."StudentNewWord"("studentRefId", "englishKey")
WHERE "archivedAt" IS NULL;
