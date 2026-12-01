using System.Text.RegularExpressions;
using AmcoLogs.Core.Logs;

namespace AmcoLogs.Infrastructure.Logs;

public sealed class TransactionFlowReader : ITransactionFlowReader
{
    private const int MaxLines = 80;
    private readonly string _folder;

    public TransactionFlowReader(string folder)
    {
        _folder = folder;
    }

    public FlowReading Read(IReadOnlyList<string> transactionLines, string? profile)
    {
        var scope = ScopeOf(profile);
        var root = Path.Combine(_folder, scope.Key);
        var lines = (transactionLines ?? [])
            .Where(line => !string.IsNullOrWhiteSpace(line))
            .ToArray();
        var steps = LoadLines(Path.Combine(root, "archetype.txt"));
        var matched = CountMatched(steps, lines, out var deviations);
        var samples = MatchReport(
            LoadErrorReport(Path.Combine(root, $"error_report_{scope.Key}.txt")),
            deviations);
        var kind = deviations.Count == 0 ? null : BestKind(samples);
        return new FlowReading
        {
            HasArchetype = steps.Count > 0,
            StepCount = steps.Count,
            MatchedSteps = matched,
            ErrorKind = kind,
            FlowMessage = FlowMessage(scope, steps, lines, deviations),
            ErrorMessage = ErrorMessage(scope, samples, deviations, kind),
            Deviations = deviations,
            Readings = samples
        };
    }

    private readonly record struct FlowScope(string Key, string Label);

    private sealed record ErrorCategory(string Label, IReadOnlyList<string> Samples);

    private static FlowScope ScopeOf(string? profile) =>
        string.Equals(profile, "OASA", StringComparison.OrdinalIgnoreCase)
            ? new FlowScope("oasa", "ΟΑΣΑ")
            : new FlowScope("oseth", "OSETH");

    private static int CountMatched(
        IReadOnlyList<string> steps,
        IReadOnlyList<string> lines,
        out IReadOnlyList<FlowDeviation> deviations)
    {
        var missed = new List<FlowDeviation>();
        var matched = 0;
        var cursor = 0;
        for (var index = 0; index < steps.Count; index++)
        {
            var foundAt = -1;
            for (var line = cursor; line < lines.Count; line++)
            {
                if (FlowText.Matches(steps[index], lines[line]))
                {
                    foundAt = line;
                    break;
                }
            }

            if (foundAt < 0)
            {
                missed.Add(new FlowDeviation
                {
                    StepNumber = index + 1,
                    Expected = steps[index]
                });
                continue;
            }

            matched++;
            cursor = foundAt + 1;
        }

        deviations = missed;
        return matched;
    }

    private static string? BestKind(IReadOnlyList<ErrorSampleReading> samples) =>
        samples
            .Where(sample => sample.MatchedCount > 0)
            .OrderByDescending(sample => sample.MatchedCount)
            .FirstOrDefault()
            ?.ErrorKind;

    private static List<ErrorSampleReading> MatchReport(
        IReadOnlyList<ErrorCategory> categories,
        IReadOnlyList<FlowDeviation> deviations)
    {
        var readings = new List<ErrorSampleReading>();
        foreach (var category in categories)
        {
            var matched = deviations.Count(deviation =>
                category.Samples.Any(sample => FlowText.Matches(sample, deviation.Expected)));
            readings.Add(new ErrorSampleReading
            {
                ErrorKind = category.Label,
                SampleCount = category.Samples.Count,
                MatchedCount = matched
            });
        }

        return readings;
    }

    private static IReadOnlyList<ErrorCategory> LoadErrorReport(string path)
    {
        if (!File.Exists(path))
        {
            return [];
        }

        var categories = new List<ErrorCategory>();
        string? label = null;
        var samples = new List<string>();
        foreach (var raw in File.ReadLines(path))
        {
            var line = raw.Trim();
            if (line.Length == 0 || line.StartsWith('#') || line.StartsWith("//") || line.StartsWith(">>"))
            {
                continue;
            }

            if (TryCategoryHeader(line, out var nextLabel))
            {
                Commit();
                label = nextLabel;
                samples = [];
                continue;
            }

            if (label is null || samples.Count >= MaxLines)
            {
                continue;
            }

            samples.Add(line);
        }

        Commit();
        return categories;

        void Commit()
        {
            if (label is null || samples.Count == 0)
            {
                return;
            }

            categories.Add(new ErrorCategory(label, samples.ToArray()));
        }
    }

