using System.Globalization;
using System.Text.RegularExpressions;
using AmcoLogs.Core.Logs;

namespace AmcoLogs.Infrastructure.Logs;

public sealed class NlogSliceReader
{
    private const int MaxBodyLines = 800;
    private const int MaxWholeLines = 4000;
    private static readonly Regex LinePattern = new(
        @"^(?<time>\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d+)\|",
        RegexOptions.Compiled);
    private static readonly Regex TransactionIdPattern = new(
        @"Creating new transaction with id:\s*([0-9a-fA-F-]{36})",
        RegexOptions.Compiled | RegexOptions.IgnoreCase);
    private static readonly Regex ExtraTransactionIdPattern = new(
        @"[""']TransactionId[""']\s*:\s*[""']([0-9a-fA-F-]{36})[""']",
        RegexOptions.Compiled | RegexOptions.IgnoreCase);

    private static readonly Regex NumericTransactionIdPattern = new(
    @"\b(?:TxnId|TransactionId)\b[""']?\s*(?:[:=]\s*)?[""']?(\d+)[""']?",
    RegexOptions.Compiled | RegexOptions.IgnoreCase);

    public LogSliceResult Read(string path, string transactionId, DateTime? excelTime)
    {
        var wanted = transactionId.Trim();
        var files = NlogFile.Enumerate(path);
        if (files.Count == 0)
        {
            return Missing("Δεν υπάρχει αρχείο log.");
        }

        var day = excelTime?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        var ordered = files
            .OrderByDescending(file => string.Equals(NlogFile.DayFromName(file), day, StringComparison.Ordinal))
            .ToArray();

        Candidate? best = null;
        foreach (var file in ordered)
        {
            if (day is not null
                && best is not null
                && string.Equals(NlogFile.DayFromName(file), day, StringComparison.Ordinal) == false
                && string.Equals(NlogFile.DayFromName(ordered[0]), day, StringComparison.Ordinal))
            {
                break;
            }

            using var stream = NlogFile.OpenRead(file);
            var hit = Scan(stream, wanted, excelTime, file);
            if (hit is null)
            {
                continue;
            }

            if (best is null || hit.Value.Seconds < best.Value.Seconds)
            {
                best = hit;
            }
        }

        return best?.Result ?? Missing("Δε βρέθηκε η συναλλαγή.");
    }

    public LogSliceResult ReadByClock(
        string path,
        TimeOnly clock,
        DateTime? day,
        string? transactionId = null)
    {
        var files = PreferPlainLogs(NlogFile.Enumerate(path));
        if (files.Count == 0)
        {
            return Missing("Δεν υπάρχει αρχείο log.");
        }

        var wantedDay = day?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        Candidate? best = null;
        foreach (var file in files)
        {
            var fileDay = NlogFile.DayFromName(file);
            if (wantedDay is not null && fileDay is not null && !string.Equals(fileDay, wantedDay, StringComparison.Ordinal))
            {
                continue;
            }

            using var stream = NlogFile.OpenRead(file);
            var hit = ScanClock(stream, clock, transactionId, file);
            if (hit is null)
            {
                continue;
            }

            if (best is null || hit.Value.Seconds < best.Value.Seconds)
            {
                best = hit;
            }
        }

        return best?.Result ?? Missing("Δεν υπάρχει Selecting product γύρω από αυτή την ώρα.");
    }

    public LogSliceResult ReadMatch(string path, string? transactionId, string? rrn, TimeOnly? clock, DateTime? day)
    {
        var files = FilesFor(path);
        if (files.Count == 0)
        {
            return Missing("Δεν υπάρχει αρχείο log.");
        }

        var wantedDay = day?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        Match? best = null;
        foreach (var file in files)
        {
            var fileDay = NlogFile.DayFromName(file);
            if (wantedDay is not null && fileDay is not null && !string.Equals(fileDay, wantedDay, StringComparison.Ordinal))
            {
                continue;
            }

            using var stream = NlogFile.OpenRead(file);
            var hit = ScanMatch(stream, transactionId, rrn, clock, file);
            if (hit is null)
            {
                continue;
            }

            if (best is null || Better(hit.Value, best.Value))
            {
                best = hit;
            }
        }

        return best?.Result ?? Missing("Δε βρέθηκε η συναλλαγή ανάμεσα στα Selecting product.");
    }

