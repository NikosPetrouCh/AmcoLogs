using AmcoLogs.Core.Device;
using AmcoLogs.Core.Persistence;

namespace AmcoLogs.Web;

public static class IpCatalogImporter
{
    public static async Task TryImportAsync(IAmcoLogsStore store, IIpCatalog catalog, CancellationToken cancellationToken)
    {
        try
        {
            var status = await store.GetStatusAsync(cancellationToken);
            if (!status.Connected)
            {
                return;
            }

            var mappings = catalog.All()
                .Select(hit => new DeviceIpMapping
                {
                    ServiceAccountId = hit.ServiceAccountId,
                    IpAddress = hit.IpAddress,
                    BusNo = hit.BusNo,
                    Mobility = hit.Mobility,
                    Source = hit.Source,
                    UpdatedAt = DateTime.UtcNow
                })
                .ToList();
            if (mappings.Count == 0)
            {
                return;
            }

            await store.ImportDeviceIpsAsync(mappings, cancellationToken);
        }
        catch
        {
            // The desk still runs when MySQL is offline. The files stay loaded in memory.
        }
    }
}

public sealed class IpCatalogImportHost : IHostedService
{
    private readonly IAmcoLogsStore _store;
    private readonly IIpCatalog _catalog;

    public IpCatalogImportHost(IAmcoLogsStore store, IIpCatalog catalog)
    {
        _store = store;
        _catalog = catalog;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        _ = IpCatalogImporter.TryImportAsync(_store, _catalog, CancellationToken.None);
        return Task.CompletedTask;
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
