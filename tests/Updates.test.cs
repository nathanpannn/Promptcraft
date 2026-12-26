using System;
using System.IO;
using System.IO.Compression;
using System.Threading;
using System.Security.Cryptography;
using System.Web.Script.Serialization;

internal static class UpdateTests {
    static int checks;
    static void Check(bool ok, string description) {
        if (!ok) throw new Exception(description);
        checks++;
    }
    static void Reject(Action test, string name) {
        try { test(); }
        catch (InvalidDataException) { checks++; return; }
        throw new Exception("Accepted " + name);
    }
    static readonly Version Old = new Version(0,9,9);
    static string Hash(byte[] bytes) {
        using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();
    }
    static string Sample(string tag) {
        string name = "Promptcraft-" + tag + "-Windows-x64.zip";
        string url = "https://github.com/nathanpannn/Promptcraft/releases/";
        var publisher = new { login = "nathanpannn" };
        return new JavaScriptSerializer().Serialize(new {
            tag_name = tag, html_url = url + "tag/" + tag, draft = false, prerelease = false, author = publisher,
            assets = new [] {new {
                name = name, digest = "sha256:" + new string('a',64), size = 123, state = "uploaded", uploader = publisher,
                browser_download_url = url + "download/" + tag + "/" + name
            }}
        });
    }
    static void Metadata() {
        var current = new Version(1,9,0);
        string good = Sample("v1.10.0");
        Check(Updates.Newer(good,current).Version == new Version(1,10,0),"numeric version comparison");
        Check(Updates.Newer(good.Replace("login\":\"nathanpannn","login\":\"github-actions[bot]"),current) != null,
            "GitHub Actions release and asset publisher");
        foreach (var tag in new [] {"v1.9.0","v1.8.99","1.10.0","v2.0.0-beta","v1.10.0.0","v1.010.0","v2.0","v65535.1.0","v2.0.0\n"})
            Check(Updates.Newer(Sample(tag),current) == null,"bad tag " + tag);
        foreach (var json in new [] {
            good.Replace("\"draft\":false","\"draft\":true"),good.Replace("\"prerelease\":false","\"prerelease\":true"),
            good.Replace("sha256:","sha1:"),good.Replace("uploaded","processing"),good.Replace("123","999999999"),
            good.Replace("123","0"),good.Replace("Windows-x64.zip","Web.zip"),good.Replace("github.com","evil.invalid"),
            good.Replace("login\":\"nathanpannn","login\":\"unknown"),good.Replace("download/","download/test/"),
            good.Replace("\"digest\"","\"unknown\"")
        }) Check(Updates.Newer(json,current) == null,"metadata filter");
        Check(Updates.IsAssetHost(new Uri("https://release-assets.githubusercontent.com/path")),"release redirect");
        foreach(var url in new [] {"http://release-assets.githubusercontent.com/x","https://release-assets.githubusercontent.com.example.org/x","https://example.org/test","https://objects.githubusercontent.com:444/x","https://test@objects.githubusercontent.com/x"})
            Check(!Updates.IsAssetHost(new Uri(url)),"refused redirect");
        foreach (var name in new [] {"../x","C:/x","Other/x.exe","Promptcraft/../x.dll","Promptcraft/public/../../x.dll",
             "Promptcraft/public/file.js:stream","Promptcraft/public/CON.txt","Promptcraft/runtime/AUX.exe","Promptcraft/a\\b.js","Promptcraft//x.js"})
            Reject(()=>Updates.Relative(name),"unsafe path");
        Check(Updates.Relative("Promptcraft/public/folder-profile.js") == "public/folder-profile.js","valid archive path");
    }
    static void Exercise(string root, Updates.Release item, byte[] bytes) {
        Check(bytes.Length==item.Size && Hash(bytes)==item.Digest,"actual package integrity");
        var bad = (byte[])bytes.Clone();
        bad[400] ^= 1;
        Reject(()=>Updates.Install(root,item,bad,p=>true),"modified bytes");
        Reject(()=>Updates.Install(root,item,new byte[100],p=>true),"truncated ZIP");
        var wrong = new Updates.Release {Version=new Version(45,1,0),Size=item.Size,Digest=item.Digest};
        Reject(()=>Updates.Install(root,wrong,bytes,p=>true),"incorrect embedded product version");
        Reject(()=>Updates.Install(root,item,bytes,p=>false),"failed startup check");
        Check(Updates.Cached(root,Old)==null,"failed update not activated");
        string installed = Updates.Install(root,item,bytes,Updates.Probe);
        Check(Updates.Cached(root,Old)==installed,"offline cache selection");
        Check(Updates.Cached(root,item.Version)==null,"avoid recursive launch");
        Check(Updates.Cached(root,new Version(99,0,0))==null,"avoid downgrades");
        Reject(()=>Updates.Install(root,item,bytes,p=>false),"subsequent failed startup");
        Check(Updates.Cached(root,Old)==installed,"kept working copy");
        string folder=Path.GetDirectoryName(installed);
        string extra=Path.Combine(folder,"extra.js");
        File.WriteAllText(extra,"// extra file");
        Check(Updates.Cached(root,Old)==null,"unlisted files");
        File.Delete(extra);
        string js=Path.Combine(folder,"public","app.js");
        byte[] original=File.ReadAllBytes(js);
        File.AppendAllText(js,"// changed");
        Check(Updates.Cached(root,Old)==null,"modified file ignored");
        File.WriteAllBytes(js,original);
        Check(Updates.Cached(root,Old)==installed,"unchanged install restored");
        File.WriteAllText(Path.Combine(folder,"verified.dat"),"invalid");
        Check(Updates.Cached(root,Old)==null,"invalid receipt");
        Console.WriteLine("PASS verified ZIP, startup, rollback, offline relaunch and tamper checks for v"+item.Version);
    }
    public static int Main(string[] args) {
        Metadata();
        string root=Path.Combine(Path.GetFullPath(".work"),"update-test-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(root);
        try {
            if(args.Length==1 && args[0]=="--live") {
                var live=Updates.Latest(Old,CancellationToken.None);
                Check(live!=null,"GitHub latest stable release");
                Check(Updates.Latest(live.Version,CancellationToken.None)==null,"same version ignored");
                var bytes=Updates.Download(live,CancellationToken.None,delegate{});
                Console.WriteLine("GitHub returned v"+live.Version+" with "+bytes.Length+" bytes");
                Exercise(root,live,bytes);
            } else if(args.Length==2) {
                var bytes=File.ReadAllBytes(args[1]);
                Exercise(root,new Updates.Release{Version=Updates.ParseTag(args[0]),Size=bytes.Length,Digest=Hash(bytes)},bytes);
            } else throw new ArgumentException("Specify --live or a release tag and Windows ZIP");
            Console.WriteLine("PASS "+checks+" Windows update checks");
            return 0;
        } finally {
            Directory.Delete(root,true);
        }
    }
}
