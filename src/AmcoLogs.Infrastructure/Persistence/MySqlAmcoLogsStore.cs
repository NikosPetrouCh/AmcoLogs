using AmcoLogs.Core.Device;
using AmcoLogs.Core.Excel;
using AmcoLogs.Core.Logs;
using AmcoLogs.Core.Persistence;
using MySqlConnector;
using System.Text.Json;

namespace AmcoLogs.Infrastructure.Persistence;

public sealed class MySqlAmcoLogsStore : IAmcoLogsStore
{
    private readonly LocalConnectionStore _connectionStore;
    private readonly object _gate = new();
    private readonly SemaphoreSlim _schemaGate = new(1, 1);
    private MySqlConnectionSettings? _settings;
    private int _schemaReady;

    public MySqlAmcoLogsStore(LocalConnectionStore connectionStore)
    {
        _connectionStore = connectionStore;
        _settings = connectionStore.Load();
    }

    public async Task<DatabaseStatus> GetStatusAsync(CancellationToken cancellationToken = default)
    {
        var settings = CurrentSettings();
        if (settings is null)
        {
            return new DatabaseStatus
            {
                Connected = false,
                Message = "No MySQL connection yet."
            };
        }

        try
        {
            await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
            await connection.OpenAsync(cancellationToken);
            await using var command = new MySqlCommand("SELECT VERSION();", connection);
            var version = Convert.ToString(await command.ExecuteScalarAsync(cancellationToken));
            return new DatabaseStatus
            {
                Connected = true,
                ServerVersion = version,
                Database = settings.Database,
                Host = settings.Host,
                User = settings.User,
                Message = "Database is ready."
            };
        }
        catch (Exception exception)
        {
            return new DatabaseStatus
            {
                Connected = false,
                Host = settings.Host,
                User = settings.User,
                Database = settings.Database,
                Message = exception.Message
            };
        }
    }

    public async Task<DatabaseStatus> ConnectAsync(MySqlConnectionSettings settings, CancellationToken cancellationToken = default)
    {
        await using (var bootstrap = new MySqlConnection(BuildConnectionString(settings, includeDatabase: false)))
        {
            await bootstrap.OpenAsync(cancellationToken);
            await using var createDb = new MySqlCommand(
                $"CREATE DATABASE IF NOT EXISTS `{settings.Database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;",
                bootstrap);
            await createDb.ExecuteNonQueryAsync(cancellationToken);
        }

        await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
        await connection.OpenAsync(cancellationToken);
        Volatile.Write(ref _schemaReady, 0);
        DeskTables.ResetApplied();
        await EnsureSchemaOnceAsync(connection, cancellationToken);

        lock (_gate)
        {
            _settings = settings;
        }

        _connectionStore.Save(settings);
        return await GetStatusAsync(cancellationToken);
    }

