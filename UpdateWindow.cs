using System;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

// Downloads run on a worker. Canceling never leaves a worker installing files.
internal sealed class UpdateWindow : Form {
    readonly Label heading = new Label();
    readonly Label detail = new Label();
    readonly ProgressBar bar = new ProgressBar();
    readonly Button skip = new Button();
    readonly Button update = new Button();
    readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
    bool installing;

    UpdateWindow() {
        Text = "Promptcraft";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Font = new Font("Segoe UI", 10);
        BackColor = Color.White;
        ForeColor = Color.FromArgb(31, 30, 54);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = MinimizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96, 96);
        ClientSize = new Size(464, 194);
        heading.SetBounds(23, 19, 420, 35);
        heading.Font = new Font(Font.FontFamily, 14, FontStyle.Bold);
        detail.SetBounds(24, 60, 419, 52);
        detail.ForeColor = Color.FromArgb(82, 83, 106);
        bar.SetBounds(26, 115, 410, 7);
        bar.Style = ProgressBarStyle.Marquee;
        skip.SetBounds(287, 139, 150, 36);
        skip.Text = "Use current version";
        skip.DialogResult = DialogResult.Cancel;
        skip.FlatStyle = FlatStyle.Flat;
        skip.FlatAppearance.BorderColor = Color.FromArgb(213, 208, 235);
        update.SetBounds(113, 139, 163, 36);
        update.Text = "Update and open";
        update.BackColor = Color.FromArgb(105, 60, 230);
        update.ForeColor = Color.White;
        update.FlatStyle = FlatStyle.Flat;
        update.FlatAppearance.BorderSize = 0;
        update.Visible = false;
        Controls.AddRange(new Control[]{heading, detail, bar, skip, update});
        CancelButton = skip;
        timer.Interval = 100;
        FormClosing += (s,e) => { if (installing) e.Cancel = true; };
    }
    protected override void Dispose(bool disposing) {
        if (disposing) timer.Dispose();
        base.Dispose(disposing);
    }
    internal static Updates.Release Check(Version current) {
        using (var stop = new CancellationTokenSource()) {
            try {
                var token = stop.Token;
                var task = Task.Run(() => Updates.Latest(current, token));
                if (!task.Wait(450)) {
                    using (var window = new UpdateWindow()) {
                        window.heading.Text = "Checking for updates…";
                        window.detail.Text = "Looking for a new Windows release on GitHub.\nYou can open Promptcraft v" + current + " at any time.";
                        var elapsed = Stopwatch.StartNew();
                        window.timer.Tick += delegate {
                            if (task.IsCompleted || elapsed.ElapsedMilliseconds >= 3700)
                                window.DialogResult = task.IsCompleted ? DialogResult.OK : DialogResult.Cancel;
                        };
                        window.timer.Start();
                        if (window.ShowDialog() != DialogResult.OK) return null;
                    }
                }
                return task.Result;
            } catch { return null; } // Offline, timeout, invalid metadata or GitHub rate limit.
            finally { stop.Cancel(); }
        }
    }
    internal static string Apply(Updates.Release next, string root, Version current) {
        using (var window = new UpdateWindow())
        using (var stop = new CancellationTokenSource()) {
            window.heading.Text = "Promptcraft v" + next.Version + " is available";
            window.update.Visible = true;
            window.AcceptButton = window.update;
            window.bar.Visible = false;
            string size = ((next.Size + 999999) / 1000000) + " MB";
            var elapsed = Stopwatch.StartNew();
            Task<byte[]> fetch = null;
            int percent = 0;
            Task<string> install = null;
            var token = stop.Token;
            Action begin = () => {
                if (fetch != null) return;
                elapsed.Restart();
                window.update.Visible = false;
                window.AcceptButton = null;
                window.bar.Style = ProgressBarStyle.Continuous;
                window.bar.Visible = true;
                window.heading.Text = "Downloading v" + next.Version;
                fetch = Task.Run(() => Updates.Download(next, token, p => Interlocked.Exchange(ref percent, p)));
            };
            window.update.Click += delegate { begin(); };
            window.timer.Tick += delegate {
                if (fetch == null) {
                    int remaining = 5 - (int)elapsed.Elapsed.TotalSeconds;
                    window.detail.Text = "Updating from v" + current + " in " + remaining + " seconds (" + size + " from GitHub).\nYour profiles and prompt history stay in this browser.";
                    if (remaining <= 0) begin();
                } else if (install != null) {
                    if (install.IsCompleted) {
                        window.installing = false;
                        window.DialogResult = DialogResult.OK;
                    }
                } else if (fetch.IsCompleted || elapsed.Elapsed.TotalSeconds > 150) {
                    if (fetch.Status != TaskStatus.RanToCompletion) {
                        window.DialogResult = DialogResult.Abort;
                        return;
                    }
                    window.installing = true;
                    window.skip.Enabled = false;
                    window.heading.Text = "Verifying the update…";
                    window.detail.Text = "Checking the download and testing startup before switching versions.";
                    window.bar.Style = ProgressBarStyle.Marquee;
                    install = Task.Run(() => Updates.Install(root, next, fetch.Result, Updates.Probe));
                } else {
                    window.bar.Value = Volatile.Read(ref percent);
                    window.detail.Text = window.bar.Value + "% of " + size + " from GitHub\nCancel to open v" + current + " instead.";
                }
            };
            window.timer.Start();
            try {
                var result = window.ShowDialog();
                if (result == DialogResult.Cancel) return null;
                if (result != DialogResult.OK || install == null) throw new InvalidOperationException("Download failed");
                return install.Result;
            } finally { stop.Cancel(); }
        }
    }
}
