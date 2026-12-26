using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// Only the Windows launcher contacts GitHub. The server and the browser never
// receive a download URL, run updater commands, or supply files to this code.
internal static class Updates {
    internal const string Repo = "nathanpannn/Promptcraft";
    internal const string Feed = "https://api.github.com/repos/" + Repo + "/releases/latest";
    const string Releases = "https://github.com/" + Repo + "/releases/";
    const int MaxDownload = 120 * 1024 * 1024;
    const long MaxExtracted = 256L * 1024 * 1024;
    const string Receipt = "verified.dat";
    static readonly byte[] Purpose = Encoding.UTF8.GetBytes("Promptcraft Windows updates v1");
    static readonly Version Bundled = new Version(Assembly.GetExecutingAssembly().GetName().Version.ToString(3));
    internal sealed class Release {
        public Version Version;
        public string Url;
        public string Digest;
        public int Size;
    }
    public sealed class Account { public string login {get;set;} }
    public sealed class Asset {
        public string name {get;set;}
        public string browser_download_url {get;set;}
        public string state {get;set;}
        public string digest {get;set;}
        public long size {get;set;}
        public Account uploader {get;set;}
    }
    public sealed class Metadata {
        public string tag_name {get;set;}
        public string html_url {get;set;}
        public bool? draft {get;set;}
        public bool? prerelease {get;set;}
        public Account author {get;set;}
        public Asset[] assets {get;set;}
    }
    static bool Trusted(Account a) {
        return a != null && (a.login == "nathanpannn" || a.login == "github-actions[bot]");
    }
    internal static Version ParseTag(string tag) {
        if (tag == null || !Regex.IsMatch(tag, @"\Av(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}\z")) return null;
        Version v = new Version(tag.Substring(1));
        return v.Major < 65535 && v.Minor < 65535 && v.Build < 65535 ? v : null;
    }
    internal static Release Newer(string json, Version current) {
        var info = new JavaScriptSerializer { MaxJsonLength = 1024 * 1024, RecursionLimit = 32 }.Deserialize<Metadata>(json);
        if (info == null || info.draft != false || info.prerelease != false || !Trusted(info.author) ||
            info.assets == null || info.html_url != Releases + "tag/" + info.tag_name) return null;
        var v = ParseTag(info.tag_name);
        if (v == null || v <= current) return null;
        string name = "Promptcraft-" + info.tag_name + "-Windows-x64.zip";
        string url = Releases + "download/" + info.tag_name + "/" + name;
        Release result = null;
        foreach (var file in info.assets) {
            if (file == null || file.name != name) continue;
            if (result != null || file.state != "uploaded" || file.browser_download_url != url ||
                file.size < 1 || file.size > MaxDownload || !Trusted(file.uploader) ||
                !Regex.IsMatch(file.digest ?? "", @"\Asha256:[0-9a-f]{64}\z")) return null;
            result = new Release { Version = v, Url = url, Digest = file.digest.Substring(7), Size = (int)file.size };
        }
        return result;
    }
    internal static bool IsAssetHost(Uri uri) {
        return uri.IsAbsoluteUri && uri.Scheme == "https" && uri.IsDefaultPort && uri.UserInfo.Length == 0 &&
            (uri.Host == "release-assets.githubusercontent.com" || uri.Host == "objects.githubusercontent.com");
    }
    static byte[] Fetch(Release release, CancellationToken cancel, Action<int> progress) {
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
        Uri url = new Uri(release == null ? Feed : release.Url);
        int limit = release == null ? 1024 * 1024 : release.Size;
        for (int hop = 0; hop < 4; hop++) {
            cancel.ThrowIfCancellationRequested();
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.UserAgent = "Promptcraft-Windows/" + Bundled;
            req.Accept = release == null ? "application/vnd.github+json" : "application/octet-stream";
            req.AllowAutoRedirect = false;
            req.Timeout = req.ReadWriteTimeout = release == null ? 4000 : 20000;
            using (cancel.Register(req.Abort))
            using (var response = (HttpWebResponse)req.GetResponse()) {
                if (release != null && (int)response.StatusCode >= 300 && (int)response.StatusCode < 400) {
                    Uri next;
                    if (!Uri.TryCreate(response.Headers["Location"], UriKind.Absolute, out next) || !IsAssetHost(next))
                        throw new InvalidDataException("Unexpected download redirect");
                    url = next;
                    continue;
                }
                if (response.StatusCode != HttpStatusCode.OK || response.ContentLength > limit)
                    throw new InvalidDataException("Unexpected response");
                using (var input = response.GetResponseStream())
                using (var bytes = new MemoryStream(release == null ? 16384 : limit)) {
                    Copy(input, bytes, limit, cancel, release == null ? null : progress);
                    return bytes.ToArray();
                }
            }
        }
        throw new InvalidDataException("Too many redirects");
    }
    internal static Release Latest(Version current, CancellationToken cancel) {
        return Newer(Encoding.UTF8.GetString(Fetch(null, cancel, null)), current);
    }
    internal static byte[] Download(Release release, CancellationToken cancel, Action<int> progress) {
        return Fetch(release, cancel, progress);
    }
    static void Copy(Stream input, Stream output, long limit, CancellationToken cancel, Action<int> progress) {
        byte[] buffer = new byte[65536];
        long total = 0;
        while (true) {
            cancel.ThrowIfCancellationRequested();
            int n = input.Read(buffer, 0, buffer.Length);
            if (n == 0) break;
            total += n;
            if (total > limit) throw new InvalidDataException("Size limit exceeded");
            output.Write(buffer, 0, n);
            if (progress != null) progress((int)(total * 100 / limit));
        }
    }
    static string Hex(byte[] data) {
        return BitConverter.ToString(data).Replace("-", "").ToLowerInvariant();
    }
    static void Regular(string path) {
        if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
            throw new InvalidDataException("Linked files are not supported");
    }
    // Only the portable app layout is accepted. No path from an archive is
    // resolved against the original application folder or an existing slot.
    internal static string Relative(string name) {
        if (name == null || !name.StartsWith("Promptcraft/", StringComparison.Ordinal))
            throw new InvalidDataException("Wrong package root");
        string relative = name.Substring("Promptcraft/".Length);
        if (!Regex.IsMatch(relative, @"\A(?:(?:public|runtime)/)?[A-Za-z0-9][A-Za-z0-9 _.-]{0,100}\.[A-Za-z0-9]{1,10}\z") ||
            Regex.IsMatch(Path.GetFileName(relative), @"\A(?:con|aux|prn|nul|com[0-9]|lpt[0-9]) *\.", RegexOptions.IgnoreCase))
            throw new InvalidDataException("Invalid package path");
        return relative;
    }
    static void Extract(byte[] bytes, string dir) {
        using (var zip = new ZipArchive(new MemoryStream(bytes, false), ZipArchiveMode.Read)) {
            if (zip.Entries.Count > 256) throw new InvalidDataException("Too many files");
            var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            long remaining = MaxExtracted;
            foreach (var entry in zip.Entries) {
                string relative = Relative(entry.FullName);
                if (!names.Add(relative) || entry.Length < 0 || entry.Length > remaining ||
                    relative.Equals(Receipt, StringComparison.OrdinalIgnoreCase) ||
                    ((entry.ExternalAttributes >> 16) & 0xF000) == 0xA000)
                    throw new InvalidDataException("Invalid archive entry");
                remaining -= entry.Length;
                string path = Path.Combine(dir, relative);
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                using (var input = entry.Open()) {
                    Copy(input, output, entry.Length, CancellationToken.None, null);
                    if (output.Length != entry.Length) throw new InvalidDataException("Truncated file");
                }
            }
            foreach (string required in new [] {"Promptcraft.exe","server.cjs","runtime/node.exe","runtime/LICENSE.txt",
                "public/index.html","public/app.js","public/style.css","public/planner.js","public/brief.js",
                "public/evidence.js","public/folder.js","public/folder-profile.js","public/profiles.js",
                "public/techniques.js","public/comparison.js","public/icons.js","public/mark.svg","public/dawn.png",
                "public/inter.woff2","public/Inter-LICENSE.txt"})
                if (!names.Contains(required)) throw new InvalidDataException("Incomplete update");
        }
    }
    static void CheckProduct(string dir, Version expected) {
        var exe = Path.Combine(dir, "Promptcraft.exe");
        var product = FileVersionInfo.GetVersionInfo(exe);
        if (product.ProductName != "Promptcraft" ||
            AssemblyName.GetAssemblyName(exe).Version != new Version(expected.Major, expected.Minor, expected.Build, 0))
            throw new InvalidDataException("Different product or version");
    }
    // Seal the entire file inventory, including the runtime, with per-user
    // Windows data protection. Reject missing, modified and extra files.
    static byte[] Inventory(string dir, string slot) {
        Regular(dir);
        var files = new List<string>(Directory.GetFiles(dir));
        foreach (var sub in Directory.GetDirectories(dir)) {
            Regular(sub);
            if ((Path.GetFileName(sub) != "public" && Path.GetFileName(sub) != "runtime") ||
                Directory.GetDirectories(sub).Length != 0) throw new InvalidDataException("Unexpected directory");
            files.AddRange(Directory.GetFiles(sub));
        }
        files.Sort(StringComparer.Ordinal);
        var manifest = new StringBuilder(slot + "\n");
        long remaining = MaxExtracted;
        using (var hash = SHA256.Create()) {
            foreach (var file in files) {
                Regular(file);
                string relative = file.Substring(dir.Length + 1);
                if (relative == Receipt) continue;
                using (var data = File.OpenRead(file)) {
                    remaining -= data.Length;
                    if (remaining < 0) throw new InvalidDataException("Invalid installed size");
                    manifest.Append(relative).Append('\t').Append(Hex(hash.ComputeHash(data))).Append('\n');
                }
            }
            return hash.ComputeHash(Encoding.UTF8.GetBytes(manifest.ToString()));
        }
    }
    static bool Valid(string dir, Version version) {
        try {
            Regular(dir);
            string path = Path.Combine(dir, Receipt);
            Regular(path);
            if (new FileInfo(path).Length > 4096) return false;
            byte[] expected = ProtectedData.Unprotect(File.ReadAllBytes(path), Purpose, DataProtectionScope.CurrentUser);
            if (Hex(expected) != Hex(Inventory(dir, Path.GetFileName(dir)))) return false;
            CheckProduct(dir, version);
            return true;
        } catch { return false; }
    }
    internal static string Cached(string root, Version current) {
        if (!Directory.Exists(root)) return null;
        Regular(root);
        var slots = new List<KeyValuePair<Version,string>>();
        foreach (string dir in Directory.GetDirectories(root, "v*-*")) {
            var match = Regex.Match(Path.GetFileName(dir), @"\A(v[\d.]+)-[a-f0-9]{32}\z");
            var v = match.Success ? ParseTag(match.Groups[1].Value) : null;
            if (v != null) slots.Add(new KeyValuePair<Version,string>(v,dir));
        }
        slots.Sort((a,b) => b.Key.CompareTo(a.Key));
        string best = null;
        int kept = 0;
        foreach (var slot in slots) {
            if (slot.Key <= current && slots.Count <= 2) break;
            if (!Valid(slot.Value, slot.Key)) continue;
            if (best == null && slot.Key > current) best = Path.Combine(slot.Value, "Promptcraft.exe");
            // Retain the two newest intact copies. Never clean an unrecognized
            // folder, a modified copy or a version currently in use.
            if (++kept > 2 && slot.Key != current) {
                try {
                    using (File.Open(Path.Combine(slot.Value, "Promptcraft.exe"), FileMode.Open, FileAccess.ReadWrite, FileShare.None)) {}
                    using (File.Open(Path.Combine(slot.Value, "runtime", "node.exe"), FileMode.Open, FileAccess.ReadWrite, FileShare.None)) {}
                    Discard(slot.Value);
                } catch { /* Retry cleanup at a later launch. */ }
            }
        }
        return best;
    }
    static void Discard(string dir) {
        // Only remove files from our own flat, validated package layout.
        try {
            Regular(dir);
            foreach (string sub in Directory.GetDirectories(dir)) {
                Regular(sub);
                if (Path.GetFileName(sub) != "public" && Path.GetFileName(sub) != "runtime") return;
                foreach (string file in Directory.GetFiles(sub)) File.Delete(file);
                Directory.Delete(sub);
            }
            foreach (string file in Directory.GetFiles(dir)) File.Delete(file);
            Directory.Delete(dir);
        } catch { /* A running copy can still hold a file open. */ }
    }
    internal static bool Probe(string file) {
        var start = new ProcessStartInfo(file, "--check") {
            WorkingDirectory = Path.GetDirectoryName(file), UseShellExecute = false, CreateNoWindow = true
        };
        using (Process child = Process.Start(start)) {
            return child.WaitForExit(15000) && child.ExitCode == 0;
        }
    }
    internal static string Install(string root, Release item, byte[] bytes, Func<string,bool> probe) {
        using (var hash = SHA256.Create()) {
            if (bytes.Length != item.Size || Hex(hash.ComputeHash(bytes)) != item.Digest)
                throw new InvalidDataException("Download verification failed");
        }
        Directory.CreateDirectory(root);
        Regular(root);
        var key = Guid.NewGuid().ToString("N");
        var slot = "v" + item.Version + "-" + key;
        string stage = Path.Combine(root, "stage-" + key);
        string destination = Path.Combine(root, slot);
        Directory.CreateDirectory(stage);
        try {
            Regular(stage);
            Extract(bytes, stage);
            CheckProduct(stage, item.Version);
            byte[] before = Inventory(stage, slot);
            if (!probe(Path.Combine(stage, "Promptcraft.exe")) || Hex(before) != Hex(Inventory(stage, slot)))
                throw new InvalidDataException("Update startup check failed");
            File.WriteAllBytes(Path.Combine(stage, Receipt), ProtectedData.Protect(before, Purpose, DataProtectionScope.CurrentUser));
            Directory.Move(stage, destination);
            return Path.Combine(destination, "Promptcraft.exe");
        } finally {
            if (Directory.Exists(stage)) Discard(stage);
        }
    }
    static bool Start(string file, string args) {
        try {
            using (var process = Process.Start(new ProcessStartInfo(file, args) {
                UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(file)
            })) { return process != null; }
        } catch { return false; }
    }
    internal static bool OnLaunch() {
        if ((Control.ModifierKeys & Keys.Shift) != 0) return false;
        try {
            using (var identity = WindowsIdentity.GetCurrent()) {
                if (new WindowsPrincipal(identity).IsInRole(WindowsBuiltInRole.Administrator)) return false;
            }
            string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Promptcraft", "Updates");
            using (var mutex = new Mutex(false, @"Local\Promptcraft.Windows.Updates")) {
                try { if (!mutex.WaitOne(2000)) return false; }
                catch (AbandonedMutexException) {}
                try {
                    var cached = Cached(root, Bundled);
                    if (cached != null && Start(cached, "")) return true;
                    // Cached launchers recheck using their own newest update logic.
                    var next = UpdateWindow.Check(Bundled);
                    if (next == null) return false;
                    string installed = UpdateWindow.Apply(next, root, Bundled);
                    if (installed == null) return false;
                    if (Start(installed, "--updated")) return true;
                    Discard(Path.GetDirectoryName(installed));
                    throw new IOException("Could not open the update");
                } finally { mutex.ReleaseMutex(); }
            }
        } catch {
            MessageBox.Show("The new version could not be verified or installed. Promptcraft will open the current version and try again next time.",
                "Promptcraft", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return false;
        }
    }
}
