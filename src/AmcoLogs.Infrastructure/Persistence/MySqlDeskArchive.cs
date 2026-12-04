using AmcoLogs.Core.Excel;
using AmcoLogs.Core.Persistence;
using MySqlConnector;

namespace AmcoLogs.Infrastructure.Persistence;

public sealed class MySqlDeskArchive
{
    private readonly LocalConnectionStore _connections;

    public MySqlDeskArchive(LocalConnectionStore connections)
    {
        _connections = connections;
    }

    public async Task<DeskCaseSummary> SaveCaseAsync(DeskCaseDraft draft, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(draft.Operator, draft.Network);
        var lines = draft.Lines ?? [];
        var code02 = lines.Count(line => ResultCode(line.ResultCode) == "02");
        var code03 = lines.Count(line => ResultCode(line.ResultCode) == "03");
        var yes = lines.Count(line => string.Equals(line.Decision, "YES", StringComparison.OrdinalIgnoreCase));
        var no = lines.Count(line => string.Equals(line.Decision, "NO", StringComparison.OrdinalIgnoreCase));
        var existing = await FindStoredCaseAsync(draft, cancellationToken);
        if (existing is not null && !draft.Replace)
        {
            existing.AlreadyStored = true;
            return existing;
        }

        if (existing is not null)
        {
            await DeleteCaseAsync(existing.Id, draft.Operator, draft.Network, cancellationToken);
        }

        var id = Guid.NewGuid();
        var importedAt = DateTime.UtcNow;

        await using var connection = await OpenAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using (var insert = new MySqlCommand(
            $"""
            INSERT INTO desk_case_{scope} (
                id, origin, file_name, file_date, imported_at, service_account_id, fault_type,
                code_02_count, code_03_count, yes_count, no_count, logs_downloaded, investigation_status, conclusion)
            VALUES (
                @id, @origin, @fileName, @fileDate, @importedAt, @serviceAccountId, @faultType,
                @code02, @code03, @yes, @no, 0, 'open', NULL);
            """, connection, transaction))
        {
            insert.Parameters.AddWithValue("@id", id.ToString());
            insert.Parameters.AddWithValue("@origin", draft.Origin == "device" ? "device" : "excel");
            insert.Parameters.AddWithValue("@fileName", (object?)draft.FileName ?? DBNull.Value);
            insert.Parameters.AddWithValue("@fileDate", draft.FileDate.HasValue ? draft.FileDate.Value.ToDateTime(TimeOnly.MinValue) : DBNull.Value);
            insert.Parameters.AddWithValue("@importedAt", importedAt);
            insert.Parameters.AddWithValue("@serviceAccountId", (object?)draft.ServiceAccountId ?? DBNull.Value);
            insert.Parameters.AddWithValue("@faultType", (object?)NullIfEmpty(draft.FaultType) ?? DBNull.Value);
            insert.Parameters.AddWithValue("@code02", code02);
            insert.Parameters.AddWithValue("@code03", code03);
            insert.Parameters.AddWithValue("@yes", yes);
            insert.Parameters.AddWithValue("@no", no);
            await insert.ExecuteNonQueryAsync(cancellationToken);
        }

        var rowNumber = 1;
        foreach (var line in lines)
        {
            await using var lineCommand = new MySqlCommand(
                $"""
                INSERT INTO desk_case_line_{scope} (
                id, case_id, `row_number`, service_account_id, fault_type, result_code, decision,
                    logs_downloaded, investigation_status, conclusion, transaction_id, rrn, transaction_date, amount,
                    terminal_code, station_name)
                VALUES (
                    @id, @caseId, @rowNumber, @serviceAccountId, @faultType, @resultCode, @decision,
                    0, 'open', @conclusion, @transactionId, @rrn, @transactionDate, @amount,
                    @terminal, @station);
                """, connection, transaction);
            lineCommand.Parameters.AddWithValue("@id", Guid.NewGuid().ToString());
            lineCommand.Parameters.AddWithValue("@caseId", id.ToString());
            lineCommand.Parameters.AddWithValue("@rowNumber", line.RowNumber > 0 ? line.RowNumber : rowNumber);
            lineCommand.Parameters.AddWithValue("@serviceAccountId", (object?)line.ServiceAccountId ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@faultType", (object?)NullIfEmpty(line.FaultType) ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@resultCode", (object?)ResultCode(line.ResultCode) ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@decision", (object?)NormalizeDecision(line.Decision) ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@conclusion", (object?)NormalizeDecision(line.Decision) ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@transactionId", (object?)line.TransactionId ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@rrn", (object?)line.Rrn ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@transactionDate", (object?)line.TransactionDate ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@amount", (object?)line.Amount ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@terminal", (object?)NullIfEmpty(line.TerminalCode) ?? DBNull.Value);
            lineCommand.Parameters.AddWithValue("@station", (object?)NullIfEmpty(line.StationName) ?? DBNull.Value);
            await lineCommand.ExecuteNonQueryAsync(cancellationToken);
            rowNumber++;
        }

        await transaction.CommitAsync(cancellationToken);
        return new DeskCaseSummary
        {
            Id = id,
            Origin = draft.Origin == "device" ? "device" : "excel",
            FileName = draft.FileName,
            FileDate = draft.FileDate,
            ImportedAt = importedAt,
            ServiceAccountId = draft.ServiceAccountId,
            FaultType = NullIfEmpty(draft.FaultType),
            Code02Count = code02,
            Code03Count = code03,
            YesCount = yes,
            NoCount = no,
            InvestigationStatus = "open"
        };
    }

    public async Task<DeskCaseSummary?> SaveExcelCaseAsync(string operatorName, string? network, ExcelImportResult import, bool replace, CancellationToken cancellationToken = default)
    {
        var lines = import.Rows
            .Where(row => row.Disposition is RowDisposition.AutomaticYes or RowDisposition.NeedsIp)
            .Select(row => new DeskLineDraft
            {
                RowNumber = row.RowNumber,
                ServiceAccountId = row.Immediate.ServiceAccountId,
                ResultCode = row.Immediate.EticketTransactionResult,
                Decision = row.Decision,
                TransactionId = row.Immediate.TransactionId,
                Rrn = row.Immediate.Rrn,
                TransactionDate = row.Immediate.TransactionDate,
                Amount = row.Immediate.Amount,
                FaultType = row.StatusCode,
                TerminalCode = row.OasaTerminal,
                StationName = row.StationName
            })
            .ToList();
        if (lines.Count == 0)
        {
            return null;
        }

        var title = ExcelBatchTitle.Parse(import.FileName);
        var dates = lines
            .Where(line => line.TransactionDate.HasValue)
            .Select(line => DateOnly.FromDateTime(line.TransactionDate!.Value))
            .ToList();
        return await SaveCaseAsync(new DeskCaseDraft
        {
            Operator = operatorName,
            Network = network,
            Origin = "excel",
            FileName = import.FileName,
            FileDate = title.FileDate ?? (dates.Count > 0 ? dates.Min() : null),
            Replace = replace,
            Lines = lines
        }, cancellationToken);
    }

    public async Task<IReadOnlyList<DeskCaseSummary>> ListCasesAsync(string? operatorName, string? network, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(operatorName, network);
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"""
            SELECT id, origin, file_name, file_date, imported_at, service_account_id, fault_type,
                   code_02_count, code_03_count, yes_count, no_count, logs_downloaded, investigation_status, conclusion
            FROM desk_case_{scope}
            ORDER BY file_date DESC, imported_at DESC;
            """, connection);
        var results = new List<DeskCaseSummary>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(ReadCase(reader));
        }

