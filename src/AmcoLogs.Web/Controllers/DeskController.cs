using AmcoLogs.Core.Device;
using AmcoLogs.Core.Persistence;
using AmcoLogs.Infrastructure.Persistence;
using Microsoft.AspNetCore.Mvc;

namespace AmcoLogs.Web.Controllers;

[ApiController]
[Route("api/desk")]
public sealed class DeskController : ControllerBase
{
    private readonly MySqlDeskArchive _archive;
    private readonly IIpCatalog _catalog;

    public DeskController(MySqlDeskArchive archive, IIpCatalog catalog)
    {
        _archive = archive;
        _catalog = catalog;
    }

    [HttpGet("cases")]
    public Task<IActionResult> Cases([FromQuery] string? @operator, [FromQuery] string? network, CancellationToken cancellationToken) =>
        Run(() => _archive.ListCasesAsync(@operator, network, cancellationToken));

    [HttpGet("lines")]
    public Task<IActionResult> Lines([FromQuery] string? @operator, [FromQuery] string? network, [FromQuery] Guid? caseId, CancellationToken cancellationToken) =>
        Run(() => _archive.ListLinesAsync(@operator, network, caseId, cancellationToken));

    [HttpPost("cases")]
    public Task<IActionResult> SaveCase([FromBody] DeskCaseDraft draft, CancellationToken cancellationToken) =>
        Run(() => _archive.SaveCaseAsync(draft, cancellationToken));

    [HttpPatch("cases/{id:guid}")]
    public Task<IActionResult> PatchCase(Guid id, [FromBody] DeskCasePatch patch, CancellationToken cancellationToken) =>
        Run(async () =>
        {
            await _archive.PatchCaseAsync(id, patch, cancellationToken);
            return new { ok = true };
        });

    [HttpPatch("lines/{id:guid}")]
    public Task<IActionResult> PatchLine(Guid id, [FromBody] DeskLinePatch patch, CancellationToken cancellationToken) =>
        Run(async () =>
        {
            await _archive.PatchLineAsync(id, patch, cancellationToken);
            return new { ok = true };
        });

    [HttpDelete("cases/{id:guid}")]
    public Task<IActionResult> DeleteCase(Guid id, [FromQuery] string? @operator, [FromQuery] string? network, CancellationToken cancellationToken) =>
        Run(async () =>
        {
            await _archive.DeleteCaseAsync(id, @operator, network, cancellationToken);
            return new { ok = true };
        });

    [HttpPost("lines/delete")]
    public Task<IActionResult> DeleteLines([FromBody] DeskLineDelete request, CancellationToken cancellationToken) =>
        Run(async () =>
        {
            await _archive.DeleteLinesAsync(request, cancellationToken);
            return new { ok = true };
        });

    [HttpGet("ips")]
    public Task<IActionResult> Ips([FromQuery] string? @operator, [FromQuery] string? network, CancellationToken cancellationToken) =>
        Run(() => _archive.ListIpsAsync(@operator, network, cancellationToken));

    [HttpPost("ips")]
    public Task<IActionResult> SaveIp([FromBody] DeskIpRow row, CancellationToken cancellationToken) =>
        Run(async () =>
        {
            if (string.IsNullOrWhiteSpace(row.ServiceAccountId) || string.IsNullOrWhiteSpace(row.IpAddress))
            {
                throw new InvalidOperationException("Χρειάζονται CTVM και IP.");
            }

            await _archive.UpsertIpAsync(row, cancellationToken);
            if (string.Equals(row.Operator, "OSETH", StringComparison.OrdinalIgnoreCase)
                && DeviceCode.Classify(row.ServiceAccountId) == DeviceMobility.Mobile)
            {
                _catalog.RememberMobile(row.ServiceAccountId, row.IpAddress, row.BusNo);
            }

            return new { ok = true };
        });

    [HttpGet("progress")]
    public Task<IActionResult> Progress([FromQuery] string? @operator, [FromQuery] string? network, CancellationToken cancellationToken) =>
        Run(() => _archive.ListProgressAsync(@operator, network, cancellationToken));

    [HttpPut("progress")]
    public Task<IActionResult> SaveProgress([FromBody] DeskDeviceProgress row, CancellationToken cancellationToken) =>
        Run(async () =>
        {
            await _archive.UpsertProgressAsync(row, cancellationToken);
            return new { ok = true };
        });

    [HttpGet("transaction-logs")]
    public Task<IActionResult> TransactionLogs([FromQuery] string? @operator, [FromQuery] string? network, CancellationToken cancellationToken) =>
        Run(() => _archive.ListTransactionLogsAsync(@operator, network, cancellationToken));

    [HttpPost("transaction-logs")]
    public Task<IActionResult> SaveTransactionLog([FromBody] DeskTransactionLog row, CancellationToken cancellationToken) =>
        Run(async () =>
        {
            await _archive.UpsertTransactionLogAsync(row, cancellationToken);
            return new { ok = true };
        });

    [HttpGet("errors")]
    public Task<IActionResult> Errors([FromQuery] string? @operator, [FromQuery] string? network, CancellationToken cancellationToken) =>
        Run(() => _archive.ListErrorsAsync(@operator, network, cancellationToken));

    [HttpPost("errors")]
    public Task<IActionResult> SaveError([FromBody] DeskErrorEntry entry, CancellationToken cancellationToken) =>
        Run(async () =>
        {
            if (string.IsNullOrWhiteSpace(entry.ServiceAccountId))
            {
                throw new InvalidOperationException("Χρειάζεται CTVM.");
            }

            return await _archive.AddErrorAsync(entry, cancellationToken);
        });

    private async Task<IActionResult> Run<T>(Func<Task<T>> action)
    {
        try
        {
            return Ok(await action());
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new { message = exception.Message });
        }
    }
}
