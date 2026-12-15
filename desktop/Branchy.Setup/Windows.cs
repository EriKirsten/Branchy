using System.Diagnostics.CodeAnalysis;
using System.Runtime.InteropServices;
using Microsoft.Win32;

namespace Branchy.Setup;

/// <summary>
/// What Windows is told about Branchy: an icon on the Desktop and one in the Start menu, and Branchy
/// among the programs of "Open with". Only for the person signed in (nothing for the whole computer),
/// and nothing is made the program a file opens in by itself.
/// </summary>
internal static class Windows
{
    /// <summary>The kinds of file Branchy's viewer shows. The same list is in scripts/build-desktop.ps1.</summary>
    private static readonly string[] Shown =
    [
        "png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif", "mp4", "webm", "mov", "mp3", "wav", "ogg", "flac",
        "txt", "md", "json", "csv", "tsv", "log", "xml", "yml", "yaml", "html", "htm", "css", "js", "ts", "py", "cs",
    ];

    public static void Register(string program, string folder)
    {
        foreach (var place in new[] { Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.Programs })
        {
            var where = Environment.GetFolderPath(place);
            if (where.Length == 0) continue;
            Directory.CreateDirectory(where);
            Shortcut(Path.Combine(where, "Branchy.lnk"), program, folder);
        }

        var command = "\"" + program + "\" \"%1\"";
        using var classes = Registry.CurrentUser.CreateSubKey(@"Software\Classes");
        using (var kind = classes.CreateSubKey("Branchy.File"))
        {
            kind.SetValue("", "File");
            using var open = kind.CreateSubKey(@"shell\open\command");
            open.SetValue("", command);
        }
        using (var app = classes.CreateSubKey(@"Applications\Branchy.exe"))
        {
            app.SetValue("FriendlyAppName", "Branchy");
            using (var open = app.CreateSubKey(@"shell\open\command")) open.SetValue("", command);
            using var types = app.CreateSubKey("SupportedTypes");
            foreach (var kind in Shown) types.SetValue("." + kind, "");
        }
        foreach (var kind in Shown)
        {
            // CreateSubKey opens a key that is there already and leaves what other programs wrote in it.
            using var with = classes.CreateSubKey("." + kind + @"\OpenWithProgids");
            with.SetValue("Branchy.File", "");
        }
        // Windows keeps pictures of icons and its list of programs; it is told both changed.
        SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
    }

    // Windows finds each of these calls by its place in the list, so no unused one may be left out
    // when the program is made small: without these two lines the icons were not made.
    [DynamicDependency(DynamicallyAccessedMemberTypes.All, typeof(IShellLinkW))]
    [DynamicDependency(DynamicallyAccessedMemberTypes.All, typeof(IPersistFile))]
    private static void Shortcut(string file, string program, string folder)
    {
        var link = (IShellLinkW)new ShellLink();
        try
        {
            link.SetPath(program);
            link.SetWorkingDirectory(folder);
            link.SetIconLocation(program, 0);
            link.SetDescription("Branchy");
            ((IPersistFile)link).Save(file, true);
        }
        finally
        {
            Marshal.FinalReleaseComObject(link);
        }
    }

    [DllImport("shell32.dll")]
    private static extern void SHChangeNotify(int happened, uint flags, IntPtr first, IntPtr second);

    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    private class ShellLink;

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
    private interface IShellLinkW
    {
        void GetPath(IntPtr file, int max, IntPtr data, uint flags);
        void GetIDList(out IntPtr list);
        void SetIDList(IntPtr list);
        void GetDescription(IntPtr name, int max);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string name);
        void GetWorkingDirectory(IntPtr folder, int max);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string folder);
        void GetArguments(IntPtr arguments, int max);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string arguments);
        void GetHotkey(out short key);
        void SetHotkey(short key);
        void GetShowCmd(out int show);
        void SetShowCmd(int show);
        void GetIconLocation(IntPtr path, int max, out int icon);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path, int icon);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, uint reserved);
        void Resolve(IntPtr window, uint flags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string file);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0000010b-0000-0000-C000-000000000046")]
    private interface IPersistFile
    {
        void GetClassID(out Guid id);
        [PreserveSig] int IsDirty();
        void Load([MarshalAs(UnmanagedType.LPWStr)] string file, uint mode);
        void Save([MarshalAs(UnmanagedType.LPWStr)] string file, [MarshalAs(UnmanagedType.Bool)] bool remember);
        void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string file);
        void GetCurFile([MarshalAs(UnmanagedType.LPWStr)] out string file);
    }
}