    private static IReadOnlyList<string> FilesFor(string path)
    {
        if (Directory.Exists(path))
        {
            return PreferPlainLogs(NlogFile.Enumerate(path));
        }

        var directory = Path.GetDirectoryName(path);
        if (!string.IsNullOrEmpty(directory))
        {
            var logs = PreferPlainLogs(NlogFile.Enumerate(directory));
            if (logs.Count > 0)
            {
                return logs;
            }
        }

        return File.Exists(path) ? [path] : [];
    }

    public LogSliceResult ReadWhole(string path)
    {
        var files = PreferPlainLogs(NlogFile.Enumerate(path));
        if (files.Count == 0)
        {
            return Missing("Δεν υπάρχει αρχείο log.");
        }

        var lines = new List<LogSliceLine>();
        string? firstName = null;
        var truncated = false;
        foreach (var file in files)
        {
            firstName ??= Path.GetFileName(file);
            using var stream = NlogFile.OpenRead(file);
            using var reader = new StreamReader(stream);
            var lineNumber = 0;
            string? raw;
            while ((raw = reader.ReadLine()) is not null)
            {
                lineNumber++;
                if (lines.Count >= MaxWholeLines)
                {
                    truncated = true;
                    break;
                }

                lines.Add(new LogSliceLine
                {
                    LineNumber = lineNumber,
                    Text = raw,
                    Role = lines.Count == 0 ? "start" : "between"
                });
            }

            if (truncated)
            {
                break;
            }
        }

        if (lines.Count > 0)
        {
            lines[^1] = new LogSliceLine
            {
                LineNumber = lines[^1].LineNumber,
                Text = lines[^1].Text,
                Role = "end"
            };
        }

        return new LogSliceResult
        {
            Found = lines.Count > 0,
            Message = truncated
                ? "Ολόκληρο το αρχείο, κομμένο στις 4000 γραμμές."
                : "Ολόκληρο το αρχείο.",
            LogFileName = firstName,
            LineStart = lines.Count == 0 ? 0 : lines[0].LineNumber,
            LineEnd = lines.Count == 0 ? 0 : lines[^1].LineNumber,
            Lines = lines
        };
    }

    private static Candidate? Scan(Stream log, string wanted, DateTime? excelTime, string file)
    {
        Candidate? best = null;
        Window? open = null;
        using var reader = new StreamReader(log);
        var lineNumber = 0;
        string? raw;
        while ((raw = reader.ReadLine()) is not null)
        {
            lineNumber++;
            if (!IsSelectingProduct(raw))
            {
                open?.Add(lineNumber, raw);
                continue;
            }

            if (open is not null)
            {
                best = Consider(open, wanted, excelTime, file, raw, lineNumber, best);
            }

            open = Window.Start(lineNumber, raw);
        }

        if (open is not null)
        {
            best = Consider(open, wanted, excelTime, file, null, 0, best);
        }

        return best;
    }


    private static Candidate? ScanClock(
        Stream log,
        TimeOnly clock,
        string? transactionId,
        string file)
    {
        Candidate? best = null;
        Window? open = null;

        using var reader = new StreamReader(log);

        var lineNumber = 0;
        string? raw;

        while ((raw = reader.ReadLine()) is not null)
        {
            lineNumber++;

            if (!IsSelectingProduct(raw))
            {
                open?.Add(lineNumber, raw);
                continue;
            }

            if (open is not null)
            {
                best = ConsiderClock(
                    open,
                    clock,
                    transactionId,
                    file,
                    raw,
                    lineNumber,
                    best);
            }

            open = Window.Start(lineNumber, raw);
        }

        if (open is not null)
        {
            best = ConsiderClock(
                open,
                clock,
                transactionId,
                file,
                null,
                0,
                best);
        }

        return best;
    }