    public async Task<SavedExcelImport> SaveImportAsync(ExcelImportResult import, CancellationToken cancellationToken = default)
    {
        var settings = RequireSettings();
        var batchId = Guid.NewGuid();
        var importedAt = DateTime.UtcNow;

        await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
        await connection.OpenAsync(cancellationToken);
        await EnsureSchemaOnceAsync(connection, cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        await using (var batch = new MySqlCommand(
            """
            INSERT INTO excel_import_batches (id, file_name, imported_at, row_count)
            VALUES (@id, @fileName, @importedAt, @rowCount);
            """, connection, transaction))
        {
            batch.Parameters.AddWithValue("@id", batchId.ToString());
            batch.Parameters.AddWithValue("@fileName", import.FileName);
            batch.Parameters.AddWithValue("@importedAt", importedAt);
            batch.Parameters.AddWithValue("@rowCount", import.Rows.Count);
            await batch.ExecuteNonQueryAsync(cancellationToken);
        }

        foreach (var row in import.Rows)
        {
            await using var insert = new MySqlCommand(
                """
                INSERT INTO excel_import_rows (
                    id, batch_id, `row_number`, service_account_id, rrn, amount,
                    eticket_transaction_result, decision, transaction_id, transaction_date,
                    mobility, extra_json,
                    oasa_terminal, ctvm_number, resolved_ip, station_name)
                VALUES (
                    @id, @batchId, @rowNumber, @serviceAccountId, @rrn, @amount,
                    @result, @decision, @transactionId, @transactionDate,
                    @mobility, @extraJson,
                    @oasaTerminal, @ctvmNumber, @resolvedIp, @stationName);
                """, connection, transaction);

            insert.Parameters.AddWithValue("@id", Guid.NewGuid().ToString());
            insert.Parameters.AddWithValue("@batchId", batchId.ToString());
            insert.Parameters.AddWithValue("@rowNumber", row.RowNumber);
            insert.Parameters.AddWithValue("@serviceAccountId", (object?)row.Immediate.ServiceAccountId ?? DBNull.Value);
            insert.Parameters.AddWithValue("@rrn", (object?)row.Immediate.Rrn ?? DBNull.Value);
            insert.Parameters.AddWithValue("@amount", (object?)row.Immediate.Amount ?? DBNull.Value);
            insert.Parameters.AddWithValue("@result", (object?)row.Immediate.EticketTransactionResult ?? DBNull.Value);
            insert.Parameters.AddWithValue("@decision", (object?)row.Decision ?? DBNull.Value);
            insert.Parameters.AddWithValue("@transactionId", (object?)row.Immediate.TransactionId ?? DBNull.Value);
            insert.Parameters.AddWithValue("@transactionDate", (object?)row.Immediate.TransactionDate ?? DBNull.Value);
            insert.Parameters.AddWithValue("@mobility", row.Mobility.ToString());
            insert.Parameters.AddWithValue("@extraJson", JsonSerializer.Serialize(row.Archive.ExtraCodes));
            insert.Parameters.AddWithValue("@oasaTerminal", (object?)row.OasaTerminal ?? DBNull.Value);
            insert.Parameters.AddWithValue("@ctvmNumber", (object?)row.Immediate.ServiceAccountId is not null
                && import.Profile == ExcelImportResult.OasaProfile
                    ? row.Immediate.ServiceAccountId
                    : DBNull.Value);
            insert.Parameters.AddWithValue("@resolvedIp", (object?)row.ResolvedIp ?? DBNull.Value);
            insert.Parameters.AddWithValue("@stationName", (object?)row.StationName ?? DBNull.Value);
            await insert.ExecuteNonQueryAsync(cancellationToken);
        }

        // Δημιουργούμε μία εγγραφή για κάθε διαφορετική συσκευή.
        var devices = import.Rows
            .Where(row => !string.IsNullOrWhiteSpace(row.InvestigationServiceAccountId))
            .GroupBy(
                row => row.InvestigationServiceAccountId!,
                StringComparer.OrdinalIgnoreCase);

        foreach (var deviceGroup in devices)
        {
            var device = deviceGroup.First();
            var now = DateTime.UtcNow;

            await using var insertDevice = new MySqlCommand(
                """
                INSERT INTO investigation_devices (
                    id,
                    batch_id,
                    service_account_id,
                    mobility,
                    ctvm_number,
                    ip_address,
                    station_name,
                    ping_status,
                    logs_status,
                    finding_status,
                    current_step,
                    created_at,
                    updated_at
                )
                VALUES (
                    @id,
                    @batchId,
                    @serviceAccountId,
                    @mobility,
                    @ctvmNumber,
                    @ipAddress,
                    @stationName,
                    'pending',
                    'pending',
                    'pending',
                    'ping',
                    @createdAt,
                    @updatedAt
                );
                """,
                connection,
                transaction);

            insertDevice.Parameters.AddWithValue("@id", Guid.NewGuid().ToString());
            insertDevice.Parameters.AddWithValue("@batchId", batchId.ToString());
            insertDevice.Parameters.AddWithValue("@serviceAccountId", deviceGroup.Key);
            insertDevice.Parameters.AddWithValue("@mobility", device.Mobility.ToString());
            insertDevice.Parameters.AddWithValue("@ctvmNumber", (object?)device.Immediate.ServiceAccountId is not null && import.Profile == ExcelImportResult.OasaProfile ? device.Immediate.ServiceAccountId: DBNull.Value);
            insertDevice.Parameters.AddWithValue("@ipAddress", (object?)device.ResolvedIp ?? DBNull.Value);
            insertDevice.Parameters.AddWithValue("@stationName", (object?)device.StationName ?? DBNull.Value);
            insertDevice.Parameters.AddWithValue("@createdAt", now);
            insertDevice.Parameters.AddWithValue("@updatedAt", now);

            await insertDevice.ExecuteNonQueryAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);

        var title = ExcelBatchTitle.Parse(import.FileName);
        return new SavedExcelImport
        {
            BatchId = batchId,
            FileName = import.FileName,
            Title = title.Label,
            FileDate = title.FileDate,
            ImportedAt = importedAt,
            RowCount = import.Rows.Count,
            YesCount = import.Rows.Count(row => row.Decision == TransactionScreen.Yes),
            NoCount = import.Rows.Count(row => row.Decision == "NO"),
            PendingCount = import.Rows.Count(row => row.Decision == TransactionScreen.Pending)
        };
    }

    public async Task DeleteImportAsync(Guid batchId, CancellationToken cancellationToken = default)
    {
        var settings = RequireSettings();
        await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
        await connection.OpenAsync(cancellationToken);
        await using var command = new MySqlCommand("DELETE FROM excel_import_batches WHERE id = @id;", connection);
        command.Parameters.AddWithValue("@id", batchId.ToString());
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<SavedExcelImport>> ListRecentImportsAsync(int take = 20, CancellationToken cancellationToken = default)
    {
        var settings = CurrentSettings();
        if (settings is null)
        {
            return [];
        }

        await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
        await connection.OpenAsync(cancellationToken);
        await EnsureSchemaOnceAsync(connection, cancellationToken);
        await using var command = new MySqlCommand(
            """
            SELECT b.id, b.file_name, b.imported_at, b.row_count,
                   COALESCE(SUM(r.decision = 'YES'), 0) AS yes_count,
                   COALESCE(SUM(r.decision = 'NO'), 0) AS no_count,
                   COALESCE(SUM(r.decision = 'PENDING'), 0) AS pending_count
            FROM excel_import_batches b
            LEFT JOIN excel_import_rows r ON r.batch_id = b.id
            GROUP BY b.id, b.file_name, b.imported_at, b.row_count
            ORDER BY b.imported_at DESC
            LIMIT @take;
            """, connection);
        command.Parameters.AddWithValue("@take", take);

        var results = new List<SavedExcelImport>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            var fileName = reader.GetString("file_name");
            var title = ExcelBatchTitle.Parse(fileName);
            results.Add(new SavedExcelImport
            {
                BatchId = reader.GetGuid("id"),
                FileName = fileName,
                Title = title.Label,
                FileDate = title.FileDate,
                ImportedAt = reader.GetDateTime("imported_at"),
                RowCount = reader.GetInt32("row_count"),
                YesCount = Convert.ToInt32(reader.GetValue(reader.GetOrdinal("yes_count"))),
                NoCount = Convert.ToInt32(reader.GetValue(reader.GetOrdinal("no_count"))),
                PendingCount = Convert.ToInt32(reader.GetValue(reader.GetOrdinal("pending_count")))
            });
        }

        return results;
    }

    public async Task<IReadOnlyList<StoredExcelRow>> ListBatchRowsAsync(Guid batchId, CancellationToken cancellationToken = default)
    {
        var settings = CurrentSettings();
        if (settings is null)
        {
            return [];
        }

        await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
        await connection.OpenAsync(cancellationToken);
        await EnsureSchemaOnceAsync(connection, cancellationToken);
        await using var command = new MySqlCommand(
            """
            SELECT r.batch_id, b.file_name, b.imported_at, r.`row_number`,
                   r.service_account_id, r.rrn, r.amount, r.eticket_transaction_result, r.decision,
                   r.transaction_id, r.transaction_date, r.mobility, r.extra_json
            FROM excel_import_rows r
            INNER JOIN excel_import_batches b ON b.id = r.batch_id
            WHERE r.batch_id = @batchId
            ORDER BY r.`row_number`;
            """, connection);
        command.Parameters.AddWithValue("@batchId", batchId.ToString());

        var results = new List<StoredExcelRow>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(ReadStoredRow(reader));
        }

        return results;
    }

