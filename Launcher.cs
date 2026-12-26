using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyTitle("Promptcraft")]
[assembly: AssemblyDescription("Local Codex prompt builder")]
[assembly: AssemblyProduct("Promptcraft")]
[assembly: AssemblyVersion("1.1.0.0")]

internal static class Launcher {
    [STAThread]
    public static int Main(string[] args) {
        bool check = args.Length == 1 && args[0] == "--check";
        try {
            if (args.Length == 0) {
                Application.EnableVisualStyles();
                if (Updates.OnLaunch()) return 0;
            }
            string root = AppDomain.CurrentDomain.BaseDirectory;
            if (!File.Exists(Path.Combine(root, "server.cjs")) || !Directory.Exists(Path.Combine(root, "public")))
                throw new FileNotFoundException("Keep Promptcraft.exe together with server.cjs and the public folder.");
            string node = Path.Combine(root, "runtime", "node.exe");
            if (!File.Exists(node))
                node = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
            if (!File.Exists(node)) {
                foreach (string entry in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';')) {
                    if (String.IsNullOrEmpty(entry) || !Path.IsPathRooted(entry)) continue;
                    string candidate = Path.Combine(entry, "node.exe");
                    if (File.Exists(candidate)) { node = candidate; break; }
                }
            }
            if (!File.Exists(node)) {
                if (!check) Process.Start(Path.Combine(root, "public", "index.html"));
                return 2;
            }
            var start = new ProcessStartInfo(node, check ? "server.cjs --check" : "server.cjs --desktop");
            start.UseShellExecute = false;
            start.WorkingDirectory = root;
            start.CreateNoWindow = true;
            start.RedirectStandardError = true;
            start.RedirectStandardOutput = true;
            using (Process proc = Process.Start(start)) {
                string log = proc.StandardError.ReadToEnd();
                proc.WaitForExit();
                if (proc.ExitCode != 0)
                    throw new InvalidOperationException("Could not start the local server.\r\n" + log);
                return 0;
            }
        } catch (Exception error) {
            if (!check) MessageBox.Show(error.Message, "Promptcraft", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
