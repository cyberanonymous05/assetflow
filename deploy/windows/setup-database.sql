-- Smart Assets — run once in SSMS as an admin, on the instance that will host
-- the new database. Replace the password before running.
--
-- If this is the SAME instance that hosts ATS_AIRMECH, the live-data import
-- works directly. If it's a separate instance (e.g. SQLEXPRESS), restore a
-- fresh ATS_AIRMECH backup onto it first so the import can read it.

DECLARE @pwd NVARCHAR(128) = N'CHANGE_ME_StrongPassword!2026';

IF DB_ID('smartassets') IS NULL CREATE DATABASE smartassets;

IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = 'smartassets_app')
BEGIN
  DECLARE @sql NVARCHAR(MAX) = N'CREATE LOGIN smartassets_app WITH PASSWORD = ' + QUOTENAME(@pwd, '''') + N', CHECK_POLICY = ON';
  EXEC (@sql);
END

USE smartassets;
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'smartassets_app')
  CREATE USER smartassets_app FOR LOGIN smartassets_app;
ALTER ROLE db_owner ADD MEMBER smartassets_app;

-- read-only on the legacy database, for the one-time import
IF DB_ID('ATS_AIRMECH') IS NOT NULL
BEGIN
  USE ATS_AIRMECH;
  IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'smartassets_app')
    CREATE USER smartassets_app FOR LOGIN smartassets_app;
  ALTER ROLE db_datareader ADD MEMBER smartassets_app;
END

PRINT 'smartassets database + smartassets_app login ready.';