    public async Task<IReadOnlyList<InvestigationDevice>> ListInvestigationDevicesAsync(
    Guid batchId,
    CancellationToken cancellationToken = default)
    {
        var settings = CurrentSettings();
        if (settings is null)
        {
            return [];
        }

        await using var connection = new MySqlConnection(
            BuildConnectionString(settings, includeDatabase: true));

        await connection.OpenAsync(cancellationToken);
        await EnsureSchemaOnceAsync(connection, cancellationToken);

        await using var command = new MySqlCommand(
            """
        SELECT
            id,
            batch_id,
            service_account_id,
            mobility,
            ctvm_number,
            ip_address,
            station_name,
            ping_status,
            logs_status,
            finding_status,
            current_step,
            created_at,
            updated_at
        FROM investigation_devices
        WHERE batch_id = @batchId
        ORDER BY service_account_id;
        """,
            connection);

        command.Parameters.AddWithValue("@batchId", batchId.ToString());

        var results = new List<InvestigationDevice>();

        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(new InvestigationDevice
            {
                Id = reader.GetGuid("id"),
                BatchId = reader.GetGuid("batch_id"),
                ServiceAccountId = reader.GetString("service_account_id"),
                Mobility = reader.GetString("mobility"),

                CtvmNumber = reader.IsDBNull(reader.GetOrdinal("ctvm_number"))
                    ? null
                    : reader.GetString("ctvm_number"),

                IpAddress = reader.IsDBNull(reader.GetOrdinal("ip_address"))
                    ? null
                    : reader.GetString("ip_address"),

                StationName = reader.IsDBNull(reader.GetOrdinal("station_name"))
                    ? null
                    : reader.GetString("station_name"),

                PingStatus = reader.GetString("ping_status"),
                LogsStatus = reader.GetString("logs_status"),
                FindingStatus = reader.GetString("finding_status"),
                CurrentStep = reader.GetString("current_step"),
                CreatedAt = reader.GetDateTime("created_at"),
                UpdatedAt = reader.GetDateTime("updated_at")
            });
        }

