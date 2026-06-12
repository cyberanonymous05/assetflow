-- Check-In/Out (asset loans) + legacy field parity:
-- warrantyType, metallicTagNumber, isOperational, and the CHECKED_OUT status.

BEGIN TRY

BEGIN TRAN;

-- AlterTable: legacy field parity
ALTER TABLE [asset].[Asset] ADD [isOperational] BIT NOT NULL CONSTRAINT [Asset_isOperational_df] DEFAULT 1,
[metallicTagNumber] NVARCHAR(100),
[warrantyType] NVARCHAR(50);

-- CreateTable
CREATE TABLE [workflow].[AssetLoan] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [AssetLoan_id_df] DEFAULT newid(),
    [assetId] UNIQUEIDENTIFIER NOT NULL,
    [custodianId] UNIQUEIDENTIFIER NOT NULL,
    [issuedById] UNIQUEIDENTIFIER NOT NULL,
    [returnedById] UNIQUEIDENTIFIER,
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [AssetLoan_status_df] DEFAULT 'ISSUED',
    [issueDate] DATETIME2 NOT NULL CONSTRAINT [AssetLoan_issueDate_df] DEFAULT CURRENT_TIMESTAMP,
    [dueDate] DATETIME2,
    [returnDate] DATETIME2,
    [refNo] NVARCHAR(100),
    [workOrderNo] NVARCHAR(100),
    [remarks] NVARCHAR(1000),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [AssetLoan_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [AssetLoan_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AssetLoan_assetId_idx] ON [workflow].[AssetLoan]([assetId]);
CREATE NONCLUSTERED INDEX [AssetLoan_status_idx] ON [workflow].[AssetLoan]([status]);

-- AddForeignKey
ALTER TABLE [workflow].[AssetLoan] ADD CONSTRAINT [AssetLoan_assetId_fkey] FOREIGN KEY ([assetId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE [workflow].[AssetLoan] ADD CONSTRAINT [AssetLoan_custodianId_fkey] FOREIGN KEY ([custodianId]) REFERENCES [master].[Custodian]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE [workflow].[AssetLoan] ADD CONSTRAINT [AssetLoan_issuedById_fkey] FOREIGN KEY ([issuedById]) REFERENCES [auth].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE [workflow].[AssetLoan] ADD CONSTRAINT [AssetLoan_returnedById_fkey] FOREIGN KEY ([returnedById]) REFERENCES [auth].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- Enum checks: allow CHECKED_OUT on assets; constrain loan status
ALTER TABLE [asset].[Asset] DROP CONSTRAINT CK_Asset_Status;
ALTER TABLE [asset].[Asset] ADD CONSTRAINT CK_Asset_Status
  CHECK ([status] IN ('ACTIVE','IN_MOVEMENT','IN_DISPOSAL','DISPOSED','RETIRED','CHECKED_OUT'));
ALTER TABLE [workflow].[AssetLoan] ADD CONSTRAINT CK_Loan_Status
  CHECK ([status] IN ('ISSUED','RETURNED'));

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
