using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Runtime.Versioning;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace Branchy.Service;

/// <summary>
/// A program running inside a Windows pseudo console (ConPTY), the same mechanism Windows Terminal uses.
/// Read what the program prints from <see cref="Output"/>; write keystrokes to <see cref="Input"/>.
/// </summary>
[SupportedOSPlatform("windows")]
public sealed class PseudoTerminal : IDisposable
{
    private IntPtr _console;
    private IntPtr _attributes;
    private readonly ProcessInfo _process;
    private int _disposed;

    public FileStream Output { get; }
    public FileStream Input { get; }
    public int ProcessId => _process.ProcessId;

    private PseudoTerminal(IntPtr console, IntPtr attributes, ProcessInfo process, FileStream output, FileStream input)
    {
        _console = console;
        _attributes = attributes;
        _process = process;
        Output = output;
        Input = input;
    }

    public static PseudoTerminal Start(string commandLine, string? workingDirectory, int columns, int rows)
    {
        // Two pipes: one carries our keystrokes to the console, the other carries its output to us.
        if (!CreatePipe(out var consoleReads, out var weWrite, IntPtr.Zero, 0)) throw new Win32Exception();
        if (!CreatePipe(out var weRead, out var consoleWrites, IntPtr.Zero, 0)) throw new Win32Exception();

        var result = CreatePseudoConsole(Size(columns, rows), consoleReads, consoleWrites, 0, out var console);
        if (result != 0) throw new Win32Exception(result, "Windows could not create a pseudo console.");

        // The console is handed to the new process through an attribute list.
        var size = IntPtr.Zero;
        InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref size);
        var attributes = Marshal.AllocHGlobal(size);
        try
        {
            if (!InitializeProcThreadAttributeList(attributes, 1, 0, ref size)) throw new Win32Exception();
            if (!UpdateProcThreadAttribute(attributes, 0, (IntPtr)PseudoConsoleAttribute, console, (IntPtr)IntPtr.Size, IntPtr.Zero, IntPtr.Zero))
                throw new Win32Exception();

            var startup = new StartupInfoEx();
            startup.StartupInfo.cb = Marshal.SizeOf<StartupInfoEx>();
            // Without this, a parent whose own output is redirected would leak its handles to the
            // child, and the child would print there instead of into the console.
            startup.StartupInfo.dwFlags = UseStdHandles;
            startup.lpAttributeList = attributes;

            if (!CreateProcessW(null, new StringBuilder(commandLine), IntPtr.Zero, IntPtr.Zero, false,
                    ExtendedStartupInfoPresent, IntPtr.Zero, workingDirectory, ref startup, out var process))
                throw new Win32Exception(Marshal.GetLastWin32Error(), "Could not start: " + commandLine);

            // The console holds its own copies of these two ends now.
            consoleReads.Dispose();
            consoleWrites.Dispose();

            return new PseudoTerminal(console, attributes, process,
                new FileStream(weRead, FileAccess.Read, 4096, false),
                new FileStream(weWrite, FileAccess.Write, 4096, false));
        }
        catch
        {
            Marshal.FreeHGlobal(attributes);
            ClosePseudoConsole(console);
            consoleReads.Dispose();
            consoleWrites.Dispose();
            weRead.Dispose();
            weWrite.Dispose();
            throw;
        }
    }

    public void Resize(int columns, int rows)
    {
        if (_console != IntPtr.Zero) ResizePseudoConsole(_console, Size(columns, rows));
    }

    /// <summary>Completes with the exit code when the program ends.</summary>
    public async Task<int> WaitForExitAsync()
    {
        using var process = Process.GetProcessById(ProcessId);
        await process.WaitForExitAsync();
        return GetExitCodeProcess(_process.Process, out var code) ? (int)code : -1;
    }

    public void Dispose()
    {
        if (Interlocked.Exchange(ref _disposed, 1) != 0) return;
        // Closing the console ends whatever still runs inside it.
        ClosePseudoConsole(_console);
        _console = IntPtr.Zero;
        Input.Dispose();
        Output.Dispose();
        DeleteProcThreadAttributeList(_attributes);
        Marshal.FreeHGlobal(_attributes);
        _attributes = IntPtr.Zero;
        CloseHandle(_process.Thread);
        CloseHandle(_process.Process);
    }

    private static Coord Size(int columns, int rows) =>
        new() { X = (short)Math.Clamp(columns, 20, 500), Y = (short)Math.Clamp(rows, 5, 300) };

    private const uint ExtendedStartupInfoPresent = 0x00080000;
    private const int UseStdHandles = 0x00000100;
    private const int PseudoConsoleAttribute = 0x00020016;

    [StructLayout(LayoutKind.Sequential)]
    private struct Coord
    {
        public short X;
        public short Y;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct StartupInfo
    {
        public int cb;
        public string? lpReserved;
        public string? lpDesktop;
        public string? lpTitle;
        public int dwX;
        public int dwY;
        public int dwXSize;
        public int dwYSize;
        public int dwXCountChars;
        public int dwYCountChars;
        public int dwFillAttribute;
        public int dwFlags;
        public short wShowWindow;
        public short cbReserved2;
        public IntPtr lpReserved2;
        public IntPtr hStdInput;
        public IntPtr hStdOutput;
        public IntPtr hStdError;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct StartupInfoEx
    {
        public StartupInfo StartupInfo;
        public IntPtr lpAttributeList;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessInfo
    {
        public IntPtr Process;
        public IntPtr Thread;
        public int ProcessId;
        public int ThreadId;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CreatePipe(out SafeFileHandle readEnd, out SafeFileHandle writeEnd, IntPtr attributes, int size);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern int CreatePseudoConsole(Coord size, SafeFileHandle input, SafeFileHandle output, uint flags, out IntPtr console);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern int ResizePseudoConsole(IntPtr console, Coord size);

    [DllImport("kernel32.dll")]
    private static extern void ClosePseudoConsole(IntPtr console);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returnSize);

    [DllImport("kernel32.dll")]
    private static extern void DeleteProcThreadAttributeList(IntPtr list);

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    private static extern bool CreateProcessW(string? application, StringBuilder commandLine, IntPtr processAttributes, IntPtr threadAttributes,
        bool inheritHandles, uint flags, IntPtr environment, string? currentDirectory, ref StartupInfoEx startup, out ProcessInfo process);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetExitCodeProcess(IntPtr process, out uint code);

    [DllImport("kernel32.dll")]
    private static extern bool CloseHandle(IntPtr handle);
}
