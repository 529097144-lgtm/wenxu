using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("文序")]
[assembly: AssemblyDescription("公众号排版工作台")]
[assembly: AssemblyVersion("1.1.8.0")]

internal sealed class WenxuWindow : Form
{
    private const string Host = "desktop.wenxu.example";
    private const string Home = "https://" + Host + "/index.html";
    private readonly WebView2 editor = new WebView2 { Dock = DockStyle.Fill };
    private TaskCompletionSource<bool> saved;
    private bool closing;
    private bool allowClose;

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new WenxuWindow());
    }

    private WenxuWindow()
    {
        Text = "文序 · 公众号排版工作台";
        ClientSize = new Size(1360, 900);
        MinimumSize = new Size(760, 570);
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        BackColor = Color.FromArgb(242, 243, 246);
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Controls.Add(editor);
        Shown += async delegate { await OpenEditor(); };
    }

    private async Task OpenEditor()
    {
        try
        {
            string assets = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
            if (!File.Exists(Path.Combine(assets, "index.html")))
                throw new FileNotFoundException("请先解压整个文序桌面版，再运行 Wenxu.exe。");

            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Wenxu", "WebView2");
            var environment = await CoreWebView2Environment.CreateAsync(null, profile);
            await editor.EnsureCoreWebView2Async(environment);
            var browser = editor.CoreWebView2;
            browser.SetVirtualHostNameToFolderMapping(Host, assets, CoreWebView2HostResourceAccessKind.DenyCors);
            browser.Settings.AreHostObjectsAllowed = false;
            browser.Settings.AreDevToolsEnabled = false;
            browser.Settings.IsStatusBarEnabled = false;
            browser.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e)
            {
                e.Cancel = !IsEditorPage(e.Uri);
            };
            browser.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e)
            {
                e.Handled = true;
            };
            browser.WebMessageReceived += delegate(object sender, CoreWebView2WebMessageReceivedEventArgs e)
            {
                if (saved == null || !IsEditorPage(e.Source)) return;
                if (e.WebMessageAsJson == "\"wenxu:saved\"") saved.TrySetResult(true);
                if (e.WebMessageAsJson == "\"wenxu:unsaved\"") saved.TrySetResult(false);
            };
            browser.Navigate(Home);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show("此电脑需要 Microsoft Edge WebView2 Evergreen Runtime。安装后即可打开文序。", "文序",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            Close();
        }
        catch (Exception e)
        {
            MessageBox.Show(e.Message, "文序无法打开", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private static bool IsEditorPage(string request)
    {
        Uri uri;
        return Uri.TryCreate(request, UriKind.Absolute, out uri) && uri.Scheme == "https"
            && uri.Host == Host && uri.IsDefaultPort && uri.AbsolutePath == "/index.html";
    }

    protected override async void OnFormClosing(FormClosingEventArgs e)
    {
        if (!allowClose && editor.CoreWebView2 != null && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            if (closing) return;
            closing = true;
            saved = new TaskCompletionSource<bool>();
            bool safeToClose = false;
            try
            {
                var request = editor.CoreWebView2.ExecuteScriptAsync(
                    "Promise.resolve().then(() => typeof saveBeforeExit !== 'function' || saveBeforeExit())" +
                    ".then(ok => chrome.webview.postMessage(ok ? 'wenxu:saved' : 'wenxu:unsaved')," +
                    " () => chrome.webview.postMessage('wenxu:unsaved')); void 0;");
                var completed = await Task.WhenAny(saved.Task, Task.Delay(5000));
                if (request.IsFaulted) await request;
                safeToClose = completed == saved.Task && await saved.Task;
            }
            catch (InvalidOperationException) { }
            catch (System.Runtime.InteropServices.COMException) { }
            if (!safeToClose && MessageBox.Show(this,"草稿尚未确认保存。仍要关闭吗？","文序",
                MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)
            {
                saved = null;
                closing = false;
                return;
            }
            allowClose = true;
            Close();
            return;
        }
        base.OnFormClosing(e);
    }
}
