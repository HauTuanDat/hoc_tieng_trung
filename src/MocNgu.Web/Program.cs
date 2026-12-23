using Microsoft.AspNetCore.DataProtection;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Data.SqlClient;
using MocNgu.Web;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddCors(options =>
    options.AddPolicy("MobileCors", policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddControllersWithViews(options =>
    options.Filters.Add(new Microsoft.AspNetCore.Mvc.AutoValidateAntiforgeryTokenAttribute()));
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
{
    options.Events.OnValidatePrincipal = async context =>
    {
        var rawId = context.Principal?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        if (!int.TryParse(rawId, out var id) ||
            await context.HttpContext.RequestServices.GetRequiredService<IStudyStore>()
                .GetUserByIdAsync(id, context.HttpContext.RequestAborted) is null)
            context.RejectPrincipal();
    };
    options.LoginPath = "/account/login";
    options.Cookie.Name = "MocNgu.Web.Auth";
});
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("account", context =>
        RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 12, Window = TimeSpan.FromMinutes(2) }));
});
bool useDemo = builder.Environment.IsDevelopment() && builder.Configuration.GetValue<bool>("Study:UseDemoData");
if (useDemo)
{
    builder.Services.AddSingleton<IStudyStore, DemoStudyStore>();
    builder.Services.AddDataProtection().UseEphemeralDataProtectionProvider();
}
else
    builder.Services.AddScoped<IStudyStore, StudyStore>();

var app = builder.Build();
app.Lifetime.ApplicationStarted.Register(() =>
{
    if (useDemo && !builder.Configuration.GetValue("Study:WarmUp", true)) return;
    QuizApp.Services.LocalPronunciationService.Instance.StartWarmUp();
    QuizApp.Services.FunAsrTranscriptionService.Instance.StartWarmUp();
    QuizApp.Services.ChatService.StartWarmUp();
});
app.Lifetime.ApplicationStopping.Register(() => QuizApp.Services.LocalPronunciationService.Instance.StopWorker(shuttingDown: true));
if (useDemo) app.Logger.LogInformation("Using in-memory HSK 1 demo data.");
app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        if (context.Request.Path.StartsWithSegments("/api/mobile/auth") &&
            context.Features.Get<IExceptionHandlerFeature>()?.Error is SqlException)
        {
            context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
            await context.Response.WriteAsJsonAsync(new
            {
                message = "Máy chủ chưa kết nối được kho tài khoản. Vui lòng thử lại sau."
            });
            return;
        }
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        if (context.Request.Path.StartsWithSegments("/api"))
        {
            context.Response.ContentType = "application/json; charset=utf-8";
            await context.Response.WriteAsJsonAsync(new
            {
                message = "Dịch vụ tạm thời gián đoạn, vui lòng thử lại sau giây lát."
            });
            return;
        }
        context.Response.Redirect("/study/error");
    });
});
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}
if (builder.Configuration.GetValue<bool>("Study:NativeAppsOnly"))
{
    var downloadPage = Results.File(
        Path.Combine(app.Environment.WebRootPath, "downloads", "index.html"),
        "text/html; charset=utf-8");
    app.Use(async (context, next) =>
    {
        PathString path = context.Request.Path;
        if (path == "/" && (HttpMethods.IsGet(context.Request.Method) || HttpMethods.IsHead(context.Request.Method)))
        {
            await downloadPage.ExecuteAsync(context);
            return;
        }

        if (path.StartsWithSegments("/api/mobile") ||
            path.StartsWithSegments("/downloads") ||
            path.StartsWithSegments("/vocab-media") ||
            path == "/images/da-large.png" ||
            path == "/privacy.html")
        {
            await next(context);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status404NotFound;
    });
}
app.Use(async (context, next) =>
{
    var rawPath = context.Request.Path.Value ?? string.Empty;
    var badIdx = rawPath.IndexOf("](", StringComparison.Ordinal);
    if (badIdx >= 0)
    {
        var cleanPath = badIdx == 0 ? "/" : rawPath[..badIdx];
        if (cleanPath.Equals("/mobile", StringComparison.OrdinalIgnoreCase))
            cleanPath = "/mobile/";
        else if (cleanPath.Equals("/desktop", StringComparison.OrdinalIgnoreCase))
            cleanPath = "/desktop/";
        context.Response.Redirect(string.IsNullOrWhiteSpace(cleanPath) ? "/" : cleanPath);
        return;
    }
    await next();
});
app.UseDefaultFiles();
var contentTypes = new FileExtensionContentTypeProvider();
contentTypes.Mappings[".apk"] = "application/vnd.android.package-archive";
app.UseStaticFiles(new StaticFileOptions { ContentTypeProvider = contentTypes });
var desktopVocabAssets = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, "..", "MocNgu.Desktop", "Assets", "Vocabulary"));
if (Directory.Exists(desktopVocabAssets))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(desktopVocabAssets),
        RequestPath = "/vocab-media"
    });
}
var sharedWordAudio = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, "..", "..", "shared", "hsk30", "WordAudio"));
if (Directory.Exists(sharedWordAudio))
{
    app.UseStaticFiles(new StaticFileOptions
    {
        FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(sharedWordAudio),
        RequestPath = "/vocab-media/audio"
    });
}
app.MapStaticAssets();
app.MapGet("/mobile", () => Results.Redirect("/mobile/"));
app.MapGet("/mobile/{**rest}", () => Results.Redirect("/mobile/"));
app.MapGet("/desktop", () => Results.Redirect("/desktop/"));
app.MapGet("/desktop/{**rest}", () => Results.Redirect("/desktop/"));
app.MapGet("/images/da-large.png", () =>
{
    var image = typeof(Program).Assembly.GetManifestResourceStream("MocNgu.Vocabulary.DaLarge");
    return image is null ? Results.NotFound() : Results.Stream(image, "image/png");
});
app.UseRouting();
app.UseCors("MobileCors");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapMobileApi(useDemo);
app.MapControllerRoute("default", "{controller=Study}/{action=Index}/{id?}");
app.Run();
