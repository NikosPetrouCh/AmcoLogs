# AmcoLogs

Εφαρμογή γραφείου για διερεύνηση αποτυχημένων πωλήσεων CTVM. Διαβάζει Excel OSETH ή ΟΑΣΑ, ή μία συσκευή, βρίσκει την IP, κατεβάζει τα logs και κρατάει τη συγκεκριμένη συναλλαγή.

Τρέχει τοπικά ως ASP.NET Core και απλό HTML/CSS/JS στο `http://localhost:5204`. Ο κωδικός συσκευής και η σύνδεση MySQL μένουν στο μηχάνημα.

## Είσοδος

Στην Εισαγωγή διαλέγεις:

- **Daily Exceptions** — drop Excel
- **Device investigation** — μία συσκευή, με CTVM

Η IP δεν μπαίνει εδώ. Συμπληρώνεται στο επόμενο βήμα, από τα JSON ή με το χέρι.

## Daily Exceptions

Αν η κεφαλίδα έχει κωδικό τερματικού ΟΑΣΑ, το αρχείο είναι ΟΑΣΑ. Αλλιώς είναι OSETH.

OSETH, στήλες: `ServiceAccountID`, `RRN`, `Amount`, `EticketTransactionResult`, `TransactionID`, `TransactionDate`.

- τύπος 04 εκτός
- τύπος 03, και τύπος 02 με ποσό 0,02: αυτόματο YES
- άλλος τύπος 02: χρειάζεται IP και logs

ΟΑΣΑ, στήλες: κωδικός τερματικού, ημερομηνία συναλλαγής, ποσό, κωδ. κατάστασης. Το CTVM, η IP και ο σταθμός βγαίνουν από `Ips_Oasa_Metro.json` ή `Ips_Oasa_Tram.json`. Το Excel του ΟΑΣΑ μπαίνει στο METRO. Το τραμ δεν έχει Excel.

Ο τύπος συσκευής βγαίνει από το CTVM: ψηφία που ξεκινούν από 36 είναι σταθερό, από 4 κινητό.

## Device investigation

Φορέας OSETH ή OASA. Στον OASA διαλέγεις και TRAM ή METRO.

- **Μία συναλλαγή** στο middleware: ημερομηνία και ώρα `08:23`
- **Εύρος ημερομηνιών**: από, έως, και το κείμενο για grep
- Service: `middleware.service`, `coinman.service`, `bnr.service`, `printman.service`, `frontman.service`

## IPs

Όλα τα αρχεία είναι στο `src/AmcoLogs.Web/data/` και φορτώνονται μόνα τους με το άνοιγμα:

- `Ips_TVM360.json` — σταθερά OSETH, `{ "CTVM…": "10.x.x.x" }`
- `Ips_Mobile.json` — κινητά OSETH, `vehicle`, `ctvm`, `ip`
- `Ips_Oasa_Metro.json` — μετρό, `station`, `ctvmNumber`, `serviceAccountId`, `routerIp`
- `Ips_Oasa_Tram.json` — τραμ, το ίδιο σχήμα

Στο CTVM IPs φαίνονται αμέσως, ακόμη και με τη MySQL κλειστή. Όταν η βάση συνδεθεί, περνούν και εκεί. Χειροκίνητη γραμμή (`source = manual`) δεν αντικαθίσταται από το αρχείο. Στο κινητό του OSETH, όταν η IP αποθηκευτεί στη βάση, γράφεται και πίσω στο `Ips_Mobile.json`.

## Logs

Πρώτα ping. Κατεβαίνουν μόνο όσες συσκευές απάντησαν.

Φάκελος: `Desktop\Amco files\logs\OSETH\<CTVM>`.

| Συσκευή | Τι γίνεται |
| --- | --- |
| Σταθερή | πόρτα 8022, `scp` του `nlog-all-ημέρα.log` από `/opt/amco/middleware/TVMServer` |
| Κινητή | πόρτα 1030, `sudo zip`, κατέβασμα, extract, σβήσιμο του zip τοπικά και στη συσκευή |

Το nlog δεν σβήνεται.

Μία συναλλαγή middleware κόβεται από το `Selecting product` πάνω από την ώρα μέχρι το επόμενο και γράφεται στο `nlog-slice-ημέρα-ωρα.log`. Το πλήρες nlog μένει δίπλα του.

