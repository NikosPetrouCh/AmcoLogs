using System.Text.Json;
using System.Text.RegularExpressions;
using AmcoLogs.Core.Device;

namespace AmcoLogs.Infrastructure.Device;

public sealed class FileIpCatalog : IIpCatalog
{
    private readonly Dictionary<string, List<DeviceIpHit>> _byDigits = new(StringComparer.Ordinal);
    private readonly object _gate = new();
    private readonly string _mobilePath;

    public FileIpCatalog(string? dataDirectory = null)
    {
        var roots = new List<string>();
        if (!string.IsNullOrWhiteSpace(dataDirectory))
        {
            roots.Add(dataDirectory);
        }

        roots.Add(Path.Combine(AppContext.BaseDirectory, "data"));
        _mobilePath = Path.Combine(roots[0], "Ips_Mobile.json");

        foreach (var root in roots)
        {
            LoadFile(Path.Combine(root, "Ips_TVM360.json"), "Fixed", "Ips_TVM360");
            LoadFile(Path.Combine(root, "Ips_Mobile.json"), "Mobile", "Ips_Mobile");
            LoadOasa(Path.Combine(root, "Ips_Oasa.json"), "Ips_Oasa");
            LoadOasa(Path.Combine(root, "Ips_Oasa_Metro.json"), "Ips_Oasa_Metro");
            LoadOasa(Path.Combine(root, "Ips_Oasa_Tram.json"), "Ips_Oasa_Tram");
            if (_byDigits.Count > 0)
            {
                break;
            }
        }
    }

    public int Count
    {
        get
        {
            lock (_gate)
            {
                return _byDigits.Values.Sum(list => list.Count);
            }
        }
    }

    public DeviceIpHit? Find(string? serviceAccountId, string? mobility = null)
    {
        var digits = DeviceCode.Digits(serviceAccountId);
        if (string.IsNullOrWhiteSpace(digits))
        {
            return null;
        }

        lock (_gate)
        {
            if (!_byDigits.TryGetValue(digits, out var list) || list.Count == 0)
            {
                return null;
            }

            if (!string.IsNullOrWhiteSpace(mobility))
            {
                return list.FirstOrDefault(item =>
                    string.Equals(item.Mobility, mobility, StringComparison.OrdinalIgnoreCase)) ?? list[0];
            }

            return list[0];
        }
    }

    public IpResolveResult Resolve(IEnumerable<string> serviceAccountIds)
    {
        var hits = new List<DeviceIpHit>();
        var missing = new List<string>();
        foreach (var id in serviceAccountIds.Where(value => !string.IsNullOrWhiteSpace(value)).Distinct(StringComparer.OrdinalIgnoreCase))
        {
            var hit = Find(id);
            if (hit is null)
            {
                missing.Add(id);
                continue;
            }

            hits.Add(hit with { ServiceAccountId = id.Trim() });
        }

        return new IpResolveResult
        {
            CatalogCount = Count,
            MatchedCount = hits.Count,
            Hits = hits,
            Missing = missing
        };
    }

    public IReadOnlyList<DeviceIpHit> All()
    {
        lock (_gate)
        {
            return _byDigits.Values.SelectMany(list => list).ToArray();
        }
    }

    public void RememberMobile(string serviceAccountId, string ipAddress, string? busNo)
    {
        var ctvm = serviceAccountId.Trim();
        var ip = ipAddress.Trim();
        var bus = string.IsNullOrWhiteSpace(busNo) ? null : busNo.Trim();
        var digits = DeviceCode.Digits(ctvm);
        if (digits.Length == 0 || ip.Length == 0)
        {
            return;
        }

        lock (_gate)
        {
            if (!_byDigits.TryGetValue(digits, out var list))
            {
                list = [];
                _byDigits[digits] = list;
            }

            list.RemoveAll(item => string.Equals(item.Source, "Ips_Mobile", StringComparison.OrdinalIgnoreCase));
            list.Add(new DeviceIpHit
            {
                ServiceAccountId = ctvm,
                IpAddress = ip,
                BusNo = bus,
                Mobility = "Mobile",
                Source = "Ips_Mobile"
            });
            WriteMobile(ctvm, ip, bus);
        }
    }