    private static Candidate? ConsiderClock(
        Window open,
        TimeOnly clock,
        string? transactionId,
        string file,
        string? nextSelecting,
        int nextLine,
        Candidate? best)
    {
        if (open.StartTime is null)
        {
            return best;
        }

        var minuteStart = open.StartTime.Value.Date + clock.ToTimeSpan();
        var minuteEnd = minuteStart.AddMinutes(1);
        if (open.StartTime.Value >= minuteEnd)
        {
            return best;
        }

        var nextTime = nextSelecting is null
            ? (DateTime?)null
            : TimeOf(nextSelecting);

        if (nextTime is not null && nextTime.Value <= minuteStart)
        {
            return best;
        }

        var lines = new List<LogSliceLine>
    {
        new()
        {
            LineNumber = open.LineStart,
            Text = open.StartText,
            Role = "start"
        }
    };

        lines.AddRange(open.Body.Select(line => new LogSliceLine
        {
            LineNumber = line.Number,
            Text = line.Text,
            Role = "between"
        }));

        if (nextSelecting is not null)
        {
            lines.Add(new LogSliceLine
            {
                LineNumber = nextLine,
                Text = nextSelecting,
                Role = "end"
            });
        }

        var distance = Math.Abs((open.StartTime.Value - minuteStart).TotalSeconds);
        if (!string.IsNullOrWhiteSpace(transactionId) && open.Contains(transactionId))
        {
            distance = Math.Max(0, distance - 0.001);
        }

        var result = new LogSliceResult
        {
            Found = true,
            Message = SliceMessage(nextSelecting is not null, open.Truncated),
            LogFileName = Path.GetFileName(file),
            LineStart = open.LineStart,
            LineEnd = nextSelecting is null ? open.LastLine : nextLine,
            Lines = lines
        };

        if (best is null || distance < best.Value.Seconds)
        {
            return new Candidate(distance, result);
        }

        return best;
    }

    private static Match? ScanMatch(Stream log, string? transactionId, string? rrn, TimeOnly? clock, string file)
    {
        Match? best = null;
        Window? open = null;
        using var reader = new StreamReader(log);
        var lineNumber = 0;
        string? raw;
        while ((raw = reader.ReadLine()) is not null)
        {
            lineNumber++;
            if (!IsSelectingProduct(raw))
            {
                open?.Add(lineNumber, raw);
                continue;
            }

            if (open is not null)
            {
                best = ConsiderMatch(open, transactionId, rrn, clock, file, raw, lineNumber, best);
            }

            open = Window.Start(lineNumber, raw);
        }

        if (open is not null)
        {
            best = ConsiderMatch(open, transactionId, rrn, clock, file, null, 0, best);
        }

        return best;
    }

    private static Match? ConsiderMatch(
        Window open,
        string? transactionId,
        string? rrn,
        TimeOnly? clock,
        string file,
        string? nextSelecting,
        int nextLine,
        Match? best)
    {
        var transactionIdCount = open.CountToken(transactionId);
        var rrnCount = open.CountToken(rrn);
        var identityHits = transactionIdCount + rrnCount;
        var clockDistance = ClockDistance(open, nextSelecting, clock);
        var clockHit = clockDistance is not null;
        if (identityHits == 0 && !clockHit)
        {
            return best;
        }

        var lines = new List<LogSliceLine>
        {
            new() { LineNumber = open.LineStart, Text = open.StartText, Role = "start" }
        };
        lines.AddRange(open.Body.Select(line => new LogSliceLine
        {
            LineNumber = line.Number,
            Text = line.Text,
            Role = "between"
        }));
        if (nextSelecting is not null)
        {
            lines.Add(new LogSliceLine
            {
                LineNumber = nextLine,
                Text = nextSelecting,
                Role = "end"
            });
        }

        var result = new LogSliceResult
        {
            Found = true,
            Message = MatchMessage(transactionIdCount, rrnCount, clockHit, nextSelecting is not null, open.Truncated),
            LogFileName = Path.GetFileName(file),
            LineStart = open.LineStart,
            LineEnd = nextSelecting is null ? open.LastLine : nextLine,
            Lines = lines,
            TransactionIdCount = transactionIdCount,
            RrnCount = rrnCount
        };
        var match = new Match(identityHits, clockHit ? 1 : 0, clockDistance ?? double.MaxValue, result);
        if (best is null || Better(match, best.Value))
        {
            return match;
        }

        return best;
    }

    private static bool Better(Match next, Match current)
    {
        var nextKnown = next.IdentityHits > 0;
        var currentKnown = current.IdentityHits > 0;
        if (nextKnown != currentKnown)
        {
            return nextKnown;
        }

        if (next.IdentityHits != current.IdentityHits)
        {
            return next.IdentityHits > current.IdentityHits;
        }

        if (next.ClockRank != current.ClockRank)
        {
            return next.ClockRank > current.ClockRank;
        }

        return next.ClockDistance < current.ClockDistance;
    }

    private static double? ClockDistance(Window open, string? nextSelecting, TimeOnly? clock)
    {
        if (clock is null || open.StartTime is null)
        {
            return null;
        }

        var minuteStart = open.StartTime.Value.Date + clock.Value.ToTimeSpan();
        var minuteEnd = minuteStart.AddMinutes(1);
        if (open.StartTime.Value >= minuteEnd)
        {
            return null;
        }

        var nextTime = nextSelecting is null ? (DateTime?)null : TimeOf(nextSelecting);
        if (nextTime is not null && nextTime.Value <= minuteStart)
        {
            return null;
        }

        return Math.Abs((open.StartTime.Value - minuteStart).TotalSeconds);
    }

    private static string MatchMessage(int transactionIdCount, int rrnCount, bool clockHit, bool hasNext, bool truncated)
    {
        var ways = new List<string>();
        if (transactionIdCount > 0)
        {
            ways.Add($"Transaction ID {transactionIdCount} {(transactionIdCount == 1 ? "φορά" : "φορές")}");
        }

        if (rrnCount > 0)
        {
            ways.Add($"RRN {rrnCount} {(rrnCount == 1 ? "φορά" : "φορές")}");
        }

        if (clockHit)
        {
            ways.Add("ώρα");
        }

        var message = "Κρατήθηκε ανάμεσα στα Selecting product μέσω " + string.Join(" και ", ways) + ".";
        if (!hasNext)
        {
            message += " Δεν υπάρχει επόμενο Selecting product.";
        }

        return truncated ? message + " Το κομμάτι κόπηκε στις 800 γραμμές." : message;
    }

    private static IReadOnlyList<string> PreferPlainLogs(IReadOnlyList<string> files)
    {
        var plain = files.Where(file => !file.EndsWith(".zip", StringComparison.OrdinalIgnoreCase)).ToArray();
        return plain.Length > 0 ? plain : files;
    }

    private static Candidate? Consider(
        Window open,
        string wanted,
        DateTime? excelTime,
        string file,
        string? nextSelecting,
        int nextLine,
        Candidate? best)
    {
        if (!open.Contains(wanted))
        {
            return best;
        }

        var lines = new List<LogSliceLine>
        {
            new() { LineNumber = open.LineStart, Text = open.StartText, Role = "start" }
        };
        lines.AddRange(open.Body.Select(line => new LogSliceLine
        {
            LineNumber = line.Number,
            Text = line.Text,
            Role = "between"
        }));
        if (nextSelecting is not null)
        {
            lines.Add(new LogSliceLine
            {
                LineNumber = nextLine,
                Text = nextSelecting,
                Role = "end"
            });
        }

        var distance = Distance(open.StartTime, excelTime);
        var result = new LogSliceResult
        {
            Found = true,
            Message = SliceMessage(nextSelecting is not null, open.Truncated),
            LogFileName = Path.GetFileName(file),
            LineStart = open.LineStart,
            LineEnd = nextSelecting is null ? open.LastLine : nextLine,
            Lines = lines
        };
        if (best is null || distance < best.Value.Seconds)
        {
            return new Candidate(distance, result);
        }

        return best;
    }

    private static string SliceMessage(bool hasNext, bool truncated)
    {
        var message = hasNext
            ? "Γραμμές από το Selecting product μέχρι το επόμενο."
            : "Βρέθηκε το Transaction ID. Δεν υπάρχει επόμενο Selecting product.";
        return truncated
            ? message + " Το κομμάτι κόπηκε στις 800 γραμμές."
            : message;
    }