    private static bool TryCategoryHeader(string line, out string label)
    {
        label = "";
        var pipe = line.IndexOf('|');
        if (pipe <= 0 || line.IndexOf('|', pipe + 1) >= 0)
        {
            return false;
        }

        var code = line[..pipe].Trim();
        label = line[(pipe + 1)..].Trim();
        if (code.Length == 0 || label.Length == 0)
        {
            return false;
        }

        return code.All(ch => char.IsLetterOrDigit(ch) || ch is '_' or '-');
    }

    private static string FlowMessage(
        FlowScope scope,
        IReadOnlyList<string> steps,
        IReadOnlyList<string> lines,
        IReadOnlyList<FlowDeviation> deviations)
    {
        if (steps.Count == 0)
        {
            return $"Το αρχέτυπο flow του {scope.Label} είναι άδειο. Γράψε τα βήματα, με τη σειρά, στο data/flow/{scope.Key}/archetype.txt.";
        }

        if (lines.Count == 0)
        {
            return $"Δεν υπάρχουν γραμμές συναλλαγής για σύγκριση με το αρχέτυπο του {scope.Label}.";
        }

        var matched = steps.Count - deviations.Count;
        return deviations.Count == 0
            ? $"Η συναλλαγή ακολουθεί και τα {steps.Count} βήματα του αρχέτυπου {scope.Label}."
            : $"Η συναλλαγή αποκλίνει από το {scope.Label}: βρέθηκαν {matched} από {steps.Count} βήματα.";
    }

    private static string ErrorMessage(
        FlowScope scope,
        IReadOnlyList<ErrorSampleReading> samples,
        IReadOnlyList<FlowDeviation> deviations,
        string? kind)
    {
        if (samples.Count == 0)
        {
            return $"Δεν έχει μπει το error report του {scope.Label}. Βάλε κατηγορίες στο data/flow/{scope.Key}/error_report_{scope.Key}.txt.";
        }

        if (deviations.Count == 0)
        {
            return $"Δεν λείπει βήμα του αρχέτυπου {scope.Label}.";
        }

        if (kind is null)
        {
            return $"Η συναλλαγή αποκλίνει από το αρχέτυπο {scope.Label} και δεν αντιστοιχεί σε κατηγορία σφάλματος.";
        }

        var best = samples.First(sample => sample.ErrorKind == kind && sample.MatchedCount > 0);
        return $"Προκύπτει {kind}: {best.MatchedCount} βήματα που λείπουν ανήκουν σε αυτή την κατηγορία.";
    }

    private static IReadOnlyList<string> LoadLines(string path)
    {
        if (!File.Exists(path))
        {
            return [];
        }

        return File.ReadLines(path)
            .Select(line => line.Trim())
            .Where(line => line.Length > 0 && !line.StartsWith('#') && !line.StartsWith("//") && !line.StartsWith(">>"))
            .Take(MaxLines)
            .ToArray();
    }
}

internal static class FlowText
{
    private static readonly Regex GuidPattern = new(
        @"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}",
        RegexOptions.Compiled);
    private static readonly Regex NumberPattern = new(@"\d+", RegexOptions.Compiled);
    private static readonly Regex SpacePattern = new(@"\s+", RegexOptions.Compiled);

    public static bool Matches(string sample, string actual)
    {
        var left = Normalize(sample);
        var right = Normalize(actual);
        if (left.Length < 6 || right.Length < 6)
        {
            return false;
        }

        return right.Contains(left, StringComparison.Ordinal)
            || left.Contains(right, StringComparison.Ordinal);
    }

    public static string Normalize(string raw)
    {
        var message = MessageOf(raw).ToLowerInvariant();
        message = GuidPattern.Replace(message, "#");
        message = NumberPattern.Replace(message, "#");
        return SpacePattern.Replace(message, " ").Trim();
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
}