        return results;
    }

    public async Task UpdateInvestigationDeviceAsync(
    InvestigationDevice device,
    CancellationToken cancellationToken = default)
    {
        var settings = RequireSettings();

        await using var connection = new MySqlConnection(
            BuildConnectionString(settings, includeDatabase: true));

        await connection.OpenAsync(cancellationToken);
        await EnsureSchemaOnceAsync(connection, cancellationToken);

        await using var command = new MySqlCommand(
            """
        UPDATE investigation_devices
        SET
            ping_status = @pingStatus,
            logs_status = @logsStatus,
            finding_status = @findingStatus,
            current_step = @currentStep,
            updated_at = @updatedAt
        WHERE id = @id
          AND batch_id = @batchId;
        """,
            connection);

        command.Parameters.AddWithValue("@pingStatus", device.PingStatus);
        command.Parameters.AddWithValue("@logsStatus", device.LogsStatus);
        command.Parameters.AddWithValue("@findingStatus", device.FindingStatus);
        command.Parameters.AddWithValue("@currentStep", device.CurrentStep);
        command.Parameters.AddWithValue("@updatedAt", DateTime.UtcNow);
        command.Parameters.AddWithValue("@id", device.Id.ToString());
        command.Parameters.AddWithValue("@batchId", device.BatchId.ToString());

        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DeviceIpMapping>> ListDeviceIpsAsync(CancellationToken cancellationToken = default)
    {
        var settings = CurrentSettings();
        if (settings is null)
        {
            return [];
        }

        try
        {
            await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
            await connection.OpenAsync(cancellationToken);
            await using var command = new MySqlCommand(
                """
                SELECT service_account_id, ip_address, mobility, source, updated_at, bus_no
                FROM device_ip_mappings
                ORDER BY updated_at DESC;
                """, connection);

            var results = new List<DeviceIpMapping>();
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                results.Add(new DeviceIpMapping
                {
                    ServiceAccountId = reader.GetString("service_account_id"),
                    IpAddress = reader.GetString("ip_address"),
                    Mobility = reader.GetString("mobility"),
                    Source = reader.GetString("source"),
                    UpdatedAt = reader.GetDateTime("updated_at"),
                    BusNo = reader.IsDBNull(reader.GetOrdinal("bus_no")) ? null : reader.GetString("bus_no")
                });
            }

            return results;
        }
        catch
        {
            return [];
        }
    }

    public async Task UpsertDeviceIpAsync(DeviceIpMapping mapping, CancellationToken cancellationToken = default)
    {
        var settings = RequireSettings();
        await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
        await connection.OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            """
            INSERT INTO device_ip_mappings (service_account_id, ip_address, mobility, source, updated_at, bus_no)
            VALUES (@id, @ip, @mobility, @source, @updated, @bus)
            ON DUPLICATE KEY UPDATE
                ip_address = VALUES(ip_address),
                mobility = VALUES(mobility),
                source = VALUES(source),
                updated_at = VALUES(updated_at),
                bus_no = COALESCE(VALUES(bus_no), bus_no);
            """, connection);
        command.Parameters.AddWithValue("@id", mapping.ServiceAccountId);
        command.Parameters.AddWithValue("@ip", mapping.IpAddress);
        command.Parameters.AddWithValue("@mobility", mapping.Mobility);
        command.Parameters.AddWithValue("@source", mapping.Source);
        command.Parameters.AddWithValue("@updated", mapping.UpdatedAt);
        command.Parameters.AddWithValue("@bus", (object?)mapping.BusNo ?? DBNull.Value);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }


    public async Task<DeviceIpImportResult> ImportDeviceIpsAsync(
    IReadOnlyList<DeviceIpMapping> mappings,
    CancellationToken cancellationToken = default)
    {
        var settings = RequireSettings();

        var inserted = 0;
        var updated = 0;
        var skippedManual = 0;

        await using var connection = new MySqlConnection(
            BuildConnectionString(settings, includeDatabase: true));

        await connection.OpenAsync(cancellationToken);

        await EnsureSchemaOnceAsync(connection, cancellationToken);

        await using var transaction =
            await connection.BeginTransactionAsync(cancellationToken);

        foreach (var mapping in mappings)
        {
            // Ελέγχουμε αν υπάρχει ήδη το CTVM και ποια είναι η πηγή του.
            await using var checkCommand = new MySqlCommand(
                """
            SELECT source
            FROM device_ip_mappings
            WHERE service_account_id = @id
            FOR UPDATE;
            """,
                connection,
                transaction);

            checkCommand.Parameters.AddWithValue(
                "@id", mapping.ServiceAccountId);

            var existingSource = await checkCommand.ExecuteScalarAsync(
                cancellationToken);

            // Δεν αγγίζουμε τις χειροκίνητες εγγραφές.
            if (string.Equals(
                Convert.ToString(existingSource),
                "manual",
                StringComparison.OrdinalIgnoreCase))
            {
                skippedManual++;
                continue;
            }

            if (existingSource is null || existingSource == DBNull.Value)
                inserted++;
            else
                updated++;

            await using var command = new MySqlCommand(
                """
            INSERT INTO device_ip_mappings
                (service_account_id, ip_address, mobility, source, updated_at, bus_no)
            VALUES
                (@id, @ip, @mobility, @source, @updated, @bus)
            ON DUPLICATE KEY UPDATE
                ip_address = IF(source = 'manual', ip_address, VALUES(ip_address)),
                mobility = IF(source = 'manual', mobility, VALUES(mobility)),
                bus_no = IF(source = 'manual', bus_no, VALUES(bus_no)),
                updated_at = IF(source = 'manual', updated_at, VALUES(updated_at)),
                source = IF(source = 'manual', source, VALUES(source));
            """,
                connection,
                transaction);

            command.Parameters.AddWithValue("@id", mapping.ServiceAccountId);
            command.Parameters.AddWithValue("@ip", mapping.IpAddress);
            command.Parameters.AddWithValue("@mobility", mapping.Mobility);
            command.Parameters.AddWithValue("@source", mapping.Source);
            command.Parameters.AddWithValue("@updated", mapping.UpdatedAt);
            command.Parameters.AddWithValue(
                "@bus", (object?)mapping.BusNo ?? DBNull.Value);

            await command.ExecuteNonQueryAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);

        return new DeviceIpImportResult
        {
            TotalCount = mappings.Count,
            InsertedCount = inserted,
            UpdatedCount = updated,
            SkippedManualCount = skippedManual
        };
    }



    public async Task<IReadOnlyList<StoredExcelRow>> ListAllExcelRowsAsync(int take = 2000, CancellationToken cancellationToken = default)
    {
        var settings = CurrentSettings();
        if (settings is null)
        {
            return [];
        }

        try
        {
            await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
            await connection.OpenAsync(cancellationToken);
            await EnsureSchemaOnceAsync(connection, cancellationToken);
            await using var command = new MySqlCommand(
                """
                SELECT r.batch_id, b.file_name, b.imported_at, r.`row_number`,
                       r.service_account_id, r.rrn, r.amount, r.eticket_transaction_result, r.decision,
                       r.transaction_id, r.transaction_date, r.mobility, r.extra_json
                FROM excel_import_rows r
                INNER JOIN excel_import_batches b ON b.id = r.batch_id
                ORDER BY b.imported_at DESC, r.`row_number`
                LIMIT @take;
                """, connection);
            command.Parameters.AddWithValue("@take", take);

            var results = new List<StoredExcelRow>();
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                results.Add(ReadStoredRow(reader));
            }

            return results;
        }
        catch
        {
            return [];
        }
    }

    private static StoredExcelRow ReadStoredRow(MySqlDataReader reader) => new()
    {
        BatchId = reader.GetGuid("batch_id"),
        FileName = reader.GetString("file_name"),
        ImportedAt = reader.GetDateTime("imported_at"),
        RowNumber = reader.GetInt32("row_number"),
        ServiceAccountId = reader.IsDBNull(reader.GetOrdinal("service_account_id")) ? null : reader.GetString("service_account_id"),
        Rrn = reader.IsDBNull(reader.GetOrdinal("rrn")) ? null : reader.GetString("rrn"),
        Amount = reader.IsDBNull(reader.GetOrdinal("amount")) ? null : reader.GetDecimal("amount"),
        EticketTransactionResult = reader.IsDBNull(reader.GetOrdinal("eticket_transaction_result")) ? null : reader.GetString("eticket_transaction_result"),
        Decision = reader.IsDBNull(reader.GetOrdinal("decision")) ? null : reader.GetString("decision"),
        TransactionId = reader.IsDBNull(reader.GetOrdinal("transaction_id")) ? null : reader.GetString("transaction_id"),
        TransactionDate = reader.IsDBNull(reader.GetOrdinal("transaction_date")) ? null : reader.GetDateTime("transaction_date"),
        Mobility = reader.GetString("mobility"),
        ExtraJson = reader.IsDBNull(reader.GetOrdinal("extra_json")) ? null : reader.GetString("extra_json")
    };

    public async Task SaveFindingsAsync(IReadOnlyList<InvestigationFinding> findings, CancellationToken cancellationToken = default)
    {
        var settings = RequireSettings();
        await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
        await connection.OpenAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);

        foreach (var finding in findings)
        {
            await using var insert = new MySqlCommand(
                """
                INSERT INTO investigation_findings (
                    id, transaction_id, rrn, amount, transaction_date, service_account_id,
                    mobility, product, log_file_name, log_day, line_start, line_end,
                    line_count, error_count, verdict, errors_json, created_at)
                VALUES (
                    @id, @transactionId, @rrn, @amount, @transactionDate, @serviceAccountId,
                    @mobility, @product, @logFileName, @logDay, @lineStart, @lineEnd,
                    @lineCount, @errorCount, @verdict, @errorsJson, @createdAt);
                """, connection, transaction);

            insert.Parameters.AddWithValue("@id", finding.Id.ToString());
            insert.Parameters.AddWithValue("@transactionId", (object?)finding.TransactionId ?? DBNull.Value);
            insert.Parameters.AddWithValue("@rrn", (object?)finding.Rrn ?? DBNull.Value);
            insert.Parameters.AddWithValue("@amount", (object?)finding.Amount ?? DBNull.Value);
            insert.Parameters.AddWithValue("@transactionDate", (object?)finding.TransactionDate ?? DBNull.Value);
            insert.Parameters.AddWithValue("@serviceAccountId", (object?)finding.ServiceAccountId ?? DBNull.Value);
            insert.Parameters.AddWithValue("@mobility", finding.Mobility);
            insert.Parameters.AddWithValue("@product", (object?)finding.Product ?? DBNull.Value);
            insert.Parameters.AddWithValue("@logFileName", (object?)finding.LogFileName ?? DBNull.Value);
            insert.Parameters.AddWithValue("@logDay", (object?)finding.LogDay ?? DBNull.Value);
            insert.Parameters.AddWithValue("@lineStart", (object?)finding.LineStart ?? DBNull.Value);
            insert.Parameters.AddWithValue("@lineEnd", (object?)finding.LineEnd ?? DBNull.Value);
            insert.Parameters.AddWithValue("@lineCount", finding.LineCount);
            insert.Parameters.AddWithValue("@errorCount", finding.ErrorCount);
            insert.Parameters.AddWithValue("@verdict", finding.Verdict);
            insert.Parameters.AddWithValue("@errorsJson", JsonSerializer.Serialize(finding.Errors));
            insert.Parameters.AddWithValue("@createdAt", finding.CreatedAt);
            await insert.ExecuteNonQueryAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<InvestigationFinding>> ListFindingsAsync(int take = 500, CancellationToken cancellationToken = default)
    {
        var settings = CurrentSettings();
        if (settings is null)
        {
            return [];
        }

        try
        {
            await using var connection = new MySqlConnection(BuildConnectionString(settings, includeDatabase: true));
            await connection.OpenAsync(cancellationToken);
            await using var command = new MySqlCommand(
                """
                SELECT id, transaction_id, rrn, amount, transaction_date, service_account_id,
                       mobility, product, log_file_name, log_day, line_start, line_end,
                       line_count, error_count, verdict, errors_json, created_at
                FROM investigation_findings
                ORDER BY created_at DESC
                LIMIT @take;
                """, connection);
            command.Parameters.AddWithValue("@take", take);

            var results = new List<InvestigationFinding>();
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            while (await reader.ReadAsync(cancellationToken))
            {
                var errorsJson = reader.IsDBNull(reader.GetOrdinal("errors_json")) ? "[]" : reader.GetString("errors_json");
                results.Add(new InvestigationFinding
                {
                    Id = Guid.Parse(reader.GetString("id")),
                    TransactionId = reader.IsDBNull(reader.GetOrdinal("transaction_id")) ? null : reader.GetString("transaction_id"),
                    Rrn = reader.IsDBNull(reader.GetOrdinal("rrn")) ? null : reader.GetString("rrn"),
                    Amount = reader.IsDBNull(reader.GetOrdinal("amount")) ? null : reader.GetDecimal("amount"),
                    TransactionDate = reader.IsDBNull(reader.GetOrdinal("transaction_date")) ? null : reader.GetDateTime("transaction_date"),
                    ServiceAccountId = reader.IsDBNull(reader.GetOrdinal("service_account_id")) ? null : reader.GetString("service_account_id"),
                    Mobility = reader.GetString("mobility"),
                    Product = reader.IsDBNull(reader.GetOrdinal("product")) ? null : reader.GetString("product"),
                    LogFileName = reader.IsDBNull(reader.GetOrdinal("log_file_name")) ? null : reader.GetString("log_file_name"),
                    LogDay = reader.IsDBNull(reader.GetOrdinal("log_day")) ? null : reader.GetString("log_day"),
                    LineStart = reader.IsDBNull(reader.GetOrdinal("line_start")) ? null : reader.GetInt32("line_start"),
                    LineEnd = reader.IsDBNull(reader.GetOrdinal("line_end")) ? null : reader.GetInt32("line_end"),
                    LineCount = reader.GetInt32("line_count"),
                    ErrorCount = reader.GetInt32("error_count"),
                    Verdict = reader.GetString("verdict"),
                    Errors = JsonSerializer.Deserialize<List<SaleError>>(errorsJson) ?? [],
                    CreatedAt = reader.GetDateTime("created_at")
                });
            }

            return results;
        }
        catch
        {
            return [];
        }
    }

    private async Task EnsureSchemaOnceAsync(MySqlConnection connection, CancellationToken cancellationToken)
    {
        if (Volatile.Read(ref _schemaReady) == 1)
        {
            return;
        }

        await _schemaGate.WaitAsync(cancellationToken);
        try
        {
            if (_schemaReady == 1)
            {
                return;
            }

            await EnsureSchemaAsync(connection, cancellationToken);
            Volatile.Write(ref _schemaReady, 1);
        }
        finally
        {
            _schemaGate.Release();
        }
    }

    private static async Task EnsureSchemaAsync(MySqlConnection connection, CancellationToken cancellationToken)
    {
        string[] statements =
        [
            """
            CREATE TABLE IF NOT EXISTS excel_import_batches (
                id CHAR(36) NOT NULL PRIMARY KEY,
                file_name VARCHAR(255) NOT NULL,
                imported_at DATETIME(6) NOT NULL,
                row_count INT NOT NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS excel_import_rows (
                id CHAR(36) NOT NULL PRIMARY KEY,
                batch_id CHAR(36) NOT NULL,
                `row_number` INT NOT NULL,
                service_account_id VARCHAR(64) NULL,
                rrn VARCHAR(64) NULL,
                amount DECIMAL(12,4) NULL,
                eticket_transaction_result VARCHAR(128) NULL,
                decision VARCHAR(8) NULL,
                transaction_id VARCHAR(64) NULL,
                transaction_date DATETIME(6) NULL,
                mobility VARCHAR(16) NOT NULL,
                extra_json JSON NULL,
                CONSTRAINT fk_excel_rows_batch
                    FOREIGN KEY (batch_id) REFERENCES excel_import_batches(id)
                    ON DELETE CASCADE
            )
            """,

            """
            CREATE TABLE IF NOT EXISTS investigation_devices (
                id CHAR(36) NOT NULL PRIMARY KEY,
                batch_id CHAR(36) NOT NULL,
                service_account_id VARCHAR(64) NOT NULL,
                mobility VARCHAR(16) NOT NULL,

                ping_status VARCHAR(16) NOT NULL DEFAULT 'pending',
                logs_status VARCHAR(16) NOT NULL DEFAULT 'pending',
                finding_status VARCHAR(16) NOT NULL DEFAULT 'pending',

                current_step VARCHAR(32) NOT NULL DEFAULT 'ping',

                created_at DATETIME(6) NOT NULL,
                updated_at DATETIME(6) NOT NULL,

                UNIQUE KEY uq_investigation_device (
                    batch_id,
                    service_account_id
                ),

                CONSTRAINT fk_investigation_device_batch
                    FOREIGN KEY (batch_id)
                    REFERENCES excel_import_batches(id)
                    ON DELETE CASCADE
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS device_ip_mappings (
                service_account_id VARCHAR(64) NOT NULL PRIMARY KEY,
                ip_address VARCHAR(64) NOT NULL,
                mobility VARCHAR(16) NOT NULL,
                source VARCHAR(32) NOT NULL DEFAULT 'ip-file',
                updated_at DATETIME(6) NOT NULL,
                bus_no VARCHAR(64) NULL
            )
            """,
            """
            CREATE TABLE IF NOT EXISTS investigation_findings (
                id CHAR(36) NOT NULL PRIMARY KEY,
                transaction_id VARCHAR(64) NULL,
                rrn VARCHAR(64) NULL,
                amount DECIMAL(12,4) NULL,
                transaction_date DATETIME(6) NULL,
                service_account_id VARCHAR(64) NULL,
                mobility VARCHAR(16) NOT NULL,
                product VARCHAR(255) NULL,
                log_file_name VARCHAR(255) NULL,
                log_day VARCHAR(16) NULL,
                line_start INT NULL,
                line_end INT NULL,
                line_count INT NOT NULL DEFAULT 0,
                error_count INT NOT NULL DEFAULT 0,
                verdict VARCHAR(32) NOT NULL,
                errors_json JSON NULL,
                created_at DATETIME(6) NOT NULL
            )
            """
        ];

        foreach (var sql in statements)
        {
            await using var command = new MySqlCommand(sql, connection);
            await command.ExecuteNonQueryAsync(cancellationToken);
        }

        await DeskTables.ApplyAsync(connection, cancellationToken);

        await MigrateLegacyColumnsAsync(connection, cancellationToken);
    }

    private static async Task MigrateLegacyColumnsAsync(MySqlConnection connection, CancellationToken cancellationToken)
    {
        if (await ColumnExistsAsync(connection, "excel_import_rows", "ctvm_code", cancellationToken)
            && !await ColumnExistsAsync(connection, "excel_import_rows", "service_account_id", cancellationToken))
        {
            await ExecuteAsync(connection, "ALTER TABLE excel_import_rows CHANGE COLUMN ctvm_code service_account_id VARCHAR(64) NULL;", cancellationToken);
        }

        if (await ColumnExistsAsync(connection, "excel_import_rows", "ticket_value", cancellationToken)
            && !await ColumnExistsAsync(connection, "excel_import_rows", "amount", cancellationToken))
        {
            await ExecuteAsync(connection, "ALTER TABLE excel_import_rows CHANGE COLUMN ticket_value amount DECIMAL(12,4) NULL;", cancellationToken);
        }

        if (await ColumnExistsAsync(connection, "excel_import_rows", "occurred_at", cancellationToken)
            && !await ColumnExistsAsync(connection, "excel_import_rows", "transaction_date", cancellationToken))
        {
            await ExecuteAsync(connection, "ALTER TABLE excel_import_rows CHANGE COLUMN occurred_at transaction_date DATETIME(6) NULL;", cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "excel_import_rows", "eticket_transaction_result", cancellationToken))
        {
            await ExecuteAsync(connection, "ALTER TABLE excel_import_rows ADD COLUMN eticket_transaction_result VARCHAR(128) NULL AFTER amount;", cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "excel_import_rows", "decision", cancellationToken))
        {
            await ExecuteAsync(connection, "ALTER TABLE excel_import_rows ADD COLUMN decision VARCHAR(8) NULL AFTER eticket_transaction_result;", cancellationToken);
        }

        if (await ColumnExistsAsync(connection, "excel_import_rows", "terminal_number", cancellationToken))
        {
            await ExecuteAsync(connection, "ALTER TABLE excel_import_rows DROP COLUMN terminal_number;", cancellationToken);
        }

        if (await ColumnExistsAsync(connection, "device_ip_mappings", "ctvm_code", cancellationToken)
            && !await ColumnExistsAsync(connection, "device_ip_mappings", "service_account_id", cancellationToken))
        {
            await ExecuteAsync(connection, "ALTER TABLE device_ip_mappings CHANGE COLUMN ctvm_code service_account_id VARCHAR(64) NOT NULL;", cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "device_ip_mappings", "bus_no", cancellationToken))
        {
            await ExecuteAsync(connection, "ALTER TABLE device_ip_mappings ADD COLUMN bus_no VARCHAR(64) NULL;", cancellationToken);
        }
        if (!await ColumnExistsAsync(connection, "excel_import_rows", "oasa_terminal", cancellationToken))
        {
            await ExecuteAsync(connection,
                "ALTER TABLE excel_import_rows ADD COLUMN oasa_terminal VARCHAR(64) NULL;",
                cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "excel_import_rows", "ctvm_number", cancellationToken))
        {
            await ExecuteAsync(connection,
                "ALTER TABLE excel_import_rows ADD COLUMN ctvm_number VARCHAR(64) NULL;",
                cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "excel_import_rows", "resolved_ip", cancellationToken))
        {
            await ExecuteAsync(connection,
                "ALTER TABLE excel_import_rows ADD COLUMN resolved_ip VARCHAR(64) NULL;",
                cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "excel_import_rows", "station_name", cancellationToken))
        {
            await ExecuteAsync(connection,
                "ALTER TABLE excel_import_rows ADD COLUMN station_name VARCHAR(255) NULL;",
                cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "investigation_devices", "ctvm_number", cancellationToken))
        {
            await ExecuteAsync(connection,
                "ALTER TABLE investigation_devices ADD COLUMN ctvm_number VARCHAR(64) NULL;",
                cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "investigation_devices", "ip_address", cancellationToken))
        {
            await ExecuteAsync(connection,
                "ALTER TABLE investigation_devices ADD COLUMN ip_address VARCHAR(64) NULL;",
                cancellationToken);
        }

        if (!await ColumnExistsAsync(connection, "investigation_devices", "station_name", cancellationToken))
        {
            await ExecuteAsync(connection,
                "ALTER TABLE investigation_devices ADD COLUMN station_name VARCHAR(255) NULL;",
                cancellationToken);
        }

    }

    private static async Task<bool> ColumnExistsAsync(
        MySqlConnection connection,
        string table,
        string column,
        CancellationToken cancellationToken)
    {
        await using var command = new MySqlCommand(
            """
            SELECT COUNT(*)
            FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = @table
              AND COLUMN_NAME = @column;
            """, connection);
        command.Parameters.AddWithValue("@table", table);
        command.Parameters.AddWithValue("@column", column);
        var count = Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken));
        return count > 0;
    }

    private static async Task ExecuteAsync(MySqlConnection connection, string sql, CancellationToken cancellationToken)
    {
        await using var command = new MySqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private MySqlConnectionSettings? CurrentSettings()
    {
        lock (_gate)
        {
            return _settings;
        }
    }

    private MySqlConnectionSettings RequireSettings() =>
        CurrentSettings() ?? throw new InvalidOperationException("Δεν υπάρχει ενεργή σύνδεση MySQL.");

    private static string BuildConnectionString(MySqlConnectionSettings settings, bool includeDatabase)
    {
        var builder = new MySqlConnectionStringBuilder
        {
            Server = settings.Host,
            Port = (uint)settings.Port,
            UserID = settings.User,
            Password = settings.Password,
            CharacterSet = "utf8mb4",
            SslMode = MySqlSslMode.Preferred,
            AllowPublicKeyRetrieval = true,
            AllowLoadLocalInfile = false,
            ConnectionTimeout = 5
        };

        if (includeDatabase)
        {
            builder.Database = settings.Database;
        }

        return builder.ConnectionString;
    }
}
