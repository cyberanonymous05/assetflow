BEGIN TRY

BEGIN TRAN;

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'asset') EXEC sp_executesql N'CREATE SCHEMA [asset];';

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'audit') EXEC sp_executesql N'CREATE SCHEMA [audit];';

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'auth') EXEC sp_executesql N'CREATE SCHEMA [auth];';

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'master') EXEC sp_executesql N'CREATE SCHEMA [master];';

-- CreateSchema
IF NOT EXISTS (SELECT * FROM sys.schemas WHERE name = N'workflow') EXEC sp_executesql N'CREATE SCHEMA [workflow];';

-- CreateTable
CREATE TABLE [auth].[UserGroup] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [UserGroup_id_df] DEFAULT newid(),
    [name] NVARCHAR(100) NOT NULL,
    [description] NVARCHAR(500),
    [isActive] BIT NOT NULL CONSTRAINT [UserGroup_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [UserGroup_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [UserGroup_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [UserGroup_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [UserGroup_name_key] UNIQUE NONCLUSTERED ([name])
);

-- CreateTable
CREATE TABLE [auth].[UserGroupPermission] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [UserGroupPermission_id_df] DEFAULT newid(),
    [userGroupId] UNIQUEIDENTIFIER NOT NULL,
    [resourceType] NVARCHAR(20) NOT NULL,
    [resourceKey] NVARCHAR(100) NOT NULL,
    [canView] BIT NOT NULL CONSTRAINT [UserGroupPermission_canView_df] DEFAULT 0,
    [canEdit] BIT NOT NULL CONSTRAINT [UserGroupPermission_canEdit_df] DEFAULT 0,
    [canApprove] BIT NOT NULL CONSTRAINT [UserGroupPermission_canApprove_df] DEFAULT 0,
    CONSTRAINT [UserGroupPermission_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [UserGroupPermission_userGroupId_resourceType_resourceKey_key] UNIQUE NONCLUSTERED ([userGroupId],[resourceType],[resourceKey])
);

-- CreateTable
CREATE TABLE [auth].[User] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [User_id_df] DEFAULT newid(),
    [userId] NVARCHAR(50) NOT NULL,
    [passwordHash] NVARCHAR(500) NOT NULL,
    [fullName] NVARCHAR(200) NOT NULL,
    [email] NVARCHAR(320) NOT NULL,
    [designation] NVARCHAR(100),
    [userType] NVARCHAR(20) NOT NULL CONSTRAINT [User_userType_df] DEFAULT 'USER',
    [approveLevel] INT NOT NULL CONSTRAINT [User_approveLevel_df] DEFAULT 0,
    [photoKey] NVARCHAR(500),
    [twoFactorSecret] NVARCHAR(200),
    [twoFactorEnabled] BIT NOT NULL CONSTRAINT [User_twoFactorEnabled_df] DEFAULT 0,
    [canModify] BIT NOT NULL CONSTRAINT [User_canModify_df] DEFAULT 1,
    [canDelete] BIT NOT NULL CONSTRAINT [User_canDelete_df] DEFAULT 0,
    [isActive] BIT NOT NULL CONSTRAINT [User_isActive_df] DEFAULT 1,
    [notifyInApp] BIT NOT NULL CONSTRAINT [User_notifyInApp_df] DEFAULT 1,
    [notifyEmail] BIT NOT NULL CONSTRAINT [User_notifyEmail_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [User_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [User_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    [userGroupId] UNIQUEIDENTIFIER NOT NULL,
    [departmentId] UNIQUEIDENTIFIER,
    [custodianId] UNIQUEIDENTIFIER,
    CONSTRAINT [User_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [User_userId_key] UNIQUE NONCLUSTERED ([userId]),
    CONSTRAINT [User_email_key] UNIQUE NONCLUSTERED ([email])
);

-- CreateTable
CREATE TABLE [auth].[RefreshToken] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [RefreshToken_id_df] DEFAULT newid(),
    [userId] UNIQUEIDENTIFIER NOT NULL,
    [tokenHash] NVARCHAR(500) NOT NULL,
    [expiresAt] DATETIME2 NOT NULL,
    [revokedAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [RefreshToken_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [RefreshToken_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [master].[Category] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [Category_id_df] DEFAULT newid(),
    [code] NVARCHAR(50) NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [level] INT NOT NULL,
    [parentId] UNIQUEIDENTIFIER,
    [path] NVARCHAR(900) NOT NULL,
    [assetLife] INT,
    [isActive] BIT NOT NULL CONSTRAINT [Category_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [Category_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Category_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Category_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Category_parentId_code_key] UNIQUE NONCLUSTERED ([parentId],[code])
);

-- CreateTable
CREATE TABLE [master].[Location] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [Location_id_df] DEFAULT newid(),
    [code] NVARCHAR(50) NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [level] INT NOT NULL,
    [parentId] UNIQUEIDENTIFIER,
    [path] NVARCHAR(900) NOT NULL,
    [geoLat] FLOAT(53),
    [geoLng] FLOAT(53),
    [isActive] BIT NOT NULL CONSTRAINT [Location_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [Location_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Location_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Location_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Location_parentId_code_key] UNIQUE NONCLUSTERED ([parentId],[code])
);

-- CreateTable
CREATE TABLE [master].[Department] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [Department_id_df] DEFAULT newid(),
    [code] NVARCHAR(50) NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [isActive] BIT NOT NULL CONSTRAINT [Department_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [Department_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Department_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Department_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Department_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [master].[Custodian] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [Custodian_id_df] DEFAULT newid(),
    [code] NVARCHAR(50) NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [email] NVARCHAR(320),
    [photoKey] NVARCHAR(500),
    [departmentId] UNIQUEIDENTIFIER,
    [isActive] BIT NOT NULL CONSTRAINT [Custodian_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [Custodian_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Custodian_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Custodian_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Custodian_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [master].[Supplier] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [Supplier_id_df] DEFAULT newid(),
    [code] NVARCHAR(50) NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [isActive] BIT NOT NULL CONSTRAINT [Supplier_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [Supplier_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Supplier_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Supplier_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Supplier_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [master].[Manufacturer] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [Manufacturer_id_df] DEFAULT newid(),
    [code] NVARCHAR(50) NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [isActive] BIT NOT NULL CONSTRAINT [Manufacturer_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [Manufacturer_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Manufacturer_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Manufacturer_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Manufacturer_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [master].[DisposalReason] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [DisposalReason_id_df] DEFAULT newid(),
    [code] NVARCHAR(50) NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [isActive] BIT NOT NULL CONSTRAINT [DisposalReason_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [DisposalReason_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [DisposalReason_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [DisposalReason_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [DisposalReason_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [master].[InventoryBatch] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [InventoryBatch_id_df] DEFAULT newid(),
    [code] NVARCHAR(50) NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [isActive] BIT NOT NULL CONSTRAINT [InventoryBatch_isActive_df] DEFAULT 1,
    [version] INT NOT NULL CONSTRAINT [InventoryBatch_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [InventoryBatch_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [InventoryBatch_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [InventoryBatch_code_key] UNIQUE NONCLUSTERED ([code])
);

-- CreateTable
CREATE TABLE [master].[CustomFieldDef] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [CustomFieldDef_id_df] DEFAULT newid(),
    [key] NVARCHAR(50) NOT NULL,
    [label] NVARCHAR(100) NOT NULL,
    [fieldType] NVARCHAR(20) NOT NULL,
    [options] NVARCHAR(2000),
    [isActive] BIT NOT NULL CONSTRAINT [CustomFieldDef_isActive_df] DEFAULT 1,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [CustomFieldDef_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [CustomFieldDef_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [CustomFieldDef_key_key] UNIQUE NONCLUSTERED ([key])
);

-- CreateTable
CREATE TABLE [master].[OrgSetting] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [OrgSetting_id_df] DEFAULT newid(),
    [key] NVARCHAR(100) NOT NULL,
    [value] NVARCHAR(max) NOT NULL,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [OrgSetting_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [OrgSetting_key_key] UNIQUE NONCLUSTERED ([key])
);

-- CreateTable
CREATE TABLE [master].[LabelTemplateDef] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [LabelTemplateDef_id_df] DEFAULT newid(),
    [name] NVARCHAR(100) NOT NULL,
    [config] NVARCHAR(max) NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [LabelTemplateDef_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [LabelTemplateDef_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [LabelTemplateDef_name_key] UNIQUE NONCLUSTERED ([name])
);

-- CreateTable
CREATE TABLE [asset].[Asset] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [Asset_id_df] DEFAULT newid(),
    [assetCode] NVARCHAR(100) NOT NULL,
    [registerAs] NVARCHAR(10) NOT NULL CONSTRAINT [Asset_registerAs_df] DEFAULT 'PARENT',
    [parentId] UNIQUEIDENTIFIER,
    [assetType] NVARCHAR(20) NOT NULL CONSTRAINT [Asset_assetType_df] DEFAULT 'TANGIBLE',
    [description] NVARCHAR(1000) NOT NULL,
    [assetNo] NVARCHAR(100),
    [refCode] NVARCHAR(100),
    [serialNo] NVARCHAR(100),
    [assetLife] INT,
    [poNumber] NVARCHAR(100),
    [remarks] NVARCHAR(2000),
    [unitPrice] DECIMAL(18,4) NOT NULL CONSTRAINT [Asset_unitPrice_df] DEFAULT 0,
    [quantity] INT NOT NULL CONSTRAINT [Asset_quantity_df] DEFAULT 1,
    [transactionNo] NVARCHAR(100),
    [invoiceNumber] NVARCHAR(100),
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [Asset_status_df] DEFAULT 'ACTIVE',
    [deliveryDate] DATETIME2,
    [invoiceDate] DATETIME2,
    [expiryDate] DATETIME2,
    [serviceStartDate] DATETIME2,
    [serviceEndDate] DATETIME2,
    [warrantyStartDate] DATETIME2,
    [warrantyEndDate] DATETIME2,
    [capitalisationDate] DATETIME2,
    [poDate] DATETIME2,
    [createdThrough] NVARCHAR(50) NOT NULL CONSTRAINT [Asset_createdThrough_df] DEFAULT 'MANUAL',
    [jdeState] NVARCHAR(50),
    [dnNo] NVARCHAR(100),
    [requestNo] NVARCHAR(100),
    [customFields] NVARCHAR(max) NOT NULL CONSTRAINT [Asset_customFields_df] DEFAULT '{}',
    [categoryId] UNIQUEIDENTIFIER NOT NULL,
    [locationId] UNIQUEIDENTIFIER NOT NULL,
    [departmentId] UNIQUEIDENTIFIER,
    [custodianId] UNIQUEIDENTIFIER,
    [supplierId] UNIQUEIDENTIFIER,
    [manufacturerId] UNIQUEIDENTIFIER,
    [version] INT NOT NULL CONSTRAINT [Asset_version_df] DEFAULT 0,
    [rowVersion] rowversion,
    [createdById] UNIQUEIDENTIFIER,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Asset_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [Asset_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Asset_assetCode_key] UNIQUE NONCLUSTERED ([assetCode])
);

-- CreateTable
CREATE TABLE [asset].[AssetBarcode] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [AssetBarcode_id_df] DEFAULT newid(),
    [assetId] UNIQUEIDENTIFIER NOT NULL,
    [value] NVARCHAR(100) NOT NULL,
    CONSTRAINT [AssetBarcode_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [AssetBarcode_value_key] UNIQUE NONCLUSTERED ([value])
);

-- CreateTable
CREATE TABLE [asset].[AssetImage] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [AssetImage_id_df] DEFAULT newid(),
    [assetId] UNIQUEIDENTIFIER NOT NULL,
    [storageKey] NVARCHAR(500) NOT NULL,
    [fileName] NVARCHAR(300) NOT NULL,
    [isPrimary] BIT NOT NULL CONSTRAINT [AssetImage_isPrimary_df] DEFAULT 0,
    [uploadedBy] NVARCHAR(50),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [AssetImage_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [AssetImage_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [asset].[AssetDocument] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [AssetDocument_id_df] DEFAULT newid(),
    [assetId] UNIQUEIDENTIFIER NOT NULL,
    [storageKey] NVARCHAR(500) NOT NULL,
    [fileName] NVARCHAR(300) NOT NULL,
    [mimeType] NVARCHAR(150),
    [uploadedBy] NVARCHAR(50),
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [AssetDocument_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [AssetDocument_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [asset].[MaintenanceSchedule] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [MaintenanceSchedule_id_df] DEFAULT newid(),
    [assetId] UNIQUEIDENTIFIER NOT NULL,
    [title] NVARCHAR(200) NOT NULL,
    [dueDate] DATETIME2 NOT NULL,
    [intervalDays] INT NOT NULL CONSTRAINT [MaintenanceSchedule_intervalDays_df] DEFAULT 0,
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [MaintenanceSchedule_status_df] DEFAULT 'SCHEDULED',
    [notes] NVARCHAR(1000),
    [lastDoneAt] DATETIME2,
    [version] INT NOT NULL CONSTRAINT [MaintenanceSchedule_version_df] DEFAULT 0,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [MaintenanceSchedule_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [MaintenanceSchedule_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [workflow].[ApprovalRequest] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [ApprovalRequest_id_df] DEFAULT newid(),
    [type] NVARCHAR(20) NOT NULL,
    [status] NVARCHAR(20) NOT NULL CONSTRAINT [ApprovalRequest_status_df] DEFAULT 'PENDING',
    [requiredLevel] INT NOT NULL CONSTRAINT [ApprovalRequest_requiredLevel_df] DEFAULT 1,
    [currentLevel] INT NOT NULL CONSTRAINT [ApprovalRequest_currentLevel_df] DEFAULT 1,
    [makerId] UNIQUEIDENTIFIER NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [ApprovalRequest_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [decidedAt] DATETIME2,
    CONSTRAINT [ApprovalRequest_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [workflow].[ApprovalStep] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [ApprovalStep_id_df] DEFAULT newid(),
    [approvalRequestId] UNIQUEIDENTIFIER NOT NULL,
    [level] INT NOT NULL,
    [approverId] UNIQUEIDENTIFIER,
    [decision] NVARCHAR(10),
    [comment] NVARCHAR(1000),
    [decidedAt] DATETIME2,
    CONSTRAINT [ApprovalStep_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [ApprovalStep_approvalRequestId_level_key] UNIQUE NONCLUSTERED ([approvalRequestId],[level])
);

-- CreateTable
CREATE TABLE [workflow].[MovementRequest] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [MovementRequest_id_df] DEFAULT newid(),
    [approvalRequestId] UNIQUEIDENTIFIER NOT NULL,
    [reason] NVARCHAR(500) NOT NULL,
    [fromLocationId] UNIQUEIDENTIFIER NOT NULL,
    [toLocationId] UNIQUEIDENTIFIER NOT NULL,
    [fromDepartmentId] UNIQUEIDENTIFIER,
    [toDepartmentId] UNIQUEIDENTIFIER,
    [fromCustodianId] UNIQUEIDENTIFIER,
    [toCustodianId] UNIQUEIDENTIFIER,
    CONSTRAINT [MovementRequest_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [MovementRequest_approvalRequestId_key] UNIQUE NONCLUSTERED ([approvalRequestId])
);

-- CreateTable
CREATE TABLE [workflow].[MovementRequestAsset] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [MovementRequestAsset_id_df] DEFAULT newid(),
    [movementRequestId] UNIQUEIDENTIFIER NOT NULL,
    [assetId] UNIQUEIDENTIFIER NOT NULL,
    CONSTRAINT [MovementRequestAsset_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [MovementRequestAsset_movementRequestId_assetId_key] UNIQUE NONCLUSTERED ([movementRequestId],[assetId])
);

-- CreateTable
CREATE TABLE [workflow].[DisposalRequest] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [DisposalRequest_id_df] DEFAULT newid(),
    [approvalRequestId] UNIQUEIDENTIFIER NOT NULL,
    [disposalReasonId] UNIQUEIDENTIFIER NOT NULL,
    [remarks] NVARCHAR(500),
    CONSTRAINT [DisposalRequest_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [DisposalRequest_approvalRequestId_key] UNIQUE NONCLUSTERED ([approvalRequestId])
);

-- CreateTable
CREATE TABLE [workflow].[DisposalRequestAsset] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [DisposalRequestAsset_id_df] DEFAULT newid(),
    [disposalRequestId] UNIQUEIDENTIFIER NOT NULL,
    [assetId] UNIQUEIDENTIFIER NOT NULL,
    CONSTRAINT [DisposalRequestAsset_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [DisposalRequestAsset_disposalRequestId_assetId_key] UNIQUE NONCLUSTERED ([disposalRequestId],[assetId])
);

-- CreateTable
CREATE TABLE [audit].[AuditLog] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [AuditLog_id_df] DEFAULT newid(),
    [entityType] NVARCHAR(50) NOT NULL,
    [entityId] NVARCHAR(100),
    [action] NVARCHAR(20) NOT NULL,
    [beforeJson] NVARCHAR(max),
    [afterJson] NVARCHAR(max),
    [userId] NVARCHAR(50),
    [userName] NVARCHAR(200),
    [at] DATETIME2 NOT NULL CONSTRAINT [AuditLog_at_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [AuditLog_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [audit].[Notification] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [Notification_id_df] DEFAULT newid(),
    [userId] UNIQUEIDENTIFIER NOT NULL,
    [type] NVARCHAR(50) NOT NULL,
    [title] NVARCHAR(300) NOT NULL,
    [body] NVARCHAR(1000),
    [link] NVARCHAR(500),
    [readAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [Notification_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Notification_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [audit].[ScanRecord] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [ScanRecord_id_df] DEFAULT newid(),
    [inventoryBatchId] UNIQUEIDENTIFIER NOT NULL,
    [barcode] NVARCHAR(100) NOT NULL,
    [assetId] UNIQUEIDENTIFIER,
    [result] NVARCHAR(20) NOT NULL,
    [locationId] UNIQUEIDENTIFIER,
    [scannedById] UNIQUEIDENTIFIER,
    [scannedAt] DATETIME2 NOT NULL,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [ScanRecord_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [ScanRecord_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [audit].[ReportTemplate] (
    [id] UNIQUEIDENTIFIER NOT NULL CONSTRAINT [ReportTemplate_id_df] DEFAULT newid(),
    [ownerId] UNIQUEIDENTIFIER NOT NULL,
    [name] NVARCHAR(200) NOT NULL,
    [definitionJson] NVARCHAR(max) NOT NULL,
    [scheduleCron] NVARCHAR(100),
    [recipients] NVARCHAR(2000),
    [scheduleEnabled] BIT NOT NULL CONSTRAINT [ReportTemplate_scheduleEnabled_df] DEFAULT 0,
    [lastRunAt] DATETIME2,
    [createdAt] DATETIME2 NOT NULL CONSTRAINT [ReportTemplate_createdAt_df] DEFAULT CURRENT_TIMESTAMP,
    [updatedAt] DATETIME2 NOT NULL,
    CONSTRAINT [ReportTemplate_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateIndex
CREATE NONCLUSTERED INDEX [RefreshToken_userId_idx] ON [auth].[RefreshToken]([userId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Category_path_idx] ON [master].[Category]([path]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Category_level_idx] ON [master].[Category]([level]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Location_path_idx] ON [master].[Location]([path]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Location_level_idx] ON [master].[Location]([level]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Asset_categoryId_idx] ON [asset].[Asset]([categoryId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Asset_locationId_idx] ON [asset].[Asset]([locationId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Asset_departmentId_idx] ON [asset].[Asset]([departmentId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Asset_status_idx] ON [asset].[Asset]([status]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Asset_capitalisationDate_idx] ON [asset].[Asset]([capitalisationDate]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AssetBarcode_assetId_idx] ON [asset].[AssetBarcode]([assetId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AssetImage_assetId_idx] ON [asset].[AssetImage]([assetId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AssetDocument_assetId_idx] ON [asset].[AssetDocument]([assetId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [MaintenanceSchedule_dueDate_idx] ON [asset].[MaintenanceSchedule]([dueDate]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [MaintenanceSchedule_assetId_idx] ON [asset].[MaintenanceSchedule]([assetId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [ApprovalRequest_status_type_idx] ON [workflow].[ApprovalRequest]([status], [type]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AuditLog_entityType_entityId_idx] ON [audit].[AuditLog]([entityType], [entityId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [AuditLog_at_idx] ON [audit].[AuditLog]([at]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [Notification_userId_readAt_idx] ON [audit].[Notification]([userId], [readAt]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [ScanRecord_inventoryBatchId_idx] ON [audit].[ScanRecord]([inventoryBatchId]);

-- CreateIndex
CREATE NONCLUSTERED INDEX [ScanRecord_scannedAt_idx] ON [audit].[ScanRecord]([scannedAt]);

-- AddForeignKey
ALTER TABLE [auth].[UserGroupPermission] ADD CONSTRAINT [UserGroupPermission_userGroupId_fkey] FOREIGN KEY ([userGroupId]) REFERENCES [auth].[UserGroup]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [auth].[User] ADD CONSTRAINT [User_userGroupId_fkey] FOREIGN KEY ([userGroupId]) REFERENCES [auth].[UserGroup]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [auth].[User] ADD CONSTRAINT [User_departmentId_fkey] FOREIGN KEY ([departmentId]) REFERENCES [master].[Department]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [auth].[User] ADD CONSTRAINT [User_custodianId_fkey] FOREIGN KEY ([custodianId]) REFERENCES [master].[Custodian]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [auth].[RefreshToken] ADD CONSTRAINT [RefreshToken_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [auth].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [master].[Category] ADD CONSTRAINT [Category_parentId_fkey] FOREIGN KEY ([parentId]) REFERENCES [master].[Category]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [master].[Location] ADD CONSTRAINT [Location_parentId_fkey] FOREIGN KEY ([parentId]) REFERENCES [master].[Location]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [master].[Custodian] ADD CONSTRAINT [Custodian_departmentId_fkey] FOREIGN KEY ([departmentId]) REFERENCES [master].[Department]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[Asset] ADD CONSTRAINT [Asset_parentId_fkey] FOREIGN KEY ([parentId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[Asset] ADD CONSTRAINT [Asset_categoryId_fkey] FOREIGN KEY ([categoryId]) REFERENCES [master].[Category]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[Asset] ADD CONSTRAINT [Asset_locationId_fkey] FOREIGN KEY ([locationId]) REFERENCES [master].[Location]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[Asset] ADD CONSTRAINT [Asset_departmentId_fkey] FOREIGN KEY ([departmentId]) REFERENCES [master].[Department]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[Asset] ADD CONSTRAINT [Asset_custodianId_fkey] FOREIGN KEY ([custodianId]) REFERENCES [master].[Custodian]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[Asset] ADD CONSTRAINT [Asset_supplierId_fkey] FOREIGN KEY ([supplierId]) REFERENCES [master].[Supplier]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[Asset] ADD CONSTRAINT [Asset_manufacturerId_fkey] FOREIGN KEY ([manufacturerId]) REFERENCES [master].[Manufacturer]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[AssetBarcode] ADD CONSTRAINT [AssetBarcode_assetId_fkey] FOREIGN KEY ([assetId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[AssetImage] ADD CONSTRAINT [AssetImage_assetId_fkey] FOREIGN KEY ([assetId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[AssetDocument] ADD CONSTRAINT [AssetDocument_assetId_fkey] FOREIGN KEY ([assetId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [asset].[MaintenanceSchedule] ADD CONSTRAINT [MaintenanceSchedule_assetId_fkey] FOREIGN KEY ([assetId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[ApprovalRequest] ADD CONSTRAINT [ApprovalRequest_makerId_fkey] FOREIGN KEY ([makerId]) REFERENCES [auth].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[ApprovalStep] ADD CONSTRAINT [ApprovalStep_approverId_fkey] FOREIGN KEY ([approverId]) REFERENCES [auth].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[ApprovalStep] ADD CONSTRAINT [ApprovalStep_approvalRequestId_fkey] FOREIGN KEY ([approvalRequestId]) REFERENCES [workflow].[ApprovalRequest]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequest] ADD CONSTRAINT [MovementRequest_approvalRequestId_fkey] FOREIGN KEY ([approvalRequestId]) REFERENCES [workflow].[ApprovalRequest]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequest] ADD CONSTRAINT [MovementRequest_fromLocationId_fkey] FOREIGN KEY ([fromLocationId]) REFERENCES [master].[Location]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequest] ADD CONSTRAINT [MovementRequest_toLocationId_fkey] FOREIGN KEY ([toLocationId]) REFERENCES [master].[Location]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequest] ADD CONSTRAINT [MovementRequest_fromDepartmentId_fkey] FOREIGN KEY ([fromDepartmentId]) REFERENCES [master].[Department]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequest] ADD CONSTRAINT [MovementRequest_toDepartmentId_fkey] FOREIGN KEY ([toDepartmentId]) REFERENCES [master].[Department]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequest] ADD CONSTRAINT [MovementRequest_fromCustodianId_fkey] FOREIGN KEY ([fromCustodianId]) REFERENCES [master].[Custodian]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequest] ADD CONSTRAINT [MovementRequest_toCustodianId_fkey] FOREIGN KEY ([toCustodianId]) REFERENCES [master].[Custodian]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequestAsset] ADD CONSTRAINT [MovementRequestAsset_movementRequestId_fkey] FOREIGN KEY ([movementRequestId]) REFERENCES [workflow].[MovementRequest]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[MovementRequestAsset] ADD CONSTRAINT [MovementRequestAsset_assetId_fkey] FOREIGN KEY ([assetId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[DisposalRequest] ADD CONSTRAINT [DisposalRequest_approvalRequestId_fkey] FOREIGN KEY ([approvalRequestId]) REFERENCES [workflow].[ApprovalRequest]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[DisposalRequest] ADD CONSTRAINT [DisposalRequest_disposalReasonId_fkey] FOREIGN KEY ([disposalReasonId]) REFERENCES [master].[DisposalReason]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[DisposalRequestAsset] ADD CONSTRAINT [DisposalRequestAsset_disposalRequestId_fkey] FOREIGN KEY ([disposalRequestId]) REFERENCES [workflow].[DisposalRequest]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [workflow].[DisposalRequestAsset] ADD CONSTRAINT [DisposalRequestAsset_assetId_fkey] FOREIGN KEY ([assetId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [audit].[Notification] ADD CONSTRAINT [Notification_userId_fkey] FOREIGN KEY ([userId]) REFERENCES [auth].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [audit].[ScanRecord] ADD CONSTRAINT [ScanRecord_inventoryBatchId_fkey] FOREIGN KEY ([inventoryBatchId]) REFERENCES [master].[InventoryBatch]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [audit].[ScanRecord] ADD CONSTRAINT [ScanRecord_assetId_fkey] FOREIGN KEY ([assetId]) REFERENCES [asset].[Asset]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [audit].[ScanRecord] ADD CONSTRAINT [ScanRecord_locationId_fkey] FOREIGN KEY ([locationId]) REFERENCES [master].[Location]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [audit].[ScanRecord] ADD CONSTRAINT [ScanRecord_scannedById_fkey] FOREIGN KEY ([scannedById]) REFERENCES [auth].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [audit].[ReportTemplate] ADD CONSTRAINT [ReportTemplate_ownerId_fkey] FOREIGN KEY ([ownerId]) REFERENCES [auth].[User]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH

