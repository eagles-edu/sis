CREATE TABLE "public"."StudentMailLink" (
    "id" TEXT NOT NULL,
    "studentRefId" TEXT,
    "eaglesId" TEXT NOT NULL,
    "mailboxEmail" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "lastSyncedAt" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StudentMailLink_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."StudentMailProvisioningCommand" (
    "id" TEXT NOT NULL,
    "sequence" BIGSERIAL NOT NULL,
    "studentRefId" TEXT,
    "action" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "payloadJson" JSONB,
    "encryptedPayload" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attemptCount" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastErrorCode" TEXT,
    "terminalAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "StudentMailProvisioningCommand_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."StudentMailProvisioningReceipt" (
    "id" TEXT NOT NULL,
    "commandId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "resultJson" JSONB,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StudentMailProvisioningReceipt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."StudentMailProvisioningNonce" (
    "source" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StudentMailProvisioningNonce_pkey" PRIMARY KEY ("source", "nonce")
);

CREATE TABLE "public"."StudentMailSsoTicket" (
    "tokenHash" TEXT NOT NULL,
    "studentRefId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StudentMailSsoTicket_pkey" PRIMARY KEY ("tokenHash")
);

CREATE UNIQUE INDEX "StudentMailLink_studentRefId_key" ON "public"."StudentMailLink"("studentRefId");
CREATE UNIQUE INDEX "StudentMailLink_eaglesId_key" ON "public"."StudentMailLink"("eaglesId");
CREATE UNIQUE INDEX "StudentMailLink_mailboxEmail_key" ON "public"."StudentMailLink"("mailboxEmail");
CREATE INDEX "StudentMailLink_status_updatedAt_idx" ON "public"."StudentMailLink"("status", "updatedAt");

CREATE UNIQUE INDEX "StudentMailProvisioningCommand_sequence_key" ON "public"."StudentMailProvisioningCommand"("sequence");
CREATE UNIQUE INDEX "StudentMailProvisioningCommand_idempotencyKey_key" ON "public"."StudentMailProvisioningCommand"("idempotencyKey");
CREATE INDEX "StudentMailProvisioningCommand_status_nextAttemptAt_sequence_idx" ON "public"."StudentMailProvisioningCommand"("status", "nextAttemptAt", "sequence");
CREATE INDEX "StudentMailProvisioningCommand_studentRefId_sequence_idx" ON "public"."StudentMailProvisioningCommand"("studentRefId", "sequence");

CREATE UNIQUE INDEX "StudentMailProvisioningReceipt_commandId_key" ON "public"."StudentMailProvisioningReceipt"("commandId");
CREATE INDEX "StudentMailProvisioningReceipt_outcome_receivedAt_idx" ON "public"."StudentMailProvisioningReceipt"("outcome", "receivedAt");
CREATE INDEX "StudentMailProvisioningNonce_expiresAt_idx" ON "public"."StudentMailProvisioningNonce"("expiresAt");
CREATE INDEX "StudentMailSsoTicket_studentRefId_expiresAt_idx" ON "public"."StudentMailSsoTicket"("studentRefId", "expiresAt");
CREATE INDEX "StudentMailSsoTicket_expiresAt_idx" ON "public"."StudentMailSsoTicket"("expiresAt");

ALTER TABLE "public"."StudentMailLink"
ADD CONSTRAINT "StudentMailLink_studentRefId_fkey" FOREIGN KEY ("studentRefId") REFERENCES "public"."Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "public"."StudentMailProvisioningCommand"
ADD CONSTRAINT "StudentMailProvisioningCommand_studentRefId_fkey" FOREIGN KEY ("studentRefId") REFERENCES "public"."Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "public"."StudentMailProvisioningReceipt"
ADD CONSTRAINT "StudentMailProvisioningReceipt_commandId_fkey" FOREIGN KEY ("commandId") REFERENCES "public"."StudentMailProvisioningCommand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "public"."StudentMailSsoTicket"
ADD CONSTRAINT "StudentMailSsoTicket_studentRefId_fkey" FOREIGN KEY ("studentRefId") REFERENCES "public"."Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