    private void WriteMobile(string ctvm, string ip, string? bus)
    {
        var text = File.Exists(_mobilePath)
            ? Regex.Replace(File.ReadAllText(_mobilePath), @"\}\s*\{", "},{")
            : "[]";
        var rows = JsonSerializer.Deserialize<List<MobileIpRow>>(text, MobileJson) ?? [];

        var row = rows.FirstOrDefault(item =>
            string.Equals(item.Ctvm, ctvm, StringComparison.OrdinalIgnoreCase));
        if (row is null)
        {
            rows.Add(new MobileIpRow { Vehicle = bus, Ctvm = ctvm, Ip = ip });
        }
        else
        {
            row.Ip = ip;
            if (!string.IsNullOrWhiteSpace(bus))
            {
                row.Vehicle = bus;
            }
        }

        Directory.CreateDirectory(Path.GetDirectoryName(_mobilePath)!);
        var temporary = _mobilePath + ".tmp";
        File.WriteAllText(temporary, JsonSerializer.Serialize(rows, MobileJson));
        File.Move(temporary, _mobilePath, overwrite: true);
    }

    private static readonly JsonSerializerOptions MobileJson = new()
    {
        PropertyNameCaseInsensitive = true,
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private sealed class MobileIpRow
    {
        public string? Vehicle { get; set; }
        public string? Ctvm { get; set; }
        public string? Ip { get; set; }
    }

    private void LoadOasa(string path, string source)
    {
        if (!File.Exists(path))
        {
            return;
        }

        var json = Regex.Replace(File.ReadAllText(path), @"\}\s*\{", "},{");
        using var document = JsonDocument.Parse(json);
        lock (_gate)
        {
            if (document.RootElement.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in document.RootElement.EnumerateArray())
                {
                    AddOasa(item, source);
                }
            }
            else if (document.RootElement.ValueKind == JsonValueKind.Object)
            {
                AddOasa(document.RootElement, source);
            }
        }
    }

    private void AddOasa(JsonElement item, string source)
    {
        var ctvm = ReadValue(item, "ctvm", "CTVM", "ctvmNumber", "serviceAccountId", "serviceAccount");
        var ip = ReadValue(item, "ip", "IP", "ipAddress", "routerIp");
        var terminal = ReadValue(item, "terminal", "oasa", "oasaTerminal", "code");
        var station = ReadValue(item, "station", "stationName", "name", "stop");
        if (string.IsNullOrWhiteSpace(ctvm) || string.IsNullOrWhiteSpace(ip))
        {
            return;
        }

        var mobility = DeviceCode.Classify(ctvm).ToString();
        Add(ctvm, ip, null, mobility, source, station, terminal);
    }

    private static string? ReadValue(JsonElement element, params string[] names)
    {
        foreach (var name in names)
        {
            if (!element.TryGetProperty(name, out var value))
            {
                continue;
            }

            if (value.ValueKind == JsonValueKind.String)
            {
                return value.GetString();
            }

            if (value.ValueKind == JsonValueKind.Number)
            {
                return value.GetRawText();
            }
        }

        return null;
    }

    private void LoadFile(string path, string mobility, string source)
    {
        if (!File.Exists(path))
        {
            return;
        }

        var json = File.ReadAllText(path);
        json = Regex.Replace(json, @"\}\s*\{", "},{");
        using var document = JsonDocument.Parse(json);
        lock (_gate)
        {
            if (document.RootElement.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in document.RootElement.EnumerateArray())
                {
                    var ctvm = ReadString(item, "ctvm") ?? ReadString(item, "CTVM");
                    var ip = ReadString(item, "ip") ?? ReadString(item, "IP");
                    var bus = ReadString(item, "vehicle") ?? ReadString(item, "bus");
                    Add(ctvm, ip, bus, mobility, source);
                }
            }
            else if (document.RootElement.ValueKind == JsonValueKind.Object)
            {
                foreach (var property in document.RootElement.EnumerateObject())
                {
                    Add(property.Name, property.Value.GetString(), null, mobility, source);
                }
            }
        }
    }

    private void Add(string? ctvm, string? ip, string? bus, string mobility, string source, string? station = null, string? terminal = null)
    {
        if (string.IsNullOrWhiteSpace(ctvm) || string.IsNullOrWhiteSpace(ip))
        {
            return;
        }

        var digits = DeviceCode.Digits(ctvm);
        if (string.IsNullOrWhiteSpace(digits))
        {
            return;
        }

        var hit = new DeviceIpHit
        {
            ServiceAccountId = ctvm.Trim(),
            IpAddress = ip.Trim(),
            BusNo = string.IsNullOrWhiteSpace(bus) ? null : bus.Trim(),
            Mobility = mobility,
            Source = source,
            Station = string.IsNullOrWhiteSpace(station) ? null : station.Trim(),
            Terminal = string.IsNullOrWhiteSpace(terminal) ? null : terminal.Trim()
        };

        if (!_byDigits.TryGetValue(digits, out var list))
        {
            list = [];
            _byDigits[digits] = list;
        }

        list.Add(hit);
    }

    private static string? ReadString(JsonElement element, string name)
    {
        return element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;
    }
}