    private static LogSliceResult Missing(string message) => new()
    {
        Found = false,
        Message = message,
        Lines = []
    };

    private static bool IsSelectingProduct(string raw)
    {
        var message = MessageOf(raw);
        return message.StartsWith("Selecting product", StringComparison.OrdinalIgnoreCase);
    }

    private static string MessageOf(string raw)
    {
        var first = raw.IndexOf('|');
        if (first < 0)
        {
            return raw.Trim();
        }

        var second = raw.IndexOf('|', first + 1);
        if (second < 0)
        {
            return raw.Trim();
        }

        var third = raw.IndexOf('|', second + 1);
        return third < 0 ? raw.Trim() : raw[(third + 1)..].Trim();
    }

    private static double Distance(DateTime? start, DateTime? excel)
    {
        if (start is null || excel is null)
        {
            return double.MaxValue;
        }

        return Math.Abs((start.Value - excel.Value).TotalSeconds);
    }

    private static DateTime? TimeOf(string raw)
    {
        var match = LinePattern.Match(raw);
        if (!match.Success)
        {
            return null;
        }

        var text = match.Groups["time"].Value;
        var dot = text.LastIndexOf('.');
        if (dot < 0)
        {
            return null;
        }

        var fraction = text[(dot + 1)..];
        if (fraction.Length > 7)
        {
            fraction = fraction[..7];
        }

        var normalized = text[..(dot + 1)] + fraction.PadRight(7, '0');
        return DateTime.TryParseExact(
            normalized,
            "yyyy-MM-dd HH:mm:ss.fffffff",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out var parsed)
            ? parsed
            : null;
    }

    private sealed class Window
    {
        public int LineStart { get; private init; }
        public int LastLine { get; private set; }
        public string StartText { get; private init; } = "";
        public DateTime? StartTime { get; private init; }
        public bool Truncated { get; private set; }
        public List<NumberedLine> Body { get; } = [];

        public static Window Start(int lineNumber, string raw) => new()
        {
            LineStart = lineNumber,
            LastLine = lineNumber,
            StartText = raw,
            StartTime = TimeOf(raw)
        };

        public void Add(int lineNumber, string raw)
        {
            if (Body.Count >= MaxBodyLines)
            {
                Truncated = true;
                return;
            }

            LastLine = lineNumber;
            Body.Add(new NumberedLine(lineNumber, raw));
        }

        public bool Contains(string wanted)
        {
            foreach (var line in Body)
            {
                var message = MessageOf(line.Text);

                var created = TransactionIdPattern.Match(message);
                if (created.Success &&
                    string.Equals(created.Groups[1].Value, wanted, StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }

                var extra = ExtraTransactionIdPattern.Match(message);
                if (extra.Success &&
                    string.Equals(extra.Groups[1].Value, wanted, StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }

                var numeric = NumericTransactionIdPattern.Match(message);
                if (numeric.Success &&
                    string.Equals(numeric.Groups[1].Value, wanted, StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }
            }

            return false;
        }

        public int CountToken(string? token)
        {
            if (string.IsNullOrWhiteSpace(token))
            {
                return 0;
            }

            var needle = token.Trim();
            if (needle.Length < 6)
            {
                return 0;
            }

            var count = CountIn(StartText, needle);
            foreach (var line in Body)
            {
                count += CountIn(line.Text, needle);
            }

            return count;
        }

        private static int CountIn(string text, string needle)
        {
            var count = 0;
            var index = 0;
            while ((index = text.IndexOf(needle, index, StringComparison.OrdinalIgnoreCase)) >= 0)
            {
                var before = index == 0 || !char.IsLetterOrDigit(text[index - 1]);
                var afterIndex = index + needle.Length;
                var after = afterIndex >= text.Length || !char.IsLetterOrDigit(text[afterIndex]);
                if (before && after)
                {
                    count++;
                }

                index += Math.Max(1, needle.Length);
            }

            return count;
        }
    }

    private readonly record struct NumberedLine(int Number, string Text);

    private readonly record struct Candidate(double Seconds, LogSliceResult Result);

    private readonly record struct Match(int IdentityHits, int ClockRank, double ClockDistance, LogSliceResult Result);
}