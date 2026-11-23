using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace StrideDesktop
{
    internal static class Program
    {
        private const int DefaultPort = 14173;
        private const string MutexName = @"Local\StrideDesktopLauncher_14173";

        private static readonly Dictionary<string, string> MimeTypes = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            { ".html", "text/html; charset=utf-8" },
            { ".js", "application/javascript; charset=utf-8" },
            { ".mjs", "application/javascript; charset=utf-8" },
            { ".css", "text/css; charset=utf-8" },
            { ".json", "application/json; charset=utf-8" },
            { ".webmanifest", "application/manifest+json; charset=utf-8" },
            { ".svg", "image/svg+xml" },
            { ".png", "image/png" },
            { ".ico", "image/x-icon" },
            { ".jpg", "image/jpeg" },
            { ".jpeg", "image/jpeg" },
            { ".webp", "image/webp" },
            { ".woff2", "font/woff2" },
            { ".woff", "font/woff" },
            { ".wasm", "application/wasm" },
            { ".txt", "text/plain; charset=utf-8" }
        };

        [STAThread]
        private static int Main()
        {
            string edgePath = FindEdgePath();
            if (string.IsNullOrEmpty(edgePath))
            {
                MessageBox.Show(
                    "Не найден Microsoft Edge (msedge.exe). Установите Microsoft Edge для запуска Stride.",
                    "Stride Desktop",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 1;
            }

            string webRoot = ResolveWebRoot();
            if (string.IsNullOrEmpty(webRoot))
            {
                MessageBox.Show(
                    "Не найдена папка с веб-сборкой (web/index.html).",
                    "Stride Desktop",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return 1;
            }

            bool createdNew;
            using (Mutex instanceMutex = new Mutex(true, MutexName, out createdNew))
            {
                string url = string.Format("http://127.0.0.1:{0}/", DefaultPort);

                if (!createdNew)
                {
                    // Existing launcher already serves Stride on DefaultPort; open a window against it.
                    LaunchEdgeApp(edgePath, url);
                    return 0;
                }

                HttpListener listener = new HttpListener();
                listener.Prefixes.Add(url);
                try
                {
                    listener.Start();
                }
                catch (Exception ex)
                {
                    MessageBox.Show(
                        string.Format("Не удалось запустить локальный сервер на порту {0}:\n{1}", DefaultPort, ex.Message),
                        "Stride Desktop",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return 1;
                }

                ManualResetEvent stopEvent = new ManualResetEvent(false);
                Thread serverThread = new Thread(delegate()
                {
                    ServeLoop(listener, webRoot, stopEvent);
                });
                serverThread.IsBackground = true;
                serverThread.Start();

                try
                {
                    Process edgeProcess = LaunchEdgeApp(edgePath, url);
                    if (edgeProcess != null)
                    {
                        edgeProcess.WaitForExit();
                        edgeProcess.Dispose();
                    }
                }
                finally
                {
                    stopEvent.Set();
                    try { listener.Stop(); } catch { }
                    try { listener.Close(); } catch { }
                    serverThread.Join(1500);
                    stopEvent.Dispose();
                }
            }

            return 0;
        }

        private static string ResolveWebRoot()
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string[] candidates = new string[]
            {
                Path.Combine(baseDir, "web"),
                Path.GetFullPath(Path.Combine(baseDir, "..", "..", "dist"))
            };

            for (int i = 0; i < candidates.Length; i++)
            {
                string full = Path.GetFullPath(candidates[i]);
                if (File.Exists(Path.Combine(full, "index.html")))
                {
                    return full;
                }
            }
            return null;
        }

        private static string FindEdgePath()
        {
            try
            {
                using (RegistryKey key = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe"))
                {
                    if (key != null)
                    {
                        object val = key.GetValue(null);
                        if (val != null)
                        {
                            string regPath = val.ToString();
                            if (File.Exists(regPath)) return regPath;
                        }
                    }
                }
            }
            catch { }

            string[] fallbacks = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe")
            };

            for (int i = 0; i < fallbacks.Length; i++)
            {
                if (File.Exists(fallbacks[i])) return fallbacks[i];
            }
            return null;
        }

        private static Process LaunchEdgeApp(string edgePath, string url)
        {
            string profileDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Stride",
                "EdgeProfile");
            Directory.CreateDirectory(profileDir);

            ProcessStartInfo psi = new ProcessStartInfo();
            psi.FileName = edgePath;
            psi.Arguments = string.Format(
                "--app={0} --user-data-dir=\"{1}\" --window-size=440,880 --no-first-run --no-default-browser-check",
                url,
                profileDir);
            psi.UseShellExecute = false;
            return Process.Start(psi);
        }

        private static void ServeLoop(HttpListener listener, string webRoot, ManualResetEvent stopEvent)
        {
            string normalizedRoot = webRoot.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;

            while (!stopEvent.WaitOne(0))
            {
                HttpListenerContext ctx;
                try
                {
                    ctx = listener.GetContext();
                }
                catch (HttpListenerException)
                {
                    break;
                }
                catch (ObjectDisposedException)
                {
                    break;
                }

                ThreadPool.QueueUserWorkItem(delegate(object state)
                {
                    HandleRequest((HttpListenerContext)state, webRoot, normalizedRoot);
                }, ctx);
            }
        }

        private static void HandleRequest(HttpListenerContext ctx, string webRoot, string normalizedRoot)
        {
            try
            {
                string rawPath = ctx.Request.Url != null ? ctx.Request.Url.AbsolutePath : "/";
                string relPath = Uri.UnescapeDataString(rawPath).TrimStart('/').Replace('/', Path.DirectorySeparatorChar);

                if (rawPath.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
                {
                    ctx.Response.StatusCode = 503;
                    byte[] msg = Encoding.UTF8.GetBytes("{\"error\":\"offline_desktop_mode\"}");
                    ctx.Response.ContentType = "application/json; charset=utf-8";
                    ctx.Response.ContentLength64 = msg.Length;
                    ctx.Response.OutputStream.Write(msg, 0, msg.Length);
                    ctx.Response.Close();
                    return;
                }

                string targetFile = string.IsNullOrEmpty(relPath)
                    ? Path.Combine(webRoot, "index.html")
                    : Path.GetFullPath(Path.Combine(webRoot, relPath));

                if (!targetFile.StartsWith(normalizedRoot, StringComparison.OrdinalIgnoreCase))
                {
                    ctx.Response.StatusCode = 403;
                    ctx.Response.Close();
                    return;
                }

                if (!File.Exists(targetFile))
                {
                    targetFile = Path.Combine(webRoot, "index.html");
                }

                string ext = Path.GetExtension(targetFile);
                string mime;
                if (!MimeTypes.TryGetValue(ext, out mime))
                {
                    mime = "application/octet-stream";
                }

                byte[] data = File.ReadAllBytes(targetFile);
                ctx.Response.StatusCode = 200;
                ctx.Response.ContentType = mime;
                if (string.Equals(Path.GetFileName(targetFile), "index.html", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(Path.GetFileName(targetFile), "sw.js", StringComparison.OrdinalIgnoreCase))
                {
                    ctx.Response.Headers["Cache-Control"] = "no-cache";
                }
                else
                {
                    ctx.Response.Headers["Cache-Control"] = "public, max-age=31536000, immutable";
                }
                ctx.Response.ContentLength64 = data.Length;
                ctx.Response.OutputStream.Write(data, 0, data.Length);
                ctx.Response.Close();
            }
            catch
            {
                try { ctx.Response.StatusCode = 500; ctx.Response.Close(); } catch { }
            }
        }
    }
}
