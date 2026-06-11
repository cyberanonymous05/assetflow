-- Enum-like CHECK constraints (Prisma sqlserver has no native enums).
-- Keep in sync with packages/shared/src/enums.ts

ALTER TABLE [asset].[Asset] ADD CONSTRAINT CK_Asset_Status
  CHECK ([status] IN ('ACTIVE','IN_MOVEMENT','IN_DISPOSAL','DISPOSED','RETIRED'));
ALTER TABLE [asset].[Asset] ADD CONSTRAINT CK_Asset_Type
  CHECK ([assetType] IN ('TANGIBLE','INTANGIBLE'));
ALTER TABLE [asset].[Asset] ADD CONSTRAINT CK_Asset_RegisterAs
  CHECK ([registerAs] IN ('PARENT','CHILD'));
ALTER TABLE [asset].[Asset] ADD CONSTRAINT CK_Asset_Quantity CHECK ([quantity] >= 1);
ALTER TABLE [asset].[Asset] ADD CONSTRAINT CK_Asset_UnitPrice CHECK ([unitPrice] >= 0);

ALTER TABLE [workflow].[ApprovalRequest] ADD CONSTRAINT CK_Approval_Type
  CHECK ([type] IN ('MOVEMENT','DISPOSAL'));
ALTER TABLE [workflow].[ApprovalRequest] ADD CONSTRAINT CK_Approval_Status
  CHECK ([status] IN ('PENDING','APPROVED','REJECTED','CANCELLED'));
ALTER TABLE [workflow].[ApprovalStep] ADD CONSTRAINT CK_ApprovalStep_Decision
  CHECK ([decision] IS NULL OR [decision] IN ('APPROVE','REJECT'));

ALTER TABLE [auth].[User] ADD CONSTRAINT CK_User_Type CHECK ([userType] IN ('ADMIN','USER'));
ALTER TABLE [auth].[User] ADD CONSTRAINT CK_User_ApproveLevel
  CHECK ([approveLevel] BETWEEN 0 AND 9);
ALTER TABLE [auth].[UserGroupPermission] ADD CONSTRAINT CK_Permission_ResourceType
  CHECK ([resourceType] IN ('MENU','CATEGORY','LOCATION','REPORT'));

ALTER TABLE [master].[Category] ADD CONSTRAINT CK_Category_Level CHECK ([level] BETWEEN 0 AND 3);
ALTER TABLE [master].[Location] ADD CONSTRAINT CK_Location_Level CHECK ([level] BETWEEN 0 AND 4);

ALTER TABLE [audit].[ScanRecord] ADD CONSTRAINT CK_Scan_Result
  CHECK ([result] IN ('SCANNED','INVALID'));
ALTER TABLE [asset].[MaintenanceSchedule] ADD CONSTRAINT CK_Maintenance_Status
  CHECK ([status] IN ('SCHEDULED','DUE','OVERDUE','DONE','CANCELLED'));