        return results;
    }

    public async Task<IReadOnlyList<DeskCaseLine>> ListLinesAsync(string? operatorName, string? network, Guid? caseId, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(operatorName, network);
        await using var connection = await OpenAsync(cancellationToken);
        var sql = $"""
            SELECT l.id, l.case_id, l.`row_number`, l.service_account_id, l.fault_type, l.result_code, l.decision,
                   l.logs_downloaded, l.investigation_status, l.conclusion, l.transaction_id, l.rrn, l.transaction_date, l.amount,
                   l.terminal_code, l.station_name,
                   c.file_name, c.file_date, c.origin
            FROM desk_case_line_{scope} l
            INNER JOIN desk_case_{scope} c ON c.id = l.case_id
            """;
        if (caseId.HasValue)
        {
            sql += " WHERE l.case_id = @caseId";
        }

        sql += " ORDER BY c.file_date DESC, l.`row_number`;";
        await using var command = new MySqlCommand(sql, connection);
        if (caseId.HasValue)
        {
            command.Parameters.AddWithValue("@caseId", caseId.Value.ToString());
        }

        var results = new List<DeskCaseLine>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(ReadLine(reader));
        }

        return results;
    }

    public async Task PatchCaseAsync(Guid id, DeskCasePatch patch, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(patch.Operator, patch.Network);
        var sets = new List<string>();
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand { Connection = connection };
        if (patch.HasFileDate)
        {
            sets.Add("file_date = @fileDate");
            command.Parameters.AddWithValue("@fileDate", patch.FileDate.HasValue ? patch.FileDate.Value.ToDateTime(TimeOnly.MinValue) : DBNull.Value);
        }

        if (patch.HasFaultType)
        {
            sets.Add("fault_type = @faultType");
            command.Parameters.AddWithValue("@faultType", (object?)NullIfEmpty(patch.FaultType) ?? DBNull.Value);
        }

        if (patch.HasConclusion)
        {
            sets.Add("conclusion = @conclusion");
            command.Parameters.AddWithValue("@conclusion", (object?)NormalizeDecision(patch.Conclusion) ?? DBNull.Value);
        }

        if (patch.HasInvestigationStatus)
        {
            sets.Add("investigation_status = @status");
            command.Parameters.AddWithValue("@status", NormalizeStatus(patch.InvestigationStatus));
        }

        if (sets.Count == 0)
        {
            return;
        }

        command.CommandText = $"UPDATE desk_case_{scope} SET {string.Join(", ", sets)} WHERE id = @id;";
        command.Parameters.AddWithValue("@id", id.ToString());
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task PatchLineAsync(Guid id, DeskLinePatch patch, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(patch.Operator, patch.Network);
        var sets = new List<string>();
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand { Connection = connection };
        if (patch.LogsDownloaded.HasValue)
        {
            sets.Add("logs_downloaded = @logs");
            command.Parameters.AddWithValue("@logs", patch.LogsDownloaded.Value ? 1 : 0);
        }

        if (patch.HasFaultType)
        {
            sets.Add("fault_type = @faultType");
            command.Parameters.AddWithValue("@faultType", (object?)NullIfEmpty(patch.FaultType) ?? DBNull.Value);
        }

        if (patch.HasConclusion)
        {
            sets.Add("conclusion = @conclusion");
            command.Parameters.AddWithValue("@conclusion", (object?)NormalizeDecision(patch.Conclusion) ?? DBNull.Value);
        }

        if (patch.HasInvestigationStatus)
        {
            sets.Add("investigation_status = @status");
            command.Parameters.AddWithValue("@status", NormalizeStatus(patch.InvestigationStatus));
        }

        if (patch.HasServiceAccountId)
        {
            sets.Add("service_account_id = @serviceAccountId");
            command.Parameters.AddWithValue("@serviceAccountId", (object?)NullIfEmpty(patch.ServiceAccountId) ?? DBNull.Value);
        }

        if (patch.HasTerminalCode)
        {
            sets.Add("terminal_code = @terminal");
            command.Parameters.AddWithValue("@terminal", (object?)NullIfEmpty(patch.TerminalCode) ?? DBNull.Value);
        }

        if (patch.HasStationName)
        {
            sets.Add("station_name = @station");
            command.Parameters.AddWithValue("@station", (object?)NullIfEmpty(patch.StationName) ?? DBNull.Value);
        }

        if (patch.HasTransactionId)
        {
            sets.Add("transaction_id = @transactionId");
            command.Parameters.AddWithValue("@transactionId", (object?)NullIfEmpty(patch.TransactionId) ?? DBNull.Value);
        }

        if (patch.HasTransactionDate)
        {
            sets.Add("transaction_date = @transactionDate");
            command.Parameters.AddWithValue("@transactionDate", (object?)patch.TransactionDate ?? DBNull.Value);
        }

        if (patch.HasAmount)
        {
            sets.Add("amount = @amount");
            command.Parameters.AddWithValue("@amount", (object?)patch.Amount ?? DBNull.Value);
        }

        if (patch.HasResultCode)
        {
            sets.Add("result_code = @resultCode");
            command.Parameters.AddWithValue("@resultCode", (object?)ResultCode(patch.ResultCode) ?? DBNull.Value);
        }

        if (patch.HasDecision)
        {
            sets.Add("decision = @decision");
            sets.Add("conclusion = @lineConclusion");
            var decision = NormalizeDecision(patch.Decision);
            command.Parameters.AddWithValue("@decision", (object?)decision ?? DBNull.Value);
            command.Parameters.AddWithValue("@lineConclusion", (object?)decision ?? DBNull.Value);
        }

        if (sets.Count == 0)
        {
            return;
        }

        command.CommandText = $"UPDATE desk_case_line_{scope} SET {string.Join(", ", sets)} WHERE id = @id;";
        command.Parameters.AddWithValue("@id", id.ToString());
        var updated = await command.ExecuteNonQueryAsync(cancellationToken);
        if (updated > 0)
        {
            await RefreshCaseCountsAsync(connection, scope, id, cancellationToken);
        }
        if (updated > 0 && patch.LogsDownloaded == true)
        {
            await using var mark = new MySqlCommand(
                $"""
                UPDATE desk_case_{scope} c
                SET logs_downloaded = 1, investigation_status = IF(c.investigation_status = 'open', 'logs', c.investigation_status)
                WHERE c.id = (SELECT case_id FROM desk_case_line_{scope} WHERE id = @id);
                """, connection);
            mark.Parameters.AddWithValue("@id", id.ToString());
            await mark.ExecuteNonQueryAsync(cancellationToken);
        }
    }

    public async Task DeleteCaseAsync(Guid id, string? operatorName, string? network, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(operatorName, network);
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand($"DELETE FROM desk_case_{scope} WHERE id = @id;", connection);
        command.Parameters.AddWithValue("@id", id.ToString());
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task DeleteLinesAsync(DeskLineDelete request, CancellationToken cancellationToken = default)
    {
        var ids = (request.Ids ?? []).Where(id => id != Guid.Empty).Distinct().ToList();
        if (ids.Count == 0)
        {
            throw new InvalidOperationException("Δεν επιλέχθηκε γραμμή.");
        }

        var scope = DeskScope.TableKey(request.Operator, request.Network);
        await using var connection = await OpenAsync(cancellationToken);
        var caseIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var id in ids)
        {
            await using var lookup = new MySqlCommand($"SELECT case_id FROM desk_case_line_{scope} WHERE id = @id;", connection);
            lookup.Parameters.AddWithValue("@id", id.ToString());
            var caseId = Convert.ToString(await lookup.ExecuteScalarAsync(cancellationToken));
            if (!string.IsNullOrWhiteSpace(caseId))
            {
                caseIds.Add(caseId);
            }

            await using var delete = new MySqlCommand($"DELETE FROM desk_case_line_{scope} WHERE id = @id;", connection);
            delete.Parameters.AddWithValue("@id", id.ToString());
            await delete.ExecuteNonQueryAsync(cancellationToken);
        }

        foreach (var caseId in caseIds)
        {
            await using var remaining = new MySqlCommand($"SELECT COUNT(*) FROM desk_case_line_{scope} WHERE case_id = @id;", connection);
            remaining.Parameters.AddWithValue("@id", caseId);
            var count = Convert.ToInt32(await remaining.ExecuteScalarAsync(cancellationToken));
            if (count == 0)
            {
                await using var drop = new MySqlCommand($"DELETE FROM desk_case_{scope} WHERE id = @id;", connection);
                drop.Parameters.AddWithValue("@id", caseId);
                await drop.ExecuteNonQueryAsync(cancellationToken);
            }
            else
            {
                await RefreshCaseCountsAsync(connection, scope, caseId, cancellationToken);
            }
        }
    }

    private static async Task RefreshCaseCountsAsync(MySqlConnection connection, string scope, Guid lineId, CancellationToken cancellationToken)
    {
        await using var lookup = new MySqlCommand($"SELECT case_id FROM desk_case_line_{scope} WHERE id = @id;", connection);
        lookup.Parameters.AddWithValue("@id", lineId.ToString());
        var caseId = Convert.ToString(await lookup.ExecuteScalarAsync(cancellationToken));
        if (string.IsNullOrWhiteSpace(caseId))
        {
            return;
        }

        await RefreshCaseCountsAsync(connection, scope, caseId, cancellationToken);
    }

    private static async Task RefreshCaseCountsAsync(MySqlConnection connection, string scope, string caseId, CancellationToken cancellationToken)
    {
        await using var count = new MySqlCommand(
            $"""
            SELECT
                COALESCE(SUM(CASE WHEN result_code = '02' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN result_code = '03' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN decision = 'YES' THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN decision = 'NO' THEN 1 ELSE 0 END), 0)
            FROM desk_case_line_{scope}
            WHERE case_id = @id;
            """, connection);
        count.Parameters.AddWithValue("@id", caseId);
        await using var reader = await count.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return;
        }

        var code02 = Convert.ToInt32(reader.GetValue(0));
        var code03 = Convert.ToInt32(reader.GetValue(1));
        var yes = Convert.ToInt32(reader.GetValue(2));
        var no = Convert.ToInt32(reader.GetValue(3));
        await reader.DisposeAsync();
        await using var update = new MySqlCommand(
            $"""
            UPDATE desk_case_{scope}
            SET code_02_count = @code02, code_03_count = @code03, yes_count = @yes, no_count = @no
            WHERE id = @id;
            """, connection);
        update.Parameters.AddWithValue("@code02", code02);
        update.Parameters.AddWithValue("@code03", code03);
        update.Parameters.AddWithValue("@yes", yes);
        update.Parameters.AddWithValue("@no", no);
        update.Parameters.AddWithValue("@id", caseId);
        await update.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DeskIpRow>> ListIpsAsync(string? operatorName, string? network, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(operatorName, network);
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"SELECT service_account_id, ip_address, mobility, source, bus_no, terminal_code, station_name, updated_at FROM desk_ip_{scope} ORDER BY service_account_id;",
            connection);
        var results = new List<DeskIpRow>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(new DeskIpRow
            {
                ServiceAccountId = reader.GetString("service_account_id"),
                IpAddress = reader.GetString("ip_address"),
                Mobility = reader.GetString("mobility"),
                Source = reader.GetString("source"),
                BusNo = reader.IsDBNull(reader.GetOrdinal("bus_no")) ? null : reader.GetString("bus_no"),
                TerminalCode = reader.IsDBNull(reader.GetOrdinal("terminal_code")) ? null : reader.GetString("terminal_code"),
                StationName = reader.IsDBNull(reader.GetOrdinal("station_name")) ? null : reader.GetString("station_name"),
                UpdatedAt = reader.GetDateTime("updated_at"),
                Operator = operatorName ?? "OSETH",
                Network = network
            });
        }

        return results;
    }

    public async Task UpsertIpAsync(DeskIpRow row, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(row.Operator, row.Network);
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"""
            INSERT INTO desk_ip_{scope} (
                service_account_id, ip_address, mobility, source, bus_no, terminal_code, station_name, updated_at)
            VALUES (@id, @ip, @mobility, @source, @bus, @terminal, @station, @updated)
            ON DUPLICATE KEY UPDATE
                ip_address = VALUES(ip_address),
                mobility = VALUES(mobility),
                source = VALUES(source),
                bus_no = VALUES(bus_no),
                terminal_code = VALUES(terminal_code),
                station_name = VALUES(station_name),
                updated_at = VALUES(updated_at);
            """, connection);
        command.Parameters.AddWithValue("@id", row.ServiceAccountId.Trim());
        command.Parameters.AddWithValue("@ip", row.IpAddress.Trim());
        command.Parameters.AddWithValue("@mobility", string.IsNullOrWhiteSpace(row.Mobility) ? "Unknown" : row.Mobility);
        command.Parameters.AddWithValue("@source", string.IsNullOrWhiteSpace(row.Source) ? "manual" : row.Source);
        command.Parameters.AddWithValue("@bus", (object?)NullIfEmpty(row.BusNo) ?? DBNull.Value);
        command.Parameters.AddWithValue("@terminal", (object?)NullIfEmpty(row.TerminalCode) ?? DBNull.Value);
        command.Parameters.AddWithValue("@station", (object?)NullIfEmpty(row.StationName) ?? DBNull.Value);
        command.Parameters.AddWithValue("@updated", DateTime.UtcNow);
        await command.ExecuteNonQueryAsync(cancellationToken);

        await using var place = new MySqlCommand(
            $"""
            UPDATE desk_case_line_{scope}
            SET terminal_code = @terminal, station_name = @station
            WHERE service_account_id = @id;
            """, connection);
        place.Parameters.AddWithValue("@id", row.ServiceAccountId.Trim());
        place.Parameters.AddWithValue("@terminal", (object?)NullIfEmpty(row.TerminalCode) ?? DBNull.Value);
        place.Parameters.AddWithValue("@station", (object?)NullIfEmpty(row.StationName) ?? DBNull.Value);
        await place.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DeskErrorEntry>> ListErrorsAsync(string? operatorName, string? network, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(operatorName, network);
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"""
            SELECT id, service_account_id, error_kind, note, occurred_on, created_at
            FROM desk_error_entry_{scope}
            ORDER BY occurred_on DESC, created_at DESC;
            """, connection);
        var results = new List<DeskErrorEntry>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(ReadError(reader, operatorName, network));
        }

        return results;
    }

    public async Task<DeskErrorEntry> AddErrorAsync(DeskErrorEntry entry, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(entry.Operator, entry.Network);
        var kind = DeskTables.ErrorKinds.FirstOrDefault(item => string.Equals(item.Code, entry.ErrorKind, StringComparison.OrdinalIgnoreCase));
        if (kind.Code is null)
        {
            throw new InvalidOperationException("Διάλεξε τύπο σφάλματος.");
        }

        if (entry.OccurredOn == default)
        {
            throw new InvalidOperationException("Χρειάζεται ημερομηνία.");
        }

        entry.Id = entry.Id == Guid.Empty ? Guid.NewGuid() : entry.Id;
        entry.ServiceAccountId = entry.ServiceAccountId.Trim();
        entry.ErrorKind = kind.Code;
        entry.CreatedAt = DateTime.UtcNow;
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"""
            INSERT INTO desk_error_entry_{scope} (
                id, service_account_id, error_kind, note, occurred_on, created_at)
            VALUES (
                @id, @device, @kind, @note, @occurred, @created);
            """, connection);
        command.Parameters.AddWithValue("@id", entry.Id.ToString());
        command.Parameters.AddWithValue("@device", entry.ServiceAccountId);
        command.Parameters.AddWithValue("@kind", entry.ErrorKind);
        command.Parameters.AddWithValue("@note", (object?)NullIfEmpty(entry.Note) ?? DBNull.Value);
        command.Parameters.AddWithValue("@occurred", entry.OccurredOn.ToDateTime(TimeOnly.MinValue));
        command.Parameters.AddWithValue("@created", entry.CreatedAt);
        await command.ExecuteNonQueryAsync(cancellationToken);
        return entry;
    }

    public async Task<IReadOnlyList<DeskDeviceProgress>> ListProgressAsync(string? operatorName, string? network, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(operatorName, network);
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"""
            SELECT service_account_id, ip_matched, logs_downloaded, error_reported, findings_ready,
                   error_kind, error_note, updated_at
            FROM desk_device_progress_{scope}
            ORDER BY service_account_id;
            """, connection);
        var results = new List<DeskDeviceProgress>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(ReadProgress(reader, operatorName, network));
        }

        return results;
    }

    public async Task UpsertProgressAsync(DeskDeviceProgress row, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(row.Operator, row.Network);
        row.ServiceAccountId = row.ServiceAccountId.Trim();
        if (row.ServiceAccountId.Length == 0)
        {
            throw new InvalidOperationException("Χρειάζεται CTVM.");
        }

        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"""
            INSERT INTO desk_device_progress_{scope} (
                service_account_id, ip_matched, logs_downloaded, error_reported, findings_ready,
                error_kind, error_note, updated_at)
            VALUES (@id, @ip, @logs, @error, @findings, @kind, @note, @updated)
            ON DUPLICATE KEY UPDATE
                ip_matched = GREATEST(ip_matched, VALUES(ip_matched)),
                logs_downloaded = GREATEST(logs_downloaded, VALUES(logs_downloaded)),
                error_reported = GREATEST(error_reported, VALUES(error_reported)),
                findings_ready = GREATEST(findings_ready, VALUES(findings_ready)),
                error_kind = COALESCE(VALUES(error_kind), error_kind),
                error_note = COALESCE(VALUES(error_note), error_note),
                updated_at = VALUES(updated_at);
            """, connection);
        command.Parameters.AddWithValue("@id", row.ServiceAccountId);
        command.Parameters.AddWithValue("@ip", row.IpMatched ? 1 : 0);
        command.Parameters.AddWithValue("@logs", row.LogsDownloaded ? 1 : 0);
        command.Parameters.AddWithValue("@error", row.ErrorReported ? 1 : 0);
        command.Parameters.AddWithValue("@findings", row.FindingsReady ? 1 : 0);
        command.Parameters.AddWithValue("@kind", (object?)NullIfEmpty(row.ErrorKind) ?? DBNull.Value);
        command.Parameters.AddWithValue("@note", (object?)NullIfEmpty(row.ErrorNote) ?? DBNull.Value);
        command.Parameters.AddWithValue("@updated", DateTime.UtcNow);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DeskTransactionLog>> ListTransactionLogsAsync(string? operatorName, string? network, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(operatorName, network);
        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"""
            SELECT service_account_id, transaction_key, transaction_id, clock_time, log_file_name,
                   line_start, line_end, line_count, body, flow_json, updated_at
            FROM desk_transaction_log_{scope}
            ORDER BY service_account_id, transaction_key;
            """, connection);
        var results = new List<DeskTransactionLog>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
        {
            results.Add(ReadTransactionLog(reader, operatorName, network));
        }

        return results;
    }

    public async Task UpsertTransactionLogAsync(DeskTransactionLog row, CancellationToken cancellationToken = default)
    {
        var scope = DeskScope.TableKey(row.Operator, row.Network);
        row.ServiceAccountId = row.ServiceAccountId.Trim();
        row.TransactionKey = row.TransactionKey.Trim();
        row.Body = row.Body ?? "";
        if (row.ServiceAccountId.Length == 0 || row.TransactionKey.Length == 0 || row.Body.Length == 0)
        {
            throw new InvalidOperationException("Χρειάζονται η συσκευή και η συναλλαγή.");
        }

        if (row.TransactionKey.Length > 128)
        {
            row.TransactionKey = row.TransactionKey[..128];
        }

        if (row.Body.Length > 1_500_000)
        {
            throw new InvalidOperationException("Η συναλλαγή είναι μεγαλύτερη από το όριο αποθήκευσης.");
        }

        await using var connection = await OpenAsync(cancellationToken);
        await using var command = new MySqlCommand(
            $"""
            INSERT INTO desk_transaction_log_{scope} (
                service_account_id, transaction_key, transaction_id, clock_time, log_file_name,
                line_start, line_end, line_count, body, flow_json, updated_at)
            VALUES (
                @device, @key, @tx, @clock, @file, @start, @end, @count, @body, @flow, @updated)
            ON DUPLICATE KEY UPDATE
                transaction_id = VALUES(transaction_id),
                clock_time = VALUES(clock_time),
                log_file_name = VALUES(log_file_name),
                line_start = VALUES(line_start),
                line_end = VALUES(line_end),
                line_count = VALUES(line_count),
                body = VALUES(body),
                flow_json = VALUES(flow_json),
                updated_at = VALUES(updated_at);
            """, connection);
        command.Parameters.AddWithValue("@device", row.ServiceAccountId);
        command.Parameters.AddWithValue("@key", row.TransactionKey);
        command.Parameters.AddWithValue("@tx", (object?)NullIfEmpty(row.TransactionId) ?? DBNull.Value);
        command.Parameters.AddWithValue("@clock", (object?)NullIfEmpty(row.ClockTime) ?? DBNull.Value);
        command.Parameters.AddWithValue("@file", (object?)NullIfEmpty(row.LogFileName) ?? DBNull.Value);
        command.Parameters.AddWithValue("@start", (object?)row.LineStart ?? DBNull.Value);
        command.Parameters.AddWithValue("@end", (object?)row.LineEnd ?? DBNull.Value);
        command.Parameters.AddWithValue("@count", row.LineCount);
        command.Parameters.Add("@body", MySqlDbType.MediumText).Value = row.Body;
        command.Parameters.AddWithValue("@flow", (object?)NullIfEmpty(row.FlowJson) ?? DBNull.Value);
        command.Parameters.AddWithValue("@updated", DateTime.UtcNow);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private async Task<MySqlConnection> OpenAsync(CancellationToken cancellationToken)
    {
        var settings = _connections.Load() ?? throw new InvalidOperationException("Δεν υπάρχει ενεργή σύνδεση MySQL.");
        var builder = new MySqlConnectionStringBuilder
        {
            Server = settings.Host,
            Port = (uint)settings.Port,
            UserID = settings.User,
            Password = settings.Password,
            Database = settings.Database,
            ConnectionTimeout = 5
        };
        var connection = new MySqlConnection(builder.ConnectionString);
        try
        {
            await connection.OpenAsync(cancellationToken);
        }
        catch (MySqlException)
        {
            await connection.DisposeAsync();
            throw new InvalidOperationException("Η MySQL δεν είναι συνδεδεμένη.");
        }
        await DeskTables.ApplyAsync(connection, cancellationToken);

        return connection;
    }

    private async Task<DeskCaseSummary?> FindStoredCaseAsync(DeskCaseDraft draft, CancellationToken cancellationToken)
    {
        var scope = DeskScope.TableKey(draft.Operator, draft.Network);
        var device = string.Equals(draft.Origin, "device", StringComparison.OrdinalIgnoreCase);
        if (!device && string.IsNullOrWhiteSpace(draft.FileName))
        {
            return null;
        }

        var serviceAccountId = draft.ServiceAccountId ?? draft.Lines.FirstOrDefault()?.ServiceAccountId;
        if (device && string.IsNullOrWhiteSpace(serviceAccountId))
        {
            return null;
        }

        await using var connection = await OpenAsync(cancellationToken);
        var sql = device
            ? $"""
            SELECT c.id, c.origin, c.file_name, c.file_date, c.imported_at, c.service_account_id, c.fault_type,
                   c.code_02_count, c.code_03_count, c.yes_count, c.no_count, c.logs_downloaded, c.investigation_status, c.conclusion
            FROM desk_case_{scope} c
            INNER JOIN desk_case_line_{scope} l ON l.case_id = c.id
            WHERE l.service_account_id = @id
              AND (
                    (@fileDate IS NULL AND c.file_date IS NULL AND l.transaction_date IS NULL)
                    OR c.file_date = @fileDate
                    OR DATE(l.transaction_date) = @fileDate
                  )
            ORDER BY c.imported_at DESC
            LIMIT 1;
            """
            : $"""
            SELECT id, origin, file_name, file_date, imported_at, service_account_id, fault_type,
                   code_02_count, code_03_count, yes_count, no_count, logs_downloaded, investigation_status, conclusion
            FROM desk_case_{scope}
            WHERE origin = 'excel' AND file_name = @fileName
            ORDER BY imported_at DESC
            LIMIT 1;
            """;
        await using var command = new MySqlCommand(sql, connection);
        if (device)
        {
            command.Parameters.AddWithValue("@id", serviceAccountId);
            command.Parameters.AddWithValue("@fileDate", draft.FileDate.HasValue ? draft.FileDate.Value.ToDateTime(TimeOnly.MinValue) : DBNull.Value);
        }
        else
        {
            command.Parameters.AddWithValue("@fileName", draft.FileName);
        }

        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? ReadCase(reader) : null;
    }

    private static DeskCaseSummary ReadCase(MySqlDataReader reader)
    {
        var dateOrdinal = reader.GetOrdinal("file_date");
        return new DeskCaseSummary
        {
            Id = reader.GetGuid("id"),
            Origin = reader.GetString("origin"),
            FileName = reader.IsDBNull(reader.GetOrdinal("file_name")) ? null : reader.GetString("file_name"),
            FileDate = reader.IsDBNull(dateOrdinal) ? null : DateOnly.FromDateTime(reader.GetDateTime(dateOrdinal)),
            ImportedAt = reader.GetDateTime("imported_at"),
            ServiceAccountId = reader.IsDBNull(reader.GetOrdinal("service_account_id")) ? null : reader.GetString("service_account_id"),
            FaultType = reader.IsDBNull(reader.GetOrdinal("fault_type")) ? null : reader.GetString("fault_type"),
            Code02Count = reader.GetInt32("code_02_count"),
            Code03Count = reader.GetInt32("code_03_count"),
            YesCount = reader.GetInt32("yes_count"),
            NoCount = reader.GetInt32("no_count"),
            LogsDownloaded = reader.GetInt32("logs_downloaded") != 0,
            InvestigationStatus = reader.GetString("investigation_status"),
            Conclusion = reader.IsDBNull(reader.GetOrdinal("conclusion")) ? null : reader.GetString("conclusion")
        };
    }

    private static DeskCaseLine ReadLine(MySqlDataReader reader)
    {
        var dateOrdinal = reader.GetOrdinal("file_date");
        var txOrdinal = reader.GetOrdinal("transaction_date");
        return new DeskCaseLine
        {
            Id = reader.GetGuid(reader.GetOrdinal("id")),
            CaseId = reader.GetGuid(reader.GetOrdinal("case_id")),
            RowNumber = reader.GetInt32("row_number"),
            ServiceAccountId = reader.IsDBNull(reader.GetOrdinal("service_account_id")) ? null : reader.GetString("service_account_id"),
            FaultType = reader.IsDBNull(reader.GetOrdinal("fault_type")) ? null : reader.GetString("fault_type"),
            ResultCode = reader.IsDBNull(reader.GetOrdinal("result_code")) ? null : reader.GetString("result_code"),
            Decision = reader.IsDBNull(reader.GetOrdinal("decision")) ? null : reader.GetString("decision"),
            LogsDownloaded = reader.GetInt32("logs_downloaded") != 0,
            InvestigationStatus = reader.GetString("investigation_status"),
            Conclusion = reader.IsDBNull(reader.GetOrdinal("conclusion")) ? null : reader.GetString("conclusion"),
            TransactionId = reader.IsDBNull(reader.GetOrdinal("transaction_id")) ? null : reader.GetString("transaction_id"),
            Rrn = reader.IsDBNull(reader.GetOrdinal("rrn")) ? null : reader.GetString("rrn"),
            TransactionDate = reader.IsDBNull(txOrdinal) ? null : reader.GetDateTime(txOrdinal),
            Amount = reader.IsDBNull(reader.GetOrdinal("amount")) ? null : reader.GetDecimal("amount"),
            TerminalCode = reader.IsDBNull(reader.GetOrdinal("terminal_code")) ? null : reader.GetString("terminal_code"),
            StationName = reader.IsDBNull(reader.GetOrdinal("station_name")) ? null : reader.GetString("station_name"),
            FileName = reader.IsDBNull(reader.GetOrdinal("file_name")) ? null : reader.GetString("file_name"),
            FileDate = reader.IsDBNull(dateOrdinal) ? null : DateOnly.FromDateTime(reader.GetDateTime(dateOrdinal)),
            Origin = reader.GetString("origin")
        };
    }

    private static DeskErrorEntry ReadError(MySqlDataReader reader, string? operatorName, string? network)
    {
        var occurred = reader.GetDateTime("occurred_on");
        return new DeskErrorEntry
        {
            Id = reader.GetGuid(reader.GetOrdinal("id")),
            ServiceAccountId = reader.GetString("service_account_id"),
            ErrorKind = reader.GetString("error_kind"),
            Note = reader.IsDBNull(reader.GetOrdinal("note")) ? null : reader.GetString("note"),
            OccurredOn = DateOnly.FromDateTime(occurred),
            CreatedAt = reader.GetDateTime("created_at"),
            Operator = operatorName ?? "OSETH",
            Network = network
        };
    }

    private static DeskDeviceProgress ReadProgress(MySqlDataReader reader, string? operatorName, string? network) =>
        new()
        {
            ServiceAccountId = reader.GetString("service_account_id"),
            IpMatched = reader.GetInt32("ip_matched") != 0,
            LogsDownloaded = reader.GetInt32("logs_downloaded") != 0,
            ErrorReported = reader.GetInt32("error_reported") != 0,
            FindingsReady = reader.GetInt32("findings_ready") != 0,
            ErrorKind = reader.IsDBNull(reader.GetOrdinal("error_kind")) ? null : reader.GetString("error_kind"),
            ErrorNote = reader.IsDBNull(reader.GetOrdinal("error_note")) ? null : reader.GetString("error_note"),
            UpdatedAt = reader.GetDateTime("updated_at"),
            Operator = operatorName ?? "OSETH",
            Network = network
        };

    private static DeskTransactionLog ReadTransactionLog(MySqlDataReader reader, string? operatorName, string? network)
    {
        var startOrdinal = reader.GetOrdinal("line_start");
        var endOrdinal = reader.GetOrdinal("line_end");
        return new DeskTransactionLog
        {
            ServiceAccountId = reader.GetString("service_account_id"),
            TransactionKey = reader.GetString("transaction_key"),
            TransactionId = reader.IsDBNull(reader.GetOrdinal("transaction_id")) ? null : reader.GetString("transaction_id"),
            ClockTime = reader.IsDBNull(reader.GetOrdinal("clock_time")) ? null : reader.GetString("clock_time"),
            LogFileName = reader.IsDBNull(reader.GetOrdinal("log_file_name")) ? null : reader.GetString("log_file_name"),
            LineStart = reader.IsDBNull(startOrdinal) ? null : reader.GetInt32(startOrdinal),
            LineEnd = reader.IsDBNull(endOrdinal) ? null : reader.GetInt32(endOrdinal),
            LineCount = reader.GetInt32("line_count"),
            Body = reader.GetString("body"),
            FlowJson = reader.IsDBNull(reader.GetOrdinal("flow_json")) ? null : reader.GetString("flow_json"),
            UpdatedAt = reader.GetDateTime("updated_at"),
            Operator = operatorName ?? "OSETH",
            Network = network
        };
    }

    private static string? ResultCode(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return null;
        }

        var text = raw.Trim();
        return int.TryParse(text, out var number) && number is >= 0 and <= 99
            ? number.ToString("00")
            : text;
    }

    private static string? NormalizeDecision(string? value)
    {
        if (string.Equals(value, "YES", StringComparison.OrdinalIgnoreCase))
        {
            return "YES";
        }

        if (string.Equals(value, "NO", StringComparison.OrdinalIgnoreCase))
        {
            return "NO";
        }

        return null;
    }

    private static string NormalizeStatus(string? value)
    {
        if (string.Equals(value, "logs", StringComparison.OrdinalIgnoreCase))
        {
            return "logs";
        }

        if (string.Equals(value, "concluded", StringComparison.OrdinalIgnoreCase))
        {
            return "concluded";
        }

        return "open";
    }

    private static string? NullIfEmpty(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