Η ώρα:

- OSETH: τα ψηφία 6–9 του Transaction ID, π.χ. `08:23`
- ΟΑΣΑ: η ώρα μέσα στην ημερομηνία συναλλαγής
- μία συσκευή: την γράφεις `08:23`

Εύρος ή άλλο service: το grep γράφεται στο `grep-result.log`. Τα αρχεία που κατέβηκαν μένουν. Για coinman, bnr, printman και frontman η εντολή στη συσκευή είναι `journalctl -u ….service --since … --until … > αρχείο.log` και το αρχείο κατεβαίνει από το home.

## Flow

Σε μία συναλλαγή το κομμάτι συγκρίνεται με το αρχέτυπο του φορέα της. OSETH και ΟΑΣΑ είναι χωριστά:

- `src/AmcoLogs.Web/data/flow/oseth/archetype.txt`
- `src/AmcoLogs.Web/data/flow/oasa/archetype.txt`

Τα βήματα μπαίνουν με τη σειρά. Αν από το log λείπουν βήματα του αρχέτυπου, η κατηγορία βγαίνει από `error_report_oseth.txt` ή `error_report_oasa.txt`. Κάθε κατηγορία ξεκινά με `κωδικός | Ετικέτα` και από κάτω τα βήματα που, όταν λείπουν, την δείχνουν. Οι γραμμές με `#`, `//` ή `>>` αγνοούνται.

## Βάση

Σύνδεση από Database → Connection. Το αρχείο είναι ανά μηχάνημα: `%LocalAppData%\AmcoLogs\mysql-connection.json`.

Αριστερά: General, Error reports, CTVM IPs, Connection.

Το General ανοίγει σε τέσσερις φακέλους: Oseth excel, Oasa excel, Devices Oseth, Devices Oasa. Το Oasa excel είναι τα Daily Exceptions του METRO. Το Devices Oasa ζητάει πρώτα TRAM ή METRO.

Τα Error reports ανοίγουν σε τέσσερις: κατά συσκευή OSETH, κατά τύπο σφάλματος OSETH, κατά συσκευή OASA, κατά τύπο σφάλματος OASA. Στον OASA διαλέγεις μετά TRAM ή METRO.

Κάθε Excel γράφεται μία φορά. Κάθε συσκευή έχει μία διερεύνηση ανά ημέρα. Οι ημερομηνίες είναι `dd/mm/yyyy`. Αν το Excel δεν έδωσε ημερομηνία, τη γράφεις στο πεδίο του.

Από τις συσκευές ενός Excel, ή από τη λίστα συσκευών, το **Συνέχεια** ανοίγει το βήμα που λείπει. Αν έχουν κλείσει και τα πέντε βήματα, φαίνεται **Ολοκληρώθηκε** και τα **Αποτελέσματα** είναι μόνο για ανάγνωση.

Χωρίς MySQL η διερεύνηση μένει στη συνεδρία. Οι IP των JSON φαίνονται έτσι κι αλλιώς. Το μήνυμα για τη βάση είναι «Η MySQL δεν είναι συνδεδεμένη.»

## Πώς το τρέχεις

Χρειάζεται .NET 10 SDK και OpenSSH. MySQL μόνο αν θέλεις να μείνει η δουλειά.

```powershell
dotnet run --project src/AmcoLogs.Web/AmcoLogs.Web.csproj --urls http://localhost:5204
```

Ο κωδικός της συσκευής μπαίνει στο `appsettings.Local.json` (`DeviceAccess:Password`, χρήστης `amco`). Το αρχείο δεν ανεβαίνει στο git. Η πόρτα στο κατέβασμα είναι 8022 για σταθερά και 1030 για κινητά.

## Τι δεν μπαίνει στο git

- `*.log`, τα nlog που κατεβαίνουν
- `appsettings.Local.json`
- `%LocalAppData%\AmcoLogs\`

## Αρχιτεκτονική

```
src/AmcoLogs.Core            μοντέλα Excel, συσκευή, logs, γραφείο
src/AmcoLogs.Infrastructure  ClosedXML, JSON, scp, slice, flow, MySQL
src/AmcoLogs.Web             API και wwwroot
```
